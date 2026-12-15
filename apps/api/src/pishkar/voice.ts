const api = "https://openrouter.ai/api/v1";
const model = "heygen/heygen-voice-1-turbo";
const rate = 4;

export async function synthesize(text: string, key: string, send: typeof fetch, reserve: (amount: number) => void) {
  // SpeechRequest has no max_price. Require the published character tariff before reserving microdollars.
  const catalog = await send(`${api}/models/${model}/endpoints`, {
    redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store"
  });
  if (!catalog.ok) throw Error("Speech pricing unavailable");
  const { data } = await catalog.json() as { data: { id: string; endpoints: {
    tag: string; pricing: Record<string, unknown>
  }[] } };
  const endpoint = data.endpoints[0];
  if (data.id !== model || data.endpoints.length !== 1 || endpoint.tag !== "heygen" ||
      endpoint.pricing.prompt !== String(rate / 1e6) || endpoint.pricing.completion !== "0" ||
      Object.entries(endpoint.pricing).some(([k, v]) => k !== "prompt" && v !== "0" && v !== 0))
    throw Error("Unexpected speech tariff");

  reserve(text.length * rate);
  const response = await send(`${api}/audio/speech`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model, input: text, voice: "nadine", response_format: "pcm",
      provider: { only: ["heygen"], allow_fallbacks: false } })
  });
  if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "audio/pcm" || !response.body)
    throw Error("Speech unavailable");
  const chunks: Buffer[] = [];
  let bytes = 0;
  const reader = response.body.getReader();
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    bytes += chunk.length;
    if (bytes > 32 * 1024 * 1024) {
      await reader.cancel();
      throw Error("Speech too large");
    }
    chunks.push(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.length));
  }
  if (!bytes || bytes % 2) throw Error("Invalid PCM");
  return Buffer.concat(chunks, bytes);
}
