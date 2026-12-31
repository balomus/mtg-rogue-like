"""Our changes to manabrew's source (AGPL-3.0-or-later) before building forge-wasm.

usage: modify.py <manabrew dir>          patch the source
       modify.py <manabrew dir> split    move the card scripts out of the engine (the build calls this)
"""
import pathlib, re, sys

root = pathlib.Path(sys.argv[1])


def replace(path, old, new):
    text = path.read_text()
    assert text.count(old) == 1, f"{path}: expected one {old!r}"
    path.write_text(text.replace(old, new))


def patch():
    # A cost such as "tap three creatures" is offered as "0 to 3" (0 backs out). Answering 1 or 2
    # threw and ended the game; treat it as backing out.
    replace(
        root / "forge-harness/src/main/java/forge/harness/host/ManaBrewInteractiveSession.java",
        "if (allowEmpty && selected.isEmpty()) {\n                return selected;",
        "if (allowEmpty && selected.size() < min) {\n                return new CardCollection();",
    )

    # Odd or even, left or right and a sector are chosen for a card but not sent, so the screen could not show them.
    mode = (
        "        if (!card.getView().getChosenMode().isEmpty()) {\n"
        "            choices.add(new CardChoiceDto_mode(card.getView().getChosenMode()));\n"
        "        }\n"
    )
    replace(
        root / "forge-harness/src/main/java/forge/harness/host/InteractiveSnapshotExtractor.java",
        mode,
        mode
        + "        if (card.hasChosenEvenOdd()) {\n"
        "            choices.add(new CardChoiceDto_mode(card.getChosenEvenOdd().toString()));\n"
        "        }\n"
        "        if (card.getChosenDirection() != null) {\n"
        "            choices.add(new CardChoiceDto_mode(card.getChosenDirection().toString()));\n"
        "        }\n"
        "        if (card.getChosenSector() != null && !card.getChosenSector().isEmpty()) {\n"
        "            choices.add(new CardChoiceDto_mode(card.getChosenSector()));\n"
        "        }\n",
    )

    # A replay shows the opponent's hand. The page asks for it at startGame; a live match does not.
    extractor = root / "forge-harness/src/main/java/forge/harness/host/InteractiveSnapshotExtractor.java"
    replace(
        extractor,
        "public final class InteractiveSnapshotExtractor {\n",
        "public final class InteractiveSnapshotExtractor {\n    public static volatile boolean revealHands;\n\n",
    )
    replace(
        extractor,
        "            } else {\n                dto = handKnowledge.recalled(viewer, card);\n            }\n",
        "            } else if (revealHands) {\n"
        "                dto = toCard(game, card, ownerIndex, false, viewer, secretChoiceVisibility);\n"
        "            } else {\n                dto = handKnowledge.recalled(viewer, card);\n            }\n",
    )

    # The check a record holds for each answer is made from these views, so hands stay hidden for it.
    replace(
        extractor,
        "        ParityCardMap.beginSnapshot(game);\n        try {\n            final Map<String, Object> view = buildGameView(game, castingAbility, gameId, viewer,\n",
        "        final boolean revealing = revealHands;\n        revealHands = false;\n"
        "        ParityCardMap.beginSnapshot(game);\n        try {\n            final Map<String, Object> view = buildGameView(game, castingAbility, gameId, viewer,\n",
    )
    replace(
        extractor,
        "            view.remove(\"snapshotRecording\");\n            return GSON.toJsonTree(view).getAsJsonObject();\n        } finally {\n",
        "            view.remove(\"snapshotRecording\");\n            return GSON.toJsonTree(view).getAsJsonObject();\n        } finally {\n"
        "            revealHands = revealing;\n",
    )

    # The engine carries no card scripts. The page passes this match's cards to startGame.
    wasm_main = root / "forge-harness/native/wasm-src/forge/harness/wasm/WasmMain.java"
    replace(
        wasm_main,
        "        loadEmbeddedAssets(t0);\n",
        "        loadEmbeddedAssets(t0);\n"
        "        writeFramed(new java.io.ByteArrayInputStream(pageCards().getBytes(StandardCharsets.UTF_8)), Path.of(\"/forge-gui\"));\n"
        "        forge.harness.host.InteractiveSnapshotExtractor.revealHands = !pageRevealsHands().isEmpty();\n",
    )
    replace(
        wasm_main,
        "    @JS(args = {\"fn\"}, value = \"globalThis.__forgeStartGame = fn;\")",
        "    @JS.Coerce\n    @JS(\"return globalThis.__forgeCards || '';\")\n    private static native String pageCards();\n\n"
        "    @JS.Coerce\n    @JS(\"return globalThis.__forgeRevealHands ? '1' : '';\")\n    private static native String pageRevealsHands();\n\n"
        "    @JS(args = {\"fn\"}, value = \"globalThis.__forgeStartGame = fn;\")",
    )
    worker = root / "packages/forge-wasm/forge-engine.worker.js"
    text = worker.read_text()
    assert "  try {\n    await boot();" in text
    worker.write_text(text.replace("  try {\n    await boot();", "  self.__forgeCards = (args && args.cards) || \"\";\n  self.__forgeRevealHands = args?.revealHands === true;\n  try {\n    await boot();"))
    replace(
        root / "scripts/build-forge-wasm.sh",
        'FORGE_ASSETS="$BUNDLE" ',
        f'python3 "{pathlib.Path(__file__).resolve()}" . split\nFORGE_ASSETS="$BUNDLE" ',
    )


def split():
    # The bundle is path\0body\0 pairs. Move the card scripts to their own file, except dungeons,
    # which the engine asks for by itself.
    bundle = root / "target/forge-assets-framed.txt"
    parts = bundle.read_bytes().split(b"\0")
    base, cards = [], []
    for path, body in zip(parts[0::2], parts[1::2]):
        is_card = path.startswith(b"res/cardsfolder/") and not re.search(rb"^Types:.*Dungeon", body, re.M)
        (cards if is_card else base).append(path + b"\0" + body + b"\0")
    assert len(cards) > 30000, len(cards)
    bundle.write_bytes(b"".join(base))
    (root / "target/forge-cards.txt").write_bytes(b"".join(cards))
    print(f"split off {len(cards)} card scripts, {len(base)} files stay in the engine")


split() if sys.argv[2:] == ["split"] else patch()
