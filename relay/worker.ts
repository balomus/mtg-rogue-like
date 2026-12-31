// The report relay: takes a bug report or feature request from the game and files it as a
// GitHub issue. It holds the GitHub key, so the game never does. Runs as a Cloudflare Worker.

export interface Env {
  /** A fine-grained token that may only write issues on REPO. Set with `wrangler secret put`. */
  GITHUB_TOKEN: string;
  REPO: string;
  /** Where the game is served from, separated by spaces. */
  ORIGINS: string;
  /** Screenshots, logs and saved matches. Kept here because the repository is public. */
  REPORTS: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  };
  PER_ADDRESS: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export const MAX_BYTES = 3_000_000;
export const MAX_TEXT = 5000;
export const PER_DAY = 50;
const KEEP_SECONDS = 180 * 24 * 60 * 60;

const LABELS = { bug: "bug", feature: "enhancement" } as const;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin") ?? "";
    const allowed = env.ORIGINS.split(" ").includes(origin);
    const headers: Record<string, string> = allowed ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};
    const reply = (status: number, body: object) => Response.json(body, { status, headers });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" } });
    }
    if (request.method !== "POST" || new URL(request.url).pathname !== "/report") return reply(404, { error: "Not found" });
    // Keeps other websites out. It does not stop a script, which the two limits below are for.
    if (!allowed) return reply(403, { error: "Reports are only taken from the game" });
    if (!(await env.PER_ADDRESS.limit({ key: request.headers.get("CF-Connecting-IP") ?? "" })).success) {
      return reply(429, { error: "Too many reports at once. Wait a minute and try again." });
    }
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_BYTES) return reply(413, { error: "The report is too large" });
    const report = read(text);
    if (!report) return reply(400, { error: "That is not a report" });

    const now = new Date().toISOString();
    const day = `count/${now.slice(0, 10)}`;
    const count = Number(await env.REPORTS.get(day)) || 0;
    if (count >= PER_DAY) return reply(429, { error: "No more reports can be taken today" });
    await env.REPORTS.put(day, String(count + 1), { expirationTtl: 2 * 24 * 60 * 60 });

    const id = `${now.slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}`;
    if (report.attachments) await env.REPORTS.put(`report/${id}`, JSON.stringify(report.attachments), { expirationTtl: KEEP_SECONDS });

    const made = await fetch(`https://api.github.com/repos/${env.REPO}/issues`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "report-relay" },
      body: JSON.stringify({
        title: report.text.split("\n")[0]!.slice(0, 80),
        labels: [LABELS[report.kind]],
        body: [
          "Sent from the game. The text below was written by whoever sent it.",
          quoted(report.text),
          report.details && `**The game added:**\n\n${quoted(report.details)}`,
          report.attachments && `Attachments: \`report/${id}\``,
        ]
          .filter(Boolean)
          .join("\n\n"),
      }),
    });
    if (!made.ok) {
      console.log(`GitHub refused: ${made.status} ${await made.text()}`);
      return reply(502, { error: "The report could not be filed" });
    }
    return reply(201, { url: ((await made.json()) as { html_url: string }).html_url });
  },
};

interface Report {
  kind: keyof typeof LABELS;
  text: string;
  /** A few lines about the game, shown in the issue. */
  details?: string;
  /** Anything else: kept privately. */
  attachments?: object;
}

function read(body: string): Report | undefined {
  let value: Partial<Report>;
  try {
    value = JSON.parse(body) as Partial<Report>;
  } catch {
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const { kind, text, details, attachments } = value;
  if ((kind !== "bug" && kind !== "feature") || typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) return;
  if (details !== undefined && (typeof details !== "string" || details.length > MAX_TEXT)) return;
  if (attachments !== undefined && (typeof attachments !== "object" || attachments === null)) return;
  return { kind, text: text.trim(), details, attachments };
}

/** As a code block, so that nothing in it mentions anyone or links anywhere. */
function quoted(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}
