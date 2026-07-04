import { defs, resources, spireStages, worldTreeStages } from "./content";
import { defaultUnlocks } from "./stateDefaults";
import type { BuildingState, BuildingType, GameState, NormalizedSaveDataV1, NormalizedSavedBuilding, ResourceKey, ResourceMap } from "./types";

const buildingAliases: Record<string, BuildingType> = {};

export function normalizeSave(raw: unknown, warnings: string[]): NormalizedSaveDataV1 | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== 1) warnings.push("存档版本不是当前版本，将按 v1 格式尝试读取。");
  if (!Array.isArray(raw.buildings)) return null;
  return {
    version: 1,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    store: normalizeResourceMap(raw.store),
    unlocked: normalizeUnlockMap(raw.unlocked),
    won: raw.won === true,
    buildings: raw.buildings.map(normalizeSavedBuilding).filter((building) => building !== null)
  };
}

export function normalizeResourceMap(raw: unknown): ResourceMap {
  const result: ResourceMap = {};
  if (!isRecord(raw)) return result;
  for (const key of Object.keys(resources) as ResourceKey[]) {
    const value = raw[key];
    if (typeof value === "number" && Number.isFinite(value)) result[key] = Math.max(0, value);
  }
  return result;
}

export function normalizeUnlockMap(raw: unknown): Partial<GameState["unlocked"]> {
  const result: Partial<GameState["unlocked"]> = {};
  if (!isRecord(raw)) return result;
  for (const key of Object.keys(defaultUnlocks()) as (keyof GameState["unlocked"])[]) {
    if (typeof raw[key] === "boolean") result[key] = raw[key];
  }
  return result;
}

export function resolveSavedBuildingType(type: string): BuildingType | null {
  const resolved = buildingAliases[type] ?? type;
  return resolved in defs ? (resolved as BuildingType) : null;
}

export function applySavedBuildingState(building: BuildingState, saved: NormalizedSavedBuilding, state: GameState): void {
  if (building.type === "spire") {
    building.stage = clampInteger(saved.stage, 0, spireStages.length - 1);
    building.fed = normalizeFed(saved.fed);
  } else if (building.type === "worldTree") {
    building.stage = clampInteger(saved.stage, 0, worldTreeStages.length - 1);
    building.fed = normalizeFed(saved.fed);
  } else {
    building.stage = null;
    building.fed = null;
  }

  const def = defs[building.type];
  if (def.relic) {
    building.activated = Boolean(saved.activated);
    if (building.activated) {
      state.activatedRelics.add(building.id);
      if (def.artifactUnlock) state.unlocked[def.artifactUnlock] = true;
    }
  }
}

function normalizeSavedBuilding(raw: unknown): NormalizedSavedBuilding | null {
  if (Array.isArray(raw)) {
    const details = isRecord(raw[3]) ? raw[3] : {};
    return {
      type: String(raw[0] ?? ""),
      x: Number(raw[1]),
      y: Number(raw[2]),
      stage: typeof details.stage === "number" ? details.stage : null,
      fed: normalizeResourceMap(details.fed),
      activated: details.activated === true
    };
  }
  if (!isRecord(raw)) return null;
  return {
    type: String(raw.type ?? ""),
    x: Number(raw.x),
    y: Number(raw.y),
    stage: typeof raw.stage === "number" ? raw.stage : null,
    fed: normalizeResourceMap(raw.fed),
    activated: raw.activated === true
  };
}

function normalizeFed(raw: unknown): Record<ResourceKey, number> {
  return { sunlight: 0, water: 0, nutrient: 0, mineral: 0, ...normalizeResourceMap(raw) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function clampInteger(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}
