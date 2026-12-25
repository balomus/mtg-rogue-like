// Throwaway test page. Results are also left on window.engineTest for scripts.
import { createForgeEngine, VERSION, BUILD_COMMIT } from "@manabrew/forge-wasm";
import { createCardIndex } from "./cards.js";
import { createRunner, buildDeck, random, playableSets, summarize } from "./bot.js";
import pools from "./pools.json";

const state = (window.engineTest = {
  version: VERSION,
  commit: BUILD_COMMIT,
  ready: false,
  busy: false,
  results: [],
  waits: [],
  error: null,
});
const $ = (id) => document.getElementById(id);
const log = (text) => ($("log").textContent += text + "\n");
const codes = playableSets(pools, VERSION);
let runner = null;
let played = 0;

state.play = async (games) => {
  if (state.busy) return;
  state.busy = true;
  document.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    // A new engine per match: 0.2.0 loads card scripts once, and 0.3.0 runs out of memory.
    if (!runner) {
      // An engine built without card scripts ships them in cards.txt, for us to choose from.
      const response = await fetch("./cards.txt");
      const cards = response.ok && response.headers.get("content-type")?.startsWith("text/plain") ? createCardIndex(await response.text()) : null;
      runner = await createRunner(createForgeEngine, { reuse: false, cards });
    }
    for (let i = 0; i < games; i++, played++) {
      const rng = random(1000 + played);
      const code = codes[played % codes.length];
      const { result, waits } = await runner.play({ deck: buildDeck(pools, code, rng), opponent: buildDeck(pools, code, rng) });
      result.sinceNavigationMs = Math.round(performance.now());
      state.results.push(result);
      for (const w of waits) state.waits.push(w);
      log(`${result.decks.join(" v ")}: ${result.outcome}, ${result.turns} turns, winner ${result.winner}. ` +
        `First decision after ${result.firstPromptMs} ms, game ${result.totalMs} ms, ` +
        `wait median ${result.wait.median} / p99 ${result.wait.p99} / max ${result.wait.max} ms, errors ${result.errors.length}`);
      if (result.outcome !== "completed") {
        log(result.logTail.join("\n"));
        runner.dispose();
        runner = null;
        break;
      }
    }
    log("All waits so far: " + JSON.stringify(summarize(state.waits)));
  } catch (e) {
    state.error = String(e.message ?? e);
    log("Error: " + state.error);
  }
  state.busy = false;
  document.querySelectorAll("button").forEach((b) => (b.disabled = false));
};

if (crossOriginIsolated) {
  state.ready = true;
  $("status").textContent = `forge-wasm ${VERSION} (manabrew ${BUILD_COMMIT.slice(0, 7)}), ready. ${codes.length} sets.`;
  document.querySelectorAll("button").forEach((b) => {
    b.disabled = false;
    b.onclick = () => state.play(Number(b.dataset.games));
  });
} else {
  $("status").textContent = "Not cross-origin isolated yet. The page should reload once by itself; if not, reload it.";
}
