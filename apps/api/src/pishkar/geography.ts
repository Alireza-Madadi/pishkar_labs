import type { Anchor } from "../../../../packages/contracts/src/atlas";

type Coord = { lat: number; lon: number };
type Page = { pageid: number; extract?: string; coordinates?: Coord[] };
type Nearby = Coord & { title: string; dist: number };

async function wiki<T>(lang: string, query: Record<string, string>): Promise<T> {
  const params = new URLSearchParams({ action: "query", format: "json", ...query });
  const response = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`, {
    signal: AbortSignal.timeout(3500), redirect: "error", headers: { "user-agent": "PishkarLabs/0.1 (https://pishkar.cloud/labs)" }
  });
  if (!response.ok) throw Error("Reference unavailable");
  return (await response.json() as { query: T }).query;
}

async function nearby(lang: string, p: Coord): Promise<Anchor[]> {
  const { geosearch } = await wiki<{ geosearch: Nearby[] }>(lang, { list: "geosearch", gscoord: `${p.lat}|${p.lon}`,
    gsradius: "10000", gslimit: "50" });
  const entries = geosearch.filter((e) => e.dist > 10 && e.dist <= 10000 && e.title.length < 90);
  if (entries.length < 6) return [];
  const radians = Math.PI / 180;
  return Array.from({ length: 6 }, (_, i) => {
    const target = entries[Math.round((entries.length - 1) * i / 5)];
    const from = p.lat * radians, to = target.lat * radians, d = (target.lon - p.lon) * radians;
    const bearing = Math.atan2(Math.sin(d) * Math.cos(to),
      Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(d));
    return { label: target.title, distance: target.dist, bearing };
  });
}

export async function reference(subject: string) {
  const term = subject.split(/[،,؛\n]/)[0].trim();
  if (!/^[\p{L}\p{N} ()‌-]{2,89}$/u.test(term)) return;
  const lang = /[آ-ی]/.test(term) ? "fa" : "en";
  const { pages } = await wiki<{ pages: Record<string, Page> }>(lang, { prop: "extracts|coordinates", explaintext: "1",
    exchars: "1200", redirects: "1", titles: term });
  const page = Object.values(pages)[0];
  if (!page?.extract || !Number.isSafeInteger(page.pageid)) return;
  const point = page.coordinates?.[0];
  const anchors = point ? await nearby(lang, point).catch(() => []) : [];
  return { url: `https://${lang}.wikipedia.org/?curid=${page.pageid}`, text: page.extract.slice(0, 1200), anchors };
}
