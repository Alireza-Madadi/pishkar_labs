import { expect, it } from "vitest";
import { readAtlas, timbres, type Atlas } from "../../packages/contracts/src/atlas";
import { act, current, measure, readJourney, start, suggest, visit } from "../../packages/core/src/expedition";

const atlas: Atlas = {
  title: "شهر", mission: "مسیر آب را عوض کن", landscape: "city", instrument: "wave",
  sites: timbres.map((sound, i) => ({ name: `ناحیه ${i}`, sound, height: 1, level: 50, quantity: "آب",
    raise: "باز کن", lower: "ببند", high: "سیل", low: "خشکی", link: (i + 1) % 6 + 1, direction: "opposite", reason: "انحراف" }))
};
it("preserves branches, propagates changes with a delay, and restores a journey", () => {
  const j = visit(start(readAtlas(atlas), crypto.randomUUID(), "test"), 0);
  const a = act(j, { index: 0, delta: 20 });
  expect(current(a).levels[1]).toBe(50);
  expect(current(act(a)).levels[1]).toBe(37);
  expect(current(act(act(j, { index: 0, delta: -20 }))).levels[1]).toBe(63);
  expect(current(j).levels[0]).toBe(50);
  expect(readJourney(JSON.parse(JSON.stringify(a)))).toEqual(a);
  expect(() => readJourney({ ...a, selected: 6 })).toThrow();
  expect(() => readAtlas({ ...atlas, sites: atlas.sites.map((s) => ({ ...s, link: 1 })) })).toThrow();
  expect(() => readAtlas({ ...atlas, code: "invalid" })).toThrow();
  const proposal = suggest(j, 1, 69);
  expect(current(act(act(j, proposal))).levels[1]).toBe(69);
});
it("checks independent instrument references", () => {
  expect(measure("fall", 5, 10)).toBeCloseTo(1);
  expect(measure("pendulum", 1, 9.81)).toBeCloseTo(2.006, 3);
  expect(measure("wave", 340, 170)).toBe(2);
  expect(() => measure("wave", 1, 0)).toThrow();
});
it("triggers simultaneous rules from the same observation at their scheduled tick", () => {
  const j = readJourney({ ...start(atlas, crypto.randomUUID(), "test"), rules: [
    { every: 2, watch: 0, above: true, threshold: 50, index: 0, delta: -10 },
    { every: 2, watch: 0, above: true, threshold: 50, index: 1, delta: 15 }
  ] });
  expect(current(act(j)).levels).toEqual([50, 50, 50, 50, 50, 50]);
  expect(current(act(act(j))).levels).toEqual([40, 65, 50, 50, 50, 50]);
  expect(() => readJourney({ ...j, rules: [{ ...j.rules![0], every: 0 }] })).toThrow();
});
