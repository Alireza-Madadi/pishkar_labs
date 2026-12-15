import { worldLimit, type Scene, type SceneEntity } from "../../contracts/src/scene";

export type Position = { x: number; y: number; z: number };
export type Entity = { id: string; label: string; position: Position };
export type Player = { position: Position; yaw: number };

export const wall = { minX: -4, maxX: -2, minZ: -3, maxZ: -2.8 };

export function wallBlocks(start: Position, end: Position): boolean {
  return boxBlocks(start, end, { ...wall, minY: 0, maxY: 3 });
}

function boxBlocks(start: Position, end: Position, bounds: typeof wall & { minY: number; maxY: number }) {
  let low = 0;
  let high = 1;
  for (const [origin, delta, min, max] of [
    [start.x, end.x - start.x, bounds.minX, bounds.maxX],
    [start.y, end.y - start.y, bounds.minY, bounds.maxY],
    [start.z, end.z - start.z, bounds.minZ, bounds.maxZ]
  ]) {
    if (delta === 0) {
      if (origin < min || origin > max) return false;
      continue;
    }
    const a = (min - origin) / delta;
    const b = (max - origin) / delta;
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
    if (low > high) return false;
  }
  return true;
}

export function sceneBlocks(scene: Scene, start: Position, end: Position) {
  if (scene.packId === "room") return wallBlocks(start, end);
  return scene.entities.some((entity) => {
    if (entity.kind !== "barrier" || !entity.size || (entity.state.switch && switchSatisfied(scene, entity))) return false;
    const [x, y, z] = entity.position;
    const [w, h, d] = entity.size;
    return boxBlocks(start, end, { minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2,
      minZ: z - d / 2, maxZ: z + d / 2 });
  });
}

export function switchSatisfied(scene: Scene, entity: SceneEntity) {
  return !entity.state.switch || scene.entities.some((candidate) =>
    candidate.id === entity.state.switch && candidate.kind === "switch" && candidate.state.on === true);
}

export function withinReach(scene: Scene, start: Position, target: SceneEntity) {
  const [x, y, z] = target.position;
  return Math.hypot(start.x - x, start.y - y, start.z - z) <= 2 && !sceneBlocks(scene, start, { x, y, z });
}

export function move(player: Player, forward: number, sideways: number, scene: boolean | Scene = true): Player {
  const { position, yaw } = player;
  const limit = typeof scene === "object" && scene.packId === "custom" ? worldLimit : 9;
  const clamp = (value: number) => Math.max(-limit, Math.min(limit, value));
  const destination = {
    ...position,
    x: clamp(position.x - Math.sin(yaw) * forward + Math.cos(yaw) * sideways),
    z: clamp(position.z - Math.cos(yaw) * forward - Math.sin(yaw) * sideways)
  };
  return {
    ...player,
    position: (typeof scene === "boolean" ? scene && wallBlocks(position, destination) : sceneBlocks(scene, position, destination))
      ? position : destination
  };
}

export function turn(player: Player, amount: number): Player {
  const yaw = player.yaw + amount;
  return { ...player, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
}

export function radar(player: Player, items: readonly Entity[], english = false) {
  return items.map((item) => {
    const dx = item.position.x - player.position.x;
    const dy = item.position.y - player.position.y;
    const dz = item.position.z - player.position.z;
    const distance = Math.hypot(dx, dy, dz);
    const relative = Math.atan2(dx, -dz) + player.yaw;
    const direction = Math.abs(Math.sin(relative)) > Math.abs(Math.cos(relative))
      ? (Math.sin(relative) > 0 ? (english ? "right" : "راست") : (english ? "left" : "چپ"))
      : (Math.cos(relative) > 0 ? (english ? "ahead" : "جلو") : (english ? "behind" : "پشت"));
    const height = Math.abs(dy) > 0.1
      ? (english ? `, ${Math.abs(dy).toFixed(1)} m ${dy > 0 ? "above" : "below"}` : `، ${dy > 0 ? "بالاتر" : "پایین‌تر"} (${Math.abs(dy).toFixed(1)} متر)`)
      : "";
    const text = english ? `${item.label}, ${distance.toFixed(1)} m, ${direction}${height}`
      : `${item.label}، ${distance.toFixed(1)} متر، ${direction}${height}`;
    return { id: item.id, distance, text };
  }).sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
}

