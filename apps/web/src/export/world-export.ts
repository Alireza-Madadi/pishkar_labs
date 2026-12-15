import type { Snapshot } from "../../../../packages/contracts/src/snapshot";

export function download(name: string, data: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function exportReport(world: Snapshot, english: boolean) {
  const doc = document.implementation.createHTMLDocument(world.scene.title);
  doc.documentElement.lang = english ? "en" : "fa";
  doc.documentElement.dir = english ? "ltr" : "rtl";
  const heading = doc.createElement("h1");
  heading.textContent = world.scene.title;
  const main = doc.createElement("main");
  doc.body.append(main);
  main.append(heading);
  for (const [title, lines] of [
    [english ? "Objects" : "اشیا", world.scene.entities.map((entity) => `${entity.label}: ${entity.position.join(", ")} m ${entity.description ?? ""}`)],
    [english ? "Experiment results" : "نتیجهٔ آزمایش‌ها", world.results.map((result) => `${result.name}: ${result.input} — ${result.value} — ${result.source}`)]
  ] as const) {
    const section = doc.createElement("h2");
    section.textContent = title;
    const list = doc.createElement("ul");
    for (const line of lines) {
      const item = doc.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    main.append(section, list);
  }
  download("world-report.html", new Blob([`<!doctype html>\n${doc.documentElement.outerHTML}`], { type: "text/html;charset=utf-8" }));
}
