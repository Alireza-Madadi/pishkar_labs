export const timbres = ["wind", "bell", "steps", "water", "spark", "pulse"] as const;
export const landscapes = ["city", "land", "cosmos", "ocean", "microscopic"] as const;
export const instruments = ["pendulum", "wave", "fall"] as const;
export type Anchor = { label: string; distance: number; bearing: number };
export type Site = {
  name: string; sound: typeof timbres[number]; height: number; level: number;
  quantity: string; raise: string; lower: string; high: string; low: string;
  link: number; direction: "same" | "opposite"; reason: string;
};
export type Atlas = {
  title: string; mission: string; landscape: typeof landscapes[number];
  instrument: typeof instruments[number]; sites: Site[]; anchors?: Anchor[];
};

const text = { type: "string" };
const strict = (properties: Record<string, object>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false
});
const site = strict({
  name: text, sound: { type: "string", enum: timbres }, height: { type: "integer", minimum: -5, maximum: 5 },
  level: { type: "integer", minimum: 10, maximum: 90 }, quantity: text, raise: text, lower: text, high: text, low: text,
  link: { type: "integer", minimum: 1, maximum: 6 }, direction: { type: "string", enum: ["same", "opposite"] }, reason: text
});
export const atlasSchema = strict({
  title: text, mission: text, landscape: { type: "string", enum: landscapes },
  instrument: { type: "string", enum: instruments }, sites: { type: "array", minItems: 6, maxItems: 6, items: site }
});

export function valid(condition: unknown): asserts condition {
  if (!condition) throw new Error("دادهٔ سفر معتبر نیست.");
}

function fields(input: unknown, schema: ReturnType<typeof strict>) {
  valid(input && typeof input === "object" && !Array.isArray(input));
  valid(Object.keys(input).length === schema.required.length);
  for (const [key, property] of Object.entries(schema.properties)) {
    valid(Object.hasOwn(input, key));
    const value = (input as Record<string, unknown>)[key];
    if (property === text) valid(typeof value === "string" && value.trim() && value.length <= 280);
    if ("enum" in property) valid((property.enum as unknown[]).includes(value));
    if ("minimum" in property && "maximum" in property) valid(typeof value === "number" && Number.isInteger(value) &&
      value >= Number(property.minimum) && value <= Number(property.maximum));
  }
}

export function readAtlas(input: unknown): Atlas {
  valid(input && typeof input === "object");
  const { anchors, ...body } = input as Atlas;
  fields(body, atlasSchema);
  if (anchors !== undefined) {
    valid(Array.isArray(anchors) && anchors.length === 6);
    for (const a of anchors) valid(a && typeof a.label === "string" && a.label.length > 0 && a.label.length < 90 &&
      Number.isFinite(a.distance) && a.distance > 0 && a.distance <= 10000 &&
      Number.isFinite(a.bearing) && Math.abs(a.bearing) <= Math.PI);
  }
  const atlas = input as Atlas;
  valid(Array.isArray(atlas.sites) && atlas.sites.length === 6);
  atlas.sites.forEach((s, i) => {
    fields(s, site);
    valid(s.link !== i + 1 && s.name.length <= 90);
  });
  valid(new Set(atlas.sites.map((s) => s.name.trim())).size === 6);
  return atlas;
}
