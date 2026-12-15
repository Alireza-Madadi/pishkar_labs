import { validateScene } from "./validators.generated.mjs";
import { isTrack } from "../../simulations/src/race";
import { loadVessels } from "../../simulations/src/matter";

export type Vec3 = [number, number, number];
export type Emitter = {
  effect: "beacon" | "footsteps" | "hooves" | "boil" | "spark" | "wind";
  offset: Vec3;
  gain: number;
  refDistance: number;
  maxDistance: number;
  occlusion: boolean;
};
export type SceneEntity = {
  id: string;
  kind: string;
  label: string;
  description?: string;
  position: Vec3;
  yawRad: number;
  shape: "box" | "sphere" | "cylinder" | "none";
  size?: Vec3;
  audio?: Emitter;
  state: Record<string, string | boolean | number>;
};
export type Scene = {
  schemaVersion: 1;
  id: string;
  title: string;
  mode: "science" | "story";
  packId: string;
  packVersion: string;
  seed: number;
  spawn: { position: Vec3; yawRad: number };
  entities: SceneEntity[];
};
export const worldLimit = 10000;
export const authoredKinds = ["scenery", "barrier", "beacon", "note", "switch", "goal", "portal", "workshop", "stable"] as const;

const kinds: Record<string, ReadonlySet<string>> = {
  room: new Set(["bell"]),
  stem: new Set(["ball", "circuit", "sample", "terrain", "plant"]),
  story: new Set(["horse", "marker", "scenery"]),
  custom: new Set(authoredKinds)
};

function validEntityState(scene: Scene, entity: SceneEntity) {
  const keys = Object.keys(entity.state);
  if (!keys.length) return true;
  if (scene.packId === "story" && /^race(?:-|$)/.test(scene.id) && entity.kind === "marker" && entity.id === "course") {
    return keys.length === 6 && isTrack(entity.state);
  }
  if (scene.packId === "custom") {
    if (entity.kind === "workshop") return !!loadVessels(entity.state);
    if (entity.kind === "stable") return keys.length === 6 && isTrack(entity.state);
    return keys.every((key) => {
      const value = entity.state[key];
      if (["vx", "vy", "vz", "gravity", "bounce"].includes(key)) {
        return typeof value === "number" && Number.isFinite(value) &&
          (key === "bounce" ? value >= 0 && value <= 1 : Math.abs(value) <= (key === "gravity" ? 100 : 2000));
      }
      if (key === "radius") return entity.kind === "switch" && typeof value === "number" && value > 0 && value <= 10000;
      if (key === "sensor") return entity.kind === "switch" && !!entity.state.radius &&
        scene.entities.some((candidate) => candidate.id === value && candidate.id !== entity.id);
      if (key === "switch") return entity.kind !== "switch" &&
        scene.entities.some((candidate) => candidate.id === entity.state.switch && candidate.kind === "switch");
      if (key === "on") return entity.kind === "switch" && typeof entity.state.on === "boolean";
      if (key === "visited") return entity.kind === "goal" && typeof entity.state.visited === "boolean";
      return key === "destination" && entity.kind === "portal" && typeof entity.state.destination === "string" &&
        /^[a-z][a-z0-9_-]{0,63}$/.test(entity.state.destination) && entity.state.destination !== scene.id;
    });
  }
  const tick = entity.state["race-tick"];
  const rank = entity.state["race-rank"];
  return scene.packId === "story" && /^race(?:-|$)/.test(scene.id) && entity.id === "rider" && entity.kind === "horse" &&
    keys.length === 2 && typeof tick === "number" && Number.isInteger(tick) && tick >= 0 && tick <= 8 &&
    typeof rank === "number" && [0, 1, 2].includes(rank);
}

export function readScene(value: unknown): Scene {
  if (!validateScene(value)) throw new Error("ساختار صحنه نامعتبر است.");
  const allowed = Object.hasOwn(kinds, value.packId) ? kinds[value.packId] : undefined;
  if (!allowed || value.packVersion !== "1.0.0" ||
      (value.packId !== "custom" && (value.packId === "story") !== (value.mode === "story"))) {
    throw new Error("نسخه یا بستهٔ صحنه پشتیبانی نمی‌شود.");
  }
  if ((value.packId !== "custom" && value.spawn.position.some((coordinate) => Math.abs(coordinate) > 9)) ||
      new Set(value.entities.map((item) => item.id)).size !== value.entities.length ||
      value.entities.some((item) => !allowed.has(item.kind) || !validEntityState(value, item) ||
        (item.kind === "barrier" && (item.shape !== "box" || item.yawRad !== 0)) ||
        (item.audio && item.audio.maxDistance < item.audio.refDistance))) {
    throw new Error("ارجاع‌ها یا موقعیت صحنه نامعتبرند.");
  }
  return value;
}

export function readJson(raw: string): unknown {
  if (new TextEncoder().encode(raw).byteLength > 1_048_576) throw new Error("حجم فایل بیش از یک مگابایت است.");
  const value: unknown = JSON.parse(raw);
  const queue = [{ value, depth: 0 }];
  for (const entry of queue) {
    if (entry.depth > 20) throw new Error("ساختار فایل بیش از حد تو در تو است.");
    if (entry.value && typeof entry.value === "object") {
      for (const child of Object.values(entry.value)) queue.push({ value: child, depth: entry.depth + 1 });
    }
  }
  return value;
}

