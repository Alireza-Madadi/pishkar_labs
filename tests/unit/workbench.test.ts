import { expect, it } from "vitest";
import { authoredScene, sceneFromLines } from "../../packages/core/src/authoring";
import { readScene } from "../../packages/contracts/src/scene";
import { draftStory } from "../../packages/core/src/story-draft";
import { advance } from "../../packages/core/src/dynamics";
import { execute } from "../../packages/core/src/session";
import { readSnapshot, type Snapshot } from "../../packages/contracts/src/snapshot";
import { solveNetwork } from "../../packages/simulations/src/network";
import { trajectory } from "../../packages/simulations/src/projectile";

it("imports a Persian text layout, keeps large coordinates, and rejects broken lines", () => {
  const scene = sceneFromLines("test-world", "آزمایشگاه", "science",
    "دروازه | هدف | ۱۳۰،۲،-۴٫۵ | انتهای مسیر\nدیواره | مانع | ۰،۱،-۲", false);
  expect(scene.entities[0].position).toEqual([130, 2, -4.5]);
  expect(scene.entities[0].description).toBe("انتهای مسیر");
  expect(() => sceneFromLines("test-world", "World", "story", "wall | barrier | 0,1,-2\nbad line", true)).toThrow("line 2");
});

it("permits long movement in custom worlds and prevents tunneling through walls", () => {
  const empty = authoredScene("sample", "Sample", "science");
  const initial: Snapshot = { schemaVersion: 2, engineVersion: "0.1.0", revision: 0, tick: 0,
    scene: empty, player: { position: { x: 0, y: 0, z: 0 }, yaw: 0 }, results: [], tableIds: [] };
  const command = { type: "move" as const, id: "move", expectedRevision: 0, forward: 100, sideways: 0 };
  const moved = execute({ snapshot: initial, events: [] }, command, "owner");
  expect(readSnapshot(moved.snapshot).player.position.z).toBe(-100);
  const blocked = sceneFromLines("sample", "Sample", "science", "wall | barrier | 0,0,-12", true);
  expect(execute({ snapshot: { ...initial, scene: blocked }, events: [] }, command, "owner").snapshot.player.position.z).toBe(0);
});

it("keeps a goal and barrier locked until their linked switch is operated", () => {
  const scene = sceneFromLines("puzzle", "Puzzle", "story",
    "Lever | switch | 0,0,-1\nWall | barrier | 0,0,-3\nPrize | goal | 1,0,-1", true);
  scene.entities[1].state.switch = scene.entities[2].state.switch = scene.entities[0].id;
  expect(readScene(scene)).toBe(scene);
  const initial: Snapshot = { schemaVersion: 2, engineVersion: "0.1.0", revision: 0, tick: 0,
    scene, player: { position: { x: 0, y: 0, z: 0 }, yaw: 0 }, results: [], tableIds: [] };
  const world = { snapshot: initial, events: [] };
  expect(execute(world, { type: "interact", id: "goal", target: "object-3", expectedRevision: 0 }, "owner")).toBe(world);
  const switched = execute(world, { type: "interact", id: "switch", target: "object-1", expectedRevision: 0 }, "owner");
  expect(execute(switched, { type: "interact", id: "goal", target: "object-3", expectedRevision: 1 }, "owner")
    .snapshot.scene.entities[2].state).toEqual({ switch: "object-1", visited: true });
  expect(execute(switched, { type: "move", id: "move", expectedRevision: 1, forward: 10, sideways: 0 }, "owner")
    .snapshot.player.position.z).toBe(-10);
});

it("preserves arbitrary names and never routes a prompt into a built-in game", () => {
  expect(draftStory("سوار بر اسب در پیست مسابقه بدهم", "example", false).packId).toBe("custom");
  expect(draftStory("garden with a gate and a bell", "example", true).entities.map(({ kind }) => kind)).toEqual(["scenery", "goal", "beacon"]);
  expect(draftStory("spaceship", "example", true).entities[0].label).toBe("spaceship");
  expect(() => draftStory("orb | velocity=2,3", "x", true)).toThrow("Check object");
  expect(() => draftStory("orb | control=missing", "x", true)).toThrow();
});

it("couples two user bodies with a proximity sensor and integrates free fall", () => {
  let scene = draftStory("آذر | مکان=۰،۵،۰ | گرانش=۱۰\nحسگر | مکان=۰،۰،۰ | شعاع=۰٫۲ | ردیابی=آذر\nمه | سرعت=۲،۰،۰ | وابسته=حسگر | صدا=باد", "x", false, "science");
  const player = { x: 8, y: 0, z: 0 };
  for (let i = 0; i < 20; i++) scene = advance(scene, player).scene;
  expect(scene.entities[0].position[1]).toBeCloseTo(0);
  expect(scene.entities[1].state.on).toBe(true);
  expect(scene.entities[2].position[0]).toBe(0);
  expect(advance(scene, player).scene.entities[2].position[0]).toBeCloseTo(0.1);
});

it("solves a divider, parallel branches and an independent floating resistor", () => {
  const data = solveNetwork(6, [
    { from: "plus", to: "junction", ohms: 1000 }, { from: "junction", to: "ground", ohms: 1000 },
    { from: "plus", to: "ground", ohms: 1000 }, { from: "isolated1", to: "isolated2", ohms: 1000 }
  ]);
  expect(Object.fromEntries(data.nodes).junction).toBeCloseTo(3);
  expect(data.supply).toBeCloseTo(0.009, 9);
  expect(data.branches[3]).toMatchObject({ amps: 0, floating: true });
  expect(solveNetwork(6, [{ from: "plus", to: "open", ohms: 1000 }]).supply).toBe(0);
  expect(() => solveNetwork(600, [{ from: "plus", to: "ground", ohms: 1000 }])).toThrow();
});

it("calculates analytic flight time and landings with time samples", () => {
  const flight = trajectory({ speed: 10, angle: 45, height: 0, gravity: 9.81 });
  expect(flight.range).toBeCloseTo(100 / 9.81, 10);
  expect(flight.apex).toBeCloseTo(25 / 9.81, 10);
  expect(flight.samples[10]).toMatchObject({ y: 0 });
  const horizontal = trajectory({ speed: 10, angle: 0, height: 5, gravity: 10 });
  expect(horizontal.duration).toBe(1);
  expect(horizontal.range).toBe(10);
});
