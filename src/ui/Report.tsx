// "Report a bug" and "Request a feature", on every screen. The report goes to our relay (relay/),
// which files it as a GitHub issue.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { domToJpeg } from "modern-screenshot";
import engine from "../../engine/VERSION?raw";
import { parseReplays, REPLAYS_KEY } from "../run/replays";
import { MATCH_KEY } from "../run/resume";
import { SAVE_KEY } from "../run/save";
import { matchLog } from "./store";

const RELAY = "https://mtg-reports.mtg-rogue-like.workers.dev/report";
/** The relay's limits. */
const MAX_BYTES = 3_000_000;
const MAX_TEXT = 5000;

const errors: string[] = [];
function note(error: unknown) {
  errors.push(String((error as Error | undefined)?.stack ?? error).slice(0, 500));
  if (errors.length > 10) errors.shift();
}
window.addEventListener("error", (event) => note(event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => note(event.reason));

const saved = (key: string) => {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return;
  }
};

/** The page as it looks now, without the report form. Nothing if it cannot be drawn. */
const picture = () =>
  domToJpeg(document.body, {
    width: innerWidth,
    height: innerHeight,
    scale: Math.min(1, 1600 / innerWidth),
    quality: 0.7,
    backgroundColor: "#14181d",
    filter: (node) => !(node instanceof Element && node.classList.contains("report")),
    timeout: 5000,
  }).catch((error) => void note(error));

type Kind = "bug" | "feature";
const ASKED = "report";
/** Opens the form from somewhere else, such as a phone's menu, where the buttons are hidden. */
export const askToReport = (kind: Kind) => window.dispatchEvent(new CustomEvent(ASKED, { detail: kind }));
type Sending = { state: "writing" | "sending" } | { state: "sent"; url: string } | { state: "failed"; why: string };

export function Report() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>("bug");
  const [text, setText] = useState("");
  const [shot, setShot] = useState<string>();
  const [withShot, setWithShot] = useState(true);
  const [sending, setSending] = useState<Sending>({ state: "writing" });

  function open(next: Kind) {
    setKind(next);
    setShot(undefined);
    setSending({ state: "writing" });
    void picture().then((taken) => setShot(taken || undefined));
    dialog.current!.showModal();
  }

  useEffect(() => {
    const asked = (event: Event) => open((event as CustomEvent<Kind>).detail);
    window.addEventListener(ASKED, asked);
    return () => window.removeEventListener(ASKED, asked);
  }, []);

  async function send(event: FormEvent) {
    event.preventDefault();
    setSending({ state: "sending" });
    const main = document.querySelector("main");
    const details = [
      `Screen: ${main?.className === "match" || main?.closest(".match") ? "match" : ((document.querySelector("h1") ?? document.querySelector(".run-tabs [aria-current]") ?? document.querySelector(".run-top b"))?.textContent ?? "unknown")}`,
      `Version: ${import.meta.env.VITE_BUILD ?? "local"}, ${engine.trim()}`,
      `Window: ${innerWidth}x${innerHeight}`,
      `Browser: ${navigator.userAgent}`,
    ].join("\n");
    const attachments: Record<string, unknown> = { log: matchLog(), errors, run: saved(SAVE_KEY), match: saved(MATCH_KEY), replays: parseReplays(saved(REPLAYS_KEY) ?? null), screenshot: withShot ? shot : undefined };
    const body = () => JSON.stringify({ kind, text, details, attachments });
    const large = () => new Blob([body()]).size > MAX_BYTES;
    // The oldest replays go first, then the picture.
    const replays = attachments.replays as unknown[];
    while (replays.length && large()) replays.shift();
    if (large()) delete attachments.screenshot;
    try {
      const response = await fetch(RELAY, { method: "POST", headers: { "Content-Type": "application/json" }, body: body() });
      const answer = (await response.json()) as { url?: string; error?: string };
      if (!answer.url) return setSending({ state: "failed", why: answer.error ?? `Error ${response.status}` });
      setSending({ state: "sent", url: answer.url });
      setText("");
    } catch {
      setSending({ state: "failed", why: "The report could not be sent. Check your connection and try again." });
    }
  }

  return (
    <div className="report">
      <button type="button" onClick={() => open("bug")}>
        Report a bug
      </button>
      <button type="button" onClick={() => open("feature")}>
        Request a feature
      </button>
      {/* Keys typed here must not reach the match's shortcuts. */}
      <dialog ref={dialog} onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}>
        <form onSubmit={(event) => void send(event)}>
          <h2>{kind === "bug" ? "Report a bug" : "Request a feature"}</h2>
          {sending.state === "sent" ? (
            <p>
              Sent, thank you.{" "}
              <a href={sending.url} target="_blank" rel="noreferrer">
                See your report
              </a>
            </p>
          ) : (
            <>
              <textarea autoFocus required rows={6} maxLength={MAX_TEXT} value={text} onChange={(event) => setText(event.target.value)} placeholder={kind === "bug" ? "What happened, and what did you expect?" : "What would you like?"} />
              <label>
                <input type="checkbox" checked={withShot} onChange={(event) => setWithShot(event.target.checked)} /> Include a picture of the screen
              </label>
              {withShot && (shot ? <img src={shot} alt="The picture that will be sent" /> : <p>Taking the picture…</p>)}
              <p>What you write is public on GitHub. The picture, your run, the match log and recent match replays are sent too, and kept private.</p>
              {sending.state === "failed" && <p className="error">{sending.why}</p>}
            </>
          )}
          <div>
            <button type="button" onClick={() => dialog.current!.close()}>
              Close
            </button>
            {sending.state !== "sent" && (
              <button type="submit" className="done" disabled={sending.state === "sending" || !text.trim()}>
                {sending.state === "sending" ? "Sending…" : "Send"}
              </button>
            )}
          </div>
        </form>
      </dialog>
    </div>
  );
}
