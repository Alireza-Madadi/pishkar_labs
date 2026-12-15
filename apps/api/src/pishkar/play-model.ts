import { DatabaseSync } from "node:sqlite";
import type { Play } from "../play";
import { synthesize } from "./voice";

// Microdollar reserves cover 32k input bytes plus framing and 3200 output tokens at peak prices per million.
const pricing = new Map([
  ["deepseek/deepseek-v4.1-flash-1214", { prompt: 0.3, completion: 1.2, reserve: 15_000 }],
  ["deepseek/deepseek-v4-pro-0813", { prompt: 1.32, completion: 3.96, reserve: 60_000 }]
]);
const models = [...pricing.keys()];
const ceiling = 150_000;
const languages = new Map([["en", "English"]]);
const instructions = (locale = "en") => `You design a living simulation. The user supplies a subject and situation. Return only valid JSON. Write every human-readable string in ${languages.get(locale) ?? "English"}; keep it short, concrete, and easy to hear aloud. Characters have independent goals. Build a causal chain with directional and sensory detail; the player's choice or silence must change what happens next. Respect physical constraints, ownership, distance, and the player's role.
Structure (fill beats completely):
{"title":"Name","role":"Role","scene":"Second-person preview","goal":"Goal","ambience":"city","entities":[{"name":"Referee","kind":"person","description":"Description","x":1,"y":0,"z":1,"shape":"tower","color":"#f2b467","motion":"pulse"}],"event":"Opening cue","beats":[{"after":6,"event":"The bell rang.","next":1,"goal":"Goal for this beat","cue":"metal","move":{"actor":"Referee","x":3,"y":0,"z":1},"choices":[{"label":"Change your breathing rhythm","target":"self","result":"Your breathing steadied.","next":2}]}]}
Build 6 to 10 beats numbered from zero; next must point to an existing beat. after is an integer 5 to 25 seconds until the automatic event fires and the beat moves to next even without input; only a real ending uses after:0. The opening wait is at most 8 seconds. A match or timed event starts on its own. Do not repeat one-time events. Each beat has 1 to 3 distinct role-specific choices that are available immediately; a choice replaces the wait with its result and advances to its own next immediately. target is the exact name of an entity within 1.5 m or self only for a personal action such as changing posture. requires is an optional name of a portable tool held in the hand. goal and cue are optional; cue for a beat or choice is only metal,open,ride,talk,walk,grass,dig,take,drop. move pulls a person or vehicle one metre per second toward the point during the beat.
ambience is one of castle,aircraft,forest,sea,city,lab. Add 4 to 8 elements; kind is only person,mount,tool,ground,door,item,place,control. x east and z north are integers from -20 to 20; y is integer altitude from 0 to 20000 metres. The player starts at the origin; if riding, put the mount's exact name in the root field seat and the player starts at its coordinates. A fixed control with owner set to the vehicle name sits automatically beside the rider; attach actions to it. Other people's tools set owner to the person's name. Only free light items use portable:true; only permitted vehicles use boardable:true. shape is orb,tower,ring,box; motion is pulse,spin,float; color is a six-digit hex value with optional #.
For choices that take a real walking step, action is one of left,right,forward,back; for opening use open,close; for picking up a free object use take; for permitted boarding use board. Omit action for other choices.
For simultaneous movement use paths as an array of the same shape instead of move. A person stays at constant altitude. Design one or two beats with a dedicated spatial sound cue. Example beat field: "signal":{"source":"Referee","label":"Two short whistles","notes":[950,0,950]}; use the exact source name and up to 16 integer frequencies from 80 to 1600, with zero for silence.
If context is present, continue from that exact state and make scene the response to the action; reject the impossible. Do not change seat. entities contains only additions or []; beats are new and use exact old and new names. No code, URLs, or extra fields.`;

export function playModel(file: string, key: string, send = fetch): Play {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS experiment (
      id INTEGER PRIMARY KEY CHECK(id=1), model TEXT NOT NULL, used INTEGER NOT NULL CHECK(used>=0)
    ) STRICT`);
  db.prepare("INSERT OR IGNORE INTO experiment VALUES(1, ?, 0)").run(models[0]);
  function status() {
    const { model, used } = db.prepare("SELECT model, used FROM experiment WHERE id=1").get()!;
    if (typeof model !== "string" || !models.includes(model) || typeof used !== "number") throw Error("Invalid state");
    return { models, model, remaining: Math.max(0, ceiling - used) / 1e6, ceiling: ceiling / 1e6,
      reserve: pricing.get(model)!.reserve / 1e6 };
  }
  function reserveBudget(amount: number) {
    const charged = db.prepare("UPDATE experiment SET used=used+? WHERE id=1 AND used<=?").run(amount, ceiling - amount);
    if (!charged.changes) throw Object.assign(Error(), { statusCode: 429 });
  }
  return {
    status,
    voice: text => synthesize(text, key, send, reserveBudget),
    select(model) {
      if (!models.includes(model)) return false;
      db.prepare("UPDATE experiment SET model=? WHERE id=1").run(model);
      return true;
    },
    async generate(input) {
      const messages = [{ role: "system", content: instructions(input.locale) }, { role: "user", content: JSON.stringify(input) }];
      if (Buffer.byteLength(JSON.stringify(messages)) > 32000) throw Object.assign(Error(), { statusCode: 413 });
      const { model } = status();
      const { reserve, prompt, completion } = pricing.get(model)!;
      reserveBudget(reserve);
      const response = await send("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ model, messages, max_tokens: 3200, reasoning: { enabled: false },
          response_format: { type: "json_object" },
          provider: { only: ["deepseek"], allow_fallbacks: false, max_price: { prompt, completion, request: 0 } } })
      });
      if (!response.ok) throw Error("Model unavailable");
      const data = await response.json() as { usage?: { cost?: number }; choices?: { message?: { content?: string } }[] };
      const cost = data.usage?.cost;
      if (typeof cost === "number" && Number.isFinite(cost) && cost > 0) {
        const billed = Math.ceil(cost * 1e6);
        if (billed <= reserve) db.prepare("UPDATE experiment SET used=used-? WHERE id=1").run(reserve - billed);
        else db.prepare("UPDATE experiment SET used=used+? WHERE id=1").run(ceiling);
      }
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.length > 30000) throw Error("Invalid response");
      return JSON.parse(content);
    },
    close: () => db.close()
  };
}
