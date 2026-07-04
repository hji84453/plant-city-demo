import type { BuildingType, ResourceKey, TerrainType, ToolType } from "../core/types";

export const MINERAL_CRYSTAL = 0xd9c7ff;
export const MINERAL_CRYSTAL_LIGHT = 0xf6efff;
export const MINERAL_CRYSTAL_SIDE = 0xb6a2e4;

export function placeholderColor(type: ToolType): number {
  return {
    inspect: 0xedfff5,
    remove: 0xff6b6b,
    mother: 0x5ee06d,
    vine: 0x5bc760,
    solar: 0xffd65a,
    water: 0x45d9ca,
    nutrient: 0x5ee06d,
    miner: MINERAL_CRYSTAL,
    storage: 0x9ad982,
    solarLens: 0xffd65a,
    springBulb: 0x45d9ca,
    myceliumLoom: 0x5ee06d,
    chronoThorn: 0xfff6b1,
    sunRelic: 0xffd65a,
    springRelic: 0x45d9ca,
    myceliumRelic: 0x5ee06d,
    chronoRelic: 0xfff6b1,
    seedRelic: 0xedfff5,
    spire: 0xedfff5,
    worldTree: 0x5ee06d
  }[type];
}

export function footprintColor(type: BuildingType): number {
  if (type === "spire" || type === "seedRelic") return 0xedfff5;
  if (type === "springBulb" || type === "springRelic" || type === "water") return 0x68f2e7;
  if (type === "solarLens" || type === "sunRelic" || type === "solar") return 0xffdd66;
  if (type === "chronoThorn" || type === "chronoRelic") return 0xfff6b1;
  return 0xa5f08b;
}

export function resourceColor(resource: ResourceKey): number {
  return {
    sunlight: 0xffdd66,
    water: 0x68f2e7,
    nutrient: 0xa8f0a3,
    mineral: MINERAL_CRYSTAL
  }[resource];
}

export function primaryOutputResource(output: Partial<Record<ResourceKey, number>> | undefined): ResourceKey | null {
  if (!output) return null;
  const entries = Object.entries(output) as [ResourceKey, number][];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0]?.[0] ?? null;
}

export function samePoint(a: { x: number; y: number } | null, b: { x: number; y: number } | null): boolean {
  return a?.x === b?.x && a?.y === b?.y;
}

export function terrainBaseColor(terrain: TerrainType): number {
  return {
    wasteland: 0xa97834,
    fertile: 0x8fbf72,
    water: 0x0b7f86,
    mineral: 0x7f8272,
    highland: 0xb3a45c,
    ruins: 0x65675e
  }[terrain];
}

export function shadeNumber(color: number, amount: number): number {
  const r = Math.max(0, Math.min(255, (color >> 16) + amount * 255));
  const g = Math.max(0, Math.min(255, ((color >> 8) & 255) + amount * 255));
  const b = Math.max(0, Math.min(255, (color & 255) + amount * 255));
  return (Math.round(r) << 16) + (Math.round(g) << 8) + Math.round(b);
}

export function tileNoise(x: number, y: number, salt: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

export function hexToNumber(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
