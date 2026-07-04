import { COLS, ROWS } from "./content";
import type { GameState, TerrainType, TileState } from "./types";

export function makeTiles(state: GameState): void {
  state.tiles = [];
  for (let y = 0; y < ROWS; y += 1) {
    const row: TileState[] = [];
    for (let x = 0; x < COLS; x += 1) {
      const playable = isPlayableTile(x, y);
      row.push({
        x,
        y,
        terrain: playable ? terrainAt(x, y) : "wasteland",
        controlled: false,
        playable,
        building: null,
        shade: tileShade(x, y)
      });
    }
    state.tiles.push(row);
  }
}

function terrainAt(x: number, y: number): TerrainType {
  const ritualTerrain = ritualTerrainAt(x, y);
  if (ritualTerrain) return ritualTerrain;

  const motherPlaza = rotatedEllipse(x, y, 48, 33, 9.5, 6.6, -0.08);
  if (motherPlaza < 1) return "fertile";

  const cityRiver = ribbonDistance(x, y, [
    { x: 40, y: 6 },
    { x: 42, y: 14 },
    { x: 47, y: 21 },
    { x: 60, y: 25 },
    { x: 69, y: 31 },
    { x: 72, y: 36 },
    { x: 72, y: 41 },
    { x: 68, y: 48 },
    { x: 61, y: 58 }
  ]);
  const sideCanal = ribbonDistance(x, y, [
    { x: 70, y: 38 },
    { x: 78, y: 41 },
    { x: 85, y: 44 }
  ]);
  const westStream = ribbonDistance(x, y, [
    { x: 36, y: 32 },
    { x: 39, y: 32 },
    { x: 43, y: 33 }
  ]);
  const southeastLake = rotatedEllipse(x, y, 76, 41, 10.5, 6.8, -0.24);
  const westLake = rotatedEllipse(x, y, 35, 32, 4.4, 2.9, -0.2);
  if (southeastLake < 1 || westLake < 1 || cityRiver < 1.28 || sideCanal < 0.9 || westStream < 0.62) return "water";

  const cityWall = Math.abs(cityWallMetric(x, y) - 1) < 0.075;
  const innerRing = Math.abs(rotatedEllipse(x, y, 48, 33, 17.5, 11.5, -0.08) - 1) < 0.055;
  if (cityWall || innerRing || radialRoadDistance(x, y) < 0.7) return "ruins";

  const northTerrace = rotatedEllipse(x, y, 45, 13, 19, 4.7, 0.04);
  const eastTerrace = rotatedEllipse(x, y, 70, 20, 13, 5, -0.18);
  const westPocketRidge = rotatedEllipse(x, y, 34, 25, 7.5, 3.4, -0.42);
  if (northTerrace < 1 || eastTerrace < 1 || westPocketRidge < 1) return "highland";

  const mineralGate = ribbonDistance(x, y, [
    { x: 24, y: 49 },
    { x: 39, y: 50 },
    { x: 54, y: 53 },
    { x: 72, y: 54 }
  ]);
  const southQuarry = rotatedEllipse(x, y, 64, 55, 12, 5, 0.08);
  if (mineralGate < 1.2 || southQuarry < 1) return "mineral";

  const seedGrove = rotatedEllipse(x, y, 27, 37, 8, 5, -0.25);
  const foundryGarden = rotatedEllipse(x, y, 53, 44, 7.8, 4.8, 0.22);
  const westGarden = rotatedEllipse(x, y, 39, 27, 7, 4, -0.1);
  if (seedGrove < 1 || foundryGarden < 1 || westGarden < 1) return "fertile";

  const westBlocks = rotatedEllipse(x, y, 33, 39, 9, 5, -0.25);
  const lowerBlocks = rotatedEllipse(x, y, 57, 38, 11, 6, 0.18);
  if (westBlocks < 0.9 || lowerBlocks < 0.85) return "ruins";

  return "wasteland";
}

function ritualTerrainAt(x: number, y: number): TerrainType | null {
  const sun = ritualMetric(x, y, 74, 16, 1.05, 0.78, -0.18);
  if (sun < 2.35) return "ruins";
  if (sun < 5.8) return "highland";

  const spring = ritualMetric(x, y, 80, 42, 1.0, 0.82, -0.24);
  if (spring < 2.35) return "ruins";
  if (spring < 6.2) return "water";

  const mycelium = ritualMetric(x, y, 51, 45, 1.12, 0.72, 0.22);
  if (mycelium < 2.5) return "ruins";
  if (mycelium < 5.3 && (Math.abs(mycelium - 4.2) < 0.7 || tileShade(x, y) > 0)) return "fertile";

  const chrono = ritualMetric(x, y, 65, 57, 0.86, 0.68, -0.14);
  if (chrono < 2.35) return "ruins";
  if (chrono < 5.4) return "mineral";

  const seed = ritualMetric(x, y, 21, 37, 0.96, 0.82, -0.2);
  if (seed < 2.5) return "ruins";
  if (seed < 5.9) return "fertile";

  return null;
}

function ritualMetric(x: number, y: number, cx: number, cy: number, sx: number, sy: number, angle: number): number {
  return Math.sqrt(rotatedEllipse(x, y, cx, cy, sx, sy, angle));
}

function isPlayableTile(x: number, y: number): boolean {
  const walledCity = cityWallMetric(x, y) < 1;
  const springGate = rotatedEllipse(x, y, 72, 39, 13, 10, -0.25) < 1;
  const southGate = rotatedEllipse(x, y, 57, 55, 18, 6, 0.05) < 1;
  const seedGate = rotatedEllipse(x, y, 27, 37, 10, 8, -0.2) < 1;
  const sunGate = rotatedEllipse(x, y, 44, 14, 18, 6, 0.04) < 1;
  const sunTerraceGate = rotatedEllipse(x, y, 70, 18, 15, 7, -0.18) < 1;

  if (!(walledCity || springGate || southGate || seedGate || sunGate || sunTerraceGate)) return false;

  const westCut = rotatedEllipse(x, y, 12, 27, 6, 11, 0.16) < 1;
  const eastCut = rotatedEllipse(x, y, 91, 31, 6, 11, -0.2) < 1;
  return !(westCut || eastCut);
}

function cityWallMetric(x: number, y: number): number {
  return rotatedEllipse(x, y, 48, 33, 34, 22, -0.08);
}

function radialRoadDistance(x: number, y: number): number {
  return Math.min(
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 41, y: 18 }, { x: 39, y: 8 }]),
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 60, y: 23 }, { x: 74, y: 16 }]),
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 63, y: 33 }, { x: 80, y: 36 }]),
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 62, y: 46 }, { x: 65, y: 57 }]),
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 43, y: 45 }, { x: 31, y: 52 }]),
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 35, y: 35 }, { x: 21, y: 37 }]),
    ribbonDistance(x, y, [{ x: 48, y: 33 }, { x: 40, y: 27 }, { x: 30, y: 22 }])
  );
}

function rotatedEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number, angle: number): number {
  const dx = x - cx;
  const dy = y - cy;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const px = dx * cos + dy * sin;
  const py = dy * cos - dx * sin;
  return (px ** 2) / (rx ** 2) + (py ** 2) / (ry ** 2);
}

function ribbonDistance(x: number, y: number, points: { x: number; y: number }[]): number {
  let closest = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    closest = Math.min(closest, bandDistance(x, y, points[i].x, points[i].y, points[i + 1].x, points[i + 1].y));
  }
  return closest;
}

function bandDistance(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSq));
  const px = ax + dx * t;
  const py = ay + dy * t;
  return Math.hypot(x - px, y - py);
}

function tileShade(x: number, y: number): number {
  return ((x * 17 + y * 31 + (x * y) % 13) % 11 - 5) / 100;
}
