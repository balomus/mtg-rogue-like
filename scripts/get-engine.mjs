// Downloads the built rules engine named in engine/VERSION into vendor/. Run before `npm install`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const vendor = join(root, "vendor");
const tag = readFileSync(join(root, "engine/VERSION"), "utf8").trim();
const stamp = join(vendor, "VERSION");

if (existsSync(stamp) && readFileSync(stamp, "utf8") === tag) {
  console.log(`${tag} is already in vendor/`);
} else {
  const url = `https://github.com/balomus/mtg-rogue-like/releases/download/${tag}/engine.tar.gz`;
  console.log(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  rmSync(vendor, { recursive: true, force: true });
  mkdirSync(vendor);
  writeFileSync(join(vendor, "engine.tar.gz"), Buffer.from(await response.arrayBuffer()));
  // Relative paths: some tar builds read "C:" as a remote host.
  execFileSync("tar", ["-xzf", "engine.tar.gz"], { cwd: vendor });
  rmSync(join(vendor, "engine.tar.gz"));

  // The engine asks npm for a protocol version that is not there; ours is a direct dependency.
  const manifest = join(vendor, "forge-wasm/package.json");
  const pkg = JSON.parse(readFileSync(manifest, "utf8"));
  delete pkg.dependencies;
  writeFileSync(manifest, JSON.stringify(pkg, null, 2));
  writeFileSync(stamp, tag);
  console.log("Done. Now run `npm install`.");
}
