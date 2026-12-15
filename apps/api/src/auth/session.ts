import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Identity, Login } from "./telegram";
import type { Profiles } from "./profiles";

type Session = (Identity | { localName: string }) & { expires: number; key: string };
type Exchange = Awaited<ReturnType<Login["start"]>> & { expires: number };
const makeToken = () => randomBytes(32).toString("base64url");
const prefix = "/labs/api/v1";

export function sessionRoutes(app: FastifyInstance, login: Login | undefined, secure: boolean, onLogOut: (key: string) => void,
  profiles?: Profiles) {
  const sessions = new Map<string, Session>();
  const exchanges = new Map<string, Exchange>();
  const options = { httpOnly: true, secure, sameSite: "lax" as const, path: "/labs" };

  function current(request: FastifyRequest) {
    const key = request.cookies.labs_session ?? "";
    const session = sessions.get(key);
    if (session && session.expires > Date.now()) return session;
    if (sessions.delete(key)) onLogOut(key);
  }

  function get(request: FastifyRequest) {
    const session = current(request);
    if (session && "telegramId" in session) return session;
  }
  function profile(request: FastifyRequest) {
    const session = current(request);
    if (!session) return;
    return "localName" in session ? { owner: `local:${session.localName}`, name: session.localName } :
      { owner: `telegram:${session.owner}`, name: "Telegram" };
  }
  function issue(request: FastifyRequest, reply: FastifyReply, identity: Identity | { localName: string }) {
    for (const [token, session] of sessions) if (session.expires <= Date.now()) {
      sessions.delete(token);
      onLogOut(token);
    }
    const previous = current(request);
    if (previous) { sessions.delete(previous.key); onLogOut(previous.key); }
    if (sessions.size >= 256) throw Object.assign(Error(), { statusCode: 429 });
    const token = makeToken();
    sessions.set(token, { ...identity, key: token, expires: Date.now() + 3_600_000 });
    reply.setCookie("labs_session", token, { ...options, maxAge: 3600 });
  }
  if (profiles) {
    for (const action of ["register", "login"]) {
      app.post<{ Body: { name: string; password: string } }>(`${prefix}/auth/${action}`, {
        bodyLimit: 2048, config: { rateLimit: { max: 8, timeWindow: "1 minute" } }
      }, async (request, reply) => {
        if (current(request)) return reply.code(409).send();
        const { name, password } = request.body ?? {};
        const localName = typeof name === "string" ? name.trim().normalize("NFKC").toLowerCase() : "";
        if (!/^[\p{L}\p{N}_-]{3,40}$/u.test(localName) || typeof password !== "string" ||
            password.trim().length < 12 || password.length > 128) return reply.code(400).send();
        if (!await profiles.authenticate(localName, password, action === "register")) return reply.code(401).send();
        issue(request, reply, { localName });
        return { signedIn: true };
      });
    }
  }
  app.get(`${prefix}/session`, async (request) => ({ signedIn: !!get(request), loginEnabled: !!login }));
  app.get(`${prefix}/auth/telegram`, async (_, reply) => {
    if (!login) return reply.code(503).send({ error: "Login unavailable" });
    for (const [key, exchange] of exchanges) if (exchange.expires <= Date.now()) exchanges.delete(key);
    if (exchanges.size >= 256) return reply.code(429).send({ error: "Too many pending logins" });
    const exchange = await login.start();
    const key = makeToken();
    exchanges.set(key, { ...exchange, expires: Date.now() + 300_000 });
    return reply.setCookie("labs_login", key, { ...options, maxAge: 300 }).redirect(exchange.url);
  });
  app.get(`${prefix}/auth/telegram/callback`, async (request, reply) => {
    if (!login) return reply.code(503).send({ error: "Login unavailable" });
    const key = request.cookies.labs_login ?? "";
    const exchange = exchanges.get(key);
    exchanges.delete(key);
    reply.clearCookie("labs_login", options);
    const callback = new URL(login.callback);
    callback.search = new URL(request.url, callback.origin).search;
    if (!exchange || exchange.expires <= Date.now() || callback.searchParams.get("state") !== exchange.state) {
      return reply.code(401).send({ error: "Invalid login state" });
    }
    let identity: Identity;
    try { identity = await login.finish(callback, exchange); }
    catch { return reply.code(401).send({ error: "Invalid login" }); }
    issue(request, reply, identity);
    return reply.redirect("/labs/");
  });
  app.post(`${prefix}/auth/logout`, async (request, reply) => {
    const session = current(request);
    if (session) { sessions.delete(session.key); onLogOut(session.key); }
    return reply.clearCookie("labs_session", options).send({ signedIn: false });
  });
  return Object.assign(get, { profile });
}
