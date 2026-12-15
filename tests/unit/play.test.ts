import { expect, test } from "vitest";
import { advance, begin, context, replay, save, type Game } from "../../packages/core/src/play";
import { readChapter, type Chapter } from "../../packages/contracts/src/play";
import { tide } from "../tide";

const start = (chapter: Chapter = tide) => advance(begin("pier", readChapter(chapter)), "start");
const restore = (game: Game) => replay(JSON.stringify(game.recording));

test("preview, real elapsed time, branching and compact deterministic saves", () => {
  const preview = begin("pier", tide);
  expect(advance(preview, 60)).toBe(preview);
  expect(advance(preview, "use")).toBe(preview);
  const idle = advance(advance(start(), 7), 5);
  expect(idle.entities[1]).toMatchObject({ x: -1, z: 1 });
  expect(idle.recording.moves).toEqual(["start", 12]);
  expect(advance(idle, 40).goal).toContain("safe");
  expect(advance(start(), "use").beat).toBe(2);
  expect(advance(start(), "2").beat).toBe(3);
  const paused = advance(idle, "pause");
  expect(advance(paused, 60)).toBe(paused);
  expect(restore(paused)).toEqual(paused);
  expect(advance(advance(paused, "start"), 3).beat).toBe(4);
  expect(replay(save(idle, 1000), 4000).beat).toBe(4);
  expect(replay(save(paused, 1000), 60000)).toEqual(paused);
});

test("a bout begins without input; two actors move, a sidestep branches but a blocked step cannot", () => {
  const game = start({ ...tide, entities: [
    { name: "Referee", kind: "person", x: -3, z: 2, description: "Beside the rope" },
    { name: "Opponent", kind: "person", x: 0, z: 4, description: "Facing forward" },
    { name: "Whistle", kind: "item", owner: "Referee", x: 0, z: 0, description: "Metal" }
  ], beats: [
    { after: 5, event: "Opening bell", next: 1, choices: [], paths: [
      { actor: "Referee", x: -1, y: 0, z: 0 }, { actor: "Opponent", x: 0, y: 0, z: 0 }
    ] },
    { after: 10, event: "End", next: 2, choices: [
      { label: "Sidestep", target: "self", action: "left", result: "You broke free", next: 2 },
      { label: "Turn", target: "self", action: "right", result: "Beside the rope", next: 2 }
    ] },
    { after: 0, event: "End", next: 2, choices: [] }
  ] });
  const active = advance(game, 5);
  expect(active.message).toBe("Opening bell");
  expect(active.entities[1].z).toBe(1);
  expect(active.entities[2]).toMatchObject({ x: -1, z: 0 });
  expect(advance({ ...active, selected: "Whistle" }, "use").hand).toBe("");
  expect(advance(active, "1")).toMatchObject({ beat: 1, x: 0 });
  expect(advance(active, "2")).toMatchObject({ beat: 2, x: 1 });
});

test("the second rhythm leads to different endings for silence and a timely report", () => {
  const second = advance(start(), 51);
  expect(second.beat).toBe(6);
  expect(advance(second, 37).beat).toBe(9);
  const rescue = advance(advance(second, "1"), 10);
  expect(rescue.beat).toBe(10);
  expect(restore(rescue)).toEqual(rescue);
});

test("owned objects do not transfer, but portable tools unlock choices", () => {
  const held = advance(advance(start(), "2"), "1");
  expect(held.message).toContain("need");
  const selected = advance(advance(held, "next"), "next");
  const picked = advance(selected, "use");
  expect(picked.hand).toBe("Life ring");
  expect(advance(picked, "1").beat).toBe(6);
  const referee = start({ ...tide, entities: [...tide.entities, { name: "Whistle", kind: "tool", owner: "Nastaran", x: 0, z: 0, portable: true, description: "Metal" }] });
  expect(advance({ ...referee, selected: "Whistle" }, "use").message).toContain("belongs to");
});

test("attached controls follow a moving seat, no boarding or walking at altitude", () => {
  const cabin = start({ ...tide, seat: "Empty boat", entities: tide.entities.map(e => e.kind === "mount" ? { ...e, y: 80 } :
    e.kind === "control" ? { ...e, owner: "Empty boat" } : e).concat([{ kind: "mount", x: 4, y: 80, z: 7, boardable: true, name: "Other craft", description: "Nearby" }]),
    beats: tide.beats!.map((b, i) => i ? b : { ...b, move: { actor: "Empty boat", x: 5, y: 81, z: 6 } }) });
  const game = advance(cabin, 2);
  expect(game).toMatchObject({ x: 5, y: 81, z: 6 });
  expect(game.entities[0]).toMatchObject({ x: 5, y: 81, z: 6 });
  expect(advance(game, "use")).toMatchObject({ hand: "", beat: 2 });
  for (const cmd of ["leave", "g", "w", "use"] as const)
    expect(advance({ ...game, selected: "Other craft" }, cmd)).toMatchObject({ riding: "Empty boat", x: 5, y: 81, z: 6 });
  expect(restore(game)).toEqual(game);
});

test("closed doors block movement, remote effects and elevated controls cannot bypass reach", () => {
  const game = start({ ...tide, entities: [...tide.entities, { name: "Door", kind: "door", description: "Closed", x: 0, z: 2 }] });
  const scene = "Door is too far away.";
  const next = advance(game, { action: "Open it", chapter: { ...tide, scene, entities: [], effects: [{ target: "Door", change: "open", memory: "Open" }] } });
  expect(advance(advance(next, "w"), "w").z).toBe(1);
  expect(restore(next)).toEqual(next);
  expect(context(next, "Hello")).toContain("Door door");
  expect(advance({ ...game, selected: "Lantern" }, "g").message).toContain("ground route");
});

test("rejects scripts, absent actors, invalid edges and time bombs", () => {
  for (const edit of [{ next: 999 }, { after: -1 }, { move: { actor: "Absent", x: 0, y: 0, z: 0 } }, { cue: "https://bad" },
    { signal: { source: "Nastaran", notes: [22000], label: "Invalid" } }])
    expect(() => start({ ...tide, beats: [{ ...tide.beats![0], ...edit }, ...tide.beats!.slice(1)] } as Chapter)).toThrow();
  expect(() => readChapter({ ...tide, entities: [{ ...tide.entities[0], color: "url(bad)" }] })).toThrow();
  expect(() => replay(JSON.stringify({ ...start().recording, moves: ["start", 1e12] }))).toThrow();
});
