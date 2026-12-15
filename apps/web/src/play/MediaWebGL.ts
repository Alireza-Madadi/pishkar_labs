import {
  AmbientLight, BoxGeometry, CapsuleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  FogExp2, GridHelper, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, RingGeometry, Scene as ThreeScene, SphereGeometry,
  SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer
} from "three";
import type { Scene } from "./Media";

type Entity = Scene["entities"][number];
type View = Scene;

const groundColors: Record<Scene["ambience"], number> = {
  castle: 0x33464a, aircraft: 0x3d4b52, forest: 0x254d38,
  sea: 0x244b5c, city: 0x3a3f46, lab: 0x273d43
};

function mix(from: View, to: View, fraction: number): View {
  const blend = (a: number, b: number) => a + (b - a) * fraction;
  const turn = (to.yaw - from.yaw + 540) % 360 - 180;
  const previous = new Map(from.entities.map(e => [e.name, e]));
  return {
    ...to, yaw: from.yaw + turn * fraction, x: blend(from.x, to.x), y: blend(from.y ?? 0, to.y ?? 0),
    z: blend(from.z, to.z),
    entities: to.entities.map(e => {
      const old = previous.get(e.name);
      return old ? { ...e, x: blend(old.x, e.x), y: blend(old.y ?? 0, e.y ?? 0), z: blend(old.z, e.z) } : e;
    })
  };
}

function material(color: Color, glow = false) {
  return new MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.08, emissive: glow ? color : 0x000000, emissiveIntensity: glow ? 0.35 : 0 });
}

type EntityRecord = {
  key: string;
  group: Group;
  ring: Mesh;
  height: number;
};

function buildEntity(entity: Entity) {
  const group = new Group();
  const color = new Color(/^#[a-f\d]{6}$/i.test(entity.color ?? "") ? entity.color! : "#51ead6");
  const kind = entity.kind ?? "";
  const shape = entity.shape ?? (kind === "person" ? "tower" : kind === "door" || kind === "place" ? "ring"
    : kind === "mount" || kind === "tool" ? "box" : "orb");
  const glow = entity.motion === "pulse" || kind === "place";
  let height = 1.2;
  if (kind === "person") {
    height = 1.85;
    group.add(new Mesh(new CapsuleGeometry(0.24, 0.86, 5, 12), material(color)));
    group.children[0].position.y = 0.86;
    const head = new Mesh(new SphereGeometry(0.2, 16, 12), material(new Color("#f4d8bd")));
    head.position.y = 1.57;
    group.add(head);
  } else if (kind === "mount") {
    height = 1.25;
    const hull = new Mesh(new BoxGeometry(2.1, 0.82, 3.4), material(color));
    hull.position.y = 0.55;
    group.add(hull);
    const cabin = new Mesh(new BoxGeometry(1.1, 0.5, 1.1), material(new Color("#22343b")));
    cabin.position.set(0, 1.15, -0.2);
    group.add(cabin);
  } else if (kind === "door") {
    height = 1.8;
    const frame = new Mesh(new TorusGeometry(0.72, 0.1, 12, 32), material(color, glow));
    frame.position.y = 0.95;
    group.add(frame);
  } else if (kind === "control") {
    height = 1.05;
    const stand = new Mesh(new CylinderGeometry(0.055, 0.09, 0.72, 10), material(new Color("#8ea9ad")));
    stand.position.y = 0.36;
    group.add(stand);
    const panel = new Mesh(new BoxGeometry(0.66, 0.4, 0.16), material(color, true));
    panel.position.y = 0.86;
    group.add(panel);
  } else if (kind === "place") {
    height = 1.9;
    const base = new Mesh(new CylinderGeometry(0.2, 0.32, 0.9, 12), material(new Color("#64777a")));
    base.position.y = 0.45;
    group.add(base);
    const top = new Mesh(new IcosahedronGeometry(0.4, 1), material(color, true));
    top.position.y = 1.45;
    group.add(top);
  } else if (kind === "ground") {
    height = 0.2;
    const disc = new Mesh(new CylinderGeometry(0.85, 0.85, 0.08, 24), material(color));
    disc.position.y = 0.04;
    group.add(disc);
  } else if (shape === "ring") {
    height = 0.85;
    const ring = new Mesh(new TorusGeometry(0.34, 0.11, 12, 28), material(color, glow));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.5;
    group.add(ring);
  } else if (shape === "box" || shape === "tower") {
    height = shape === "tower" ? 2.1 : 0.8;
    const body = shape === "tower"
      ? new Mesh(new CylinderGeometry(0.22, 0.53, 2.1, 8), material(color, glow))
      : new Mesh(new BoxGeometry(0.56, 0.56, 0.56), material(color, glow));
    body.position.y = shape === "tower" ? 1.05 : 0.32;
    group.add(body);
  } else {
    height = 0.9;
    const orb = new Mesh(new IcosahedronGeometry(0.36, 1), material(color, glow));
    orb.position.y = 0.5;
    group.add(orb);
  }
  const ring = new Mesh(
    new RingGeometry(0.56, 0.68, 32),
    new MeshStandardMaterial({ color: 0x8fffea, emissive: 0x8fffea, emissiveIntensity: 0.5, transparent: true, opacity: 0.55, side: DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  return { group, ring, height };
}

function drawLabels(canvas: HTMLCanvasElement, target: View, camera: PerspectiveCamera, focus: string,
  records: Map<string, EntityRecord>) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, 1280, 720);
  const point = new Vector3();
  const labels: { name: string; x: number; y: number; distance: number; focused: boolean }[] = [];
  for (const entity of target.entities) {
    const record = records.get(entity.name);
    if (!record) continue;
    point.set(entity.x, (entity.y ?? 0) + record.height + 0.32, -entity.z).project(camera);
    if (point.z < -1 || point.z > 1 || Math.abs(point.x) > 1.05 || Math.abs(point.y) > 1.05) continue;
    const x = (point.x + 1) * 640;
    const y = (1 - point.y) * 360;
    const distance = Math.hypot(entity.x - target.x, (entity.y ?? 0) - (target.y ?? 0), entity.z - target.z);
    if (distance > 32) continue;
    labels.push({ name: entity.name, x, y, distance, focused: entity.name === focus });
  }
  labels.sort((a, b) => Number(b.focused) - Number(a.focused) || a.distance - b.distance);
  ctx.font = "600 22px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const placed: { x: number; y: number; width: number }[] = [];
  for (const label of labels) {
    if (placed.length >= 6) break;
    const width = Math.min(330, ctx.measureText(label.name).width + 30);
    let left = Math.max(8, Math.min(1272 - width, label.x - width / 2));
    let top = Math.max(8, label.y - 64);
    while (placed.some(p => left < p.x + p.width + 8 && left + width + 8 > p.x && Math.abs(top - p.y) < 48)) top -= 48;
    if (top < 8) continue;
    placed.push({ x: left, y: top, width });
    ctx.beginPath();
    ctx.moveTo(label.x, label.y);
    ctx.lineTo(left + width / 2, top + 38);
    ctx.strokeStyle = label.focused ? "#ffe596" : "#8fffea";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(left, top, width, 38, 11);
    ctx.fillStyle = "rgba(6,24,35,0.92)";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d6fff9";
    ctx.fillText(label.name, left + width / 2, top + 20, width - 18);
  }
}

export function animateWebGL(canvas: HTMLCanvasElement, labelCanvas: HTMLCanvasElement | null, read: () => Scene): (() => void) | undefined {
  let context: WebGL2RenderingContext | null;
  try { context = canvas.getContext("webgl2", { alpha: true, antialias: true }); } catch { return; }
  if (!context) return;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context, antialias: true });
  } catch { return; }
  renderer.setPixelRatio(1);
  renderer.setSize(1280, 720, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new ThreeScene();
  scene.fog = new FogExp2(0x0b171b, 0.022);
  const camera = new PerspectiveCamera(66, 16 / 9, 0.05, 140);
  scene.add(new AmbientLight(0xdceff2, 1.35));
  const sun = new DirectionalLight(0xfff0d8, 2.4);
  sun.position.set(-6, 10, 7);
  scene.add(sun);

  const ground = new Mesh(new PlaneGeometry(90, 90), new MeshStandardMaterial({
    color: groundColors.lab, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.74
  }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const grid = new GridHelper(80, 40, 0x8fffea, 0x8fffea);
  const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const m of gridMaterials) { m.transparent = true; m.opacity = 0.17; m.depthWrite = false; }
  grid.position.y = 0.03;
  scene.add(grid);

  const records = new Map<string, EntityRecord>();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let view: View | undefined;
  let lastGoal: View | undefined;
  let last = 0, time = 0, frame = 0, rendered = false;
  let ambience = "";

  function syncEntities(target: View) {
    const alive = new Set(target.entities.map(e => e.name));
    for (const [name, record] of records) if (!alive.has(name)) {
      scene.remove(record.group, record.ring);
      record.group.traverse(o => {
        if (o instanceof Mesh) { o.geometry.dispose(); if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose(); }
      });
      record.ring.geometry.dispose();
      if (Array.isArray(record.ring.material)) record.ring.material.forEach(m => m.dispose()); else record.ring.material.dispose();
      records.delete(name);
    }
    for (const entity of target.entities) {
      const key = [entity.name, entity.kind, entity.shape, entity.color, entity.motion].join("|");
      const existing = records.get(entity.name);
      if (existing?.key === key) continue;
      if (existing) {
        scene.remove(existing.group, existing.ring);
        existing.group.traverse(o => {
          if (o instanceof Mesh) { o.geometry.dispose(); if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose(); }
        });
        existing.ring.geometry.dispose();
        if (Array.isArray(existing.ring.material)) existing.ring.material.forEach(m => m.dispose()); else existing.ring.material.dispose();
      }
      const built = buildEntity(entity);
      records.set(entity.name, { ...built, key });
      scene.add(built.group, built.ring);
    }
  }

  function render(target: View) {
    if (ambience !== target.ambience) {
      ambience = target.ambience;
      (ground.material as MeshStandardMaterial).color.setHex(groundColors[target.ambience] ?? groundColors.lab);
    }
    syncEntities(target);
    const rad = target.yaw * Math.PI / 180;
    const eyeY = (target.y ?? 0) + 1.65;
    camera.position.set(target.x, eyeY, -target.z);
    camera.lookAt(target.x + Math.sin(rad) * 8, eyeY - 0.65, -target.z - Math.cos(rad) * 8);
    camera.updateMatrixWorld();
    if (canvas.parentElement) {
      canvas.parentElement.style.backgroundPosition = `${50 + 50 * Math.sin(rad)}% center`;
    }

    let focus = target.selected || "";
    if (!focus) {
      let nearest = Infinity;
      for (const e of target.entities) {
        const d = Math.hypot(e.x - target.x, (e.y ?? 0) - (target.y ?? 0), e.z - target.z);
        if (d < nearest) { nearest = d; focus = e.name; }
      }
    }
    for (const entity of target.entities) {
      const record = records.get(entity.name);
      if (!record) continue;
      const lift = entity.motion === "float" ? 0.18 + 0.14 * Math.sin(time * 2) : 0;
      const scale = entity.motion === "pulse" ? 1 + 0.08 * Math.sin(time * 3) : 1;
      record.group.position.set(entity.x, (entity.y ?? 0) + lift, -entity.z);
      record.group.scale.setScalar(scale);
      record.group.rotation.y = entity.motion === "spin" ? time * 1.3 : 0;
      const focusRing = entity.name === focus;
      record.ring.position.set(entity.x, (entity.y ?? 0) <= 3 ? 0.04 : (entity.y ?? 0) - 0.04, -entity.z);
      record.ring.scale.setScalar(focusRing ? 1.28 : 1);
      (record.ring.material as MeshStandardMaterial).color.setHex(focusRing ? 0xffe596 : 0x8fffea);
      (record.ring.material as MeshStandardMaterial).emissive.setHex(focusRing ? 0xffe596 : 0x8fffea);
      (record.ring.material as MeshStandardMaterial).opacity = focusRing ? 0.95 : 0.45;
    }
    renderer.render(scene, camera);
    if (labelCanvas) drawLabels(labelCanvas, target, camera, focus, records);
    rendered = true;
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const goal = read();
    const active = goal.running && !reduced.matches;
    const dt = Math.min(80, now - last || 16);
    const changed = lastGoal !== goal;
    lastGoal = goal;
    if (!rendered || changed) {
      if (!view || view.ambience !== goal.ambience || !active) view = goal;
      else view = mix(view, goal, 1 - Math.exp(-dt / 62));
      last = now;
    } else if (!active) {
      return;
    } else if (view) {
      view = mix(view, goal, 1 - Math.exp(-dt / 62));
      last = now;
    }
    if (active) time += dt / 1000;
    if (view) render(view);
  }

  try { render(read()); } catch { renderer.dispose(); return; }
  last = performance.now();
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    scene.traverse(o => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose();
      }
    });
    renderer.dispose();
  };
}
