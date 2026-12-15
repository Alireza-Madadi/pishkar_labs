import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readChapter } from "../../../../packages/contracts/src/play";
import { advance, begin, commands, context, replay, save, type Command, type Game } from "../../../../packages/core/src/play";
import { api } from "../api/client";
import { locale } from "../i18n";
import Admin from "./Admin";
import Controls from "./Controls";
import Profile from "./Profile";
import "./play.css";

const words: Record<string, Command> = {
  forward: "w", back: "s", left: "a", right: "d", radar: "r", next: "next", previous: "prev",
  approach: "g", use: "use", drop: "drop", leave: "leave", inspect: "inspect", wait: "wait"
};

const seeds = [
  { label: "Circuit lab", subject: "A tabletop electronics lab with a 6 V battery, two 1000 Ω resistors, a switch and a multimeter. I am a student measuring current in series and parallel circuits.", role: "student" },
  { label: "Field geography", subject: "A coastal watershed after heavy rain. I am a field geographer tracing runoff from the hills to the sea with a compass and a rain gauge.", role: "field geographer" },
  { label: "Chemistry bench", subject: "A safe teaching chemistry bench with water, a dilute acid and a dilute base, pH indicator paper and a thermometer. I am a student comparing pH.", role: "student" },
  { label: "Living story", subject: "A lantern-lit harbor city on the night of a storm. I am a courier carrying a sealed message while citizens, guards and traders pursue their own goals.", role: "courier" }
];

export default function Play() {
  const [game, setGame] = useState<Game>();
  const [paused, setPaused] = useState<{ title: string; file: string }>();
  const [subject, setSubject] = useState("");
  const [role, setRole] = useState("");
  const [action, setAction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const subjectField = useRef<HTMLTextAreaElement>(null);
  const main = useRef<HTMLElement>(null);
  const request = useRef<{ body: string; id: string } | null>(null);
  const snapshot = game && save(game, Date.now());
  useLayoutEffect(() => {
    main.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [game?.recording.initial, game?.chapter]);
  useEffect(() => {
    if (!game?.running || busy) return;
    let last = Date.now();
    function sync() {
      const seconds = Math.floor((Date.now() - last) / 1000);
      if (seconds < 1) return;
      last += seconds * 1000;
      setGame(current => current && advance(current, Math.min(seconds, 3600)));
    }
    const timer = setInterval(sync, 250);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [game?.running, game?.recording.initial, busy]);
  function show(next?: Game) {
    setGame(next);
    setError("");
    setAction("");
    request.current = null;
  }
  function restore(text: string) {
    try { show(replay(text, Date.now())); }
    catch { setError("This save file is damaged or belongs to another version."); }
  }
  function dispatch(cmd: Command) {
    setGame(current => current && advance(current, cmd));
    setError("");
  }
  async function submit() {
    if (busy) return;
    const line = action.trim();
    if (game && line.startsWith("/")) {
      const key = line.slice(1).trim().toLowerCase();
      const command = Object.hasOwn(words, key) ? words[key] : commands.find(c => c === key);
      if (!command) return setError("Find the command in the guide below the box.");
      dispatch(command);
      setAction("");
      return;
    }
    if (game ? !line : !subject.trim()) return setError("The text is empty.");
    setBusy(true);
    setError("");
    const input = game ? {
      subject: game.recording.subject, role: game.role.slice(0, 300), context: context(game, line),
      current: game.entities.map(({ name, kind, x, y, z, owner, portable, boardable }) =>
        ({ name, kind, x, y, z, owner, portable, boardable, description: name }))
    } : { subject: subject.trim(), role: role.trim(), locale };
    const body = JSON.stringify(input);
    if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
    try {
      const result = await api<unknown>("play", {
        method: "POST", signal: AbortSignal.timeout(70000),
        body: JSON.stringify({ ...input, requestId: request.current.id })
      });
      const chapter = readChapter(result);
      const next = game ? advance(game, { action: line, chapter })
        : begin(input.subject, { ...chapter, role: input.role || chapter.role });
      show(next);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      setError(reason === "HTTP 429" ? "The trial budget or request limit is exhausted." :
        reason === "HTTP 402" ? "The trial credit balance is too low." :
        reason === "HTTP 422" ? "The model did not return a playable world. Try describing the scene more precisely." :
        "The continuation was not received from the model. Your text is preserved; you can keep playing locally.");
    } finally { setBusy(false); }
  }
  return <main ref={main} tabIndex={-1} aria-label={game?.title || "New world"}>
    {!game && <a className="skip" href="#world-form">Skip to world builder</a>}
    <header>
      <strong>Pishkar Labs</strong>
      <nav aria-label="Sections">
        {game && <button className="link" disabled={busy} onClick={() => {
          setPaused({ title: game.title, file: save(game, Date.now()) });
          show();
        }}>Start screen</button>}
      </nav>
    </header>
    {!game ? <section className="hero">
      <p className="eyebrow">World engine · Private preview · v0.1</p>
      <h1 tabIndex={-1}>Where do you wake up?</h1>
      {paused && <button className="secondary" disabled={busy} onClick={() => restore(paused.file)}>Continue {paused.title}</button>}
      <p>Describe a scene and your role. Explore first at your own pace. When you start time, the rest of the world keeps moving without waiting for you.</p>
      <form id="world-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <label>Your world<textarea ref={subjectField} rows={3} maxLength={1200} required disabled={busy} value={subject}
          placeholder="For example: I am on a train whose last stop was erased from the map…" onChange={e => setSubject(e.target.value)} /></label>
        <label>Your role (optional)<input maxLength={300} disabled={busy} value={role} onChange={e => setRole(e.target.value)} /></label>
        <fieldset className="seeds">
          <legend>Or start from a seed</legend>
          <div className="actions">
            {seeds.map(seed => <button key={seed.label} type="button" className="secondary" disabled={busy}
              aria-label={`Use seed: ${seed.label}`} onClick={() => {
                setSubject(seed.subject);
                setRole(seed.role);
                setError("");
                subjectField.current?.focus();
              }}>{seed.label}</button>)}
          </div>
        </fieldset>
        <p className="hint">Text is sent to the configured model service. A successful account turn costs one trial credit; no real charge is made in this preview.</p>
        <div className="actions"><button disabled={busy}>Build world with model</button></div>
      </form>
    </section> : <>
      <Controls game={game} dispatch={dispatch} compose={() => field.current?.focus()} busy={busy} />
      {game.running && <><form className="line" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <label>Dialogue, free action or command<input maxLength={800} ref={field} required value={action} disabled={busy}
          placeholder="I ask how I can help…" onChange={e => setAction(e.target.value)} /></label>
        <button disabled={busy}>Submit turn</button>
      </form>
      <p className="hint">Time pauses while the model answers. Free text and history go to the configured model service; each successful account turn costs one trial credit. Commands starting with / run locally: /forward, /back, /left, /right, /radar, /next, /previous, /approach, /use, /drop, /leave, /inspect, /wait.</p></>}
      <details><summary>Events and save game</summary>
        <ol>{game.log.map((text, i) => <li key={i}>{text}</li>)}</ol>
        <p>If you do not pause time, up to one hour passes while you are away. Download the file or save to your account before closing the page.</p>
        <a download="pishkar-play.json" href={`data:application/json;charset=utf-8,${encodeURIComponent(snapshot!)}`}>Download save file</a>
      </details>
    </>}
    <div role="status">{busy && "Pishkar is writing the scene…"}</div>
    <div role="alert">{error}</div>
    {!busy && <>
      <Profile snapshot={snapshot} restore={restore} />
      <details><summary>Open a save file</summary>
        <p>Choose a saved game or world-builder JSON export. Opening a file is free.</p>
        <label>Saved JSON file<input type="file" accept=".json" onChange={async e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 524288) return setError("The file is larger than 512 KB.");
          try { restore(await file.text()); } catch { setError("The file could not be read."); }
        }} /></label>
      </details>
      <Admin />
    </>}
    <footer><a href="/labs/play/credits.txt">Image and audio credits</a></footer>
  </main>;
}
