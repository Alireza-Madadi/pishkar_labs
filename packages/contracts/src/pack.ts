import { readScene, type Scene } from "./scene";
import { solvers } from "./schemas";
import { validatePack } from "./validators.generated.mjs";

export type Pack = { schemaVersion: 1; id: string; version: string; title: string; license: string; solverIds: string[]; scenes: Scene[] };

export function readPack(value: unknown): Pack {
  if (!validatePack(value) || !Object.hasOwn(solvers, value.id) ||
      value.solverIds.some((solver) => !solvers[value.id].includes(solver)) ||
      new Set(value.scenes.map(({ id }) => id)).size !== value.scenes.length ||
      value.scenes.some((scene) => scene.packId !== value.id || scene.packVersion !== value.version)) {
    throw new Error("بستهٔ شبیه‌سازی نامعتبر است.");
  }
  value.scenes.forEach(readScene);
  return value;
}
