export type Bridge = {
  account: (telegramId: string) => Promise<{ balance: number | null; agents: { id: string; label: string }[] }>;
  generate?: (input: { telegramId: string; description: string; requestId: string }) => Promise<unknown>;
  connect?: (input: { telegramId: string; agentId: string | null; origin: string; worldId: string; grant: string }) => Promise<void>;
};

export function pishkarBridge(base: string, token: string, ceiling?: number): Bridge {
  const origin = new URL(base);
  if (origin.protocol !== "https:" || !origin.pathname.endsWith("/") || origin.username || origin.password || origin.search || origin.hash) {
    throw new Error("The Pishkar bridge requires a trusted HTTPS base URL ending in /");
  }
  async function call(path: string, body: object): Promise<unknown> {
    const response = await fetch(new URL(path, origin), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!response.ok || !response.body) throw new Error("Pishkar unavailable");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return JSON.parse(text + decoder.decode());
        size += value.byteLength;
        if (size > 1_048_576) throw new Error("Pishkar response too large");
        text += decoder.decode(value, { stream: true });
      }
    } finally { await reader.cancel().catch(() => undefined); }
  }
  return {
    async account(telegramId) {
      const data = await call("account", { telegramId });
      if (!data || typeof data !== "object" || !("balance" in data) || !("agents" in data) ||
          !(data.balance === null || (typeof data.balance === "number" && Number.isFinite(data.balance) && data.balance >= 0)) ||
          !Array.isArray(data.agents) || data.agents.length > 100) throw new Error("Invalid Pishkar account response");
      const agents = data.agents.map((entry: unknown) => {
        if (!entry || typeof entry !== "object" || !("id" in entry) || !("label" in entry) ||
            typeof entry.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(entry.id) ||
            typeof entry.label !== "string" || entry.label.length > 120) throw new Error("Invalid agent");
        return { id: entry.id, label: entry.label };
      });
      return { balance: data.balance, agents };
    },
    async connect(input) {
      const result = await call("connect-agent", input);
      if (!result || typeof result !== "object" || !("connected" in result) || result.connected !== true)
        throw new Error("Pishkar agent connection failed");
    },
    ...(ceiling === undefined ? {} : { generate: (input) => call("generate", { ...input, ceiling }) })
  };
}
