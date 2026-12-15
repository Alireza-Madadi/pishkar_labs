const origin = new URL(process.argv[2] ?? "https://127.0.0.1");
const token = process.env.LABS_AGENT_GRANT;
if (origin.protocol !== "https:" || !token) throw new Error("Provide an approved HTTPS origin and LABS_AGENT_GRANT.");
const response = await fetch(new URL("/labs/api/v1/agents/observation", origin), {
  headers: { authorization: `Bearer ${token}` },
  redirect: "error",
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Observation failed: HTTP ${response.status}`);
console.log(JSON.stringify(await response.json(), null, 2));
