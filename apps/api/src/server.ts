import { createHash, timingSafeEqual } from "node:crypto";
import { realpath } from "node:fs/promises";
import { join } from "node:path";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import limits from "@fastify/rate-limit";
import staticFiles from "@fastify/static";
import { sessionRoutes } from "./auth/session";
import { profileRoutes } from "./auth/profile-routes";
import type { Login } from "./auth/telegram";
import { agentGrants } from "./agents/grants";
import type { Bridge } from "./integrations/client";
import type { Worlds } from "./worlds/repository";
import { readSnapshot, type Snapshot } from "../../../packages/contracts/src/snapshot";
import { readStoryProposal } from "../../../packages/contracts/src/proposal";

import { readAtlas } from "../../../packages/contracts/src/atlas";
import type { Designer } from "./integrations/atlas-client";
import { playRoutes, type Play } from "./play";

type Options = { origin: string; dist?: string; login?: Login; worlds?: Worlds; bridge?: Bridge; previewKey?: string; designer?: Designer; play?: Play; profileFile?: string };
const prefix = "/labs/api/v1";
const worldId = /^[a-z][a-z0-9_-]{0,63}$/;
const makeTag = (revision: number) => `"${revision}"`;

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function makeServer({ origin, dist, login, worlds, bridge, previewKey, designer, play, profileFile }: Options) {
  const app = Fastify({ bodyLimit: 1_048_576, requestTimeout: 15_000 });
  await app.register(cookie);
  await app.register(limits, { max: 180, timeWindow: "1 minute" });
  const credentials = previewKey && digest(`Basic ${Buffer.from(`preview:${previewKey}`).toString("base64")}`);
  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer").header("X-Frame-Options", "DENY");
    if (credentials && !timingSafeEqual(credentials, digest(request.headers.authorization ?? ""))) {
      return reply.header("WWW-Authenticate", 'Basic realm="Labs preview"').code(401).send({ error: "Private preview" });
    }
    const bearer = request.url.split("?")[0] === `${prefix}/agents/proposals` &&
      request.method === "POST" && !request.headers.origin && !!request.headers.authorization;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !bearer && request.headers.origin !== origin) {
      return reply.code(403).send({ error: "Origin rejected" });
    }
  });
  app.setErrorHandler((error, _, reply) => {
    const status = error && typeof error === "object" && "statusCode" in error &&
      typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500
      ? error.statusCode : 503;
    reply.code(status).send({ error: status === 503 ? "Service unavailable" : "Request rejected" });
  });
  if (dist) {
    await app.register(staticFiles, { root: dist, serve: false, cacheControl: false, dotfiles: "deny" });
    app.get("/labs", async (_, reply) => reply.redirect("/labs/", 308));
    const page = ["/labs/", "/labs/room", "/labs/travel"];
    for (const route of page) app.get(route, async (_, reply) => reply.header("Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:")
      .sendFile("index.html"));
    app.get<{ Params: { name: string } }>("/labs/play/:name", async (request, reply) => {
      const { name } = request.params;
      const file = join(dist, "play", name);
      if ((name !== "credits.txt" && !/^[a-z0-9_-][a-z0-9_.-]*\.(?:mp3|wav|ogg|opus|m4a|aac|flac|webm|mp4|avif|webp|jpe?g|png|gif)$/i.test(name))
          || await realpath(file).catch(() => undefined) !== file) return reply.code(404).send();
      return reply.sendFile(`play/${name}`);
    });
    app.get<{ Params: { name: string } }>("/labs/assets/:name", async (request, reply) =>
      /^[a-zA-Z0-9_.-]+\.(?:js|css|wasm)$/.test(request.params.name) && !request.params.name.startsWith(".")
        ? reply.sendFile(`assets/${request.params.name}`) : reply.code(404).send());
  }
  app.get(`${prefix}/health`, async () => ({ status: "ok" }));
  const agents = agentGrants();
  const store = profileFile ? (await import("./auth/profiles")).profiles(profileFile) : undefined;
  const session = sessionRoutes(app, login, origin.startsWith("https:"), agents.removeSession, store);
  if (store) profileRoutes(app, prefix, store, session.profile, !!login);
  if (play && new URL(origin).hostname === "127.0.0.1") playRoutes(app, prefix, origin, play, store, session.profile);
  agents.routes(app, session, worlds, bridge, origin);
  app.post<{ Body: { subject?: string; consent?: boolean } }>(`${prefix}/atlas`, {
    bodyLimit: 8192, config: { rateLimit: { max: 6, timeWindow: "1 minute" } }
  }, async (request, reply) => {
    if (!credentials && !session(request)) return reply.code(401).send();
    const { subject, consent } = request.body ?? {};
    if (consent !== true || typeof subject !== "string" || !subject.trim() || subject.length > 1200)
      return reply.code(400).send();
    if (!designer) return reply.code(503).send();
    const result = await designer(subject.trim());
    try { return { atlas: readAtlas(result.atlas), model: result.model, reference: result.reference }; }
    catch { return reply.code(422).send(); }
  });

  app.get(`${prefix}/account`, async (request, reply) => {
    const account = session(request);
    if (!account) return reply.code(401).send();
    if (!bridge) return reply.code(503).send();
    return bridge.account(account.telegramId);
  });
  app.get(`${prefix}/worlds`, async (request, reply) => {
    const account = session(request);
    if (!account) return reply.code(401).send();
    if (!worlds) return reply.code(503).send();
    return worlds.list(account.owner);
  });
  app.get<{ Params: { id: string } }>(`${prefix}/worlds/:id`, async (request, reply) => {
    const account = session(request);
    if (!account) return reply.code(401).send();
    if (!worldId.test(request.params.id)) return reply.code(400).send();
    if (!worlds) return reply.code(503).send();
    const stored = await worlds.get(account.owner, request.params.id);
    if (!stored) return reply.code(404).send();
    return reply.header("ETag", makeTag(stored.revision)).send(stored);
  });
  app.put<{ Params: { id: string } }>(`${prefix}/worlds/:id`, async (request, reply) => {
    const account = session(request);
    if (!account) return reply.code(401).send();
    if (!worlds) return reply.code(503).send();
    const match = /^"([0-9]{1,9})"$/.exec(String(request.headers["if-match"] ?? ""));
    if (!match) return reply.code(428).send({ error: "If-Match required" });
    let snapshot: Snapshot;
    try { snapshot = readSnapshot(request.body); }
    catch { return reply.code(400).send({ error: "Invalid snapshot" }); }
    const id = request.params.id;
    if (!worldId.test(id) || id !== snapshot.scene.id) return reply.code(400).send();
    const revision = await worlds.put(account.owner, id, Number(match[1]), snapshot);
    if (!revision) return reply.code(412).send({ error: "World revision conflict" });
    return reply.header("ETag", makeTag(revision)).send({ revision });
  });
  app.post<{ Body: { description?: string; requestId?: string } }>(`${prefix}/generate`, { bodyLimit: 4096 }, async (request, reply) => {
    const account = session(request);
    if (!account) return reply.code(401).send();
    if (!bridge?.generate) return reply.code(503).send();
    const { description, requestId } = request.body ?? {};
    if (typeof description !== "string" || !description.trim() || description.length > 800 ||
        typeof requestId !== "string" || !/^[a-zA-Z0-9_-]{8,80}$/.test(requestId)) return reply.code(400).send();
    const value = await bridge.generate({ telegramId: account.telegramId, description, requestId });
    try { return readStoryProposal(value); }
    catch { return reply.code(422).send({ error: "Invalid proposal" }); }
  });
  return app;
}
