import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { choices, locate, nearby, position, unavailable, type Command, type Game } from "../../../../packages/core/src/play";
import Media from "./Media";
import Voice from "./Voice";
import { speak } from "../audio/speech";
import { locale } from "../i18n";

const keys: Record<string, Command> = {
  KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyQ: "q", KeyE: "e", KeyG: "g", KeyR: "r",
  Space: "use", KeyX: "drop", KeyV: "leave", KeyI: "inspect", KeyL: "options", Period: "wait"
};
export default function Controls({ game, dispatch, compose, busy }: {
  game: Game; dispatch: (cmd: Command) => void; compose: () => void; busy: boolean;
}) {
  const [sound, setSound] = useState(false);
  const [voice, setVoice] = useState(false);
  const [notice, setNotice] = useState("");
  const area = useRef<HTMLDivElement>(null);
  const enter = useRef<HTMLButtonElement>(null);
  const objects = nearby(game);
  const options = choices(game);
  const beat = game.beats?.[game.beat];
  const labels = options.map((c, i) => `${i + 1}. ${c.label}`).join("; ");
  const phase = game.running ? "Running" : game.started ? "Paused" : "Preview";
  const toggle = game.running ? "pause" : "start";
  const focus = () => area.current?.focus();
  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || (event.altKey && event.code !== "Space")) return;
    if (event.key === "Escape") return enter.current?.focus();
    if (event.code === "KeyT" || (event.altKey && event.code === "Space")) {
      event.preventDefault();
      return compose();
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    const command = event.key === "Tab" ? event.shiftKey ? "prev" : "next"
      : event.code === "KeyP" ? toggle : digit ? digit[1] as Command : keys[event.code];
    if (!command) return;
    event.preventDefault();
    if (busy || (event.repeat && !["w", "a", "s", "d", "g"].includes(command))) return;
    dispatch(command);
  }
  const target = objects.find(e => e.name === game.selected) ?? objects[0];
  return <>
    <div className="view">
      <Media {...game} signal={beat?.signal} running={game.running && !busy} entities={objects} step={game.serial} sound={sound && game.running && !busy} />
      <div className="viewText">
        <p className="eyebrow">{phase} · {game.tick} s · {game.role}</p>
        <h1 tabIndex={-1} aria-describedby="scene">{game.title}</h1>
        <p>{game.goal}</p>
        {game.running && beat && <p className="hint">{beat.after ? `${beat.after - game.elapsed} s until the next event` : "This part is ending; you can write what happens next."}</p>}
        <div className="actions">
          <button disabled={busy} onClick={() => { dispatch(toggle); focus(); }}>{game.running ? "Pause time" : game.started ? "Resume time" : "Start world"}</button>
          <button className="secondary" ref={enter} onClick={focus}>Enter movement mode</button>
        </div>
        <p id="keys">P start and pause, L list actions, number keys choose, Tab cycles targets, Space interacts, Escape leaves movement mode.</p>
      </div>
    </div>
    <div role="application" aria-label="Movement area" aria-describedby="keys" tabIndex={-1}
      className="surface" ref={area} onKeyDown={key}>
      <div role="status" aria-atomic="true" key={voice ? "speech" : "screen"} aria-live={voice ? "off" : "polite"}>
        <span id="scene" key={game.serial}>{game.message}</span>
      </div>
      <div aria-live={voice ? "off" : "polite"} aria-atomic="true">
        <span className="sr" key={`beat-${game.phaseId}-${phase}`}>{game.goal} {labels}</span>
        {beat?.signal && <small>{beat.signal.source}; {beat.signal.label}</small>}
      </div>
      <small>{position(game)}{target && `; target: ${locate(game, target)}`}</small>
    </div>
    {options.length > 0 && <section aria-label="Choices for this moment" className="choices">
      {options.map((choice, i) => {
        const reason = unavailable(game, choice);
        return <button key={i} className="secondary" disabled={!game.running || busy}
          onClick={() => dispatch(String(i + 1) as Command)}>
          {i + 1}. {choice.label}{choice.target !== "self" && ` · ${choice.target}`}
          {reason && <small>{reason}</small>}
        </button>;
      })}
    </section>}
    <div className="options">
      <label><input type="checkbox" checked={sound} onChange={e => setSound(e.target.checked)} /> Ambient sound</label>
      <label><input type="checkbox" checked={voice} onChange={e => {
        const on = e.target.checked && speak(game.message, locale, 1);
        setNotice(e.target.checked && !on ? "No local English speech voice was found." : "");
        setVoice(on);
        if (!on) window.speechSynthesis?.cancel();
      }} /> Local speech</label>
      <span role="status">{notice}</span>
    </div>
    {voice && <Speech message={game.message} speaker={game.selected} />}
    <details><summary>Listen to this chapter with HeyGen</summary>
      <p>{game.scene}</p>
      <p className="hint">Choosing Read sends the text above to the configured paid OpenRouter service.</p>
      <Voice text={game.scene} />
    </details>
    <details><summary>Keys and nearby objects</summary>
      <div className="actions">
        {([["prev", "Previous target"], ["next", "Next target"], ["r", "Radar"], ["inspect", "Inspect target"],
          ["g", "Approach"], ["use", "Interact"], ["drop", "Drop"], ["leave", "Dismount"],
          ["w", "Forward"], ["s", "Back"], ["a", "Left"], ["d", "Right"], ["q", "Turn left"], ["e", "Turn right"]] as const)
          .map(([cmd, label]) => <button key={cmd} className="secondary"
            disabled={busy || (!game.running && !["prev", "next", "r", "inspect", "q", "e"].includes(cmd))}
            onClick={() => dispatch(cmd)}>{label}</button>)}
      </div>
      <p>In movement mode: W forward, S back, A left, D right, Q and E turn, R radar, Tab and Shift+Tab cycle targets, I inspect, G approach, X drop, V dismount, period advances one second, T or Alt+Space opens the free-action box. With no target selected, Space performs the first available action. In preview, use radar and target cycling to learn the scene.</p>
      <ol>{objects.map(e => <li key={e.name}>{locate(game, e)}. {e.description}</li>)}</ol>
    </details>
  </>;
}

function Speech({ message, speaker }: { message: string; speaker: string }) {
  useEffect(() => {
    const code = speaker.charCodeAt(0);
    const pitch = 0.8 + (Number.isFinite(code) ? code % 5 : 0) * 0.1;
    speak(message, locale, 1, pitch);
    return () => speechSynthesis.cancel();
  }, [message, speaker]);
  return null;
}
