import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { expect, it } from "vitest";
import { makeServer } from "../../apps/api/src/server";
import { profiles } from "../../apps/api/src/auth/profiles";
import { playModel } from "../../apps/api/src/integrations/play-model";
import { readChapter } from "../../packages/contracts/src/play";

const origin = "http://127.0.0.1:4173";
const headers = { origin, host: new URL(origin).host };
const url = "/labs/api/v1/play";
const payload = { subject: "Coastal city", role: "", locale: "en" };
const chapter = { title: "City", role: "Traveler", scene: "The captain said hello.", goal: "Journey", ambience: "sea",
  entities: ["person", "place", "item"].map((kind, x) => ({ name: kind, description: "Description", x, z: 1, kind })),
  event: "The ship arrived", beats: [
    { after: 5, event: "Ship horn", next: 1, choices: [{ label: "Call out", target: "self", result: "An answer came", next: 1 }] },
    { after: 10, event: "Wave", next: 1, choices: [] }
  ] };
const response = (value: unknown) => Response.json({
  choices: [{ message: { content: JSON.stringify(value) } }], usage: { cost: 0.00052 }
});

it("rejects malformed, ambiguous or out-of-range model data", () => {
  for (const change of [{ x: -21 }, { z: 3.1 }, { name: " " }, { kind: "code" }, { extra: true }])
    expect(() => readChapter({ ...chapter, entities: [{ ...chapter.entities[0], ...change }] })).toThrow();
  expect(() => readChapter({ ...chapter, entities: [...chapter.entities, ...chapter.entities] })).toThrow();
  expect(() => readChapter({ ...chapter, script: "" })).toThrow();
});

it("scopes paid play to loopback, validates start vs continuation and switches model", async () => {
  const calls: string[] = [];
  const play = playModel(":memory:", "fake", async (_, init) => {
    calls.push(String(init?.body));
    return response(calls.length === 1 ? chapter : { ...chapter, entities: [] });
  });
  const app = await makeServer({ origin, play });
  const post = { method: "POST" as const, url, headers, payload };
  try {
    expect((await app.inject({ ...post, remoteAddress: "10.0.0.2" })).statusCode).toBe(403);
    for (const change of [{ origin: "https://other.invalid" }, { host: "other.invalid" }, { "x-forwarded-for": "localhost" }])
      expect((await app.inject({ ...post, headers: { ...headers, ...change } })).statusCode).toBe(403);
    for (const change of [{ subject: "" }, { subject: "x".repeat(1201) }, { role: 1 }, { context: "a".repeat(8001) }, { locale: "fa" }, { model: "x" }])
      expect((await app.inject({ ...post, payload: { ...payload, ...change } })).statusCode).toBe(400);
    expect(calls).toHaveLength(0);
    expect((await app.inject(post)).json()).toEqual(chapter);
    expect(JSON.parse(calls[0]).model).toBe("deepseek/deepseek-v4.1-flash-1214");
    expect(JSON.parse(calls[0]).messages[0].content).toContain("English");
    const admin = { method: "PUT" as const, url: `${url}/model`, headers };
    expect((await app.inject({ ...admin, payload: { model: "bad" } })).statusCode).toBe(400);
    const model = "deepseek/deepseek-v4-pro-0813";
    expect((await app.inject({ ...admin, payload: { model } })).json().model).toBe(model);
    expect((await app.inject(post)).statusCode).toBe(422);
    const next = { ...payload, context: "On deck, I greet the captain." };
    expect((await app.inject({ ...post, payload: next })).json().entities).toEqual([]);
    expect(JSON.parse(calls[2]).model).toBe(model);
    expect(JSON.parse(JSON.parse(calls[2]).messages[1].content)).toEqual(next);
    expect(play.status().remaining).toBe(0.14844);
  } finally { await app.close(); }
});

it("reserves before dispatch across simultaneous processes, failures and restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "labs-play-"));
  const file = join(directory, "test.sqlite");
  let calls = 0;
  const offline = async () => { calls++; throw Error("offline"); };
  const a = playModel(file, "fake", offline);
  const b = playModel(file, "fake", offline);
  try {
    await Promise.allSettled(Array.from({ length: 14 }, (_, i) => (i % 2 ? a : b).generate(payload)));
    expect(calls).toBe(10);
    expect(b.status().remaining).toBe(0);
  } finally { a.close(); b.close(); }
  const restarted = playModel(file, "fake", offline);
  try {
    await expect(restarted.generate(payload)).rejects.toMatchObject({ statusCode: 429 });
    expect(calls).toBe(10);
  } finally { restarted.close(); await rm(directory, { recursive: true }); }
});

it("checks new references against existing actors before accepting a continuation",async()=>{
  const result={...chapter,entities:[],beats:[{...chapter.beats[0],move:{actor:"person",x:0,y:0,z:0}},chapter.beats[1]]};
  const app=await makeServer({origin,play:playModel(":memory:","fake",async()=>response(result))});
  const turn=(current:unknown)=>app.inject({method:"POST",url,headers,payload:{...payload,context:"بندر",current}});
  try {
    expect((await turn([{}])).statusCode).toBe(400);
    expect((await turn([])).statusCode).toBe(422);
    expect((await turn(chapter.entities)).statusCode).toBe(200);
  } finally {await app.close();}
});

it("serves travel and local media only, with paid routes absent by default", async () => {
  const dist = await mkdtemp(join(tmpdir(), "labs-travel-"));
  await mkdir(join(dist, "play"));
  await writeFile(join(dist, "index.html"), "travel");
  await writeFile(join(dist, "play", "wave.mp3"), "wave");
  await writeFile(join(dist, "play", "file.js"), "script");
  await writeFile(join(dist, "play", "credits.txt"), "credits");
  await writeFile(join(dist, "play", "other.txt"), "private");
  await writeFile(join(dist, "other.mp3"), "outside");
  await symlink("../other.mp3", join(dist, "play", "link.mp3"));
  const app = await makeServer({ origin, dist });
  try {
    expect((await app.inject({ method: "POST", url, headers, payload })).statusCode).toBe(404);
    expect((await app.inject("/labs/travel")).body).toBe("travel");
    expect((await app.inject("/labs/play/wave.mp3")).body).toBe("wave");
    expect((await app.inject("/labs/play/credits.txt")).body).toBe("credits");
    for (const name of ["file.js", "..%2fother.mp3", ".hidden.mp3", "link.mp3", "other.txt"])
      expect((await app.inject(`/labs/play/${name}`)).statusCode).toBe(404);
  } finally { await app.close(); await rm(dist, { recursive: true }); }
});

const root = "/labs/api/v1";
const credentials = { name: "سفر", password: randomUUID() };
it("keeps the last credit exclusive and still replays a paid result after restart at zero balance", async () => {
  const directory = await mkdtemp(join(tmpdir(), "labs-wallet-"));
  const file = join(directory, "test.sqlite");
  let wallet = profiles(file);
  const id = randomUUID();
  let calls = 0;
  const generate = async () => { calls++; return readChapter(chapter); };
  try {
    for (let i = 0; i < 99; i++) await wallet.turn("one", randomUUID(), "x", generate);
    const last = wallet.turn("one", id, "last", generate);
    await expect(wallet.turn("one", randomUUID(), "extra", generate)).rejects.toMatchObject({ statusCode: 402 });
    await last;
    wallet.close();
    wallet = profiles(file);
    expect(wallet.list("one").balance).toBe(0);
    expect(await wallet.turn("one", id, "last", generate)).toEqual(chapter);
    expect(calls).toBe(100);
    await wallet.turn("two", id, "last", generate);
    expect(wallet.list("two").balance).toBe(99);
  } finally { wallet.close(); await rm(directory, { recursive: true }); }
}, 15000);
const signIn = { method: "POST" as const, url: `${root}/auth/login`, headers, payload: credentials };
const register = { ...signIn, url: `${root}/auth/register` };
const withSession = (session: string) => ({ ...headers, cookie: `labs_session=${session}` });
const getWorld = (session: string, title: string) => ({
  url: `${root}/profile/world?title=${encodeURIComponent(title)}`, headers: withSession(session)
});
const save = (session: string, title: string, snapshot: string) => ({
  ...getWorld(session, title), method: "PUT" as const, payload: snapshot,
  headers: { ...withSession(session), "content-type": "text/plain;charset=UTF-8" }
});

it("keeps local saves private, size limited, persistent and separate from Telegram accounts", async () => {
  const directory = await mkdtemp(join(tmpdir(), "labs-profile-"));
  const profileFile = join(directory, "test.sqlite");
  const login = {
    callback: new URL(`${root}/auth/telegram/callback`, origin),
    async start() { return { state: "ok", url: "https://example.test", nonce: "nonce", verifier: "verifier" }; },
    async finish() { return { owner: credentials.name, telegramId: "123" }; }
  };
  let app = await makeServer({ origin, profileFile, login, play: playModel(":memory:", "fake", async () => response(chapter)) });
  try {
    expect((await app.inject({ ...register, headers: {} })).statusCode).toBe(403);
    expect((await app.inject({ ...register, payload: { ...credentials, password: "short" } })).statusCode).toBe(400);
    const result = await app.inject(register);
    expect(result.cookies[0]).toMatchObject({ httpOnly: true, path: "/labs", sameSite: "Lax" });
    const first = result.cookies[0].value;
    expect((await app.inject(register)).statusCode).toBe(401);
    expect((await app.inject({ url: `${root}/account`, headers: withSession(first) })).statusCode).toBe(401);
    expect((await app.inject(save(first, "آب", "دریا"))).statusCode).toBe(200);
    expect((await app.inject(save(first, "آب", "other"))).statusCode).toBe(409);
    const overwrite = save(first, "آب", "ساحل");
    expect((await app.inject({ ...overwrite, url: overwrite.url + "&overwrite=yes" })).statusCode).toBe(200);
    expect((await app.inject(save(first, "دو", "ب".repeat(262144)))).statusCode).toBe(200);
    expect((await app.inject(save(first, "سه", "ب".repeat(262145)))).statusCode).toBe(413);
    const start = await app.inject(`${root}/auth/telegram`);
    const callback = await app.inject({ url: `${login.callback.pathname}?state=ok`,
      headers: { cookie: `labs_login=${start.cookies[0].value}` } });
    const telegram = callback.cookies.find(c => c.name === "labs_session")!.value;
    expect((await app.inject(getWorld(telegram, "آب"))).statusCode).toBe(404);
    expect((await app.inject(save(telegram, "آب", "private"))).statusCode).toBe(200);
    expect((await app.inject(getWorld(telegram, "آب"))).json().snapshot).toBe("private");
    expect((await app.inject({ url, method: "POST", headers: withSession(telegram),
      payload: { ...payload, requestId: randomUUID() } })).statusCode).toBe(200);
    expect((await app.inject({ url: `${root}/profile`, headers: withSession(telegram) })).json().balance).toBe(99);
    expect((await app.inject({ method: "POST", url: `${root}/auth/logout`, headers: withSession(first) })).statusCode).toBe(200);
    expect((await app.inject(getWorld(first, "آب"))).statusCode).toBe(401);
    await app.close();
    app = await makeServer({ origin, profileFile });
    expect((await app.inject({ ...signIn, payload: { ...credentials, password: randomUUID() } })).statusCode).toBe(401);
    const again = (await app.inject(signIn)).cookies[0].value;
    expect(again).not.toBe(first);
    expect((await app.inject(getWorld(again, "آب"))).json().snapshot).toBe("ساحل");
    const profile = (await app.inject({ url: `${root}/profile`, headers: withSession(again) })).json();
    expect(profile.worlds).toHaveLength(2);
    expect(profile.balance).toBe(100);
  } finally { await app.close(); await rm(directory, { recursive: true }); }
}, 60000);

it("charges one validated turn, coalesces retries by owner and excludes failures and guests", async () => {
  let calls = 0;
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const pending = new Promise<void>(resolve => { started = resolve; });
  const play = playModel(":memory:", "fake", async () => {
    calls++;
    if (calls === 1) return response({});
    if (calls === 2) throw Error("offline");
    if (calls === 3) { started(); await wait; }
    return response(chapter);
  });
  const app = await makeServer({ origin, profileFile: ":memory:", play });
  try {
    const token = (await app.inject(register)).cookies[0].value;
    const balance = async () => (await app.inject({ url: `${root}/profile`, headers: withSession(token) })).json().balance;
    const post = { method: "POST" as const, url, headers: withSession(token), payload: { ...payload, requestId: randomUUID() } };
    expect((await app.inject({ ...post, payload })).statusCode).toBe(400);
    expect((await app.inject(post)).statusCode).toBe(422);
    expect((await app.inject(post)).statusCode).toBe(503);
    const turn = app.inject(post).then(result => result.json());
    await pending;
    expect(await balance()).toBe(100);
    expect((await app.inject(post)).statusCode).toBe(409);
    release();
    expect(await turn).toEqual(chapter);
    expect((await app.inject(post)).json()).toEqual(chapter);
    expect((await app.inject({ ...post, payload: { ...post.payload, role: "other" } })).statusCode).toBe(409);
    expect(calls).toBe(3);
    expect((await app.inject({ ...post, headers })).json()).toEqual(chapter);
    expect(calls).toBe(4);
    expect(await balance()).toBe(99);
  } finally { release(); await app.close(); }
}, 15000);
