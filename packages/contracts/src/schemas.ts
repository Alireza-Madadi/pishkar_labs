export const solvers: Record<string, readonly string[]> = {
  room: ["room"], story: ["story"], stem: ["rapier", "circuit", "chemistry", "geography", "biology"], custom: ["room"]
};
const id = { type: "string", pattern: "^[a-z][a-z0-9_-]{0,63}$" } as const;
const version = { type: "string", pattern: "^[0-9]+\\.[0-9]+\\.[0-9]+$" } as const;
const text = (maxLength: number) => ({ type: "string", minLength: 1, maxLength });
const number = (minimum: number, maximum: number) => ({ type: "number", minimum, maximum });
const object = (properties: Record<string, object>, required = Object.keys(properties)) =>
  ({ type: "object", additionalProperties: false, properties, required });
const vector = { type: "array", minItems: 3, maxItems: 3, items: number(-10000, 10000) };
const angle = number(-3.141593, 3.141593);
const audio = object({
  effect: { enum: ["beacon", "footsteps", "hooves", "boil", "spark", "wind"] },
  offset: vector, gain: number(0, 1), refDistance: number(0.1, 10),
  maxDistance: { type: "number", exclusiveMinimum: 0.1, maximum: 500 }, occlusion: { type: "boolean" }
});
const entity = {
  ...object({
    id, kind: id, label: text(120), description: { type: "string", maxLength: 800 },
    position: vector, yawRad: angle, shape: { enum: ["box", "sphere", "cylinder", "none"] },
    size: { ...vector, items: { type: "number", exclusiveMinimum: 0, maximum: 1000 } },
    audio,
    state: {
      type: "object", maxProperties: 16, propertyNames: id,
      additionalProperties: { anyOf: [{ type: "number" }, { type: "boolean" }, { type: "string", maxLength: 256 }] }
    }
  }, ["id", "kind", "label", "position", "yawRad", "shape", "state"]),
  if: { properties: { shape: { enum: ["box", "sphere", "cylinder"] } } },
  then: { required: ["size"] }
};
export const sceneSchema = object({
  schemaVersion: { const: 1 }, id, title: text(160), mode: { enum: ["science", "story"] },
  packId: id, packVersion: version,
  seed: { type: "integer", minimum: 0, maximum: 4294967295 },
  spawn: object({ position: vector, yawRad: angle }),
  entities: { type: "array", maxItems: 256, items: entity }
});
export const packSchema = object({
  schemaVersion: { const: 1 }, id, version, title: text(160), license: text(100),
  solverIds: { type: "array", minItems: 1, maxItems: 8, uniqueItems: true, items: { enum: Object.values(solvers).flat() } },
  scenes: { type: "array", minItems: 1, maxItems: 16, items: sceneSchema }
});
const counter = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const snapshot = object({
  schemaVersion: { const: 2 }, engineVersion: { const: "0.1.0" },
  revision: counter, tick: counter, frames: counter, scene: sceneSchema, journey: { type: "object" },
  player: object({ position: object({ x: number(-10000, 10000), y: number(-10000, 10000), z: number(-10000, 10000) }), yaw: number(-Math.PI, Math.PI) }),
  tableIds: { type: "array", maxItems: 256, items: id },
  results: {
    type: "array", maxItems: 64,
    items: object({ name: text(160), input: text(4096), value: text(500), source: text(500) })
  },
  events: { type: "array", maxItems: 64, items: object({
    commandId: { type: "string", pattern: "^[a-zA-Z0-9_-]{1,80}$" }, revision: counter,
    type: { enum: ["move", "turn", "rename-story", "interact"] }
  }) }
});
export const snapshotSchema = { ...snapshot, required: snapshot.required.filter((property) => !["events", "frames", "journey"].includes(property)) };
