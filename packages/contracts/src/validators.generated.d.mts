import type { Scene } from "./scene";
import type { Pack } from "./pack";
import type { Snapshot } from "./snapshot";

export function validateScene(value: unknown): value is Scene;
export function validatePack(value: unknown): value is Pack;
export function validateSnapshot(value: unknown): value is Snapshot;
