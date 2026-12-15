import { readScene, type Scene } from "../../contracts/src/scene";
import { sampleTrack, isTrack, type Track } from "./race";

export function storyTemplate(title: string, race: boolean, id = race ? "race" : "story"): Scene {
  return readScene({
    schemaVersion: 1, id, title: title.trim().slice(0, 160), mode: "story",
    packId: "story", packVersion: "1.0.0", seed: 1,
    spawn: { position: [0, 0, 0], yawRad: 0 },
    entities: race ? [
      { id: "rider", kind: "horse", label: "اسب شما / Your horse", position: [0, 0.6, 0], yawRad: 0, shape: "box", size: [0.6, 1.2, 1.6], state: {} },
      { id: "rival", kind: "horse", label: "حریف / Rival", position: [2, 0.6, 0], yawRad: 0, shape: "box", size: [0.6, 1.2, 1.6], state: {} },
      { id: "finish", kind: "marker", label: "خط پایان / Finish", position: [1, 0, -8], yawRad: 0, shape: "box", size: [4, 0.1, 0.25], state: {} }
    ] : [
      { id: "marker", kind: "scenery", label: "نشانه / Landmark", position: [0, 1, -3], yawRad: 0, shape: "cylinder", size: [1, 2, 1], state: {} }
    ]
  });
}

export function trackForScene(scene: Scene): Track {
  const course = scene.entities.find((entity) => entity.id === "course")?.state;
  return course && isTrack(course) ? course : sampleTrack;
}

export function updateTrack(scene: Scene, track: Track): Scene {
  return readScene({
    ...scene,
    entities: [...scene.entities.filter(({ id }) => id !== "course"),
      { id: "course", kind: "marker", label: "پیست / Course", position: [0, 0, 0], yawRad: 0, shape: "none", state: { ...track } }]
  });
}
