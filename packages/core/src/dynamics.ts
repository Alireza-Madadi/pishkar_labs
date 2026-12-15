import type { Scene, SceneEntity, Vec3 } from "../../contracts/src/scene";
import { switchSatisfied, type Position } from "./world";

export const interval = 0.05;
export const parameters = ["vx", "vy", "vz", "gravity", "bounce", "radius"] as const;

// Constant acceleration, point masses; OpenStax University Physics I, 3.4 and 3.5.
function move(item: SceneEntity): SceneEntity {
  const { state, position: [x, y, z] } = item;
  const vx = Number(state.vx ?? 0), vy = Number(state.vy ?? 0), vz = Number(state.vz ?? 0);
  const g = Number(state.gravity ?? 0);
  if (!vx && !vy && !vz && !g) return item;
  const position: Vec3 = [x + vx * interval, y + vy * interval - g * interval ** 2 / 2, z + vz * interval];
  let vertical = vy - g * interval;
  if (state.bounce !== undefined && position[1] <= 0 && vertical <= 0) {
    position[1] = 0;
    vertical = -vertical * Number(state.bounce);
    if (vertical <= g * interval) vertical = 0;
  }
  if (Math.abs(vertical) > 2000 || position.some((v) => Math.abs(v) > 10000)) {
    throw new RangeError(item.label);
  }
  return { ...item, position, state: { ...state, vy: vertical } };
}

export function advance(scene: Scene, listener: Position) {
  const moved = scene.entities.map((item) => switchSatisfied(scene, item) ? move(item) : item);
  const changes: SceneEntity[] = [];
  const entities = moved.map((item) => {
    if (!item.state.radius) return item;
    const target = moved.find((other) => other.id === item.state.sensor);
    const [x, y, z] = target?.position ?? [listener.x, listener.y, listener.z];
    const [a, b, c] = item.position;
    const on = Math.hypot(x - a, y - b, z - c) <= Number(item.state.radius);
    if (on === !!item.state.on) return item;
    const next = { ...item, state: { ...item.state, on } };
    changes.push(next);
    return next;
  });
  return { scene: { ...scene, entities }, changes };
}
