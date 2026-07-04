import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = fileURLToPath(new URL("../output", import.meta.url));
mkdirSync(outDir, { recursive: true });

const W = 2200;
const H = 2200;
const mineral = "#d9c7ff";
const mineralLight = "#f6efff";
const mineralSide = "#b6a2e4";

function poly(points, attrs = {}) {
  return `<polygon points="${points.map((p) => p.join(",")).join(" ")}" ${attr(attrs)} />`;
}

function ellipse(cx, cy, rx, ry, attrs = {}) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${attr(attrs)} />`;
}

function circle(cx, cy, r, attrs = {}) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" ${attr(attrs)} />`;
}

function line(x1, y1, x2, y2, attrs = {}) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attr(attrs)} />`;
}

function path(d, attrs = {}) {
  return `<path d="${d}" ${attr(attrs)} />`;
}

function attr(attrs) {
  return Object.entries(attrs)
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ");
}

function base(size = 1, color = "#a5f08b") {
  const w = 50 * size;
  const h = 20 * size;
  return [
    poly([[0, -h], [w, 0], [0, h], [-w, 0]], { fill: color, opacity: 0.13, stroke: color, "stroke-width": 2, "stroke-opacity": 0.45 }),
    poly([[0, -h], [w, 0], [0, h], [-w, 0]], { fill: "none", stroke: "#f7fff2", "stroke-width": 1.2, "stroke-opacity": 0.22 })
  ].join("");
}

function leaf(cx, cy, w, h, slant, fill, opacity = 1) {
  return [
    poly([[cx + slant, cy - h / 2], [cx + w / 2, cy], [cx - slant * 0.2, cy + h / 2], [cx - w / 2, cy + h * 0.04]], {
      fill,
      opacity
    }),
    ellipse(cx - w * 0.12 + slant * 0.2, cy - h * 0.12, w * 0.22, h * 0.11, { fill: "#f1ffb5", opacity: opacity * 0.18 }),
    line(cx - slant * 0.2, cy + h / 2, cx + slant, cy - h / 2, { stroke: "#e7ff9a", "stroke-width": 1.2, "stroke-opacity": opacity * 0.22 })
  ].join("");
}

function isoColumn(x, y, width, height, color) {
  const half = width / 2;
  const topY = y - height;
  return [
    poly([[x + half * 0.28, topY + 4], [x + half, y - 2], [x + half * 0.38, y], [x + half * 0.12, topY + 8]], { fill: shade(color, -0.28) }),
    poly([[x - half * 0.28, topY + 4], [x - half, y - 2], [x - half * 0.38, y], [x - half * 0.12, topY + 8]], { fill: shade(color, -0.08) }),
    ellipse(x, topY + 4, width * 0.31, 5, { fill: shade(color, 0.18) })
  ].join("");
}

function motherTree() {
  return [
    base(1.55, "#a5f08b"),
    line(-7, 4, -33, 19, { stroke: "#694322", "stroke-width": 4, "stroke-linecap": "round" }),
    line(-2, 8, -17, 27, { stroke: "#694322", "stroke-width": 4, "stroke-linecap": "round" }),
    line(7, 4, 32, 18, { stroke: "#694322", "stroke-width": 4, "stroke-linecap": "round" }),
    line(2, 9, 15, 27, { stroke: "#694322", "stroke-width": 4, "stroke-linecap": "round" }),
    line(0, 9, 0, 30, { stroke: "#694322", "stroke-width": 4, "stroke-linecap": "round" }),
    poly([[-14, 11], [-9, -40], [-2, -64], [11, -42], [14, 11], [0, 20]], { fill: "#72431f" }),
    poly([[-2, -42], [7, -38], [8, 3], [2, 15]], { fill: "#c5873c", opacity: 0.76 }),
    line(-5, -35, -24, -58, { stroke: "#6b3f20", "stroke-width": 3, "stroke-linecap": "round" }),
    line(6, -36, 25, -59, { stroke: "#6b3f20", "stroke-width": 3, "stroke-linecap": "round" }),
    line(0, -49, 0, -74, { stroke: "#6b3f20", "stroke-width": 3, "stroke-linecap": "round" }),
    leaf(-25, -72, 42, 24, -8, "#6bb33a"),
    leaf(24, -72, 42, 24, 8, "#5fa734"),
    leaf(0, -90, 52, 28, 0, "#abe047"),
    leaf(-6, -62, 54, 25, -2, "#82c83e"),
    leaf(12, -82, 44, 23, 4, "#95d842"),
    poly([[0, -43], [10, -25], [4, -7], [-8, -9], [-11, -27]], { fill: "#20d8de" }),
    poly([[0, -36], [4, -25], [0, -14], [-4, -25]], { fill: "#eaffff", opacity: 0.8 }),
    ellipse(0, -25, 14, 5, { fill: "none", stroke: "#9fffff", "stroke-width": 2, opacity: 0.45 })
  ].join("");
}

function worldTree() {
  const rings = [
    poly([[-82, 23], [0, -18], [82, 23], [0, 58]], { fill: "#e9f3df", opacity: 0.28 }),
    ellipse(0, 20, 68, 16, { fill: "none", stroke: "#f7fff1", "stroke-width": 3, opacity: 0.5 }),
    ellipse(0, 20, 52, 12, { fill: "none", stroke: "#8ff8e7", "stroke-width": 2, opacity: 0.36 })
  ];
  const trunks = [
    trunk(-34, -22, -9, 154, 13, "#e7f1e8"),
    trunk(34, 22, 10, 154, 13, "#ddebe4"),
    trunk(-13, -8, -18, 184, 15, "#f7fbf2"),
    trunk(13, 8, 18, 184, 15, "#eef5ee"),
    trunk(0, 0, 0, 206, 18, "#ffffff")
  ].join("");
  const ribs = [
    line(-34, -86, -72, -134, { stroke: "#e9f1e8", "stroke-width": 4, "stroke-linecap": "round" }),
    line(34, -86, 72, -134, { stroke: "#e9f1e8", "stroke-width": 4, "stroke-linecap": "round" }),
    line(-15, -128, -46, -174, { stroke: "#e9f1e8", "stroke-width": 4, "stroke-linecap": "round" }),
    line(15, -128, 46, -174, { stroke: "#e9f1e8", "stroke-width": 4, "stroke-linecap": "round" }),
    line(0, -158, 0, -210, { stroke: "#e9f1e8", "stroke-width": 4, "stroke-linecap": "round" })
  ].join("");
  const petals = [
    leaf(0, -224, 70, 42, 0, "#ffffff", 0.96),
    leaf(-43, -206, 66, 36, -15, "#f5f5ec", 0.96),
    leaf(43, -206, 66, 36, 15, "#f4f7ef", 0.96),
    leaf(-20, -246, 52, 36, -8, "#ffffff", 0.96),
    leaf(22, -246, 52, 36, 8, "#f9f7ef", 0.96),
    leaf(0, -190, 82, 37, 0, "#e8f2dc", 0.96),
    leaf(-62, -182, 48, 27, -12, "#ddeccf", 0.96),
    leaf(63, -182, 48, 27, 12, "#d8e9ce", 0.96),
    leaf(-66, -162, 48, 20, -12, "#aed865", 0.78),
    leaf(67, -162, 48, 20, 12, "#aed865", 0.78)
  ].join("");
  return [
    base(2.55, "#edfff5"),
    ...rings,
    trunks,
    ribs,
    petals,
    ellipse(0, -96, 15, 28, { fill: "#69f7e7", opacity: 0.75 }),
    ellipse(-3, -103, 5, 16, { fill: "#ffffff", opacity: 0.72 }),
    ellipse(0, -96, 26, 10, { fill: "none", stroke: "#bffff6", "stroke-width": 2, opacity: 0.45 }),
    ellipse(0, -25, 60, 13, { fill: "none", stroke: "#bffff6", "stroke-width": 2, opacity: 0.32 }),
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (Math.PI * 2 * i) / 10;
      return ellipse(Math.cos(a) * 70, -195 + Math.sin(a) * 26, 5, 2.8, { fill: "#fff6b1", opacity: 0.72 });
    })
  ].join("");
}

function trunk(base, mid, top, h, w, color) {
  const midY = -h * 0.54;
  const topY = -h;
  return [
    poly([[base - w, 18], [mid - w * 0.55, midY], [top - w * 0.25, topY], [top + w * 0.45, topY - 7], [mid + w * 0.55, midY + 2], [base + w, 17], [base, 31]], { fill: color }),
    poly([[base + w * 0.15, 14], [mid + w * 0.25, midY], [top + w * 0.42, topY - 5], [base + w, 17], [base, 31]], { fill: "#b7d8c8", opacity: 0.22 })
  ].join("");
}

function spire(color = "#edfff5") {
  return [
    base(1.5, color),
    poly([[-28, -6], [0, -18], [28, -6], [0, 8]], { fill: "#e9f0ee" }),
    poly([[28, -6], [0, 8], [0, 16], [28, 0]], { fill: "#bec7c3" }),
    poly([[-8, -96], [8, -99], [14, -13], [-6, -8]], { fill: "#f7fbfb" }),
    poly([[8, -99], [16, -12], [14, -13], [4, -96]], { fill: "#cfd9d8" }),
    line(0, -92, 0, -14, { stroke: color, "stroke-width": 2, opacity: 0.75 }),
    ellipse(0, -111, 22, 6, { fill: color, opacity: 0.45 }),
    circle(0, -111, 5, { fill: "#ffffff", opacity: 0.75 })
  ].join("");
}

function solarBloom() {
  const petals = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 6;
    return ellipse(Math.cos(a) * 7, -22 + Math.sin(a) * 4, 6, 3, { fill: "#ffd65a" });
  });
  return [
    base(1, "#ffdd66"),
    poly([[-18, -2], [0, -10], [18, -2], [0, 7]], { fill: "#32562f", opacity: 0.86 }),
    ellipse(-7, -6, 9, 4.5, { fill: "#5fa443" }),
    ellipse(7, -5, 9, 4.5, { fill: "#5fa443" }),
    ...petals,
    circle(0, -22, 4, { fill: "#fff6b1" })
  ].join("");
}

function waterRoot() {
  return [
    base(1, "#68f2e7"),
    line(0, -6, -18, 6, { stroke: "#7c5f2d", "stroke-width": 3, "stroke-linecap": "round" }),
    line(0, -6, 18, 6, { stroke: "#7c5f2d", "stroke-width": 3, "stroke-linecap": "round" }),
    poly([[0, -40], [13, -18], [5, -5], [-7, -8], [-13, -20]], { fill: "#12808e" }),
    poly([[-2, -34], [5, -17], [1, -9], [-6, -16]], { fill: "#6ef4f6", opacity: 0.86 })
  ].join("");
}

function nutrientPods() {
  return [
    base(1, "#a8f0a3"),
    poly([[-17, -2], [0, -10], [17, -2], [0, 7]], { fill: "#35562a" }),
    ellipse(-9, -13, 7, 4.5, { fill: "#70d943" }),
    ellipse(0, -19, 8, 5.2, { fill: "#70d943" }),
    ellipse(9, -13, 7, 4.5, { fill: "#70d943" }),
    ellipse(-2, -8, 6, 4, { fill: "#70d943" })
  ].join("");
}

function minerBloom() {
  return [
    base(1, mineral),
    poly([[-18, -2], [0, -11], [18, -2], [0, 8]], { fill: "#52625d" }),
    crystal(-9, -5, 24, 8),
    crystal(1, -5, 34, 10),
    crystal(11, -5, 20, 7),
    line(-6, -25, 7, -14, { stroke: "#ffffff", "stroke-width": 1.6, opacity: 0.7 })
  ].join("");
}

function crystal(dx, y, h, w) {
  return [
    poly([[dx, y - h], [dx + w, y - 8], [dx, y - 3], [dx - w, y - 9]], { fill: mineralLight }),
    poly([[dx, y - h], [dx + w, y - 8], [dx + 1, y - 4]], { fill: mineralSide })
  ].join("");
}

function bank(color) {
  return [
    base(1.3, color),
    isoColumn(0, 0, 42, 19, shade(color, -0.18)),
    ellipse(0, -27, 15, 5, { fill: color, opacity: 0.86 }),
    ellipse(0, -38, 17, 5, { fill: "none", stroke: shade(color, 0.22), "stroke-width": 2, opacity: 0.85 }),
    line(-10, -29, -16, -18, { stroke: shade(color, 0.22), "stroke-width": 2 }),
    line(10, -29, 16, -18, { stroke: shade(color, 0.22), "stroke-width": 2 })
  ].join("");
}

function storage() {
  return [
    base(1.4, "#a5f08b"),
    isoColumn(-12, 2, 24, 21, "#9ad982"),
    isoColumn(12, 2, 24, 19, "#72a86b"),
    isoColumn(0, -5, 28, 27, "#c7dfa5")
  ].join("");
}

function lens(color) {
  return [
    base(1.3, color),
    isoColumn(0, 0, 42, 25, shade(color, -0.35)),
    poly([[0, -62], [-14, -23], [14, -23]], { fill: color, opacity: 0.42 }),
    ellipse(0, -64, 19, 6, { fill: "none", stroke: color, "stroke-width": 3, opacity: 0.84 })
  ].join("");
}

function loom() {
  return [
    base(1.3, "#a8f0a3"),
    isoColumn(0, 0, 42, 18, "#5aa660"),
    ...[-2, -1, 0, 1, 2].map((i) => line(-18, -18 + i * 4, 18, -12 - i * 4, { stroke: "#caffc4", "stroke-width": 2, opacity: 0.68 })),
    ellipse(0, -25, 17, 5, { fill: "#a8f0a3" })
  ].join("");
}

function thorn() {
  return [
    base(1.6, "#fff6b1"),
    isoColumn(0, 0, 50, 22, "#9b9f78"),
    line(0, -8, 0, -62, { stroke: "#fff6b1", "stroke-width": 4, "stroke-linecap": "round", opacity: 0.85 }),
    line(0, -29, -18, -45, { stroke: "#6f8f62", "stroke-width": 3, "stroke-linecap": "round" }),
    line(0, -25, 18, -40, { stroke: "#6f8f62", "stroke-width": 3, "stroke-linecap": "round" }),
    ellipse(0, -66, 14, 5, { fill: "#fff6b1", opacity: 0.65 })
  ].join("");
}

const items = [
  ["母树", "3x3 起点核心", motherTree, 1.34],
  ["世界树核心", "5x5 终局地标", worldTree, 0.86],
  ["晶塔", "3x3 控制地标", () => spire("#edfff5"), 1.16],
  ["晶塔·紫晶区", "矿系共鸣", () => spire(mineral), 1.16],
  ["日光花", "阳光生产", solarBloom, 1.55],
  ["汲水根", "水分生产", waterRoot, 1.55],
  ["养分荚", "养分生产", nutrientPods, 1.55],
  ["开矿花", "矿质生产", minerBloom, 1.55],
  ["存储站", "通用仓储", storage, 1.38],
  ["日冕透镜", "高地聚光", () => lens("#ffdd66"), 1.38],
  ["涌泉球茎", "水边共鸣", () => lens("#68f2e7"), 1.38],
  ["菌丝织机", "净化/养分", loom, 1.38],
  ["时光荆棘", "生产加速", thorn, 1.38]
];

function card(item, index) {
  const [name, desc, draw, scale] = item;
  const cols = 4;
  const cardW = 480;
  const cardH = 405;
  const gapX = 32;
  const gapY = 40;
  const x = 96 + (index % cols) * (cardW + gapX);
  const y = 210 + Math.floor(index / cols) * (cardH + gapY);
  const artY = name === "世界树核心" ? y + 315 : y + 270;
  return `
  <g transform="translate(${x},${y})">
    <rect width="${cardW}" height="${cardH}" rx="18" fill="#fffdf6" opacity="0.9" stroke="#ded8ca"/>
    <text x="28" y="42" font-size="25" font-weight="700" fill="#39452f">${name}</text>
    <text x="28" y="73" font-size="16" fill="#718068">${desc}</text>
    <g transform="translate(${cardW / 2},${artY - y}) scale(${scale})">${draw()}</g>
  </g>`;
}

function shade(hex, amount) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const r = clamp((value >> 16) + amount * 255);
  const g = clamp(((value >> 8) & 255) + amount * 255);
  const b = clamp((value & 255) + amount * 255);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function clamp(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8f5ed"/>
      <stop offset="55%" stop-color="#efeadf"/>
      <stop offset="100%" stop-color="#e5dfd2"/>
    </linearGradient>
    <filter id="soft">
      <feGaussianBlur stdDeviation="2"/>
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <circle cx="260" cy="104" r="120" fill="#fff0bf" opacity="0.28" filter="url(#soft)"/>
  <text x="80" y="82" font-size="42" font-weight="800" fill="#35452f">植物城建筑矢量美术参考</text>
  <text x="82" y="120" font-size="20" fill="#6f715f">当前游戏内矢量绘制风格总览，用于后续精细美术生图参考</text>
  ${items.map(card).join("\n")}
</svg>`;

const svgPath = join(outDir, "building-art-reference.svg");
writeFileSync(svgPath, svg, "utf8");
console.log(svgPath);
