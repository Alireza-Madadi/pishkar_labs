export type Track = { straight: number; radius: number; width: number; laps: number; rivals: number; surface: "grass" | "dirt" };
export const sampleTrack: Track = { straight: 20, radius: 8, width: 7, laps: 1, rivals: 2, surface: "dirt" };
export type Horse = { distance: number; lane: number; speed: number; stamina: number; stride: number; finish?: number };
export type Race = { time: number; player: Horse; rivals: Horse[]; rail: boolean; traffic: boolean };
export type Reins = { effort: number; steering: number };

export function isTrack(value: Record<string, unknown>): value is Track {
  return typeof value.straight === "number" && value.straight >= 8 && value.straight <= 120 &&
    typeof value.radius === "number" && value.radius >= 5 && value.radius <= 50 &&
    typeof value.width === "number" && value.width >= 4 && value.width <= Math.min(12, value.radius * 1.5) &&
    typeof value.laps === "number" && Number.isInteger(value.laps) && value.laps >= 1 && value.laps <= 6 &&
    typeof value.rivals === "number" && Number.isInteger(value.rivals) && value.rivals >= 0 && value.rivals <= 3 &&
    (value.surface === "grass" || value.surface === "dirt");
}

export function trackLength(track: Track) {
  return 2 * track.straight + 2 * Math.PI * track.radius;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function trackPoint(track: Track, distance: number, lane = 0) {
  const length = trackLength(track);
  const d = ((distance % length) + length) % length;
  const half = track.straight / 2;
  const arc = Math.PI * track.radius;
  const radius = track.radius - lane;
  if (d < track.straight) return { x: -radius, z: half - d, yaw: 0, curved: false };
  if (d < track.straight + arc) {
    const angle = Math.PI + (d - track.straight) / track.radius;
    return { x: radius * Math.cos(angle), z: -half + radius * Math.sin(angle), yaw: Math.PI - angle, curved: true };
  }
  if (d < 2 * track.straight + arc) return { x: radius, z: -half + d - track.straight - arc, yaw: Math.PI, curved: false };
  const angle = (d - 2 * track.straight - arc) / track.radius;
  return { x: radius * Math.cos(angle), z: half + radius * Math.sin(angle), yaw: -angle - Math.PI, curved: true };
}

const horse = (lane: number): Horse => ({ distance: 0, lane, speed: 0, stamina: 1, stride: 0 });

export function startRace(track: Track): Race {
  return { time: 0, player: horse(-track.width * 0.34), rail: false, traffic: false,
    rivals: Array.from({ length: track.rivals }, (_, i) => horse(track.width * (-0.12 + 0.23 * i))) };
}

export function ride(race: Race, track: Track, input: Reins, seconds: number): Race {
  const dt = Number.isFinite(seconds) ? clamp(seconds, 0, 0.1) : 0;
  const lap = trackLength(track);
  const finishLine = lap * track.laps;
  let rail = false;
  let traffic = false;
  function advance(horse: Horse, reins: Reins, player: boolean): Horse {
    if (horse.finish !== undefined || dt === 0) return horse;
    const maxLane = track.width / 2 - 0.48;
    const desiredLane = horse.lane + reins.steering * (0.25 + 0.2 * horse.speed) * dt;
    const lane = clamp(desiredLane, -maxLane, maxLane);
    const touched = lane !== desiredLane;
    if (player) rail = touched;
    const bend = trackPoint(track, horse.distance).curved;
    const top = track.surface === "dirt" ? 14 : 12.5;
    const grip = track.surface === "dirt" ? 9 : 7.6;
    const curveLimit = bend ? Math.sqrt(grip * (track.radius - lane)) : top;
    let desired = Math.min(top * (0.68 + 0.32 * horse.stamina), curveLimit) * clamp(reins.effort, 0, 1);
    let drafting = false;
    if (player) for (const rival of race.rivals) {
      if (rival.finish !== undefined || Math.abs(rival.lane - lane) >= 0.72) continue;
      const gap = ((rival.distance - horse.distance) % lap + lap) % lap;
      if (gap > 0.05 && gap < 2.4) {
        desired = Math.min(desired, Math.max(0, rival.speed + (gap - 1.6) * 2.6));
        traffic = true;
      }
      if (gap > 1.5 && gap < 6) drafting = true;
    }
    const acceleration = clamp((desired - horse.speed) * 1.5, reins.effort < 0 ? -9 : -4.5, 3.2);
    const speed = clamp(horse.speed + (acceleration - (touched ? 5 : 0)) * dt, 0, top);
    const covered = (horse.speed + speed) * 0.5 * dt / (bend ? 1 - lane / track.radius : 1);
    const distance = Math.min(finishLine, horse.distance + covered);
    const finish = distance === finishLine && covered > 0
      ? race.time + dt * (finishLine - horse.distance) / covered : undefined;
    const load = speed / top;
    return { distance, lane, speed: finish === undefined ? speed : 0,
      stamina: clamp(horse.stamina + (load > 0.72 ? -0.035 * load * (drafting ? 0.75 : 1) : 0.019) * dt, 0, 1),
      stride: horse.stride + (speed > 0.15 ? (0.9 + speed / 4.4) * dt : 0), finish };
  }
  const player = advance(race.player, input, true);
  const rivals = race.rivals.map((horse, index) => advance(horse, {
    effort: 0.75 + index * 0.055 + 0.035 * Math.sin(race.time * 0.35 + index), steering: 0
  }, false));
  return { player, rivals, rail, traffic, time: race.time + dt };
}

export function raceRank(race: Race) {
  return 1 + race.rivals.filter((horse) => race.player.finish !== undefined
    ? horse.finish !== undefined && horse.finish < race.player.finish
    : horse.finish !== undefined || horse.distance > race.player.distance).length;
}
