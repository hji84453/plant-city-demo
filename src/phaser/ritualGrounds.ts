export type RitualGround = {
  kind: "sun" | "spring" | "mycelium" | "chrono" | "seed";
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  angle: number;
  inner: number;
  ring: number;
  outer: number;
  fill: number;
  line: number;
  salt: number;
};

export const ritualGrounds: RitualGround[] = [
  { kind: "sun", cx: 74, cy: 16, sx: 1.05, sy: 0.78, angle: -0.18, inner: 2.5, ring: 3.7, outer: 5.9, fill: 0xffd65a, line: 0xfff1a6, salt: 41 },
  { kind: "spring", cx: 80, cy: 42, sx: 1, sy: 0.82, angle: -0.24, inner: 2.6, ring: 4.6, outer: 6.4, fill: 0x45d9ca, line: 0xb8fff0, salt: 43 },
  { kind: "mycelium", cx: 51, cy: 45, sx: 1.12, sy: 0.72, angle: 0.22, inner: 3, ring: 4.2, outer: 5.8, fill: 0x5ee06d, line: 0xcaffc4, salt: 47 },
  { kind: "chrono", cx: 65, cy: 57, sx: 0.86, sy: 0.68, angle: -0.14, inner: 2.6, ring: 4.2, outer: 6.3, fill: 0xfff6b1, line: 0xf4ffe6, salt: 53 },
  { kind: "seed", cx: 21, cy: 37, sx: 0.96, sy: 0.82, angle: -0.2, inner: 2.4, ring: 4.4, outer: 6.1, fill: 0x9be67c, line: 0xd8ffc4, salt: 59 }
];

export function ritualGround(x: number, y: number): RitualGround | null {
  for (const ground of ritualGrounds) {
    if (ritualMetric2d(x, y, ground) <= ground.outer) return ground;
  }
  return null;
}

export function ritualMetric2d(x: number, y: number, ground: RitualGround): number {
  const dx = x - ground.cx;
  const dy = y - ground.cy;
  const cos = Math.cos(ground.angle);
  const sin = Math.sin(ground.angle);
  const px = dx * cos + dy * sin;
  const py = dy * cos - dx * sin;
  return Math.sqrt((px ** 2) / (ground.sx ** 2) + (py ** 2) / (ground.sy ** 2));
}
