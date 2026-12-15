import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { sessionRoutes } from "../auth/session";
import type { Worlds } from "../worlds/repository";
import { execute } from "../../../../packages/core/src/session";
import type { Bridge } from "../integrations/client";

type Proposal = { requestId: string; expectedRevision: number; commands: [{ type: "rename-story"; title: string }] };
type Grant = {
  id: string; owner: string; session: string; world: string; expires: number; scope: "observe" | "suggest";
  proposals: Map<string, Proposal & { outcome: "pending" | "accepted" | "rejected" }>;
};
const prefix = "/labs/api/v1/agents";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const validId = (id: string) => /^[a-z][a-z0-9_-]{0,63}$/.test(id);
const requestIdPattern = /^[a-zA-Z0-9_-]{8,80}$/;

export function agentGrants() {
  const grants = new Map<string, Grant>();
  const reviewing = new WeakSet<Proposal>();
  const removeSession = (key: string) => {
    for (const [digest, grant] of grants) if (grant.session === key) grants.delete(digest);
  };
  const prune = () => {
    for (const [digest, grant] of grants) if (grant.expires <= Date.now()) grants.delete(digest);
  };
  const bearer = (request: FastifyRequest) => {
    const match = /^Bearer ([a-zA-Z0-9_-]{43})$/.exec(request.headers.authorization ?? "");
    if (!match) return;
    prune();
    return grants.get(hash(match[1]));
  };
  return {
    removeSession,
    routes(app: FastifyInstance, get: ReturnType<typeof sessionRoutes>, worlds: Worlds | undefined,
      bridge: Bridge | undefined, origin: string) {
      app.post<{ Params: { world: string }; Body: { scope?: string; agentId?: string | null } }>(`${prefix}/grants/:world`, async (request, reply) => {
        const session = get(request);
        const { world } = request.params;
        const { scope, agentId } = request.body ?? {};
        if (!session) return reply.code(401).send();
        if (!validId(world) || (scope !== "observe" && scope !== "suggest")) return reply.code(400).send();
        if (!await worlds?.get(session.owner, world)) return reply.code(404).send();
        if (agentId !== undefined) {
          if (!bridge?.connect || !origin.startsWith("https:")) return reply.code(503).send();
          if (agentId !== null && (typeof agentId !== "string" ||
            !(await bridge.account(session.telegramId)).agents.some((agent) => agent.id === agentId))) return reply.code(403).send();
        }
        if (!get(request)) return reply.code(401).send();
        prune();
        if (grants.size >= 128) return reply.code(429).send();
        const token = randomBytes(32).toString("base64url");
        const grant: Grant = { id: randomUUID(), owner: session.owner, session: session.key, world,
          expires: Math.min(Date.now() + 15 * 60_000, session.expires), scope, proposals: new Map() };
        const digest = hash(token);
        grants.set(digest, grant);
        if (agentId !== undefined && bridge?.connect) {
          try { await bridge.connect({ telegramId: session.telegramId, agentId, origin, worldId: world, grant: token }); }
          catch {
            grants.delete(digest);
            return reply.code(503).send();
          }
          if (!grants.has(digest)) return reply.code(409).send();
          return reply.code(201).send({ id: grant.id, expires: grant.expires, connected: true });
        }
        return reply.code(201).send({ id: grant.id, token, expires: grant.expires });
      });
      app.post<{ Params: { world: string } }>(`${prefix}/leave/:world`, async (request, reply) => {
        const session = get(request);
        if (!session) return reply.code(401).send();
        for (const [digest, grant] of grants) if (grant.session === session.key && grant.world === request.params.world) grants.delete(digest);
        return { revoked: true };
      });
      app.get<{ Params: { world: string } }>(`${prefix}/grants/:world`, async (request, reply) => {
        const session = get(request);
        if (!session) return reply.code(401).send();
        prune();
        return [...grants.values()].filter((grant) => grant.session === session.key && grant.world === request.params.world)
          .map(({ id, scope, expires, proposals }) => ({ id, scope, expires, proposals: [...proposals.values()] }));
      });
      app.delete<{ Params: { id: string } }>(`${prefix}/grants/:id`, async (request, reply) => {
        const session = get(request);
        if (!session) return reply.code(401).send();
        for (const [digest, grant] of grants) if (grant.id === request.params.id && grant.session === session.key) grants.delete(digest);
        return reply.code(204).send();
      });
      app.get(`${prefix}/observation`, async (request, reply) => {
        const grant = bearer(request);
        if (!grant) return reply.code(401).send();
        const stored = await worlds?.get(grant.owner, grant.world);
        if (bearer(request) !== grant) return reply.code(401).send();
        if (!stored) return reply.code(404).send();
        const { scene } = stored.snapshot;
        return { cursor: stored.revision, worldId: grant.world, mode: scene.mode, title: scene.title,
          entities: scene.entities.map(({ id, kind, label, position }) => ({ id, kind, label, position })) };
      });
      app.post<{ Body: Proposal }>(`${prefix}/proposals`, { bodyLimit: 4096 }, async (request, reply) => {
        const grant = bearer(request);
        if (!grant) return reply.code(401).send();
        if (grant.scope !== "suggest") return reply.code(403).send();
        const proposal = request.body;
        const command = Array.isArray(proposal?.commands) ? proposal.commands[0] : undefined;
        if (!proposal || Object.keys(proposal).length !== 3 || typeof proposal.requestId !== "string" ||
            !requestIdPattern.test(proposal.requestId) || !Number.isSafeInteger(proposal.expectedRevision) ||
            proposal.expectedRevision < 1 || proposal.commands?.length !== 1 || command?.type !== "rename-story" ||
            Object.keys(command).length !== 2 || typeof command.title !== "string" ||
            !command.title.trim() || command.title.length > 160) return reply.code(400).send();
        const stored = await worlds?.get(grant.owner, grant.world);
        if (bearer(request) !== grant) return reply.code(401).send();
        const previous = grant.proposals.get(proposal.requestId);
        if (previous) {
          if (previous.expectedRevision !== proposal.expectedRevision || previous.commands[0].title !== command.title)
            return reply.code(409).send();
          return { outcome: previous.outcome };
        }
        if (!stored || stored.revision !== proposal.expectedRevision) return reply.code(409).send();
        if (stored.snapshot.scene.mode !== "story") return reply.code(403).send();
        if (grant.proposals.size >= 32) return reply.code(429).send();
        grant.proposals.set(proposal.requestId, { ...proposal, outcome: "pending" });
        return reply.code(202).send({ outcome: "pending" });
      });
      app.post<{ Params: { id: string; requestId: string }; Body: { accept?: boolean } }>(
        `${prefix}/grants/:id/proposals/:requestId`, async (request, reply) => {
          const session = get(request);
          if (!session) return reply.code(401).send();
          prune();
          const grant = [...grants.values()].find((value) => value.id === request.params.id && value.session === session.key);
          const proposal = grant?.proposals.get(request.params.requestId);
          if (!grant || !proposal) return reply.code(404).send();
          if (typeof request.body?.accept !== "boolean") return reply.code(400).send();
          if (proposal.outcome !== "pending") return { outcome: proposal.outcome };
          if (reviewing.has(proposal)) return reply.code(409).send();
          reviewing.add(proposal);
          try {
            if (request.body.accept) {
              const stored = await worlds?.get(grant.owner, grant.world);
              if (!worlds || !stored || stored.revision !== proposal.expectedRevision || stored.snapshot.scene.mode !== "story")
                return reply.code(409).send();
              if (![...grants.values()].includes(grant) || grant.expires <= Date.now()) return reply.code(409).send();
              const prior = { snapshot: stored.snapshot, events: stored.snapshot.events ?? [] };
              const next = execute(prior, { ...proposal.commands[0], id: proposal.requestId,
                expectedRevision: stored.snapshot.revision }, "story-editor");
              if (next === prior) return reply.code(409).send();
              const { snapshot } = next;
              const revision = await worlds.put(grant.owner, grant.world, stored.revision, snapshot);
              if (!revision) return reply.code(409).send();
            }
            proposal.outcome = request.body.accept ? "accepted" : "rejected";
            return { outcome: proposal.outcome };
          } finally {
            reviewing.delete(proposal);
          }
        });
    }
  };
}
