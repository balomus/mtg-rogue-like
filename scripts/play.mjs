// Plays a whole test match by pressing what a player would, to check the match screen.
//   node scripts/play.mjs <test> <folder> [--phone | --sideways] [--block] [--url <site>]
// <test> is a name in content/test-decks.json. A screenshot of each new kind of screen goes in <folder>.
// --block keeps creatures home, to reach blocking. The dev server must be up unless --url is given.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { open, sleep } from "./browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { phone: { type: "boolean" }, sideways: { type: "boolean" }, block: { type: "boolean" }, url: { type: "string", default: "http://localhost:5173/" } },
});
const [test, folder] = positionals;
if (!test || !folder) {
  console.error("Usage: node scripts/play.mjs <test> <folder> [--phone | --sideways] [--block] [--url <site>]");
  process.exit(2);
}
mkdirSync(folder, { recursive: true });
const phone = values.phone || values.sideways;
const MINUTES = 10;

/** Runs in the page: marks what to press next, and names the kind of press. */
function next(block) {
  document.querySelector("[data-next]")?.removeAttribute("data-next");
  const pick = (kind, element) => (element.setAttribute("data-next", ""), kind);
  const all = (selector) => [...document.querySelectorAll(selector)].filter((e) => !e.disabled);
  const button = (selector, words) => all(selector).find((e) => words.test(e.textContent.trim()));
  const heading = document.querySelector("aside h2")?.textContent ?? "";
  if (document.querySelector(".result")) return "over";
  const peek = document.querySelector(".peek");
  if (peek) {
    const act = peek.querySelector("button.done");
    return pick(act ? "large-view" : "large-view-back", act ?? peek.querySelector(".peek-actions button:last-child"));
  }
  // The life totals also read "You", so answers are only looked for in the prompt and dialogs.
  let found = button("aside button, .dialog button", /^(OK|You$|Keep$)/);
  if (found) return pick("start", found);
  const tried = (window.tried ??= new Set());
  const turn = document.querySelector(".phases b")?.textContent;
  found = all(".hand.mine .card.clickable").find((card) => !tried.has(turn + card.dataset.card));
  if (found) {
    tried.add(turn + found.dataset.card);
    return pick("hand", found);
  }
  found = all(".dialog button.card.clickable")[0];
  if (found && !document.querySelector(".dialog .card.selected")) return pick("dialog", found);
  if (block && heading === "Choose blockers") {
    const chosen = document.querySelector(".side.mine .card.selected");
    // One that already blocks would be taken off again by a second press.
    found = chosen ? document.querySelector(".side.theirs .card.clickable") : [...document.querySelectorAll(".side.mine .card.clickable")].find((card) => !card.querySelector(".badge"));
    if (found) return pick(chosen ? "block-attacker" : "block-mine", found);
  }
  if (!block && button("aside button", /^No attack/)) {
    found = button("aside button", /^Attack with all/);
    if (found) return pick("attack-all", found);
  }
  found = button(".dialog button", /^Choose pile/);
  if (found) return pick("pile", found);
  found = button("aside button", /^Assign/);
  if (found) return pick("assign", found);
  found = button("aside button", /^(Attack with \d|Auto-pay|Confirm)/);
  if (found) return pick("confirm", found);
  if (heading.includes("target") && !document.querySelector(".card.selected, .life.selected")) {
    found = document.querySelector(".side .card.clickable");
    if (found) return pick("target", found);
  }
  found = button(".actions button", /^(Pass|To |No blocks|No attack|Don't|Done)/);
  if (found) return pick("pass", found);
  // Anything else the prompt offers, or a life total that can be chosen.
  found = all(".prompt button:not(.card)").find((e) => e.textContent.trim()) ?? document.querySelector(".life.clickable");
  return found ? pick("prompt", found) : "wait";
}

const size = values.sideways ? { width: 863, height: 360 } : phone ? {} : { width: 1920, height: 1080 };
const page = await open({ phone, ...size });
const seen = [];
const shot = async (name) => {
  if (seen.includes(name)) return;
  seen.push(name);
  await page.shot(join(folder, `${test}-${name}.png`));
};
let outcome = `still going after ${MINUTES} minutes`;
try {
  const address = new URL(values.url);
  address.searchParams.set("test", test);
  await page.go(address.href);
  await page.until(`[...document.querySelectorAll("aside button")].some((b) => b.textContent.trim() === "OK")`, 120000);
  const end = Date.now() + MINUTES * 60000;
  let waits = 0;
  let same = 0;
  let last = "";
  while (Date.now() < end) {
    const kind = await page.js(`(${next})(${Boolean(values.block)})`);
    if (kind === "over") {
      outcome = await page.js(`document.querySelector(".result h2").textContent`);
      break;
    }
    // Combat is shot for each side and each number of blocks.
    const shape = await page.js(`(() => { const lines = document.querySelectorAll(".combat-lines path").length; const hits = document.querySelectorAll(".card .hit"); return (lines || hits.length) && ["combat", document.querySelector(".side.mine .card .hit") ? "attacking" : "blocking", lines, hits.length].join("-"); })()`);
    if (shape) await shot(shape);
    const at = await page.js(`(document.querySelector("aside h2")?.textContent ?? "") + " | " + (document.querySelector("[data-next]")?.textContent.trim() ?? "")`);
    // Waiting a minute, or pressing one thing over and over with nothing changing, is a stall.
    waits = kind === "wait" ? waits + 1 : 0;
    same = `${kind} ${at}` === last ? same + 1 : 0;
    last = `${kind} ${at}`;
    if (waits > 120 || (kind !== "wait" && same > 40)) {
      outcome = `stalled on "${at}" (${kind})`;
      break;
    }
    if (kind !== "wait") {
      await shot(kind);
      if (phone) await page.tap("[data-next]");
      else await page.js(`document.querySelector("[data-next]").click()`);
    }
    await sleep(500);
  }
} catch (error) {
  outcome = `failed: ${error.message.split("\n")[0]}`;
} finally {
  // A moment for the final blow and the result to show.
  await sleep(2500);
  await shot("end");
  await page.close();
}
console.log(JSON.stringify({ test, outcome, screens: seen, errors: page.errors }));
process.exit(/^You (won|lost)/.test(outcome) && !page.errors.length ? 0 : 1);
