import { mkdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { parseEnv } from "node:util";
import { resolve } from "node:path";
import { Pool } from "pg";
import { makeServer } from "./server";
import { pgWorlds } from "./worlds/repository";
import { remoteBridge } from "./integrations/client";
import { atlasClient } from "./integrations/atlas-client";
import { telegramLogin } from "./auth/telegram";

const port = Number(process.env.LABS_PORT ?? "4173");
const origin = new URL(process.env.LABS_ORIGIN ?? `http://127.0.0.1:${port}`).origin;
const pool = process.env.LABS_DATABASE_URL ? new Pool({ connectionString: process.env.LABS_DATABASE_URL,
  statement_timeout: 5000, connectionTimeoutMillis: 3000 }) : undefined;
const clientId = process.env.LABS_TELEGRAM_CLIENT_ID;
const clientSecret = process.env.LABS_TELEGRAM_CLIENT_SECRET;
const accountId = process.env.LABS_TELEGRAM_ALLOWED_ID;
const login = clientId && clientSecret && accountId && origin.startsWith("https:")
  ? telegramLogin(clientId, clientSecret, origin, accountId) : undefined;
const bridgeUrl = process.env.LABS_BRIDGE_URL;
const bridgeToken = process.env.LABS_BRIDGE_TOKEN;
const limit = Number(process.env.LABS_TEST_GENERATION_CEILING ?? "0");
const bridge = bridgeUrl && bridgeToken ? remoteBridge(bridgeUrl, bridgeToken,
  Number.isFinite(limit) && limit > 0 && process.env.LABS_ENABLE_TEST_GENERATION === "yes" ? limit : undefined) : undefined;
const keyFile = process.env.LABS_PREVIEW_KEY_FILE;
const previewKey = keyFile ? (await readFile(keyFile, "utf8")).trim() : undefined;
if (keyFile && !/^[a-zA-Z0-9_-]{32,100}$/.test(previewKey ?? "")) throw new Error("Invalid preview key file");
const host = process.env.LABS_BIND_HOST ?? "127.0.0.1";
if (host !== "127.0.0.1" && (host !== "0.0.0.0" || !previewKey)) {
  throw new Error("Container binding requires the private preview key");
}
const directory = process.env.LABS_STATE_DIR ? resolve(process.env.LABS_STATE_DIR) : resolve(homedir(), ".local/state/labs");
const local = host === "127.0.0.1" && origin === `http://127.0.0.1:${port}`;
const profileFile = local || (login && previewKey) ? resolve(directory, "profiles.sqlite") : undefined;
if (profileFile) await mkdir(directory, { recursive: true, mode: 0o700 });
async function localPlay() {
  if (process.env.LABS_ENABLE_PLAY !== "yes") return;
  if (!local) throw Error("Local preview required");
  const file = process.env.LABS_PLAY_ENV_FILE ? resolve(process.env.LABS_PLAY_ENV_FILE) : resolve(homedir(), ".config/labs/model.env");
  const key = parseEnv(await readFile(file, "utf8")).OPENROUTER_API_KEY?.trim();
  if (!key) throw Error("Missing model configuration");
  const { playModel } = await import("./integrations/play-model");
  return playModel(resolve(directory, "play.sqlite"), key);
}
const app = await makeServer({ origin, dist: resolve(process.env.LABS_DIST_DIR ?? "dist"), play: await localPlay(),
  login, bridge, worlds: pool && pgWorlds(pool), previewKey, profileFile,
  designer: process.env.LABS_ATLAS_SOCKET ? atlasClient(process.env.LABS_ATLAS_SOCKET) : undefined });
if (pool) app.addHook("onClose", () => pool.end());
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => { void app.close(); });
}
await app.listen({ host, port });
console.log(`Labs listening on ${host}:${port}`);
