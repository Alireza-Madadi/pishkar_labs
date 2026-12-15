import { useEffect, useRef, useState } from "react";

export default function Voice({ text }: { text: string }) {
  const active = useRef<AudioContext | null>(null);
  const clip = useRef<AudioBuffer | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "ready">("idle");
  const [message, setMessage] = useState("");

  function stop() {
    const context = active.current;
    active.current = null;
    if (context) void context.close();
  }

  useEffect(() => {
    clip.current = null;
    setState("idle");
    setMessage("");
    return stop;
  }, [text]);

  async function toggle() {
    if (active.current) {
      stop();
      setState("ready");
      setMessage("Playback stopped.");
      return;
    }
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      active.current = context;
      setState("loading");
      setMessage("Preparing audio…");
      await context.resume();
      if (active.current !== context) return;
      if (!clip.current) {
        const response = await fetch("/labs/api/v1/play/voice", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ text }), signal: AbortSignal.timeout(75000)
        });
        if (active.current !== context) return;
        if (response.status === 429) throw 429;
        if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/pcm")) throw Error();
        const pcm = new DataView(await response.arrayBuffer());
        if (active.current !== context) return;
        const buffer = context.createBuffer(1, pcm.byteLength / 2, 44100);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768;
        clip.current = buffer;
      }
      const source = context.createBufferSource();
      source.buffer = clip.current;
      source.connect(context.destination);
      source.onended = () => {
        if (active.current !== context) return;
        stop();
        setState("ready");
        setMessage("Playback finished.");
      };
      source.start();
      setState("playing");
      setMessage("Reading the chapter narration.");
    } catch (error) {
      if (context && active.current !== context) return;
      stop();
      setState(clip.current ? "ready" : "idle");
      setMessage(error === 429 ? "The cost or request limit is exhausted." : "Audio playback is unavailable.");
    }
  }

  return <div onKeyDown={event => event.stopPropagation()}>
    <button type="button" aria-disabled={state === "loading"} disabled={!text.trim() || text.length > 4000}
      onClick={() => { if (state !== "loading") void toggle(); }}>
      {state === "playing" ? "Stop reading" : state === "ready" ? "Play again without cost" :
        "Read chapter with HeyGen (uses shared credit)"}
    </button>
    <span role="status">{message}</span>
  </div>;
}
