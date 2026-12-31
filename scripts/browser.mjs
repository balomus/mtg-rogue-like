// Drives headless Chrome over the DevTools protocol, to check screens. Import it from a script:
//   import { open } from "<repo>/scripts/browser.mjs";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A browser with an empty profile. Several can run at once. `phone` makes it a touch screen, a Pixel 8a held upright unless sized. */
export async function open({ phone = false, width = phone ? 412 : 2560, height = phone ? 839 : 1300 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "mtg-browser-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, `--window-size=${width},${height}`, "about:blank"]);
  const portFile = join(profile, "DevToolsActivePort");
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(100);
    if (!existsSync(portFile)) continue;
    const port = readFileSync(portFile, "utf8").split("\n")[0];
    target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((list) => list.find((t) => t.type === "page"), () => undefined);
  }
  if (!target) throw new Error("Chrome did not start");

  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  let id = 0;
  const waiting = new Map();
  /** Exceptions and console errors from the page. */
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map((a) => a.value ?? a.description).join(" "));
    waiting.get(message.id)?.(message);
  };
  const send = (method, params = {}) => new Promise((resolve) => (waiting.set(++id, resolve), socket.send(JSON.stringify({ id, method, params }))));
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: phone ? 2.625 : 1, mobile: phone });
  if (phone) await send("Emulation.setTouchEmulationEnabled", { enabled: true });

  /** The value of an expression in the page. */
  async function js(expression) {
    const { result } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    return result.result.value;
  }

  async function until(expression, ms = 30000) {
    for (let waited = 0; waited < ms; waited += 200) {
      if (await js(expression).catch(() => false)) return;
      await sleep(200);
    }
    throw new Error(`Timed out waiting for: ${expression}`);
  }

  /** A finger on the middle of the first match of a CSS selector, for this long. */
  async function touch(selector, ms) {
    // A finger lands on whatever is on top, so one that would miss the target is an error.
    const at = await js(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      const r = target.getBoundingClientRect();
      const y = r.top + r.height / 2;
      // Cards in a fan overlap, so the sides are tried too.
      const x = [0.5, 0.15, 0.85].map((part) => r.left + r.width * part).find((x) => target.contains(document.elementFromPoint(x, y)));
      if (x === undefined) throw new Error("Covered or out of sight: " + ${JSON.stringify(selector)});
      return { x, y };
    })()`);
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await sleep(ms);
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(300);
  }

  return {
    tap: (selector) => touch(selector, 50),
    hold: (selector) => touch(selector, 700),
    /** Turns a phone, or resizes the window. */
    resize: (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: phone ? 2.625 : 1, mobile: phone }),
    js,
    until,
    errors,
    go: (url) => send("Page.navigate", { url }),
    /** Presses the first enabled button whose text starts with this, within the first match of a CSS selector. */
    async click(text, within = "body") {
      const find = `[...(document.querySelector(${JSON.stringify(within)})?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}) && !b.disabled)`;
      await until(`!!${find}`);
      await js(`${find}.click()`);
      await sleep(300);
    },
    /** Chooses in a select, found by its aria-label or the text of its label. */
    async select(label, value) {
      await js(`(() => {
        const select = document.querySelector('select[aria-label=${JSON.stringify(label)}]') ?? [...document.querySelectorAll("label")].find((l) => l.textContent.startsWith(${JSON.stringify(label)})).querySelector("select");
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, ${JSON.stringify(String(value))});
        select.dispatchEvent(new Event("change", { bubbles: true }));
      })()`);
      await sleep(300);
    },
    /** Accepts every confirm and answers every prompt, keeping the questions in window.asked. Again after each load. */
    dialogs: (answer = "Test") => js(`window.asked = []; window.confirm = (m) => (asked.push(m), true); window.prompt = () => ${JSON.stringify(answer)}; true`),
    async shot(file) {
      const { result } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(file, Buffer.from(result.data, "base64"));
    },
    async close() {
      const gone = new Promise((resolve) => chrome.once("exit", resolve));
      chrome.kill();
      await gone;
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // Windows may still hold a file; it is in the temp folder.
      }
    },
  };
}

/** Puts screenshots side by side in one picture, so that several can be read at once. */
export async function sheet(out, files, width = 412) {
  const columns = Math.min(files.length, Math.max(1, Math.floor(1700 / (width + 10))));
  const full = columns * (width + 10) + 30;
  const page = await open({ width: full, height: 900 });
  const html = join(mkdtempSync(join(tmpdir(), "mtg-sheet-")), "sheet.html");
  const images = files.map((file) => `<img src="${pathToFileURL(resolve(file)).href}" width="${width}">`).join("");
  writeFileSync(html, `<!doctype html><body style="margin:0;display:flex;flex-wrap:wrap;align-items:flex-start;gap:10px;background:#f0f">${images}`);
  try {
    await page.go(pathToFileURL(html).href);
    await page.until(`document.images.length === ${files.length} && [...document.images].every((i) => i.complete && i.naturalWidth)`);
    await page.resize(full, await page.js("document.body.scrollHeight"));
    await page.shot(out);
  } finally {
    await page.close();
    rmSync(dirname(html), { recursive: true, force: true });
  }
}
