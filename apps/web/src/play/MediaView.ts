import type { Scene, Target } from "./Media";
import { project, solid } from "./MediaSolids";

function interpolate(from: Scene, to: Scene, fraction: number): Scene {
  const mix = (a: number, b: number) => a + (b - a) * fraction;
  const turn = (to.yaw - from.yaw + 540) % 360 - 180;
  const before = new Map(from.entities.map(e => [e.name, e]));
  return {
    ...to, yaw: from.yaw + turn * fraction,
    x: mix(from.x, to.x), y: mix(from.y ?? 0, to.y ?? 0), z: mix(from.z, to.z),
    entities: to.entities.map(e => {
      const old = before.get(e.name);
      return old ? { ...e, x: mix(old.x, e.x), y: mix(old.y ?? 0, e.y ?? 0), z: mix(old.z, e.z) } : e;
    })
  };
}

export function animateScene(canvas: HTMLCanvasElement, read: () => Scene, relative: (scene: Scene) => Target[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, last = 0, time = 0, start = 0;
  let goal = read(), current = goal;
  let wasReduced = reduced.matches;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const next = read();
    const changed = next !== goal || wasReduced !== reduced.matches;
    if (!changed && current === goal && (reduced.matches || !goal.running || !goal.entities.some(e => e.motion))) return;
    if (!changed && now - last < 16) return;
    if (changed) {
      goal = next;
      start = now;
      wasReduced = reduced.matches;
    }
    const dt = Math.min(changed ? 20 : 80, now - last);
    current = reduced.matches || !goal.running || current.ambience !== goal.ambience || now - start >= 300
      ? goal : interpolate(current, goal, 1 - Math.exp(-dt / 62));
    if (goal.running && !reduced.matches) time += dt / 1000;
    last = now;
    drawScene(ctx, current, relative(current), time);
    if (canvas.parentElement) {
      canvas.parentElement.style.backgroundPosition = `${50 + 50 * Math.sin(current.yaw * Math.PI / 180)}% center`;
    }
  };
  drawScene(ctx, current, relative(current), time);
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, targets: Target[], time: number) {
  ctx.clearRect(0, 0, 1280, 720);
  const shade = ctx.createLinearGradient(0, 300, 0, 720);
  shade.addColorStop(0, "transparent");
  shade.addColorStop(1, "#03182ae6");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 300, 1280, 420);
  const floor = -(scene.y ?? 0);
  const angle = scene.yaw * Math.PI / 180;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  ctx.fillStyle = "#bcf9ff70";
  for (let i = -14; i <= 14; i++) {
    for (let j = -14; j <= 14; j++) {
      const dx = i * 2 - scene.x % 2, dz = j * 2 - scene.z % 2;
      const ahead = dx * sin + dz * cos;
      if (ahead < -0.5) continue;
      const p = project(dx * cos - dz * sin, ahead, floor);
      ctx.fillRect(p.x, p.y, p.scale * 0.022, p.scale * 0.012);
    }
  }
  const visible = targets.filter(t => {
    if (t.ahead < -0.001 || Math.abs(t.right) > t.ahead + 4.5) return false;
    const p = project(t.right, t.ahead, t.height);
    return p.y >= -p.scale && p.y < 720 + 3 * p.scale;
  });
  for (const t of visible) {
    const p = project(t.right, t.ahead, floor);
    ctx.fillStyle = "#02091788";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.scale * 0.58, p.scale * 0.13, 0, 0, 2 * Math.PI);
    ctx.fill();
    if (t.height > floor) {
      ctx.strokeStyle = "#bfffff88";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, project(t.right, t.ahead, t.height).y);
      ctx.stroke();
    }
  }
  const tops = new Map<string, ReturnType<typeof project>>();
  const detailed = new Set(visible.slice(0, 12));
  for (const t of visible.sort((a,b) => b.ahead - a.ahead)) {
    tops.set(t.name, solid(ctx, t, scene.yaw, time, detailed.has(t) || t.name === scene.selected));
  }
  ctx.font = "bold 30px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const labels: { x: number; y: number; width: number }[] = [];
  const focus = scene.selected || targets[0]?.name;
  for (const target of [targets.find(t => t.name === focus), ...targets.filter(t => t.name !== focus)]) {
    if (!target) continue;
    const topPoint = tops.get(target.name);
    if (!topPoint) continue;
    const { x, y } = topPoint;
    if (x < 12 || x > 1268 || y > 720) continue;
    ctx.strokeStyle = target.name === focus ? "#ffe596" : "#8fffea";
    ctx.lineWidth = 2;
    const width = Math.min(380, ctx.measureText(target.name).width + 36);
    const left = Math.max(12, Math.min(1268 - width, x - width / 2));
    let top = Math.max(12, y - 78);
    while (labels.some((l) => left < l.x + l.width + 8 && left + width + 8 > l.x && Math.abs(top - l.y) < 60)) {
      top -= 60;
    }
    if (top < 12 || labels.length >= 6) continue;
    labels.push({ x: left, y: top, width });
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, top + 52);
    ctx.stroke();
    ctx.fillStyle = "#061823ed";
    ctx.beginPath();
    ctx.roundRect(left, top, width, 52, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d6fff9";
    ctx.fillText(target.name, left + width / 2, top + 26, width - 28);
  }
}

export function waveform(canvas: HTMLCanvasElement, analyser: AnalyserNode) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const samples = new Float32Array(analyser.fftSize);
  ctx.strokeStyle = "#98fff3";
  ctx.lineWidth = 3;
  let frame = 0, last = 0;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (!ctx || now - last < 50) return;
    last = now;
    analyser.getFloatTimeDomainData(samples);
    ctx.clearRect(0, 0, 480, 56);
    ctx.beginPath();
    samples.forEach((value, i) => ctx.lineTo(i * 480 / samples.length, 28 + Math.tanh(value * 14) * 26));
    ctx.stroke();
  }
  function update() {
    cancelAnimationFrame(frame);
    if (reduced.matches) ctx?.clearRect(0, 0, 480, 56);
    else frame = requestAnimationFrame(draw);
  }
  reduced.addEventListener("change", update);
  update();
  return () => {
    reduced.removeEventListener("change", update);
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, 480, 56);
  };
}
