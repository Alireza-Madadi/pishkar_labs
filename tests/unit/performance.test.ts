import { expect, it } from "vitest";
import { radar } from "../../packages/core/src/world";

it("reports 256 entities within the local 150 ms radar budget", () => {
  const objects = Array.from({ length: 256 }, (_, index) =>
    ({ id: `item-${index}`, label: `Item ${index}`, position: { x: index % 20, y: index % 3, z: (index % 10) - 5 } }));
  const times = Array.from({ length: 100 }, () => {
    const start = performance.now();
    const result = radar({ position: { x: 0, y: 0, z: 0 }, yaw: 0 }, objects);
    const duration = performance.now() - start;
    expect(result).toHaveLength(256);
    return duration;
  }).sort((a, b) => a - b);
  console.info(`Radar p95: ${times[94].toFixed(2)} ms`);
  expect(times[94]).toBeLessThan(150);
});
