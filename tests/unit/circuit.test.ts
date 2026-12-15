import { describe, expect, it } from "vitest";
import { circuitCurrent } from "../../packages/simulations/src/circuit";

describe("ideal resistor circuit", () => {
  it("calculates Ohm's law in amperes", () => {
    expect(circuitCurrent(6, 1000, true)).toBeCloseTo(0.006);
  });
  it("has no current in an open circuit", () => {
    expect(circuitCurrent(6, 1000, false)).toBe(0);
  });
  it("rejects values outside the educational model", () => {
    expect(() => circuitCurrent(25, 1000, true)).toThrow();
    expect(() => circuitCurrent(6, 0, true)).toThrow();
    expect(() => circuitCurrent(NaN, 1000, true)).toThrow();
  });
});
