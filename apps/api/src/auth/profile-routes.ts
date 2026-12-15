import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Profiles } from "./profiles";

export type ProfileReader = (request: FastifyRequest) => { name: string; owner: string } | undefined;
const limit = 512 * 1024;
function validTitle(title: unknown): title is string {
  return typeof title === "string" && title.trim() === title && title.length > 0 && title.length <= 80 &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(title);
}

export function profileRoutes(app: FastifyInstance, prefix: string, store: Profiles, profile: ProfileReader, telegram: boolean) {
  app.addHook("onClose", async () => store.close());
  app.get(`${prefix}/profile`, async request => {
    const user = profile(request);
    return user ? { name: user.name, ...store.list(user.owner) } : { telegram };
  });
  const path = `${prefix}/profile/world`;
  app.get<{ Querystring: { title: string } }>(path, async (request, reply) => {
    const user = profile(request);
    if (!user) return reply.code(401).send();
    const { title } = request.query;
    if (!validTitle(title)) return reply.code(400).send();
    return store.load(user.owner, title) ?? reply.code(404).send();
  });
  app.put<{ Querystring: { title: string; overwrite?: string }; Body: string }>(path, { bodyLimit: limit },
    async (request, reply) => {
      const user = profile(request);
      if (!user) return reply.code(401).send();
      const { title, overwrite } = request.query;
      if (!validTitle(title) || typeof request.body !== "string" || !request.body.trim() ||
          request.body.includes("\0") || Buffer.byteLength(request.body) > limit) return reply.code(400).send();
      if (!store.save(user.owner, title, request.body, overwrite === "yes")) return reply.code(409).send();
      return { saved: true };
    });
}
