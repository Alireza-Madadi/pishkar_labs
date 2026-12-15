import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { makeServer } from "../../apps/api/src/server";
import type { Login } from "../../apps/api/src/auth/telegram";
import { pgWorlds, type StoredWorld, type Worlds } from "../../apps/api/src/worlds/repository";
import { roomScene } from "../fixtures/legacy";
import type { Snapshot } from "../../packages/contracts/src/snapshot";
import { storyTemplate } from "../../packages/simulations/src/story";
import { journeySnapshot } from "../../packages/core/src/journey-snapshot";
import { act, start } from "../../packages/core/src/expedition";
import { timbres } from "../../packages/contracts/src/atlas";

const origin = "https://labs.test";
const root = "/labs/api/v1";
it("isolates the private designer and rejects unsafe model output", async () => {
  let calls = 0;
  const previewKey = randomUUID();
  const app = await makeServer({ origin, previewKey, designer: async () => {
    calls++;
    return { atlas: { code: "invalid" }, model: "test" };
  } });
  const headers = { origin, authorization: `Basic ${Buffer.from(`preview:${previewKey}`).toString("base64")}` };
  const options = { method: "POST" as const, url: `${root}/atlas`, headers, payload: { subject: "باد", consent: true } };
  expect((await app.inject({ ...options, headers: { origin } })).statusCode).toBe(401);
  expect((await app.inject({ ...options, headers: { ...headers, origin: "https://other.invalid" } })).statusCode).toBe(403);
  expect((await app.inject({ ...options, payload: { subject: "باد" } })).statusCode).toBe(400);
  expect((await app.inject(options)).statusCode).toBe(422);
  expect(calls).toBe(1);
  await app.close();
});
const callback = new URL(`${root}/auth/telegram/callback`, origin);
const story = storyTemplate("آزمون جهان", false);
const snapshot: Snapshot = { schemaVersion: 2, engineVersion: "0.1.0", revision: 0, tick: 0, scene: story,
  player: { position: { x: 0, y: 0, z: 0 }, yaw: 0 }, tableIds: [], results: [] };
const login: Login = {
  callback,
  async start() { return { state: randomUUID(), url: "https://identity.test", nonce: "test-nonce", verifier: "test-verifier" }; },
  async finish(url, exchange) {
    const code = url.searchParams.get("code");
    if (!["alice", "bob"].includes(code ?? "") || exchange.nonce !== "test-nonce" || exchange.verifier !== "test-verifier") throw new Error("Invalid demo token");
    return { owner: code!, telegramId: code! };
  }
};

function memoryWorlds(): Worlds {
  const rows = new Map<string, StoredWorld>();
  const key = (owner: string, id: string) => JSON.stringify([owner, id]);
  return {
    async get(owner, id) { return rows.get(key(owner, id)); },
    async list(owner) { return [...rows.entries()].filter(([id]) => JSON.parse(id)[0] === owner)
      .map(([, row]) => ({ id: row.snapshot.scene.id, title: row.snapshot.scene.title })); },
    async put(owner, id, expected, value) {
      if ((rows.get(key(owner, id))?.revision ?? 0) !== expected) return;
      rows.set(key(owner, id), { revision: expected + 1, snapshot: value });
      return expected + 1;
    }
  };
}

describe("private API", () => {
  let app: FastifyInstance;
  let pool: Pool | undefined;
  let alice: string;
  let bob: string;
  let balance = 20;
  const receipts = new Map<string, string>();
  const connections: ({ agentId: string | null; grant: string })[] = [];

  async function begin() {
    const original = login.start;
    let state: string;
    login.start = async () => {
      const created = await original();
      state = created.state;
      return created;
    };
    const start = await app.inject(`${root}/auth/telegram`);
    login.start = original;
    expect(start.statusCode).toBe(302);
    expect(start.cookies[0]).toMatchObject({ httpOnly: true, secure: true, path: "/labs" });
    return { cookie: `labs_login=${start.cookies[0].value}`, state: state! };
  }
  async function signIn(user: string) {
    const { cookie, state } = await begin();
    const result = await app.inject({ url: `${callback.pathname}?code=${user}&state=${state}`, headers: { cookie } });
    expect(result.statusCode).toBe(302);
    return `labs_session=${result.cookies.find((item) => item.name === "labs_session")!.value}`;
  }

  beforeAll(async () => {
    if (process.env.LABS_INTEGRATION_DATABASE_URL) {
      pool = new Pool({ connectionString: process.env.LABS_INTEGRATION_DATABASE_URL, connectionTimeoutMillis: 2500 });
      await pool.query(await readFile(new URL("../../apps/api/migrations/001_worlds.sql", import.meta.url), "utf8"));
    }
    app = await makeServer({ origin, login, worlds: pool ? pgWorlds(pool) : memoryWorlds(), bridge: {
      async account() { return { balance, agents: [{ id: "owned", label: "Test agent" }] }; },
      async connect({ agentId, grant }) { connections.push({ agentId, grant }); },
      async generate({ telegramId, description, requestId }) {
        const key = `${telegramId}/${requestId}`;
        if (!receipts.has(key)) {
          receipts.set(key, description);
          balance--;
          throw new Error("simulated failure after settlement");
        }
        return storyTemplate(receipts.get(key)!, false);
      }
    } });
    alice = await signIn("alice");
    bob = await signIn("bob");
  });
  afterAll(async () => { await app?.close(); await pool?.end(); });

  it("consumes state once and rejects invalid identities", async () => {
    const { cookie, state } = await begin();
    const request = (code: string, suppliedState: string) =>
      app.inject({ url: `${callback.pathname}?code=${code}&state=${suppliedState}`, headers: { cookie } });
    expect((await request("alice", "wrong")).statusCode).toBe(401);
    expect((await request("alice", state)).statusCode).toBe(401);
    const fresh = await begin();
    expect((await app.inject({ url: `${callback.pathname}?code=invalid&state=${fresh.state}`, headers: { cookie: fresh.cookie } })).statusCode).toBe(401);
  });

  it("round trips a journey in a private account and rejects broken travel history", async () => {
    const j = act(start({ title: "شهر", mission: "گشت", instrument: "wave", landscape: "city",
      sites: timbres.map((sound, i) => ({ name: `بندر ${i}`, sound, height: 1, quantity: "آب", level: 50,
        high: "زیاد", low: "کم", raise: "باز", lower: "بسته", link: (i + 1) % 6 + 1, direction: "same", reason: "جریان" }))
    }, randomUUID(), "test"), { index: 0, delta: 17 });
    const data = journeySnapshot(j);
    const url = `${root}/worlds/${data.scene.id}`;
    const headers = { origin, cookie: alice, "if-match": '"0"' };
    const invalid = { ...data, journey: { ...j, timeline: [] } };
    expect((await app.inject({ url, method: "PUT", headers, payload: invalid })).statusCode).toBe(400);
    expect((await app.inject({ url, method: "PUT", headers, payload: data })).statusCode).toBe(200);
    expect((await app.inject({ url, headers: { cookie: alice } })).json().snapshot.journey).toEqual(j);
    expect((await app.inject({ url, headers: { cookie: bob } })).statusCode).toBe(404);
  });

  it("keeps worlds owner-scoped and resolves competing writes atomically", async () => {
    const url = `${root}/worlds/story`;
    const put = (expected: number, draft: Snapshot, session = alice, site = origin) => app.inject({
      url, method: "PUT", headers: { cookie: session, origin: site, "if-match": `"${expected}"` }, payload: draft
    });
    expect((await put(0, snapshot, alice, "https://elsewhere.test")).statusCode).toBe(403);
    expect((await put(0, snapshot)).statusCode).toBe(200);
    const attempts = await Promise.all([put(1, snapshot), put(1, snapshot)]);
    expect(attempts.map((response) => response.statusCode).sort()).toEqual([200, 412]);
    expect((await app.inject({ url, headers: { cookie: bob } })).statusCode).toBe(404);
    const owned = await app.inject({ url, headers: { cookie: alice } });
    expect(owned.headers.etag).toBe('"2"');
    expect(owned.headers["cache-control"]).toBe("no-store");
    expect(owned.json()).toMatchObject({ snapshot });
  });

  it("does not charge twice in the fake wallet after a post-settlement timeout and retry", async () => {
    const input = {
      url: `${root}/generate`, method: "POST" as const, headers: { cookie: alice, origin },
      payload: { description: "Test", requestId: "fake-settlement-01" }
    };
    expect((await app.inject(input)).statusCode).toBe(503);
    expect((await app.inject(input)).statusCode).toBe(200);
    expect((await app.inject({ url: `${root}/account`, headers: { cookie: alice } })).json()).toMatchObject({ balance: 19 });
  });

  it("only connects a default assistant or an owned agent, and revokes on world exit", async () => {
    const url = `${root}/agents/grants/story`;
    const connect = (agentId: string | null) => app.inject({ url, method: "POST",
      headers: { origin, cookie: alice }, payload: { scope: "suggest", agentId } });
    expect((await connect("unowned")).statusCode).toBe(403);
    for (const agentId of [null, "owned"]) {
      const response = await connect(agentId);
      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({ connected: true });
      expect(response.json()).not.toHaveProperty("token");
    }
    expect(connections.map((item) => item.agentId)).toEqual([null, "owned"]);
    await app.inject({ url: `${root}/agents/leave/story`, method: "POST", headers: { origin, cookie: alice } });
    expect((await app.inject({ url: `${root}/agents/observation`,
      headers: { authorization: `Bearer ${connections[0].grant}` } })).statusCode).toBe(401);
  });

  it("limits agents to one world and gates and deduplicates all proposals", async () => {
    const grants = `${root}/agents/grants`;
    const create = (scope: string, owner = alice, id = "story") => app.inject({
      url: `${grants}/${id}`, method: "POST", headers: { origin, cookie: owner }, payload: { scope }
    });
    expect((await create("suggest", bob)).statusCode).toBe(404);
    const observer = (await create("observe")).json();
    const agent = (await create("suggest")).json();
    const observe = (token: string) => app.inject({ url: `${root}/agents/observation`, headers: { authorization: `Bearer ${token}` } });
    const observed = (await observe(observer.token)).json();
    expect(Object.keys(observed).sort()).toEqual(["cursor", "entities", "mode", "title", "worldId"]);
    const propose = (token: string, expectedRevision = observed.cursor) => app.inject({
      url: `${root}/agents/proposals`, method: "POST", headers: { authorization: `Bearer ${token}` },
      payload: { requestId: "rename-01", expectedRevision, commands: [{ type: "rename-story", title: "پیشنهاد" }] }
    });
    expect((await propose(observer.token)).statusCode).toBe(403);
    expect((await propose(agent.token, 1)).statusCode).toBe(409);
    expect((await propose(agent.token)).statusCode).toBe(202);
    expect((await propose(agent.token)).json()).toEqual({ outcome: "pending" });
    const review = () => app.inject({ url: `${grants}/${agent.id}/proposals/rename-01`, method: "POST",
      headers: { origin, cookie: alice }, payload: { accept: true } });
    expect((await review()).json()).toEqual({ outcome: "accepted" });
    expect((await review()).json()).toEqual({ outcome: "accepted" });
    expect((await observe(agent.token)).json()).toMatchObject({ cursor: 3, title: "پیشنهاد", worldId: "story" });
    expect((await propose(agent.token)).json()).toEqual({ outcome: "accepted" });
    await app.inject({ url: `${root}/worlds/room`, method: "PUT", headers: { origin, cookie: alice, "if-match": '"0"' },
      payload: { ...snapshot, scene: roomScene } });
    const science = (await create("suggest", alice, "room")).json();
    expect((await propose(science.token, 1)).statusCode).toBe(403);
    expect((await app.inject({ url: `${grants}/${agent.id}`, method: "DELETE", headers: { origin, cookie: alice } })).statusCode).toBe(204);
    expect((await observe(agent.token)).statusCode).toBe(401);
    await app.inject({ url: `${root}/auth/logout`, method: "POST", headers: { origin, cookie: alice } });
    expect((await observe(observer.token)).statusCode).toBe(401);
  });
});

it("private preview guards all routes before serving pages or API responses", async () => {
  const privateApp = await makeServer({ origin, previewKey: "test-only" });
  try {
    for (const url of ["/", "/labs", "/labs/", "/labs/room", "/labs/assets/test.js", `${root}/health`, callback.pathname]) {
      const result = await privateApp.inject(url);
      expect(result.statusCode).toBe(401);
      expect(result.headers["cache-control"]).toBe("no-store");
    }
    expect((await privateApp.inject({ url: `${root}/health`, headers: {
      authorization: `Basic ${Buffer.from("preview:test-only").toString("base64")}`
    } })).json()).toEqual({ status: "ok" });
  } finally { await privateApp.close(); }
});
