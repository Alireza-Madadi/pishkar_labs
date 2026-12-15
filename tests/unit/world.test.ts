import { describe, expect, it } from "vitest";
import { move, radar, wallBlocks } from "../../packages/core/src/world";

describe("room", () => {
  const player = { position: { x: 0, y: 0, z: 0 }, yaw: 0 };
  it("moves forward and respects room boundaries", () => {
    expect(move(player, 1, 0).position.z).toBe(-1);
    expect(move(player, 100, 0).position.z).toBe(-9);
  });
  it("turns movement with the player", () => {
    expect(move({ ...player, yaw: Math.PI / 2 }, 1, 0).position.x).toBeCloseTo(-1);
  });
  it("detects the wall and blocks movement through it", () => {
    const start = { x: -3, y: 0, z: -2 };
    const end = { x: -3, y: 0, z: -4 };
    expect(wallBlocks(start, end)).toBe(true);
    expect(wallBlocks({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -4 })).toBe(false);
    expect(move({ position: start, yaw: 0 }, 2, 0).position).toEqual(start);
  });
  it("sorts equal distances deterministically and reports relative directions", () => {
    const result = radar(player, [
      { id: "b", label: "راست", position: { x: 1, y: 0, z: 0 } },
      { id: "a", label: "جلو", position: { x: 0, y: 0, z: -1 } }
    ]);
    expect(result.map((item) => item.id)).toEqual(["a", "b"]);
    expect(result[0].text).toContain("جلو");
    expect(result[1].text).toContain("راست");
  });
});
