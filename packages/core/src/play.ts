import { checkWorld, mergeEntities, paths, readChapter, type Chapter, type Choice, type Entity } from "../../contracts/src/play";

type Point = Pick<Entity, "x" | "y" | "z">;
export const commands = ["w", "a", "s", "d", "q", "e", "next", "prev", "r", "g", "use", "drop", "leave", "inspect", "wait",
  "start", "pause", "options", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
export type Command = typeof commands[number];
type Turn = { action: string; chapter: Chapter };
type Move = Command | Turn | number;
export type Recording = { version: 1; subject: string; initial: Chapter; moves: Move[] };
export type Game = ReturnType<typeof begin>;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);
const headings = ["north", "east", "south", "west"];

export function begin(subject: string, initial: Chapter) {
  checkWorld(initial);
  const entities = structuredClone(initial.entities);
  const seat = entities.find(e => e.name === initial.seat);
  const game = {
    ...initial, entities, x: seat?.x ?? 0, y: seat?.y ?? 0, z: seat?.z ?? 0, yaw: 0, tick: 0, chapter: 1, selected: "",
    running: false, started: false, beat: 0, elapsed: 0, serial: 0, phaseId: 0, goal: initial.beats?.[0].goal ?? initial.goal,
    riding: seat?.name ?? "", hand: "", cue: "idle", message: initial.scene,
    followers: new Set<string>(), progress: new Map<string, number>(), log: [initial.scene],
    recording: { version: 1, subject, initial, moves: [] } as Recording
  };
  attach(game);
  return game;
}

function attach(game: Game) {
  for (const e of game.entities) {
    const parent = e.owner ? game.entities.find(p => p.name === e.owner) :
      e.name === game.hand || e.name === game.riding ? game : undefined;
    if (parent) Object.assign(e, { x: parent.x, y: parent.y ?? 0, z: parent.z });
  }
}

export function nearby(game: Game) {
  return game.entities.filter(e => e.name !== game.hand && e.name !== game.riding)
    .sort((a, b) => distance(a, game) - distance(b, game));
}

export function locate(game: Game, e: Entity) {
  if (e.owner === game.riding && game.riding) return `${e.name}, within reach`;
  const angle = Math.atan2(e.x - game.x, e.z - game.z) * 180 / Math.PI;
  const side = ["ahead", "ahead-right", "right", "behind-right", "behind", "behind-left", "left", "ahead-left"][Math.round((angle - game.yaw + 720) / 45) % 8];
  const dy = (e.y ?? 0) - game.y;
  const vertical = dy ? `, ${Math.abs(dy)} m ${dy > 0 ? "higher" : "lower"}` : "";
  return `${e.name}, ${e.x === game.x && e.z === game.z ? "right here" : `${+distance(e, game).toFixed(1)} m ${side}`}${vertical}`;
}

export function position(game: Game) {
  const facing = headings[Math.round(game.yaw / 90) % 4];
  return `East ${game.x}, north ${game.z}, altitude ${game.y} m, facing ${facing}; hand: ${game.hand || "empty"}; ${game.riding ? `riding ${game.riding}` : "on foot"}`;
}

export function choices(game: Game) {
  return game.beats?.[game.beat].choices ?? [];
}

export function context(game: Game, action: string) {
  return [
    `Requested action: ${action}`, position(game), `Elapsed time ${game.tick} s; goal: ${game.goal}`,
    `Selected target: ${game.selected || nearby(game)[0]?.name || "none"}`,
    `Environment: ${game.ambience}; choices: ${choices(game).map(c => c.label).join(", ")}`,
    `History: ${game.log.join("\n").slice(-2400)}`,
    ...game.entities.map(e => `${e.name} ${e.kind} (${e.x},${e.y ?? 0},${e.z}) ${e.owner ? `attached to ${e.owner}` : ""} ${e.kind === "door" ? game.progress.get(e.name) ? "open" : "closed" : ""} ${e.description.slice(0, 70)}`)
  ].join("\n").slice(0, 8000);
}

function blocked(game: Game, e: Entity) {
  if (e.owner) return e.owner === game.riding ? "" : `${e.name} belongs to ${e.owner}.`;
  if (game.y > 0 || (e.y ?? 0) > 0) return "You cannot reach that directly at this altitude.";
  if (distance(game, e) > 1.5) return `Too far away; ${locate(game, e)}.`;
  if (game.riding && e.kind !== "person") return "You cannot reach outside from this seat.";
  return "";
}

export function unavailable(game: Game, c: Choice) {
  const target = game.entities.find(e => e.name === c.target);
  if (c.target !== "self") {
    if (!target) return "The target is not in this scene.";
    const reason = blocked(game, target);
    if (reason) return reason;
  }
  if (c.requires && game.hand !== c.requires) return `You need ${c.requires}.`;
  if (c.action === "take" && game.hand) return `Your hands are full; ${game.hand}.`;
  if (c.action === "board" && game.riding) return "You cannot ride two things at once.";
  if (c.action === "open" && game.progress.get(c.target)) return "It is already open.";
  if (c.action === "close" && !game.progress.get(c.target)) return "It is already closed.";
  return "";
}

function transition(game: Game, next: number) {
  game.phaseId++;
  game.beat = next;
  game.elapsed = 0;
  game.goal = game.beats?.[next].goal ?? game.goal;
}

function choose(game: Game, c: Choice) {
  const reason = unavailable(game, c);
  if (reason) return reason;
  if (c.action) {
    const directions = { left: "a", right: "d", forward: "w", back: "s" } as const;
    if (c.action === "open" || c.action === "close" || c.action === "take" || c.action === "board") {
      const result = use(game, game.entities.find(e => e.name === c.target)!);
      if (game.cue === "idle") return result;
    } else {
      const result = walk(game, directions[c.action]);
      if (game.cue === "idle") return result;
    }
  }
  transition(game, c.next);
  game.cue = c.cue ?? (game.cue === "idle" ? "talk" : game.cue);
  return `${c.label}; ${c.result}`;
}

function use(game: Game, e: Entity) {
  const reason = blocked(game, e);
  if (reason) return reason;
  if (e.kind === "mount") {
    if (!e.boardable) return "You do not have permission to board it.";
    if (game.riding) return "You cannot ride two things at once.";
    game.riding = e.name;
    game.x = e.x;
    game.z = e.z;
    game.selected = "";
    game.cue = "ride";
    return `You mounted ${e.name}.`;
  }
  if ((e.kind === "tool" || e.kind === "item") && e.portable && !e.owner) {
    if (game.hand) return `Put ${game.hand} down first.`;
    game.hand = e.name;
    game.selected = "";
    game.cue = "take";
    return `You picked up ${e.name}.`;
  }
  if (e.kind === "door") {
    const open = !game.progress.get(e.name);
    if (!open && !distance(e, game)) return "Step back from the threshold first.";
    game.progress.set(e.name, Number(open));
    game.cue = "open";
    return `${e.name} is now ${open ? "open" : "closed"}.`;
  }
  if (e.kind === "person") game.cue = "talk";
  return `${e.name}; ${e.description}`;
}

function closed(game: Game, p: Point) {
  return game.entities.find(e => e.kind === "door" && !game.progress.get(e.name) && distance(e, p) === 0);
}

function walk(game: Game, cmd: Command, target?: Entity) {
  if (game.y || (game.riding && game.entities.some(e => e.owner === game.riding && e.kind === "control")))
    return "You are at the controls; use the choices available in this moment.";
  const direction = (game.yaw / 90 + "wdsa".indexOf(cmd) + 4) % 4;
  let dx = [0, 1, 0, -1][direction], dz = [1, 0, -1, 0][direction];
  if (cmd === "g") {
    if (!target || target.y) return "There is no ground route to that target.";
    if (distance(target, game) <= 1) return "You have already reached it.";
    dx = Math.sign(target.x - game.x);
    dz = dx ? 0 : Math.sign(target.z - game.z);
  }
  const x = game.x + dx, z = game.z + dz;
  if (Math.max(Math.abs(x), Math.abs(z)) > 20) return "You have reached the edge of the scene.";
  const door = closed(game, { x, z });
  if (door) return `${door.name} is closed.`;
  const obstacle = game.entities.find(e => (e.kind === "person" || e.kind === "mount") && !distance(e, { x, z }));
  if (obstacle) return `${obstacle.name} is in your way.`;
  for (const e of game.entities) if (game.followers.has(e.name) && distance(e, game) <= 1.5)
    Object.assign(e, { x: game.x, z: game.z });
  game.x = x;
  game.z = z;
  game.cue = game.riding ? "ride" : "walk";
  attach(game);
  const closest = game.selected ? target : nearby(game)[0];
  return `${x}, ${z}; ${closest ? locate(game, closest) : "nothing nearby."}`;
}

function act(game: Game, cmd: Command) {
  const list = nearby(game);
  const index = list.findIndex(e => e.name === game.selected);
  const target = list[Math.max(0, index)];
  if (cmd === "options") {
    const options = choices(game).map((c, i) => `${i + 1}. ${c.label} ${unavailable(game, c)}`);
    return options.join("; ") || "No special choices right now. Press T to write what happens next.";
  }
  if (cmd === "r") {
    game.cue = "radar";
    return list.slice(0, 8).map(e => locate(game, e)).join("; ") || "Nothing nearby.";
  }
  if (cmd === "q" || cmd === "e") {
    game.yaw = (game.yaw + (cmd === "q" ? 270 : 90)) % 360;
    return position(game);
  }
  if (cmd === "leave" || cmd === "drop") {
    if (game.y) return "You cannot do that at this altitude.";
    const key = cmd === "leave" ? "riding" : "hand";
    if (!game[key]) return key === "hand" ? "Your hands are empty." : "You are on foot.";
    game[key] = "";
    game.cue = "drop";
    return position(game);
  }
  if ("wasdg".includes(cmd)) return walk(game, cmd, target);
  if (Number(cmd)) {
    const c = choices(game)[Number(cmd) - 1];
    return c ? choose(game, c) : "There is no choice with that number.";
  }
  if (cmd === "use") {
    const c = index < 0 ? choices(game).find(c => !unavailable(game, c)) : choices(game).find(c => c.target === target.name);
    if (c && !(c.requires === target?.name && game.hand !== c.requires)) return choose(game, c);
  }
  if (!target) return "Nothing is nearby.";
  if (cmd === "next" || cmd === "prev") {
    const next = list[(index + (cmd === "next" ? 1 : index < 0 ? 0 : -1) + list.length) % list.length];
    game.selected = next.name;
    const labels = choices(game).filter(c => c.target === next.name).map(c => c.label);
    return `${locate(game, next)}. ${next.description} ${labels.join(", ")}`;
  }
  if (cmd === "inspect") return `${locate(game, target)}. ${target.description}`;
  return use(game, target);
}

function announce(game: Game, message: string) {
  game.message = message;
  game.serial++;
  game.log = [...game.log, `${game.tick} s; ${message}`].slice(-60);
}

function clock(game: Game, seconds: number) {
  for (let i = 0; i < seconds; i++) {
    game.tick++;
    const beat = game.beats?.[game.beat];
    if (!beat?.after) {
      game.tick += seconds - i - 1;
      return;
    }
    for (const move of paths(beat)) {
      const actor = game.entities.find(e => e.name === move.actor)!;
      const y = actor.y ?? 0;
      const step = { x: actor.x, y, z: actor.z };
      if (actor.kind === "mount" && move.y !== y) step.y += Math.sign(move.y - y);
      else if (actor.x !== move.x) step.x += Math.sign(move.x - actor.x);
      else step.z += Math.sign(move.z - actor.z);
      if ((actor.name === game.riding || distance(game, step) > 0) && !closed(game, step) &&
          !game.entities.some(e => e !== actor && (e.kind === "person" || e.kind === "mount") && !distance(e, step))) {
        Object.assign(actor, step);
        if (actor.name === game.riding) Object.assign(game, step);
      }
    }
    attach(game);
    if (++game.elapsed >= beat.after) {
      transition(game, beat.next);
      game.cue = beat.cue ?? "talk";
      announce(game, beat.event);
    }
  }
}

function continueStory(game: Game, { chapter, action }: Turn) {
  if (chapter.scene === game.scene) throw Error("Invalid continuation");
  game.entities = mergeEntities(game.entities, chapter).map(e => ({ ...e }));
  if (chapter.beats) {
    game.beats = chapter.beats;
    transition(game, 0);
  }
  for (const { target, change, memory } of chapter.effects ?? []) {
    const e = game.entities.find(e => e.name === target);
    if (!e) continue;
    if (change === "open" || change === "close") {
      if (e.kind !== "door" || blocked(game, e) || (change === "close" && !distance(game, e))) continue;
      game.progress.set(target, Number(change === "open"));
    } else {
      if (e.kind !== "person") continue;
      if (change === "ally") game.followers.add(target);
      else game.followers.delete(target);
    }
    e.description = `${memory} ${e.description}`.slice(0, 800);
  }
  game.chapter++;
  game.goal = chapter.beats?.[0].goal ?? chapter.goal;
  game.event = chapter.event;
  game.scene = chapter.scene;
  game.ambience = chapter.ambience;
  game.cue = "talk";
  game.log.push(action);
  announce(game, chapter.scene);
}

export function advance(before: Game, move: Move): Game {
  if (typeof move === "number" && (!before.running || !Number.isSafeInteger(move) || move < 1)) return before;
  const moves = [...before.recording.moves];
  const game = {
    ...before, entities: before.entities.map(e => ({ ...e })), log: [...before.log],
    followers: new Set(before.followers), progress: new Map(before.progress), recording: { ...before.recording, moves }
  };
  const last = moves.at(-1);
  if (typeof move === "number" && typeof last === "number") moves[moves.length - 1] = last + move;
  else moves.push(move);
  if (typeof move === "number") clock(game, move);
  else if (move === "start" || move === "pause") {
    game.running = move === "start";
    game.started = true;
    game.cue = "idle";
    announce(game, game.running ? `Time is running. ${game.goal}` : "Time is paused.");
  } else if (!game.running && !(typeof move === "string" && ["r", "inspect", "next", "prev", "q", "e", "options"].includes(move))) {
    return before;
  } else if (typeof move === "object") continueStory(game, move);
  else if (move === "wait") {
    const serial = game.serial;
    clock(game, 1);
    if (game.serial === serial) announce(game, "One second passed.");
  } else {
    game.cue = "idle";
    announce(game, act(game, move));
  }
  attach(game);
  return game;
}

export function save(game: Game, now: number) {
  return JSON.stringify({ ...game.recording, savedAt: now });
}

export function replay(text: string, now?: number) {
  if (text.length > 524288) throw Error("Oversized recording");
  const data = JSON.parse(text);
  if (data && !Object.hasOwn(data, "version") && Array.isArray(data.beats)) {
    const chapter = readChapter(data);
    return begin(chapter.title, chapter);
  }
  if (data.version !== 1 || typeof data.subject !== "string" || !data.subject.trim() || data.subject.length > 1200 ||
      !Array.isArray(data.moves) || data.moves.length > 10000) throw Error("Invalid recording");
  let game = begin(data.subject, readChapter(data.initial));
  if (!game.beats && data.moves.length && data.moves[0] !== "start") game = advance(game, "start");
  let duration = 0;
  for (const move of data.moves) {
    if (typeof move === "number" && Number.isSafeInteger(move) && move > 0 && (duration += move) <= 604800) game = advance(game, move);
    else if (commands.includes(move)) game = advance(game, move);
    else if (typeof move?.action === "string" && move.action.length <= 800)
      game = advance(game, { action: move.action, chapter: readChapter(move.chapter) });
    else throw Error("Invalid move");
  }
  if (game.running && now && Number.isSafeInteger(data.savedAt)) {
    const seconds = Math.min(3600, 604800 - duration, Math.floor((now - data.savedAt) / 1000));
    if (seconds > 0) game = advance(game, seconds);
  }
  return game;
}
