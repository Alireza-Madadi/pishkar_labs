export type Material = "water" | "ice" | "oil" | "sand" | "glass";
export type Vessel = { water: number; oil: number; sand: number; glass: number; energy: number };
export type ThermalMode = "heat" | "cool" | "off";
export const ambient = 20;
export const capacity = 450;
const cupHeat = 25;
const melt = 334;
const vaporize = 2257;
const specific = { water: 4.18, ice: 2.1, oil: 1.8, sand: 0.83, glass: 0.84 };

export function emptyVessel(): Vessel {
  return { water: 0, oil: 0, sand: 0, glass: 0, energy: cupHeat * ambient };
}

export function mass(vessel: Vessel) {
  return vessel.water + vessel.oil + vessel.sand + vessel.glass;
}

const fields = ["water", "oil", "sand", "glass", "energy"] as const;
const prefixes = ["left", "right"] as const;

export function saveVessels(vessels: readonly [Vessel, Vessel]) {
  const state: Record<string, number> = {};
  for (const [index, prefix] of prefixes.entries()) for (const field of fields) state[`${prefix}-${field}`] = vessels[index][field];
  return state;
}

export function loadVessels(state: Record<string, unknown>): [Vessel, Vessel] | undefined {
  if (Object.keys(state).length !== 10) return;
  const decoded: Vessel[] = [];
  for (const prefix of prefixes) {
    const vessel = emptyVessel();
    for (const field of fields) {
      const value = state[`${prefix}-${field}`];
      if (typeof value !== "number" || !Number.isFinite(value) ||
          (field === "energy" ? Math.abs(value) > 400000 : value < 0 || value > capacity)) return;
      vessel[field] = value;
    }
    if (mass(vessel) > capacity || conditions(vessel).temperature < -60 || conditions(vessel).temperature > 140) return;
    decoded.push(vessel);
  }
  return [decoded[0], decoded[1]];
}

function containerHeat(vessel: Vessel) {
  return cupHeat + vessel.oil * specific.oil + vessel.sand * specific.sand + vessel.glass * specific.glass;
}

export function conditions(vessel: Vessel) {
  const solidsHeat = containerHeat(vessel);
  const meltingEnergy = melt * vessel.water;
  const liquidHeat = solidsHeat + vessel.water * specific.water;
  if (vessel.energy < 0) return {
    temperature: vessel.energy / (solidsHeat + vessel.water * specific.ice),
    frozen: vessel.water, liquid: 0
  };
  if (vessel.energy < meltingEnergy) {
    const liquid = vessel.energy / melt;
    return { temperature: 0, frozen: vessel.water - liquid, liquid };
  }
  return { temperature: (vessel.energy - meltingEnergy) / liquidHeat, frozen: 0, liquid: vessel.water };
}

export function addMaterial(vessel: Vessel, material: Material, amount: number): Vessel {
  if (!Number.isFinite(amount) || amount <= 0 || mass(vessel) + amount > capacity) return vessel;
  const energy = amount * (material === "ice" ? -12 * specific.ice :
    specific[material] * ambient + (material === "water" ? melt : 0));
  const component = material === "ice" ? "water" : material;
  return { ...vessel, energy: vessel.energy + energy, [component]: vessel[component] + amount };
}

export function pourLiquid(from: Vessel, to: Vessel, grams: number): [Vessel, Vessel] {
  const { temperature, liquid } = conditions(from);
  if (!Number.isFinite(grams) || grams <= 0 || liquid + from.oil < 0.001) return [from, to];
  const amount = Math.min(liquid + from.oil, grams, capacity - mass(to));
  if (amount <= 0) return [from, to];
  const oil = Math.min(from.oil, amount);
  const water = amount - oil;
  const energy = oil * specific.oil * temperature + water * (melt + specific.water * temperature);
  return [{ ...from, oil: from.oil - oil, water: Math.max(0, from.water - water), energy: from.energy - energy },
    { ...to, oil: to.oil + oil, water: to.water + water, energy: to.energy + energy }];
}

export function heatStep(vessel: Vessel, mode: ThermalMode, seconds: number) {
  const { temperature } = conditions(vessel);
  const tool = mode === "heat" && temperature < 115 ? 290 : mode === "cool" && temperature > -22 ? -240 : 0;
  const dt = Number.isFinite(seconds) ? Math.min(0.25, Math.max(0, seconds)) : 0;
  let energy = vessel.energy + (tool + 2.1 * (ambient - temperature)) * dt;
  const boilingEnergy = containerHeat(vessel) * 100 +
    vessel.water * (melt + 100 * specific.water);
  const vapor = Math.min(vessel.water, Math.max(0, energy - boilingEnergy) / vaporize);
  energy -= vapor * (vaporize + melt + 100 * specific.water);
  return { vessel: { ...vessel, water: vessel.water - vapor, energy }, vapor };
}
