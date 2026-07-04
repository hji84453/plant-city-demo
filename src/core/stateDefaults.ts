import type { BuildingType, DirtyFlags, GameState, ResourceKey } from "./types";

export const emptyDirty = (): DirtyFlags => ({ terrain: false, control: false, buildings: false, vines: false, ui: false });

export const defaultStore = (): Record<ResourceKey, number> => ({ sunlight: 18, water: 14, nutrient: 34, mineral: 0 });

export const defaultUnlocks = (): GameState["unlocked"] => ({
  mining: false,
  secondSpire: false,
  solarLens: false,
  springBulb: false,
  myceliumLoom: false,
  chronoThorn: false,
  worldTree: false
});

export const networkNodeTypes = new Set<BuildingType>([
  "vine",
  "mother",
  "spire",
  "storage",
  "worldTree",
  "solarLens",
  "springBulb",
  "myceliumLoom",
  "chronoThorn",
  "sunRelic",
  "springRelic",
  "myceliumRelic",
  "chronoRelic",
  "seedRelic"
]);
