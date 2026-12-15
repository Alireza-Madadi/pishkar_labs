import type { Pool } from "pg";
import { readSnapshot, type Snapshot } from "../../../../packages/contracts/src/snapshot";

export type StoredWorld = { revision: number; snapshot: Snapshot };
export type Worlds = {
  get: (owner: string, id: string) => Promise<StoredWorld | undefined>;
  list: (owner: string) => Promise<{ id: string; title: string }[]>;
  put: (owner: string, id: string, expected: number, snapshot: Snapshot) => Promise<number | undefined>;
};

export function pgWorlds(pool: Pool): Worlds {
  return {
    async get(owner, id) {
      const { rows } = await pool.query<{ revision: number; snapshot: unknown }>(
        "SELECT revision, snapshot FROM labs_worlds WHERE owner = $1 AND world_id = $2", [owner, id]);
      return rows[0] && { revision: rows[0].revision, snapshot: readSnapshot(rows[0].snapshot) };
    },
    async list(owner) {
      const { rows } = await pool.query<{ id: string; title: string }>(
        "SELECT world_id AS id, snapshot #>> '{scene,title}' AS title FROM labs_worlds WHERE owner = $1 ORDER BY world_id LIMIT 100",
        [owner]);
      return rows;
    },
    async put(owner, id, expected, snapshot) {
      const result = expected === 0
        ? await pool.query<{ revision: number }>(
          "INSERT INTO labs_worlds VALUES ($1, $2, 1, $3) ON CONFLICT DO NOTHING RETURNING revision", [owner, id, snapshot])
        : await pool.query<{ revision: number }>(
          "UPDATE labs_worlds SET revision = revision + 1, snapshot = $3 WHERE owner = $1 AND world_id = $2 AND revision = $4 RETURNING revision",
          [owner, id, snapshot, expected]);
      return result.rows[0]?.revision;
    }
  };
}
