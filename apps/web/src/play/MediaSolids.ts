import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Vector3 } from "three";
import type { Target } from "./Media";

const meshes = {
  orb: new IcosahedronGeometry(0.55, 1),
  box: new BoxGeometry(1, 1, 1),
  tower: new CylinderGeometry(0.22, 0.53, 2.2, 6)
};
const light = new Vector3(-0.5, 0.8, 0.6).normalize();

export function project(right: number, ahead: number, height: number) {
  const scale = 640 / (ahead + 3.4);
  return { x: 640 + right * scale, y: 318 + (1.6 - height) * scale, scale };
}

function tint(color: string, value: number) {
  const hex = parseInt(color.slice(1), 16);
  const channel = (shift: number) => Math.round(((hex >> shift) & 255) * value + 52 * value ** 4);
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

function ring(ctx: CanvasRenderingContext2D, center: ReturnType<typeof project>, angle: number, color: string, size: number) {
  const radius = center.scale * size * 0.62;
  const thickness = radius * 0.45;
  const width = Math.abs(Math.cos(angle)) * radius;
  const depth = Math.sin(angle) * thickness * 0.45;
  const gradient = ctx.createLinearGradient(0, center.y - radius, 0, center.y + radius);
  gradient.addColorStop(0, tint(color, 1.12));
  gradient.addColorStop(0.48, tint(color, 0.85));
  gradient.addColorStop(1, tint(color, 0.46));
  ctx.lineWidth = thickness;
  for (const layer of [-1, 0, 1]) {
    ctx.strokeStyle = layer === 1 ? gradient : tint(color, 0.38 + layer * 0.08);
    ctx.beginPath();
    ctx.ellipse(center.x + depth * layer, center.y, width, radius, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function solid(ctx: CanvasRenderingContext2D, target: Target, yaw: number, time: number, detailed: boolean) {
  const { kind, motion } = target;
  const shape = target.shape ?? (kind === "person" ? "tower" : kind === "door" || kind === "place"
    ? "ring" : kind === "mount" || kind === "tool" ? "box" : "orb");
  const color = target.color && /^#[a-f\d]{6}$/i.test(target.color) ? target.color
    : shape === "tower" ? "#ffbd71" : shape === "box" ? "#93adff" : "#51ead6";
  const size = motion === "pulse" ? 1 + 0.09 * Math.sin(time * 3) : 1;
  const lift = motion === "float" ? 0.24 + 0.21 * Math.sin(time * 2) : 0;
  const h = (shape === "tower" ? 1.1 : shape === "ring" ? 0.76 : shape === "box" ? 0.5 : 0.55) * size;
  const angle = yaw * Math.PI / 180 + (motion === "spin" ? time * 1.3 : 0.42);
  const top = project(target.right, target.ahead, target.height + 2 * h + lift);
  const center = project(target.right, target.ahead, target.height + h + lift);
  const r = center.scale * size * 0.5;
  if (shape === "ring") {
    if (detailed) ring(ctx, center, angle, color, size);
    else {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 0.53;
      ctx.ellipse(center.x, center.y, r * 1.24 * Math.abs(Math.cos(angle)), r * 1.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    return top;
  }
  if (!detailed) {
    ctx.beginPath();
    ctx.fillStyle = color;
    if (shape === "orb") ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
    else ctx.rect(center.x - r, top.y, 2 * r, 2 * h * center.scale);
    ctx.fill();
    return top;
  }
  const mesh = Object.hasOwn(meshes, shape) ? meshes[shape] : meshes.orb;
  const position = mesh.getAttribute("position");
  const vertices = Array.from({ length: position.count }, (_, i) => {
    const v = new Vector3().fromBufferAttribute(position, i).multiplyScalar(size);
    const x = v.x * Math.cos(angle) + v.z * Math.sin(angle);
    const z = v.z * Math.cos(angle) - v.x * Math.sin(angle);
    const point = project(target.right + x, target.ahead - z, target.height + h + lift + v.y);
    return { ...point, v: new Vector3(x, v.y, z) };
  });
  const vertex = (i: number) => vertices[mesh.index?.getX(i) ?? i];
  const faces = [];
  for (let i = 0; i < (mesh.index?.count ?? vertices.length); i += 3) {
    const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
    if ((b.x - a.x) * (c.y - a.y) >= (b.y - a.y) * (c.x - a.x)) continue;
    const normal = b.v.clone().sub(a.v).cross(c.v.clone().sub(a.v)).normalize();
    const brightness = 0.38 + Math.max(0, normal.dot(light)) * 0.68 + 0.12 * (1 - Math.abs(normal.z));
    faces.push({ a, b, c, depth: a.v.z + b.v.z + c.v.z, brightness });
  }
  ctx.lineWidth = 0.8;
  ctx.lineJoin = "round";
  for (const { a, b, c, brightness } of faces.sort((a, b) => a.depth - b.depth)) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = tint(color, brightness);
    ctx.fill();
    ctx.stroke();
  }
  return top;
}
