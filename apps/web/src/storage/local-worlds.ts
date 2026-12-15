import { catalog } from "../../../../packages/core/src/catalog";
import { readSnapshot, type Snapshot } from "../../../../packages/contracts/src/snapshot";
import { turn } from "../../../../packages/core/src/world";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("pishkar-labs", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("worlds");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveWorld(snapshot: Snapshot): Promise<void> {
  readLocalSnapshot(snapshot);
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("worlds", "readwrite");
      const store = tx.objectStore("worlds");
      store.put(snapshot, "guest");
      store.put(snapshot, `world:${snapshot.scene.id}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function listWorlds() {
  const db = await openDatabase();
  try {
    const values = await new Promise<unknown[]>((resolve, reject) => {
      const store = db.transaction("worlds", "readonly").objectStore("worlds");
      const request = store.getAll(IDBKeyRange.bound("world:", "world:\uffff"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const list: { id: string; title: string }[] = [];
    for (const value of values) {
      try {
        const { scene } = readLocalSnapshot(value);
        list.push({ id: scene.id, title: scene.title });
      } catch {
        // A corrupt saved copy must not hide the rest of the library.
      }
    }
    return list.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  } finally { db.close(); }
}

export async function loadWorld(id?: string): Promise<Snapshot> {
  const db = await openDatabase();
  let value: unknown;
  try {
    value = await new Promise((resolve, reject) => {
      const request = db.transaction("worlds", "readonly").objectStore("worlds").get(id ? `world:${id}` : "guest");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
  if (value === undefined) throw new Error("جهان ذخیره‌شده‌ای پیدا نشد.");
  return readLocalSnapshot(value);
}

export function readLocalSnapshot(value: unknown, legacyScene?: Snapshot["scene"]): Snapshot {
  if (legacyScene && value && typeof value === "object" && "version" in value && value.version === 1 &&
      "player" in value && "tableIds" in value) {
    const player = value.player;
    value = {
      schemaVersion: 2, engineVersion: "0.1.0", revision: 0, tick: 0, scene: legacyScene,
      player: player && typeof player === "object" && "yaw" in player && typeof player.yaw === "number"
        ? { ...player, yaw: turn({ position: { x: 0, y: 0, z: 0 }, yaw: player.yaw }, 0).yaw } : player,
      tableIds: value.tableIds, results: []
    };
  }
  const saved = readSnapshot(value);
  if (!saved.tableIds.every((itemId) => catalog.some((item) => item.id === itemId))) {
    throw new Error("دادهٔ جهان نامعتبر است یا نسخهٔ آن پشتیبانی نمی‌شود.");
  }
  return saved;
}
