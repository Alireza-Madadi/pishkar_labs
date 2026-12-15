import { authoredKinds, readScene, type Scene, type SceneEntity, type Vec3 } from "../../contracts/src/scene";

export type AuthoredKind = typeof authoredKinds[number];
export const kindLabels: Record<AuthoredKind, [string, string]> = {
  scenery: ["سازه", "Structure"], barrier: ["مانع", "Barrier"], beacon: ["منبع صدا", "Beacon"],
  note: ["یادداشت", "Note"], switch: ["کلید", "Switch"], goal: ["هدف", "Goal"], portal: ["گذرگاه", "Portal"],
  workshop: ["کارگاه مواد", "Materials station"], stable: ["ورودی پیست", "Track entrance"]
};

export function authoredScene(id: string, title: string, mode: Scene["mode"], entities: SceneEntity[] = []): Scene {
  return readScene({
    schemaVersion: 1, id, title: title.trim(), mode, packId: "custom", packVersion: "1.0.0",
    seed: 0, spawn: { position: [0, 0, 0], yawRad: 0 }, entities
  });
}

export function numberFromText(value: string) {
  const normal = value.trim().replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15)).replace("٫", ".");
  return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(normal) ? Number(normal) : NaN;
}

export function authoredEntity(id: string, label: string, kind: AuthoredKind, position: Vec3, size: Vec3,
  shape: SceneEntity["shape"], description = ""): SceneEntity {
  return {
    id, kind, label: label.trim(), description: description.trim(), position, yawRad: 0,
    shape: kind === "barrier" ? "box" : shape, size, state: {},
    ...(kind === "beacon" ? { audio: { effect: "beacon", offset: [0, 0, 0], gain: 0.6,
      refDistance: 1, maxDistance: 50, occlusion: true } } : {})
  };
}

export function sceneFromLines(id: string, title: string, mode: Scene["mode"], text: string, english: boolean) {
  const entities: SceneEntity[] = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue;
    const [label, type, coordinates, description = "", ...extra] = raw.split("|").map((part) => part.trim());
    const kind = authoredKinds.find((key) => key === type?.toLowerCase() ||
      kindLabels[key].some((label) => label.toLowerCase() === type?.toLowerCase()));
    const position = coordinates?.split(/[,،]/).map(numberFromText);
    if (!label || label.length > 120 || !kind || position?.length !== 3 ||
        !position.every((coordinate) => Number.isFinite(coordinate) && Math.abs(coordinate) <= 10000) ||
        description.length > 800 || extra.length || entities.length >= 256) {
      throw new Error(english ? `Check line ${index + 1}: name | type | X,Y,Z | optional description.`
        : `خط ${index + 1} را بررسی کنید: نام | نوع | X,Y,Z | توضیح اختیاری.`);
    }
    entities.push(authoredEntity(`object-${index + 1}`, label, kind, position as Vec3,
      kind === "barrier" ? [2, 2, 0.25] : [1, 1, 1], kind === "beacon" ? "sphere" : "box", description));
  }
  if (!entities.length) throw new Error(english ? "Write at least one object." : "دست‌کم یک شیء بنویسید.");
  return authoredScene(id, title, mode, entities);
}
