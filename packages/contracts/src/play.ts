const ambiences = ["castle", "aircraft", "forest", "sea", "city", "lab"] as const;
const kinds = ["person", "mount", "tool", "ground", "door", "item", "place","control"] as const;
const cues = ["metal","open","ride","talk","walk","grass","dig","take","drop"] as const;
const actions = ["left","right","forward","back","open","close","take","board"] as const;
export type Choice = {
  label:string; target:string; result:string; next:number;
  cue?:typeof cues[number]; requires?:string; action?:typeof actions[number];
};
type Path = {actor:string;x:number;y:number;z:number};
export type Signal = {source:string;notes:number[];label:string};
export type Beat = {
  after:number; next:number; event:string; choices:Choice[];
  goal?:string; cue?:typeof cues[number];
  move?:Path;
  paths?:Path[];
  signal?:Signal;
};
export type Entity = {
  name:string; kind:typeof kinds[number]; description:string; x:number; z:number; y?:number;
  owner?:string; portable?:boolean; boardable?:boolean;
  shape?:"orb"|"tower"|"ring"|"box"; color?:string; motion?:"pulse"|"spin"|"float";
};

export type Chapter = {
  title: string;
  role: string;
  scene: string;
  goal: string;
  ambience: typeof ambiences[number];
  entities: Entity[];
  seat?:string;
  beats?:Beat[];
  event: string;
  effects?: { target: string; change: "ally" | "distrust" | "open" | "close" | "arrive" | "depart"; memory: string }[];
};

function fields(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key)))
    throw Error("Invalid chapter fields");
}

function text(value: unknown, limit: number) {
  if (typeof value !== "string" || !value.trim() || value.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))
    throw Error("Invalid chapter text");
  return value.trim();
}

function member<T extends string>(value: unknown, options: readonly T[]) {
  const found = options.find(option => option === value);
  if (!found) throw Error("Invalid chapter category");
  return found;
}

function coordinate(value: unknown) {
  if (typeof value !== "number" || !Number.isInteger(value) || Math.abs(value) > 20)
    throw Error("Invalid coordinate");
  return value;
}

function optional(value:unknown, required:string[], extra:string[]): asserts value is Record<string,unknown> {
  fields(value,[...required,...extra.filter(k=>value && typeof value==="object" && Object.hasOwn(value,k))]);
}

function integer(n:unknown,min:number,max:number) {
  if(typeof n!=="number" || !Number.isInteger(n) || n<min || n>max) throw Error("Invalid range");
  return n;
}

function path(value:unknown):Path {
  fields(value,["actor","x","y","z"]);
  return {actor:text(value.actor,120),x:coordinate(value.x),y:integer(value.y,0,20000),z:coordinate(value.z)};
}

export function paths(beat:Beat) {
  return beat.paths ?? (beat.move?[beat.move]:[]);
}

function readBeats(data:unknown):Beat[] {
  if(!Array.isArray(data) || data.length<2 || data.length>24) throw Error("Invalid sequence");
  const index = (n:unknown)=>integer(n,0,data.length-1);
  return data.map((b:unknown)=>{
    optional(b,["after","next","event","choices"],["goal","move","paths","cue","signal"]);
    if(!Array.isArray(b.choices) || b.choices.length>9) throw Error("Invalid choices");
    const choices = b.choices.map((c:unknown)=>{
      optional(c,["label","target","result","next"],["cue","requires","action"]);
      const choice:Choice = {label:text(c.label,90),target:text(c.target,120),result:text(c.result,400),next:index(c.next)};
      if("cue" in c) choice.cue=member(c.cue,cues);
      if("action" in c) choice.action=member(c.action,actions);
      if("requires" in c) choice.requires=text(c.requires,120);
      return choice;
    });
    const beat:Beat={after:integer(b.after,0,180),next:index(b.next),event:text(b.event,500),choices};
    if("goal" in b) beat.goal=text(b.goal,300);
    if("cue" in b) beat.cue=member(b.cue,cues);
    if("move" in b) beat.move=path(b.move);
    if("paths" in b) {
      if(beat.move || !Array.isArray(b.paths) || b.paths.length>8) throw Error("Invalid motion");
      beat.paths=b.paths.map(path);
      if(new Set(beat.paths.map(p=>p.actor)).size!==beat.paths.length) throw Error("Duplicate actor");
    }
    if("signal" in b) {
      fields(b.signal,["source","notes","label"]);
      const {notes,source,label}=b.signal;
      if(!Array.isArray(notes) || !notes.length || notes.length>16) throw Error("Invalid sound");
      beat.signal={source:text(source,120),label:text(label,140),notes:notes.map(n=>n===0?0:integer(n,80,1600))};
    }
    return beat;
  });
}

export function checkWorld(chapter:Chapter) {
  const find=(name:string)=>chapter.entities.find(e=>e.name===name);
  if(chapter.seat && find(chapter.seat)?.kind!=="mount") throw Error("Invalid seat");
  for(const e of chapter.entities) {
    if(e.owner && !["person","mount"].includes(find(e.owner)?.kind ?? "")) throw Error("Invalid owner");
  }
  for(const b of chapter.beats ?? []) {
    for(const move of paths(b)) {
      const actor=find(move.actor);
      if(!actor || (actor.kind!=="mount" && (actor.kind!=="person" || move.y!==(actor.y??0)))) throw Error("Invalid actor");
    }
    if(b.signal && !find(b.signal.source)) throw Error("Invalid sound source");
    for(const c of b.choices) {
      if(c.target!=="self" && !find(c.target)) throw Error("Invalid target");
      const target=find(c.target);
      if((c.action==="open" || c.action==="close") && target?.kind!=="door") throw Error("Invalid door");
      if(c.action==="take" && (!target?.portable || target.owner || !["item","tool"].includes(target.kind))) throw Error("Invalid pickup");
      if(c.action==="board" && (target?.kind!=="mount" || !target.boardable)) throw Error("Invalid boarding");
      if(c.requires) {
        const tool=find(c.requires);
        if(!tool?.portable || tool.owner || !["item","tool"].includes(tool.kind) || tool.y) throw Error("Invalid tool");
      }
    }
  }
}

export function readEntities(value:unknown,limit:number) {
  if (!Array.isArray(value) || value.length > limit) throw Error("Invalid entity list");
  const names = new Set<string>();
  return Array.from(value, (entity: unknown):Entity => {
    optional(entity, ["name", "kind", "description", "x", "z"],["y","owner","portable","boardable","shape","motion","color"]);
    const name = text(entity.name, 120);
    if (names.has(name) || name==="self") throw Error("Repeated name");
    names.add(name);
    const e:Entity = { name, kind: member(entity.kind, kinds), description: text(entity.description, 800),
      x: coordinate(entity.x), z: coordinate(entity.z) };
    if("y" in entity) e.y=integer(entity.y,0,20000);
    if("owner" in entity) {
      if(!["control","item","tool"].includes(e.kind)) throw Error("Invalid attachment");
      e.owner=text(entity.owner,120);
    }
    for(const key of ["portable","boardable"] as const) if(key in entity) {
      if(typeof entity[key]!=="boolean") throw Error("Invalid permission");
      e[key]=entity[key];
    }
    if("shape" in entity) e.shape=member(entity.shape,["orb","tower","ring","box"] as const);
    if("motion" in entity) e.motion=member(entity.motion,["pulse","spin","float"] as const);
    if("color" in entity) {
      e.color=text(entity.color,7);
      if(!/^#[a-f0-9]{6}$/i.test(e.color)) throw Error("Invalid color");
    }
    return e;
  });
}

export function mergeEntities(current:Entity[],chapter:Chapter) {
  const names=new Set(current.map(e=>e.name));
  const entities=[...current,...chapter.entities.filter(e=>!names.has(e.name))];
  if(entities.length>256) throw Error("Too many entities");
  checkWorld({...chapter,entities});
  return entities;
}

export function readChapter(value: unknown): Chapter {
  const keys = ["title", "role", "scene", "goal", "ambience", "entities", "event"];
  optional(value,keys,["effects","seat","beats"]);
  const entities=readEntities(value.entities,32);
  const chapter: Chapter = { title: text(value.title, 200), role: text(value.role, 500), scene: text(value.scene, 4000),
    goal: text(value.goal, 800), ambience: member(value.ambience, ambiences), entities, event: text(value.event, 1000) };
  if("seat" in value) chapter.seat=text(value.seat,120);
  if("beats" in value) chapter.beats=readBeats(value.beats);
  if ("effects" in value) {
    if (!Array.isArray(value.effects) || value.effects.length > 8) throw Error("Invalid effects");
    chapter.effects = value.effects.map(effect => {
      fields(effect,["target","change","memory"]);
      return {target:text(effect.target,120),change:member(effect.change,["ally","distrust","open","close","arrive","depart"] as const),
        memory:text(effect.memory,300)};
    });
  }
  return chapter;
}
