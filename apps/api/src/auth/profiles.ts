import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { Chapter } from "../../../../packages/contracts/src/play";

const initialBalance = 100;
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export function profiles(file: string) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS credentials (
      name TEXT PRIMARY KEY, salt BLOB NOT NULL, hash BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS saves (
      owner TEXT NOT NULL, title TEXT NOT NULL, snapshot TEXT NOT NULL, updated INTEGER NOT NULL,
      PRIMARY KEY(owner,title)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS turns (
      owner TEXT NOT NULL, id TEXT NOT NULL, digest TEXT NOT NULL, lease TEXT NOT NULL,
      expires INTEGER NOT NULL, result TEXT, PRIMARY KEY(owner,id)
    ) STRICT`);
  let running = 0;
  return {
    close: () => db.close(),
    async authenticate(name: string, password: string, register: boolean) {
      if (running >= 2) throw Object.assign(Error(), { statusCode: 429 });
      running++;
      try {
        const row = db.prepare("SELECT salt,hash FROM credentials WHERE name=?").get(name);
        const salt = !register && row ? Buffer.from(row.salt as Uint8Array) : randomBytes(32);
        const hash = await derive(password, salt);
        if (register) return !!db.prepare("INSERT OR IGNORE INTO credentials VALUES(?,?,?)").run(name, salt, hash).changes;
        return !!row && timingSafeEqual(row.hash as Uint8Array, hash);
      } finally { running--; }
    },
    list(owner: string) {
      const { spent } = db.prepare("SELECT count(result) AS spent FROM turns WHERE owner=?").get(owner)!;
      const worlds = db.prepare("SELECT title,updated FROM saves WHERE owner=? ORDER BY updated DESC").all(owner);
      return { balance: initialBalance - Number(spent), worlds };
    },
    save(owner: string, title: string, snapshot: string, overwrite: boolean) {
      if (overwrite) return db.prepare("UPDATE saves SET snapshot=?,updated=? WHERE owner=? AND title=?")
        .run(snapshot, Date.now(), owner, title).changes;
      return db.prepare(`INSERT OR IGNORE INTO saves SELECT ?,?,?,?
        WHERE (SELECT count(*) FROM saves WHERE owner=?)<32`).run(owner, title, snapshot, Date.now(), owner).changes;
    },
    load(owner: string, title: string) {
      return db.prepare("SELECT snapshot FROM saves WHERE owner=? AND title=?").get(owner, title);
    },
    async turn(owner: string, id: string, input: string, generate: () => Promise<Chapter>) {
      const digest = createHash("sha256").update(input).digest("hex");
      const lease = randomUUID();
      db.prepare("DELETE FROM turns WHERE owner=? AND result IS NULL AND expires<=?").run(owner, Date.now());
      // One atomic reservation per request; only rows with a validated result count against the allowance.
      const reserved = db.prepare(`INSERT OR IGNORE INTO turns SELECT ?,?,?,?,?,NULL
        WHERE (SELECT count(*) FROM turns WHERE owner=?)<?`)
        .run(owner, id, digest, lease, Date.now() + 120000, owner, initialBalance);
      if (!reserved.changes) {
        const row = db.prepare("SELECT digest,result FROM turns WHERE owner=? AND id=?").get(owner, id);
        if (row?.digest === digest && typeof row.result === "string") return JSON.parse(row.result) as Chapter;
        throw Object.assign(Error(), { statusCode: row ? 409 : 402 });
      }
      try {
        const chapter = await generate();
        const settled = db.prepare("UPDATE turns SET result=? WHERE owner=? AND id=? AND lease=? AND result IS NULL")
          .run(JSON.stringify(chapter), owner, id, lease);
        if (!settled.changes) throw Object.assign(Error(), { statusCode: 409 });
        return chapter;
      } catch (error) {
        db.prepare("DELETE FROM turns WHERE owner=? AND id=? AND lease=? AND result IS NULL").run(owner, id, lease);
        throw error;
      }
    }
  };
}
export type Profiles = ReturnType<typeof profiles>;
