import type { FastifyInstance } from "fastify";
import { checkWorld, mergeEntities, readChapter, readEntities, type Entity } from "../../../packages/contracts/src/play";
import type { Profiles } from "./auth/profiles";
import type { ProfileReader } from "./auth/profile-routes";

type Input = { subject: string; role: string; context?: string; locale?: string };
const locales = ["en"] as const;
export type Play = {
  status(): { models: readonly string[]; model: string; remaining: number; ceiling: number; reserve: number };
  select(model: string): boolean;
  voice(text: string): Promise<Buffer>;
  generate(input: Input): Promise<unknown>;
  close(): void;
};

function valid(input: Input) {
  return input && Object.keys(input).every(key => ["subject", "role", "context", "locale"].includes(key)) &&
    typeof input.subject === "string" && input.subject.trim() && input.subject.length <= 1200 &&
    typeof input.role === "string" && input.role.length <= 300 &&
    (input.context === undefined || (typeof input.context === "string" && input.context.trim() && input.context.length <= 8000)) &&
    (input.locale === undefined || (locales as readonly string[]).includes(input.locale));
}

export function playRoutes(app: FastifyInstance, prefix: string, origin: string, play: Play,
  store: Profiles | undefined, profile: ProfileReader) {
  app.addHook("onClose", async () => play.close());
  app.register(async local => {
    local.addHook("onRequest", async (request, reply) => {
      if (request.ip !== "127.0.0.1" || request.headers.host !== new URL(origin).host ||
          request.headers.forwarded || request.headers["x-forwarded-for"]) return reply.code(403).send();
    });
    const admin = `${prefix}/play/model`;
    local.post<{ Body: { text: string } }>(`${prefix}/play/voice`, {
      bodyLimit: 32768, config: { rateLimit: { max: 6, timeWindow: "1 minute" } }
    }, async (request, reply) => {
      const { text } = request.body ?? {};
      if (typeof text !== "string" || !text.trim() || text.length > 4000 || /\p{Surrogate}/u.test(text) ||
          Object.keys(request.body).length !== 1) return reply.code(400).send();
      const audio = await play.voice(text);
      return reply.type("audio/pcm").send(audio);
    });
    local.get(admin, async () => play.status());
    local.put<{ Body: { model: string } }>(admin, { bodyLimit: 256 }, async (request, reply) => {
      const { model } = request.body ?? {};
      if (typeof model !== "string" || Object.keys(request.body).length !== 1 || !play.select(model))
        return reply.code(400).send();
      return play.status();
    });
    local.post<{ Body: Input & { requestId?: string; current?:unknown } }>(`${prefix}/play`, {
      bodyLimit: 262144, config: { rateLimit: { max: 12, timeWindow: "1 minute" } }
    }, async (request, reply) => {
      const { requestId, current, ...input } = request.body ?? {};
      let existing:Entity[]|undefined;
      if(current!==undefined) {
        if(!input.context) return reply.code(400).send();
        try { existing=readEntities(current,256); }
        catch { return reply.code(400).send(); }
      }
      const user = profile(request);
      if (!valid(input) || ((user || requestId !== undefined) &&
          (typeof requestId !== "string" || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(requestId))))
        return reply.code(400).send();
      async function generate() {
        const value = await play.generate(input);
        try {
          const chapter = readChapter(value);
          const first=chapter.beats?.[0];
          if(!first?.after || first.next===0 || !first.choices.length) throw Error();
          if (!input.context) {
            if(!chapter.entities.length) throw Error();
            checkWorld(chapter);
          } else if(existing) mergeEntities(existing,chapter);
          return chapter;
        } catch { throw Object.assign(Error(), { statusCode: 422 }); }
      }
      if (!user) return generate();
      if (!store || !requestId) return reply.code(503).send();
      return store.turn(user.owner, requestId, JSON.stringify([input.subject, input.role, input.context,existing]), generate);
    });
  });
}
