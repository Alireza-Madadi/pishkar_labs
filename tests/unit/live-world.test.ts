import { expect, it } from "vitest";
import { addMaterial, conditions, emptyVessel, heatStep, loadVessels, mass, pourLiquid, saveVessels } from "../../packages/simulations/src/matter";
import { isTrack, raceRank, ride, sampleTrack, startRace, trackLength, trackPoint } from "../../packages/simulations/src/race";
import { storyTemplate, trackForScene, updateTrack } from "../../packages/simulations/src/story";

it("preserves mass and enthalpy when pouring the top layer and leaves solids behind", () => {
  const source = addMaterial(addMaterial(addMaterial(emptyVessel(), "water", 35), "sand", 30), "oil", 20);
  const receiving = addMaterial(emptyVessel(), "ice", 25);
  const [a, b] = pourLiquid(source, receiving, 25);
  expect(a).toMatchObject({ water: 30, sand: 30, oil: 0 });
  expect(b).toMatchObject({ water: 30, sand: 0, oil: 20 });
  expect(mass(a) + mass(b)).toBeCloseTo(mass(source) + mass(receiving), 8);
  expect(a.energy + b.energy).toBeCloseTo(source.energy + receiving.energy, 8);
  expect(loadVessels(saveVessels([a, b]))).toEqual([a, b]);
  expect(loadVessels({ ...saveVessels([a, b]), "left-energy": Infinity })).toBeUndefined();
});

it("releases water as vapor around the atmospheric boiling point and balances mass", () => {
  let vessel = addMaterial(emptyVessel(), "water", 35);
  let released = 0;
  for (let i = 0; i < 500; i++) {
    const next = heatStep(vessel, "heat", 0.25);
    vessel = next.vessel;
    released += next.vapor;
  }
  expect(conditions(vessel).temperature).toBeCloseTo(100, 8);
  expect(released).toBeGreaterThan(0);
  expect(vessel.water + released).toBeCloseTo(35, 8);
});

it("freezes through a latent-heat interval and thaws without creating water mass", () => {
  let vessel = addMaterial(emptyVessel(), "water", 35);
  let freezing = false;
  for (let i = 0; i < 420; i++) {
    vessel = heatStep(vessel, "cool", 0.25).vessel;
    const phase = conditions(vessel);
    if (phase.frozen > 0 && phase.liquid > 0) { expect(phase.temperature).toBe(0); freezing = true; }
  }
  expect(freezing).toBe(true);
  expect(conditions(vessel).frozen).toBeCloseTo(35);
  for (let i = 0; i < 250; i++) vessel = heatStep(vessel, "heat", 0.25).vessel;
  expect(conditions(vessel).liquid).toBeCloseTo(35);
});

it("has a closed track with a smooth tangent through each corner and stores the authored geometry", () => {
  const track = { ...sampleTrack, straight: 42, radius: 11, width: 9, laps: 2 };
  expect(isTrack(track)).toBe(true);
  expect(isTrack({ ...track, width: 99 })).toBe(false);
  expect(trackPoint(track, trackLength(track))).toEqual(trackPoint(track, 0));
  const d = track.straight + Math.PI * track.radius / 2;
  const corner = trackPoint(track, d);
  expect(-Math.sin(corner.yaw)).toBeCloseTo(1);
  const configured = updateTrack(storyTemplate("Race test", true), track);
  expect(trackForScene(configured)).toEqual(track);
});

it("responds continuously to throttle and steering, brakes on the rail and times a finish", () => {
  const track = { ...sampleTrack, straight: 8, radius: 5, width: 4, rivals: 1 };
  let race = startRace(track);
  const initialLane = race.player.lane;
  race = ride(race, track, { effort: 1, steering: 0 }, 1 / 30);
  expect(race.player.speed).toBeGreaterThan(0);
  expect(race.player.distance).toBeLessThan(0.01);
  for (let i = 0; i < 65; i++) race = ride(race, track, { effort: 1, steering: 1 }, 1 / 30);
  expect(race.player.lane).toBeGreaterThan(initialLane);
  for (let i = 0; i < 40; i++) race = ride(race, track, { effort: 1, steering: 1 }, 1 / 30);
  expect(race.rail).toBe(true);
  for (let i = 0; i < 1600 && race.player.finish === undefined; i++) race = ride(race, track, { effort: 1, steering: 0 }, 1 / 30);
  expect(race.player.finish).toBeGreaterThan(0);
  expect(race.player.distance).toBeCloseTo(trackLength(track));
  expect(raceRank(race)).toBeGreaterThanOrEqual(1);
});
