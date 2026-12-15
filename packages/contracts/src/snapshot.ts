import { readScene, type Scene } from "./scene";
import { validateSnapshot } from "./validators.generated.mjs";
import { readJourney, type Journey } from "../../core/src/expedition";

export type Result = { name: string; input: string; value: string; source: string };
export type Snapshot = {
  schemaVersion: 2;
  engineVersion: "0.1.0";
  revision: number;
  tick: number;
  frames?: number;
  journey?: Journey;
  scene: Scene;
  player: { position: { x: number; y: number; z: number }; yaw: number };
  tableIds: string[];
  results: Result[];
  events?: { commandId: string; revision: number; type: "move" | "turn" | "rename-story" | "interact" }[];
};

export function readSnapshot(value: unknown): Snapshot {
  if (!validateSnapshot(value)) throw new Error("دادهٔ جهان نامعتبر است یا نسخهٔ آن پشتیبانی نمی‌شود.");
  readScene(value.scene);
  if (value.journey) {
    const journey = readJourney(value.journey);
    if (`trip-${journey.id}` !== value.scene.id || value.scene.packId !== "custom" || value.scene.mode !== "story")
      throw new Error("شناسهٔ سفر با جهان مطابقت ندارد.");
  }
  if (value.scene.packId !== "custom" && Object.values(value.player.position).some((coordinate) => Math.abs(coordinate) > 9)) {
    throw new Error("جای بازیکن خارج از محدودهٔ این صحنه است.");
  }
  if (value.events?.some((event, index, events) => event.revision > value.revision ||
      (index > 0 && events[index - 1].revision >= event.revision) ||
      events.findIndex((previous) => previous.commandId === event.commandId) !== index)) {
    throw new Error("تاریخچهٔ فرمان‌های جهان نامعتبر است.");
  }
  return value;
}
