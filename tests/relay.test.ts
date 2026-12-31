import { afterEach, describe, expect, it, vi } from "vitest";
import relay, { PER_DAY, type Env } from "../relay/worker";

const ORIGIN = "https://balomus.github.io";

function setup(allow = true) {
  const kept = new Map<string, string>();
  const env: Env = {
    GITHUB_TOKEN: "secret",
    REPO: "someone/game",
    ORIGINS: `${ORIGIN} http://localhost:5173`,
    REPORTS: { get: async (key) => kept.get(key) ?? null, put: async (key, value) => void kept.set(key, value) },
    PER_ADDRESS: { limit: async () => ({ success: allow }) },
  };
  const github = vi.fn(async () => Response.json({ html_url: "https://github.com/someone/game/issues/1" }, { status: 201 }));
  vi.stubGlobal("fetch", github);
  const send = (body: unknown, origin = ORIGIN) =>
    relay.fetch(new Request("https://relay.example/report", { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) }), env);
  return { env, kept, github, send };
}

const bug = { kind: "bug", text: "Cards overlap\n@someone ``` look", details: "Match 2", attachments: { log: ["a"] } };

describe("the report relay", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("files an issue and keeps the attachments to itself", async () => {
    const { kept, github, send } = setup();
    const response = await send(bug);
    expect(response.status).toBe(201);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    const issue = JSON.parse((github.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(issue).toMatchObject({ title: "Cards overlap", labels: ["bug"] });
    // The fence is longer than any in the text, so the text cannot break out of it.
    expect(issue.body).toContain("````text\nCards overlap\n@someone ``` look\n````");
    expect(issue.body).not.toContain('"log"');
    expect([...kept.keys()].some((key) => key.startsWith("report/"))).toBe(true);
  });

  it("refuses other sites, floods and things that are not reports", async () => {
    expect((await setup().send(bug, "https://elsewhere.example")).status).toBe(403);
    expect((await setup(false).send(bug)).status).toBe(429);
    const { send, kept, github } = setup();
    expect((await send({ kind: "other", text: "x" })).status).toBe(400);
    expect((await send({ kind: "bug", text: "  " })).status).toBe(400);
    expect((await send({ ...bug, attachments: { big: "x".repeat(3_000_001) } })).status).toBe(413);
    kept.set(`count/${new Date().toISOString().slice(0, 10)}`, String(PER_DAY));
    expect((await send(bug)).status).toBe(429);
    expect(github).not.toHaveBeenCalled();
  });
});
