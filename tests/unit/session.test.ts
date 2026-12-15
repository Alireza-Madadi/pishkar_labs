import { expect, it } from "vitest";
import { roomScene, sciencePack } from "../fixtures/legacy";
import { readPack } from "../../packages/contracts/src/pack";
import { readSnapshot, type Snapshot } from "../../packages/contracts/src/snapshot";
import { execute } from "../../packages/core/src/session";

const initial: Snapshot = { schemaVersion: 2, engineVersion: "0.1.0", revision: 0, tick: 0, scene: roomScene,
  player: { position: { x: 0, y: 0, z: 0 }, yaw: 0 }, results: [], tableIds: [] };

it("atomically applies and records an authorized command, rejects duplicates and stale revisions", () => {
  const command = { id: "move-1", type: "move" as const, expectedRevision: 0, forward: 0.5, sideways: 0 };
  const before = { snapshot: initial, events: [] };
  const moved = execute(before, command, "owner");
  expect(moved.snapshot.player.position.z).toBe(-0.5);
  expect(before.snapshot.player.position.z).toBe(0);
  expect(readSnapshot(moved.snapshot).events).toEqual([{ commandId: "move-1", revision: 1, type: "move" }]);
  expect(execute(moved, { ...command, expectedRevision: 1 }, "owner")).toBe(moved);
  expect(execute(moved, { ...command, id: "move-2" }, "owner")).toBe(moved);
  expect(execute(before, command, "story-editor")).toBe(before);
  expect(execute(before, { id: "rename-1", type: "rename-story", expectedRevision: 0, title: "Test" }, "story-editor")).toBe(before);
});

it("loads only registered solvers and matching scene versions", () => {
  expect(sciencePack.scenes).toHaveLength(5);
  expect(() => readPack({ ...sciencePack, solverIds: ["https://example.test/solver.js"] })).toThrow();
  expect(() => readPack({ ...sciencePack, solverIds: ["story"] })).toThrow();
  expect(() => readPack({ ...sciencePack, version: "2.0.0" })).toThrow();
  expect(() => readPack({ ...sciencePack, scenes: [sciencePack.scenes[0], sciencePack.scenes[0]] })).toThrow();
});
