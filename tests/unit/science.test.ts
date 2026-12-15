import { describe, expect, it } from "vitest";
import { educationalPH, fixedSteps, flow, plantGrowth, stepSeconds } from "../../packages/simulations/src/science";
import { makeFall } from "../../packages/simulations/src/rapier";
import { readJson, readScene } from "../../packages/contracts/src/scene";
import { roomScene } from "../fixtures/legacy";
import { readLocalSnapshot } from "../../apps/web/src/storage/local-worlds";

describe("science reference cases", () => {
  it("falls within 1% of the analytic displacement without a floor", async () => {
    const fall = await makeFall(20, false);
    try {
      let height = 20;
      for (let tick = 0; tick < 60; tick++) height = fall.step();
      const expected = 0.5 * 9.81 * (60 * stepSeconds) ** 2;
      expect(Math.abs(20 - height - expected) / expected).toBeLessThan(0.01);
    } finally { fall.close(); }
  });

  it("collides with a floor and limits catch-up work", async () => {
    const fall = await makeFall(1, true);
    try {
      let height = 1;
      for (let tick = 0; tick < 120; tick++) height = fall.step();
      expect(height).toBeCloseTo(0.1, 2);
      expect(fixedSteps(99)).toBe(8);
    } finally { fall.close(); }
  });

  it("matches the pH reference points and rejects out-of-model concentrations", () => {
    expect(educationalPH(0.001, "acid")).toBeCloseTo(3, 5);
    expect(educationalPH(0.001, "base")).toBeCloseTo(11, 5);
    expect(educationalPH(0.001, "neutral")).toBe(7);
    expect(() => educationalPH(1, "acid")).toThrow();
  });

  it("conserves water and has no growth without water or light", () => {
    const first = flow([3, 2, 1], [1, 0, 0], 3);
    expect(first).toEqual([0, 1, 0]);
    expect(flow([3, 2, 1], first, 3)).toEqual([0, 0, 1]);
    expect(plantGrowth(0, 1)).toBe(0);
    expect(plantGrowth(1, 0)).toBe(0);
  });

  it("validates scenes and migrates a saved guest world without dropping catalog items", () => {
    expect(() => readJson(" ".repeat(1_048_577))).toThrow();
    expect(() => readScene({ ...roomScene, entities: [roomScene.entities[0], roomScene.entities[0]] })).toThrow();
    expect(() => readScene({ ...roomScene, packId: "constructor" })).toThrow();
    expect(() => readScene({ ...roomScene, packVersion: "9.0.0" })).toThrow();
    expect(readLocalSnapshot({ version: 1, player: { position: { x: 1, y: 0, z: 0 }, yaw: 2 * Math.PI }, tableIds: ["resistor"] },roomScene))
      .toMatchObject({ schemaVersion: 2, results: [], tableIds: ["resistor"], player: { position: { x: 1 } } });
  });
});
