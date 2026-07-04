import { COLS, ROWS, TILE } from "../core/content";
import type { Point } from "../core/types";

export const ISO_W = TILE * 1.72;
export const ISO_H = TILE * 0.86;
export const ISO_HALF_W = ISO_W / 2;
export const ISO_HALF_H = ISO_H / 2;
export const TILE_THICKNESS = 7;
export const WORLD_MARGIN_X = 270;
export const WORLD_MARGIN_TOP = 150;
export const WORLD_MARGIN_BOTTOM = 300;
export const originX = ROWS * ISO_HALF_W + WORLD_MARGIN_X;
export const originY = WORLD_MARGIN_TOP;
export const worldWidth = (COLS + ROWS) * ISO_HALF_W + WORLD_MARGIN_X * 2;
export const worldHeight = (COLS + ROWS) * ISO_HALF_H + WORLD_MARGIN_TOP + WORLD_MARGIN_BOTTOM;

export type IsoPoint = { x: number; y: number };

export function toIso(x: number, y: number, z = 0): IsoPoint {
  return {
    x: originX + (x - y) * ISO_HALF_W,
    y: originY + (x + y) * ISO_HALF_H - z
  };
}

export function fromIso(x: number, y: number): Point {
  const dx = (x - originX) / ISO_HALF_W;
  const dy = (y - originY) / ISO_HALF_H;
  return {
    x: (dy + dx) / 2,
    y: (dy - dx) / 2
  };
}

export function tilePoints(x: number, y: number, z = 0): IsoPoint[] {
  return [toIso(x, y, z), toIso(x + 1, y, z), toIso(x + 1, y + 1, z), toIso(x, y + 1, z)];
}

export function footprintPoints(x: number, y: number, size: number, z = 0): IsoPoint[] {
  return [toIso(x, y, z), toIso(x + size, y, z), toIso(x + size, y + size, z), toIso(x, y + size, z)];
}

export function depthFor(x: number, y: number): number {
  return 1000 + (x + y) * 12;
}

export function lerpPoint(from: IsoPoint, to: IsoPoint, amount: number): IsoPoint {
  return {
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount
  };
}
