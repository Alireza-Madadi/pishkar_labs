export const stepSeconds = 1 / 60;

export function fixedSteps(elapsedSeconds: number) {
  return Math.min(8, Math.max(0, Math.floor(elapsedSeconds / stepSeconds)));
}

export function educationalPH(concentration: number, sample: "acid" | "neutral" | "base") {
  if (!Number.isFinite(concentration) || concentration < 0.000001 || concentration > 0.1) {
    throw new RangeError("غلظت باید بین ۰٫۰۰۰۰۰۱ تا ۰٫۱ مول بر لیتر باشد.");
  }
  if (sample === "neutral") return 7;
  const ions = (concentration + Math.sqrt(concentration ** 2 + 4e-14)) / 2;
  const negativeLog = -Math.log10(ions);
  return sample === "acid" ? negativeLog : 14 - negativeLog;
}

export function flow(heights: readonly number[], water: readonly number[], width: number) {
  if (!Number.isInteger(width) || width < 1 || heights.length !== water.length ||
      heights.length % width !== 0 || !heights.every(Number.isFinite) ||
      !water.every((amount) => Number.isFinite(amount) && amount >= 0)) throw new RangeError("شبکه نامعتبر است.");
  const next = [...water];
  for (const [index, elevation] of heights.entries()) {
    const neighbors = [index - width, index + width, index % width ? index - 1 : -1,
      index % width < width - 1 ? index + 1 : -1];
    let target = index;
    for (const neighbor of neighbors) {
      if (neighbor >= 0 && neighbor < heights.length && heights[neighbor] < heights[target]) target = neighbor;
    }
    if (heights[target] < elevation) {
      const amount = Math.min(1, water[index]);
      next[index] -= amount;
      next[target] += amount;
    }
  }
  return next;
}

export function plantGrowth(light: number, water: number) {
  if (![light, water].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) {
    throw new RangeError("نور و آب باید بین صفر و یک باشند.");
  }
  return 2 * Math.min(light, water);
}
