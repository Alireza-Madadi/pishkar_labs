import type { Snapshot } from "../../contracts/src/snapshot";
import { move, switchSatisfied, turn, withinReach } from "./world";

export type Motion = { type: "move"; forward: number; sideways: number } | { type: "turn"; radians: number };
type Rename = { type: "rename-story"; title: string };
export type Interaction = { type: "interact"; target: string };
export type WorldCommand = (Motion | Rename | Interaction) & { id: string; expectedRevision: number };
export type WorldEvent = { commandId: string; revision: number; type: WorldCommand["type"] };
export type WorldState = { snapshot: Snapshot; events: readonly WorldEvent[] };
type Permission = "owner" | "story-editor";

export function execute(world: WorldState, command: WorldCommand, permission: Permission): WorldState {
  const { snapshot, events } = world;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(command.id) || command.expectedRevision !== snapshot.revision ||
      events.some((event) => event.commandId === command.id) || snapshot.revision >= Number.MAX_SAFE_INTEGER) return world;
  let next: Snapshot;
  switch (command.type) {
    case "move":
      if (permission !== "owner" || ![command.forward, command.sideways].every((value) =>
        Number.isFinite(value) && Math.abs(value) <= (snapshot.scene.packId === "custom" ? 100 : 0.5))) return world;
      next = { ...snapshot, player: move(snapshot.player, command.forward, command.sideways, snapshot.scene) };
      break;
    case "interact": {
      if (permission !== "owner" || snapshot.scene.packId !== "custom") return world;
      const target = snapshot.scene.entities.find((entity) => entity.id === command.target);
      if (!target || (target.kind !== "switch" && target.kind !== "goal")) return world;
      if (!withinReach(snapshot.scene, snapshot.player.position, target) || !switchSatisfied(snapshot.scene, target)) return world;
      next = { ...snapshot, scene: { ...snapshot.scene, entities: snapshot.scene.entities.map((entity) =>
        entity.id !== target.id ? entity : { ...entity,
          state: target.kind === "switch" ? { on: !target.state.on } : { ...target.state, visited: true } }) } };
      break;
    }
    case "turn":
      if (permission !== "owner" || !Number.isFinite(command.radians) || Math.abs(command.radians) > Math.PI) return world;
      next = { ...snapshot, player: turn(snapshot.player, command.radians) };
      break;
    case "rename-story":
      if (snapshot.scene.mode !== "story" || typeof command.title !== "string" ||
          !command.title.trim() || command.title.length > 160) return world;
      next = { ...snapshot, scene: { ...snapshot.scene, title: command.title } };
      if (next.journey) next.journey = { ...next.journey, atlas: { ...next.journey.atlas, title: command.title } };
      break;
    default: return world;
  }
  const revision = snapshot.revision + 1;
  const updated: WorldEvent[] = [...events.slice(-63), { commandId: command.id, revision, type: command.type }];
  return {
    snapshot: { ...next, revision, events: updated }, events: updated
  };
}
