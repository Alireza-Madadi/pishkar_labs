import { readScene, type Scene } from "./scene";

export function readStoryProposal(value: unknown): Scene {
  const scene = readScene(value);
  if (scene.mode !== "story" || !["story", "custom"].includes(scene.packId)) {
    throw new Error("پیشنهاد مدل مجاز به تغییر صحنهٔ علمی نیست.");
  }
  return scene;
}
