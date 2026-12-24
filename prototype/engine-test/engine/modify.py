"""Changes to manabrew's source (AGPL-3.0-or-later) before building. usage: modify.py <manabrew dir> <variant>"""
import json, pathlib, re, sys

root, variant = pathlib.Path(sys.argv[1]), sys.argv[2]


def replace(path, old, new):
    text = path.read_text()
    assert text.count(old) == 1, f"{path}: expected one {old!r}"
    path.write_text(text.replace(old, new))


if variant != "trim":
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
