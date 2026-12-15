import { useEffect, useMemo, useRef } from "react";
import { environment, Soundscape } from "./MediaAudio";
import { animateScene, waveform } from "./MediaView";
import { animateWebGL } from "./MediaWebGL";
import type { Signal } from "../../../../packages/contracts/src/play";

type Entity = {
  name: string;
  kind?: string;
  x: number;
  y?: number;
  z: number;
  shape?: "orb" | "tower" | "ring" | "box";
  color?: string;
  motion?: "pulse" | "spin" | "float";
};

export type Scene = {
  ambience: "castle" | "aircraft" | "forest" | "sea" | "city" | "lab";
  x: number;
  y?: number;
  z: number;
  yaw: number;
  running?: boolean;
  selected?: string;
  entities: readonly Entity[];
};

type Props = Scene & {
  sound: boolean;
  cue: string;
  step: number;
  serial?: number;
  signal?: Signal;
  phaseId:number;
};

export type Target = Entity & { right: number; ahead: number; height: number; distance: number };

export function relativeTargets({ x, y = 0, z, yaw, entities }: Scene): Target[] {
  const angle = yaw * Math.PI / 180;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  return entities.map((entity) => {
    const dx = entity.x - x, dz = entity.z - z, height = (entity.y ?? 0) - y;
    return {
      ...entity, height, right: dx * cos - dz * sin, ahead: dx * sin + dz * cos,
      distance: Math.hypot(dx, height, dz)
    };
  }).sort((a, b) => a.distance - b.distance);
}

export default function Media(props: Props) {
  const scene = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const wave = useRef<HTMLCanvasElement>(null);
  const player = useRef<Soundscape | null>(null);
  const { sound, cue, step, x, y, z, yaw, entities, selected, serial = step } = props;
  const previous = useRef(serial);
  const ambience = environment(props.ambience);
  const targets = useMemo(() => relativeTargets({ x, y, z, yaw, entities, ambience }), [x, y, z, yaw, entities, ambience]);
  const current = useRef<Scene>(props);

  useEffect(() => {
    current.current = props;
  }, [props]);

  useEffect(() => {
    let stop3d: (() => void) | undefined;
    if (stage.current) stop3d = animateWebGL(stage.current, labels.current, () => current.current);
    if (stop3d) {
      if (scene.current) scene.current.style.display = "none";
      if (stage.current) stage.current.style.display = "block";
      if (labels.current) labels.current.style.display = "block";
      return stop3d;
    }
    if (stage.current) stage.current.style.display = "none";
    if (labels.current) labels.current.style.display = "none";
    if (scene.current) return animateScene(scene.current, () => current.current, relativeTargets);
  }, []);

  useEffect(() => {
    if (!sound || typeof AudioContext === "undefined") return;
    let context: AudioContext;
    try { context = new AudioContext(); } catch { return; }
    const audio = new Soundscape(context, ambience);
    player.current = audio;
    const stop = wave.current && waveform(wave.current, audio.analyser);
    return () => {
      stop?.();
      player.current = null;
      audio.close();
    };
  }, [sound, ambience]);

  useEffect(() => {
    player.current?.track(targets);
    if (previous.current !== serial) {
      player.current?.play(cue, serial, targets, selected);
    }
    previous.current = serial;
  }, [cue, serial, targets, selected]);

  const {signal,phaseId}=props;
  useEffect(()=>{
    if(!sound || !signal) return;
    const target=relativeTargets(current.current).find(t=>t.name===signal.source);
    return player.current?.signal(signal.notes,target);
  },[signal,phaseId,sound,ambience]);

  return (
    <div aria-hidden="true" style={{
      position: "relative", width: "100%", aspectRatio: "16 / 9", overflow: "hidden",
      background: `#101827 url(/labs/play/${ambience}.webp) center / 112% auto no-repeat`
    }}>
      <canvas ref={stage} aria-hidden="true" width={1280} height={720}
        style={{ display: "none", position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <canvas ref={labels} aria-hidden="true" width={1280} height={720}
        style={{ display: "none", position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      <canvas ref={scene} aria-hidden="true" width={1280} height={720}
        style={{ display: "block", width: "100%", height: "100%" }} />
      <canvas ref={wave} aria-hidden="true" width={480} height={56}
        style={{ position: "absolute", bottom: "2%", left: "31%", width: "38%", height: "8%" }} />
      {signal && <svg key={phaseId} viewBox="0 0 320 60" className="signal" aria-hidden="true">
        {signal.notes.map((hz,i)=>{
          const height=hz?12+hz/40:2;
          return <rect key={i} x={10+i*300/signal.notes.length} y={30-height/2}
            rx="3" width={Math.min(16,250/signal.notes.length)} height={height}
            style={{animationDelay:`${i*.21}s`,animationPlayState:props.running?"running":"paused"}}/>;
        })}
      </svg>}
    </div>
  );
}
