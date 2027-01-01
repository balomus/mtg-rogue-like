// The start screen: continue or begin a run, move saves in and out, and load a content pack.
import { useState, type ReactNode } from "react";
import { BUILT_IN, loadBuiltInSet, PACK, SETS } from "../run/content";
import { checkPack, PACK_KEY, type Character } from "../run/pack";
import { matchesOf, type Run } from "../run/run";
import { importSave, SAVE_KEY, serialize } from "../run/save";
import { parseProgress, unlocked, UNLOCKS, type Progress } from "../run/unlocks";
import { DEV, loadReport } from "./DevTools";
import { usePhone } from "./phone";
import { PhoneMenu } from "./Sheet";

/** How many of a pack's problems are listed at once. */
const SHOWN = 8;

interface Props {
  run?: Run;
  /** The built-in ones, the pack's and those unlocked. */
  characters: Character[];
  progress: Progress;
  onAchievements(): void;
  onProgress(progress: Progress): void;
  /** There was a saved run, but it could not be read. */
  broken?: boolean;
  error?: string;
  /** False while an older run is being given its map. */
  ready: boolean;
  onContinue(): void;
  onBegin(character: Character): void;
  onAbandon(): void;
  onImport(run: Run): void;
  /** Before the run is thrown away some other way. */
  onLeave(then: () => void): void;
  /** The list of finished matches. */
  replays: ReactNode;
}

export function Menu({ run, characters, progress, onAchievements, onProgress, broken, error, ready, onContinue, onBegin, onAbandon, onImport, onLeave, replays }: Props) {
  const [problems, setProblems] = useState<string[]>([]);
  const phone = usePhone();
  const setName = (code: string) => SETS.find((s) => s.code === code)?.name;
  const losing = run ? " Your current run will be abandoned." : "";

  async function load(file: File) {
    const text = await file.text();
    const { pack, problems } = await checkPack(text, BUILT_IN, loadBuiltInSet);
    if (!pack) return setProblems([`"${file.name}" was not loaded.`, ...problems]);
    if (run && !window.confirm(`Load "${pack.name}"?${losing}`)) return;
    onLeave(() => use(JSON.stringify(pack)));
  }

  /** Changes the content pack, which ends the run, and starts the game again with it. */
  function use(pack: string | undefined) {
    try {
      // The pack first: if it does not fit, the run stays.
      if (pack === undefined) localStorage.removeItem(PACK_KEY);
      else localStorage.setItem(PACK_KEY, pack);
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    } catch (cause) {
      setProblems([`The pack could not be kept in the browser: ${(cause as Error).message}`]);
    }
  }

  function download(text: string, name: string) {
    const address = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: address, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  async function readProgress(file: File) {
    const imported = parseProgress(await file.text());
    if (!imported) return setProblems(["This file is not saved progress, or it is damaged."]);
    if (!window.confirm(`Replace your achievements with those in "${file.name}"?`)) return;
    setProblems([]);
    onProgress(imported);
  }

  async function readSave(file: File) {
    const result = importSave(await file.text(), PACK?.name, SETS.map((s) => s.code));
    if ("problem" in result) return setProblems([result.problem]);
    if (run && !window.confirm(`Replace your current run with the one in "${file.name}"?`)) return;
    setProblems([]);
    onImport(result.run);
  }

  const character = run && characters.find((c) => c.id === run.character);
  const achievements = (
    <button type="button" onClick={onAchievements}>
      Achievements ({unlocked(progress)}/{UNLOCKS.length})
    </button>
  );
  /** Moving saves and content in and out, which a phone keeps in its menu. */
  const files = (chosen: () => void) => (
    <>
      <div className="menu-actions">
        <button type="button" onClick={() => download(JSON.stringify(progress), "mtg-roguelike-progress.json")}>
          Export progress
        </button>
        <FileButton label="Import progress" onFile={(file) => (chosen(), void readProgress(file))} />
      </div>
      <div className="menu-actions">
        {run && (
          <button type="button" onClick={() => download(serialize(run), `mtg-roguelike-match-${run.match}.json`)}>
            Export save
          </button>
        )}
        <FileButton label="Import save" onFile={(file) => (chosen(), void readSave(file))} />
        <FileButton label="Load content pack" onFile={(file) => (chosen(), void load(file))} />
        {PACK && (
          <button type="button" onClick={() => window.confirm(`Remove the content pack?${losing}`) && onLeave(() => use(undefined))}>
            Remove content pack
          </button>
        )}
      </div>
      {DEV && (
        <div className="menu-actions">
          <FileButton
            label="Load report (dev)"
            onFile={(file) =>
              void file.text().then((text) => {
                chosen();
                if (!window.confirm("Replace your run, match and replays with those in this report?")) return;
                try {
                  loadReport(text);
                } catch (cause) {
                  setProblems([`The report could not be loaded: ${(cause as Error).message}`]);
                }
              })
            }
          />
        </div>
      )}
    </>
  );
  return (
    <main className={`run start ${phone ? "phone-start" : ""}`}>
      {phone && (
        <header className="run-top">
          <b>MTG Roguelike</b>
          <PhoneMenu>{files}</PhoneMenu>
        </header>
      )}
      {run ? (
        <>
          {!phone && <h1>MTG Roguelike</h1>}
          <p>
            {character && `${character.name} · `}
            {run.status === "playing" ? `Match ${run.match} of ${matchesOf(run)} · Lives: ${run.lives} · Coins: ${run.coins}` : run.status === "won" ? "Run won" : "Game over"}
          </p>
          <div className="menu-actions">
            <button type="button" className="done" disabled={!ready} onClick={onContinue}>
              Continue
            </button>
            <button type="button" onClick={() => window.confirm("Abandon this run and start a new one? It cannot be brought back.") && onAbandon()}>
              New run
            </button>
          </div>
        </>
      ) : (
        <>
          <h1>Choose your character</h1>
          <div className="characters">
            {characters.map((character) => (
              <button key={character.id} type="button" onClick={() => onBegin(character)}>
                <b>{character.name}</b>
                <span>{character.sets.map(setName).join(", ")}</span>
              </button>
            ))}
          </div>
          {broken && <p className="error">The saved run could not be read. Choosing a character replaces it.</p>}
        </>
      )}
      <div className="menu-actions">{achievements}</div>
      {!phone && files(() => {})}
      {PACK && <p>Content pack: {PACK.name}</p>}
      {replays}
      {error && <p className="error">{error}</p>}
      {problems.length > 0 && (
        <div className="error" role="alert">
          {problems.slice(0, SHOWN + 1).map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
          {problems.length > SHOWN + 1 && <p>…and {problems.length - SHOWN - 1} more.</p>}
        </div>
      )}
      <footer className="notice-line">
        <p>
          MTG Roguelike is unofficial Fan Content permitted under the{" "}
          <a href="https://company.wizards.com/en/legal/fancontentpolicy" target="_blank" rel="noreferrer">Fan Content Policy</a>. Not approved/endorsed by Wizards. Portions of the
          materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
        </p>
        <p>
          Free software under AGPL-3.0:{" "}
          <a href="https://github.com/balomus/mtg-rogue-like" target="_blank" rel="noreferrer">source code and credits</a>
        </p>
      </footer>
    </main>
  );
}

/** A button that asks for a JSON file. */
function FileButton({ label, onFile }: { label: string; onFile(file: File): void }) {
  return (
    <label className="file">
      {label}
      <input
        type="file"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // So that the same file can be picked again.
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
