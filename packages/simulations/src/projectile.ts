export type Launch = { speed: number; angle: number; height: number; gravity: number };

export function trajectory({ speed, angle, height, gravity }: Launch) {
  if (![speed, angle, height, gravity].every(Number.isFinite) || speed < 0 || speed > 300 ||
      angle < 0 || angle > 90 || height < 0 || height > 1000 || gravity < 0.1 || gravity > 30) {
    throw new RangeError("Invalid launch inputs");
  }
  const radians = angle * Math.PI / 180;
  const vx = speed * Math.cos(radians);
  const vy = speed * Math.sin(radians);
  const duration = (vy + Math.sqrt(vy ** 2 + 2 * gravity * height)) / gravity;
  return {
    duration, range: duration * vx, apex: height + vy ** 2 / (2 * gravity),
    samples: Array.from({ length: 11 }, (_, i) => {
      const time = i * duration / 10;
      return { time, x: vx * time, y: Math.max(0, height + vy * time - 0.5 * gravity * time ** 2) };
    })
  };
}
