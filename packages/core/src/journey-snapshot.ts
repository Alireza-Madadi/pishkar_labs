import type { Snapshot } from "../../contracts/src/snapshot";
import { authoredEntity, authoredScene } from "./authoring";
import { current, locations, type Journey } from "./expedition";

export function journeySnapshot(j: Journey): Snapshot {
  const entities = locations(j.atlas).map(({ id, label, position: p }) =>
    authoredEntity(id, label, "scenery", [p.x, p.y, p.z], [1, 1, 1], "sphere"));
  return { schemaVersion: 2, engineVersion: "0.1.0", revision: 0, tick: current(j).tick, journey: j,
    scene: authoredScene(`trip-${j.id}`, j.atlas.title.slice(0, 160), "story", entities),
    player: j.player, results: [], tableIds: [] };
}
