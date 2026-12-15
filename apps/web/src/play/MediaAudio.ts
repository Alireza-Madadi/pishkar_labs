import type { Target } from "./Media";

const effects = ["walk", "ride", "dig", "take", "talk", "open", "drop", "metal", "grass"];
const environments = ["castle", "aircraft", "forest", "sea", "city", "lab"] as const;
export function environment(name: typeof environments[number]) {
  return environments.includes(name) ? name : "lab";
}

export class Soundscape {
  readonly analyser: AnalyserNode;
  private readonly controller = new AbortController();
  private readonly samples = new Map<string, Promise<AudioBuffer>>();
  private readonly footstep: string;
  private readonly echoes = new Set<OscillatorNode>();
  private stride?: GainNode;
  private readonly sources = new Map<AudioBufferSourceNode, { pan: PannerNode; name?: string }>();
  private targets: Target[] = [];
  private strideId = 0;

  constructor(private readonly context: AudioContext, ambience: typeof environments[number]) {
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.connect(context.createDynamicsCompressor()).connect(context.destination);
    this.footstep = ambience === "forest" ? "grass"
      : ambience === "aircraft" || ambience === "lab" ? "metal" : "walk";
    void context.resume().catch(() => {});
    void this.sample(environment(ambience)).then((buffer) => {
      if (this.controller.signal.aborted) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0.26;
      source.connect(gain).connect(this.analyser);
      source.start();
    }).catch(() => {});
  }

  private sample(name: string) {
    let promise = this.samples.get(name);
    if (!promise) {
      promise = fetch(`/labs/play/${name}.mp3`, { signal: this.controller.signal, redirect: "error" })
        .then((response) => {
          if (!response.ok) throw Error("Audio unavailable");
          return response.arrayBuffer();
        })
        .then((data) => this.context.decodeAudioData(data));
      this.samples.set(name, promise);
      void promise.catch(() => this.samples.delete(name));
    }
    return promise;
  }

  private spatial(right: number, ahead: number, height: number) {
    const pan = this.context.createPanner();
    pan.panningModel = "HRTF";
    pan.refDistance = 1.5;
    pan.rolloffFactor = 0.25;
    pan.positionX.value = right;
    pan.positionY.value = height;
    pan.positionZ.value = -ahead;
    pan.connect(this.analyser);
    return pan;
  }

  private pulse(delay: number, target?: Target) {
    const time = this.context.currentTime + delay;
    const tone = this.context.createOscillator();
    const gain = this.context.createGain();
    const frequency = target ? 440 + 540 / (1 + target.distance / 5) : 1200;
    tone.frequency.setValueAtTime(frequency, time);
    tone.frequency.exponentialRampToValueAtTime(frequency * 0.75, time + 0.11);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.13, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
    tone.connect(gain).connect(target ? this.spatial(target.right, target.ahead, target.height) : this.analyser);
    this.echoes.add(tone);
    tone.onended = () => this.echoes.delete(tone);
    tone.start(time);
    tone.stop(time + 0.16);
  }

  track(targets: Target[]) {
    this.targets = targets;
    for (const { pan, name } of this.sources.values()) {
      if (!name) continue;
      const target = targets.find(t => t.name === name);
      if (!target) continue;
      const now = this.context.currentTime;
      pan.positionX.setTargetAtTime(target.right, now, 0.055);
      pan.positionY.setTargetAtTime(target.height, now, 0.055);
      pan.positionZ.setTargetAtTime(-target.ahead, now, 0.055);
    }
  }

  signal(notes:number[], target?:Target) {
    const pan=this.spatial(target?.right??0,target?.ahead??0,target?.height??0);
    const tones:OscillatorNode[]=[];
    notes.forEach((hz,index)=>{
      if(!hz) return;
      const start=this.context.currentTime+index*.21;
      const tone=this.context.createOscillator();
      const gain=this.context.createGain();
      tone.type="triangle";
      tone.frequency.value=hz;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(.12,start+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.18);
      tone.connect(gain).connect(pan);
      tone.start(start);
      tone.stop(start+.19);
      tones.push(tone);
    });
    return ()=>{ for(const tone of tones) tone.stop(); pan.disconnect(); };
  }

  play(cue: string, step: number, targets: Target[], selected?: string) {
    if (this.context.state === "suspended") void this.context.resume().catch(() => {});
    if (cue === "radar") {
      for (const echo of this.echoes) echo.stop();
      this.pulse(0);
      targets.slice(0, 8).forEach((target, i) => this.pulse(0.18 + i * 0.2, target));
      return;
    }
    if (!effects.includes(cue)) return;
    const walking = cue === "walk" || cue === "ride";
    const strideId = walking ? ++this.strideId : this.strideId;
    const original = walking || cue === "drop" || cue === "take" ? undefined
      : targets.find(t => t.name === selected) ?? targets[0];
    void this.sample(cue === "walk" ? this.footstep : cue).then((buffer) => {
      if (this.controller.signal.aborted || (walking && strideId !== this.strideId)) return;
      if (this.sources.size >= 8) {
        const oldest = this.sources.keys().next().value;
        if (oldest) {
          oldest.stop();
          this.sources.delete(oldest);
        }
      }
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      const side = step % 2 ? 1 : -1;
      source.playbackRate.value = 1 + side * 0.045;
      const gain = this.context.createGain();
      gain.gain.value = cue === "ride" ? 0.38 : 0.78;
      if (walking) {
        this.stride?.gain.setTargetAtTime(0, this.context.currentTime, 0.012);
        this.stride = gain;
      }
      const target = original && (this.targets.find(t => t.name === original.name) ?? original);
      const pan = target ? this.spatial(target.right, target.ahead, target.height)
        : this.spatial(side * 0.28, 0.65, walking ? -1.4 : -0.5);
      this.sources.set(source, { pan, name: target?.name });
      source.onended = () => this.sources.delete(source);
      source.connect(gain).connect(pan);
      source.start();
    }).catch(() => {});
  }

  close() {
    this.controller.abort();
    void this.context.close();
  }
}
