import { readJourney, type Journey } from "../../../../packages/core/src/expedition";
import { valid } from "../../../../packages/contracts/src/atlas";

const prefix = "labs:journey:1:";
export function archive() {
  const list: Journey[] = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue;
    try { list.push(readJourney(JSON.parse(localStorage.getItem(key)!))); }
    catch { continue; }
  }
  return list;
}

export function saveJourney(j: Journey) {
  localStorage.setItem(prefix + j.id, JSON.stringify(readJourney(j)));
}

export async function importJourney(file: File) {
  valid(file.size < 1_000_000);
  const j = readJourney(JSON.parse(await file.text()));
  return { ...j, id: crypto.randomUUID(), parent: null };
}
