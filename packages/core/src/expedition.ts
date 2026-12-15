import { readAtlas, valid, type Atlas } from "../../contracts/src/atlas";
import type { Player } from "./world";

export type Moment = { levels: number[]; flow: number[]; tick: number };
export type Rule = Action & { watch: number; above: boolean; threshold: number; every: number };
export type Journey = {
  id: string; parent: string | null; atlas: Atlas; player: Player; selected: number;
  visited: number[]; timeline: Moment[]; notes: string[]; source: string; reference?: string; rules?: Rule[];
};
export type Action = { index: number; delta: number };
export const clamp = (x: number, max = 100) => Math.min(max, Math.max(0, x));
const range = (n: unknown, from: number, to: number) =>
  typeof n === "number" && Number.isFinite(n) && n >= from && n <= to;
export const current = (j: Journey) => j.timeline[j.timeline.length - 1];
export function start(atlas: Atlas, id: string, source: string, parent: string | null = null): Journey {
  return { id, parent, atlas, player: { position: { x: 0, y: 1.6, z: 0 }, yaw: 0 }, selected: 0,
    visited: [], notes: [], source, timeline: [{ levels: atlas.sites.map((s) => s.level), flow: Array(6).fill(0), tick: 0 }] };
}

export function readJourney(input: unknown): Journey {
  const j = input as Journey;
  const uuid = (id: string) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
  const index = (i: number) => Number.isInteger(i) && range(i, 0, 5);
  valid(j && uuid(j.id) && (j.parent === null || uuid(j.parent)) && index(j.selected));
  readAtlas(j.atlas);
  valid(Array.isArray(j.visited) && j.visited.length <= 6 && j.visited.every(index));
  if (j.rules !== undefined) valid(Array.isArray(j.rules) && j.rules.length <= 12 && j.rules.every((r) =>
    r && index(r.watch) && index(r.index) && typeof r.above === "boolean" &&
    Number.isInteger(r.every) && range(r.every, 1, 24) && Number.isInteger(r.delta) && range(r.delta, -30, 30) &&
    Number.isInteger(r.threshold) && range(r.threshold, 0, 100)));
  valid(typeof j.source === "string" && j.source.length <= 100);
  valid(j.reference === undefined || (typeof j.reference === "string" && /^https:\/\/(fa|en)\.wikipedia\.org\/\?curid=\d+$/.test(j.reference)));
  valid(Array.isArray(j.notes) && j.notes.length <= 64 && j.notes.every((n) => typeof n === "string" && n.length <= 1500));
  valid(j.player && range(j.player.yaw, -Math.PI, Math.PI) && j.player.position);
  const { x, y, z } = j.player.position;
  valid([x, y, z].every((v) => range(v, -100, 100)));
  valid(Array.isArray(j.timeline) && j.timeline.length > 0 && j.timeline.length <= 100);
  for (const m of j.timeline) {
    valid(m && Number.isSafeInteger(m.tick) && m.tick >= 0);
    valid(Array.isArray(m.levels) && m.levels.length === 6 && m.levels.every((v) => range(v, 0, 100)));
    valid(Array.isArray(m.flow) && m.flow.length === 6 && m.flow.every((v) => range(v, -100, 100)));
  }
  return j;
}

export function locations(atlas: Atlas) {
  return atlas.sites.map((site, i) => {
    const anchor = atlas.anchors?.[i];
    const a = anchor?.bearing ?? i * Math.PI / 3;
    const r = anchor ? 3 + Math.log10(1 + anchor.distance) * 2.5 : 6 + i % 3 * 3;
    return { id: `site-${i}`, label: site.name, position: {
      x: r * Math.sin(a), y: 1.6 + site.height, z: -r * Math.cos(a)
    } };
  });
}

export function visit(j: Journey, index: number): Journey {
  const { x, y, z } = locations(j.atlas)[index].position;
  return { ...j, selected: index, visited: Array.from(new Set([...j.visited, index])),
    player: { position: { x: x * 0.8, y, z: z * 0.8 }, yaw: Math.atan2(-x, -z) || 0 } };
}

// Fictional influence network. One hop per tick; bounded impulses decay along edges.
export function evolve(atlas: Atlas, before: Moment, action?: Action, rules: Rule[] = []): Moment {
  const flow = before.flow.map(() => 0);
  before.flow.forEach((v, i) => {
    const s = atlas.sites[i];
    flow[s.link - 1] += Math.trunc(v * 0.65) * (s.direction === "same" ? 1 : -1);
  });
  if (action) flow[action.index] += action.delta;
  for (const r of rules) {
    if ((before.tick + 1) % r.every === 0 && (r.above ? before.levels[r.watch] >= r.threshold : before.levels[r.watch] <= r.threshold))
      flow[r.index] += r.delta;
  }
  const levels = before.levels.map((v, i) => clamp(v + flow[i]));
  return { tick: before.tick + 1, levels, flow: levels.map((v, i) => v - before.levels[i]) };
}

export function act(j: Journey, action?: Action) {
  const next = evolve(j.atlas, current(j), action, j.rules);
  const changes = next.flow.flatMap((v, i) => {
    if (!v) return [];
    const s = j.atlas.sites[i];
    const state = next.levels[i] >= 70 ? s.high : next.levels[i] <= 30 ? s.low : "";
    return [`${s.name}، ${s.quantity}: ${next.levels[i]} ${state}`];
  });
  const message = `گام ${next.tick}، ${changes.join("؛ ") || "موج تغییر فروکش کرد."}`;
  return { ...j, timeline: [...j.timeline.slice(-99), next], notes: [message.slice(0, 1500), ...j.notes].slice(0, 64) };
}

export function suggest(j: Journey, target: number, goal: number): Action {
  let best = Infinity;
  let result = { index: target, delta: 0 };
  j.atlas.sites.forEach((_, index) => {
    for (const delta of [-30, -15, 15, 30]) {
      const m = evolve(j.atlas, evolve(j.atlas, current(j), { index, delta }, j.rules), undefined, j.rules);
      const loss = Math.abs(m.levels[target] - goal) + m.levels.filter((v) => v === 0 || v === 100).length * 2;
      if (loss < best) { best = loss; result = { index, delta }; }
    }
  });
  return result;
}

export function measure(kind: Atlas["instrument"], a: number, b: number) {
  valid(range(a, 0.01, 1000) && range(b, 0.01, 1000));
  if (kind === "wave") return a / b;
  if (kind === "fall") return Math.sqrt(2 * a / b);
  return 2 * Math.PI * Math.sqrt(a / b);
}
