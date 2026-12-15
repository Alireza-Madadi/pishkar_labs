import { authoredEntity, authoredScene, numberFromText, type AuthoredKind } from "./authoring";
import type { Emitter, Scene, Vec3 } from "../../contracts/src/scene";

export const sounds = {
  beacon: ["زنگ", "bell"], wind: ["باد", "wind"], footsteps: ["قدم", "steps"],
  spark: ["جرقه", "spark"], boil: ["حباب", "bubbles"], hooves: ["تاخت", "gallop"]
} as const;

export function emitter(effect: Emitter["effect"], gain = 0.6): Emitter {
  return { effect, gain, offset: [0, 0, 0], refDistance: 2, maxDistance: 80, occlusion: true };
}

function kindOf(label: string): AuthoredKind {
  if (/کلید|حسگر|switch|sensor/i.test(label)) return "switch";
  if (/دیوار|مانع|wall|barrier/i.test(label)) return "barrier";
  if (/هدف|دروازه|goal|gate/i.test(label)) return "goal";
  if (/یادداشت|note/i.test(label)) return "note";
  if (/زنگ|bell/i.test(label)) return "beacon";
  return "scenery";
}

const directives = {
  at: "مکان", velocity: "سرعت", gravity: "گرانش", bounce: "جهش", sound: "صدا",
  radius: "شعاع", sensor: "ردیابی", control: "وابسته", message: "پیام"
};

export function draftStory(description: string, id: string, english: boolean, mode: Scene["mode"] = "story") {
  const lines = description.trim().split(/[\n؛;]+/).filter((line) => line.trim());
  if (!lines.length || lines.length > 256) throw Error(english ? "Use 1–256 lines." : "یک تا ۲۵۶ سطر بنویسید.");
  const parts = lines.flatMap((line) => line.includes("=") ? [line] : line.split(/[,،]|\s+(?:و|and|with|با)\s+/i));
  const names = parts.map((line) => line.split("|")[0].trim().replace(/^(?:یک|an?|the)\s+/i, ""));
  const entities = parts.map((line, i) => {
    const fail = (): never => { throw Error(english ? `Check object ${i + 1}: ${line}` : `شیء ${i + 1} را بررسی کنید: ${line}`); };
    const label = names[i];
    if (!label || label.length > 120) fail();
    const kind = kindOf(label);
    const x = /چپ|left/i.test(label) ? -3 : /راست|right/i.test(label) ? 3 : 0;
    const item = authoredEntity(`draft-${i + 1}`, label, kind, [x, /بالا|above/i.test(label) ? 3 : 0,
      (/پشت|behind/i.test(label) ? 1 : -1) * (2 + 2 * i)], kind === "barrier" ? [2, 2, 0.25] : [1, 1, 1],
      /گوی|توپ|کره|ball|orb/i.test(label) ? "sphere" : "box");
    const effects = Object.keys(sounds) as Emitter["effect"][];
    const inferred = effects.find((effect) => sounds[effect].some((word) => label.toLowerCase().split(/\s+/).includes(word)));
    if (inferred) item.audio = emitter(inferred);
    for (const field of line.split("|").slice(1)) {
      const [key, value] = field.split(/=(.*)/s).map((s) => s.trim());
      const action = Object.entries(directives).find(([en, fa]) => en === key || fa === key)?.[0];
      if (!value) fail();
      if (action === "at" || action === "velocity") {
        const vec = value.split(/[,،]/).map(numberFromText);
        if (vec.length !== 3 || !vec.every(Number.isFinite)) fail();
        if (action === "at") item.position = vec as Vec3;
        else [item.state.vx, item.state.vy, item.state.vz] = vec;
      } else if (action === "gravity" || action === "bounce" || action === "radius") {
        item.state[action] = numberFromText(value);
      } else if (action === "sound") {
        const effect = effects.find((effect) => sounds[effect].some((word) => word === value)) ?? fail();
        item.audio = emitter(effect);
      } else if (action === "message") item.description = value;
      else if (action === "control" || action === "sensor") {
        const target = names.indexOf(value);
        if (target < 0 || target === i || target !== names.lastIndexOf(value)) fail();
        item.state[action === "control" ? "switch" : "sensor"] = `draft-${target + 1}`;
      } else fail();
    }
    return item;
  });
  return authoredScene(`story-${id}`, names.join("، ").slice(0, 160), mode, entities);
}
