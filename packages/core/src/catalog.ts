export type CatalogItem = { id: string; label: string; category: string };

export const catalog: CatalogItem[] = [
  { id: "water", label: "آب", category: "مواد" },
  { id: "salt", label: "نمک", category: "مواد" },
  { id: "copper", label: "مس", category: "مواد" },
  { id: "iron", label: "آهن", category: "مواد" },
  { id: "unknown", label: "ماده ناشناخته", category: "مواد" },
  { id: "breadboard", label: "برد آزمایش", category: "الکترونیک" },
  { id: "circuit-board", label: "برد مدار چاپی", category: "الکترونیک" },
  { id: "resistor", label: "مقاومت", category: "الکترونیک" },
  { id: "battery", label: "باتری", category: "الکترونیک" },
  { id: "led", label: "چراغ ال‌ای‌دی", category: "الکترونیک" },
  { id: "wire", label: "سیم", category: "الکترونیک" },
  { id: "beaker", label: "بشر آزمایشگاهی", category: "ابزار" },
  { id: "thermometer", label: "دماسنج", category: "ابزار" },
  { id: "plant", label: "گیاه", category: "اشیا" },
  { id: "ball", label: "توپ", category: "اشیا" }
];

export function searchCatalog(query: string): CatalogItem[] {
  const term = query.trim().replace(/ي/g, "ی").replace(/ك/g, "ک");
  return catalog.filter((item) => `${item.label} ${item.category}`.replace(/ي/g, "ی").replace(/ك/g, "ک").includes(term));
}
