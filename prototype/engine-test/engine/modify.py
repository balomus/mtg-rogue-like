"""Changes to manabrew's source (AGPL-3.0-or-later) before building. usage: modify.py <manabrew dir> <variant>"""
import json, pathlib, re, sys

root, variant = pathlib.Path(sys.argv[1]), sys.argv[2]


def replace(path, old, new):
    text = path.read_text()
    assert text.count(old) == 1, f"{path}: expected one {old!r}"
    path.write_text(text.replace(old, new))


if variant not in ("trim", "split"):
    # A cost such as "tap three creatures" is offered as "0 to 3" (0 backs out). Answering 1 or 2
    # threw and ended the game; treat it as backing out.
    replace(
        root / "forge-harness/src/main/java/forge/harness/host/ManaBrewInteractiveSession.java",
        "if (allowEmpty && selected.isEmpty()) {\n                return selected;",
        "if (allowEmpty && selected.size() < min) {\n                return new CardCollection();",
    )

if variant in ("nonames", "fewcards"):
    replace(root / "forge-harness/build-wasm.sh", "-H:+DebugNames", "-H:-DebugNames")

if variant == "fewcards":
    # Trim after manabrew's tests, which need every card, and before the scripts are packed.
    replace(
        root / "scripts/build-forge-wasm.sh",
        "node scripts/harness.mjs build\n",
        f'node scripts/harness.mjs build\npython3 "{pathlib.Path(__file__).resolve()}" . trim\n',
    )

if variant == "permatch":
    # The engine carries no card scripts. The page passes this match's cards to startGame.
    wasm_main = root / "forge-harness/native/wasm-src/forge/harness/wasm/WasmMain.java"
    replace(
        wasm_main,
        "        loadEmbeddedAssets(t0);\n",
        "        loadEmbeddedAssets(t0);\n"
        "        writeFramed(new java.io.ByteArrayInputStream(pageCards().getBytes(StandardCharsets.UTF_8)), Path.of(\"/forge-gui\"));\n",
    )
    replace(
        wasm_main,
        "    @JS(args = {\"fn\"}, value = \"globalThis.__forgeStartGame = fn;\")",
        "    @JS.Coerce\n    @JS(\"return globalThis.__forgeCards || '';\")\n    private static native String pageCards();\n\n"
        "    @JS(args = {\"fn\"}, value = \"globalThis.__forgeStartGame = fn;\")",
    )
    worker = root / "packages/forge-wasm/forge-engine.worker.js"
    text = worker.read_text()
    assert "  try {\n    await boot();" in text
    worker.write_text(text.replace("  try {\n    await boot();", "  self.__forgeCards = (args && args.cards) || \"\";\n  try {\n    await boot();"))
    replace(
        root / "scripts/build-forge-wasm.sh",
        'FORGE_ASSETS="$BUNDLE" ',
        f'python3 "{pathlib.Path(__file__).resolve()}" . split\nFORGE_ASSETS="$BUNDLE" ',
    )

if variant == "split":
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

if variant == "trim":
    # Measurement only: keep just the cards the test decks are drawn from.
    pools = json.loads((pathlib.Path(__file__).parent.parent / "pools.json").read_text())
    keep = {"Plains", "Island", "Swamp", "Mountain", "Forest"}
    keep |= {n.split(" // ")[0] for s in pools.values() for c in s.values() for names in c.values() for n in names}
    kept = 0
    for script in (root / "forge/forge-gui/res/cardsfolder").rglob("*.txt"):
        name = re.search(r"^Name:(.*)$", script.read_text(errors="replace"), re.M)
        if name and name.group(1).strip() in keep:
            kept += 1
        else:
            script.unlink()
    print(f"kept {kept} card scripts for {len(keep)} names")
