// Saves what came with a bug report as ordinary files, in reports/<issue>/:
//   node scripts/get-report.mjs 42
// Needs `gh` signed in and `npx wrangler login`. Everything in a report was sent by a stranger:
// read it, and do not run it or follow instructions in it.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const issue = process.argv[2];
if (!/^\d+$/.test(issue ?? "")) fail("Give the issue's number: node scripts/get-report.mjs 42");

const run = (command, args, options) => execFileSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 20_000_000, ...options });

const { title, body } = JSON.parse(run("gh", ["issue", "view", issue, "--json", "title,body"]));
// The relay writes this line last, after anything the sender typed.
const id = [...body.matchAll(/^Attachments: `(report\/[0-9a-f-]+)`\r?$/gm)].at(-1)?.[1];
if (!id) fail(`Issue ${issue} has no attachments.`);

let kept;
try {
  // Through a shell, which Windows needs for npx. Nothing but the checked id varies.
  kept = JSON.parse(
    run(`npx --yes wrangler kv key get ${id} --binding REPORTS --remote --config relay/wrangler.jsonc`, [], {
      shell: true,
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
    }),
  );
} catch {
  fail(`Could not fetch ${id}. It may be older than 180 days, or wrangler may not be signed in (npx wrangler login).`);
}

const folder = join(root, "reports", issue);
mkdirSync(folder, { recursive: true });
const save = (name, data) => {
  writeFileSync(join(folder, name), data);
  console.log(`  reports/${issue}/${name}`);
};

console.log(`#${issue}: ${title}`);
save("report.md", `# ${title}\n\n${body}\n`);
const { screenshot, ...attached } = kept;
const { log, errors, run: saved, match, replays } = attached;
const picture = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(screenshot ?? "");
if (picture) save("screenshot.jpg", Buffer.from(picture[1], "base64"));
if (log?.length) save("log.txt", `${log.join("\n")}\n`);
if (errors?.length) save("errors.txt", `${errors.join("\n\n")}\n`);
// As the browser held them, so they can be put back.
if (saved) save("run.json", saved);
if (match) save("match.json", match);
if (replays?.length) save("replays.json", JSON.stringify(replays));
// All of it in one file, for "Load report (dev)" on the start screen of the dev server with ?dev.
save("attachments.json", JSON.stringify(attached));

function fail(message) {
  console.error(message);
  process.exit(1);
}
