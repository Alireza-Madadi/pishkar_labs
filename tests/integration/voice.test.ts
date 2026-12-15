import { expect, it } from "vitest";
import { makeServer } from "../../apps/api/src/server";
import { playModel } from "../../apps/api/src/integrations/play-model";

const origin = "http://127.0.0.1:4173";
const model = "heygen/heygen-voice-1-turbo";
const post = { method: "POST" as const, url: "/labs/api/v1/play/voice",
  headers: { origin, host: new URL(origin).host }, payload: { text: "Hello" } };
const catalog = (prompt = "0.000004") => Response.json({ data: { id: model,
  endpoints: [{ tag: "heygen", pricing: { prompt, completion: "0", discount: 0 } }] } });

it("restricts voice to local requests and sends only the pinned speech request with the shared server key", async () => {
  const calls: Request[] = [];
  const play = playModel(":memory:", "fake", async (url, init) => {
    calls.push(new Request(url, init));
    if (!init?.body) return catalog();
    return new Response(new Uint8Array([0, 1, 2, 255]), { headers: { "content-type": "audio/pcm" } });
  });
  const app = await makeServer({ origin, play });
  try {
    expect((await app.inject({ ...post, remoteAddress: "10.0.0.2" })).statusCode).toBe(403);
    for (const payload of [{ text: " " }, { text: "x".repeat(4001) }, { text: "x", model: "other" }])
      expect((await app.inject({ ...post, payload })).statusCode).toBe(400);
    expect(calls).toHaveLength(0);
    const response = await app.inject(post);
    expect(response.rawPayload).toEqual(Buffer.from([0, 1, 2, 255]));
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(calls[0].url).toBe(`https://openrouter.ai/api/v1/models/${model}/endpoints`);
    expect(calls[0].headers.has("authorization")).toBe(false);
    expect(calls[1].url).toBe("https://openrouter.ai/api/v1/audio/speech");
    expect(calls[1].headers.get("authorization")).toBe("Bearer fake");
    expect(calls[1].redirect).toBe("error");
    expect(await calls[1].json()).toEqual({ model, input: "Hello", voice: "nadine", response_format: "pcm",
      provider: { only: ["heygen"], allow_fallbacks: false } });
    expect(play.status().remaining).toBe(0.14998);
  } finally { await app.close(); }
});

it("fails closed on pricing drift, keeps failed dispatches reserved and shares the narration limit", async () => {
  let dispatches = 0;
  let price = "0.000005";
  const play = playModel(":memory:", "fake", async (_, init) => {
    if (!init?.body) return catalog(price);
    dispatches++;
    return Response.json({ error: "invalid audio" });
  });
  try {
    await expect(play.voice("Hello")).rejects.toThrow();
    expect(dispatches).toBe(0);
    expect(play.status().remaining).toBe(0.15);
    price = "0.000004";
    const attempts = await Promise.allSettled(Array.from({ length: 10 }, () => play.voice("x".repeat(4000))));
    expect(attempts.every(result => result.status === "rejected")).toBe(true);
    expect(dispatches).toBe(9);
    expect(play.status().remaining).toBe(0.006);
    await expect(play.generate({ subject: "شهر", role: "" })).rejects.toMatchObject({ statusCode: 429 });
  } finally { play.close(); }
});
