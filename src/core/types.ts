export type ResourceKey = "sunlight" | "water" | "nutrient" | "mineral";
export type TerrainType = "wasteland" | "fertile" | "water" | "mineral" | "highland" | "ruins";
export type UnlockKey = "mining" | "secondSpire" | "solarLens" | "springBulb" | "myceliumLoom" | "chronoThorn" | "worldTree";

export type BuildingType =
  | "mother"
  | "vine"
  | "solar"
  | "water"
  | "nutrient"
  | "miner"
  | "storage"
  | "solarLens"
  | "springBulb"
  | "myceliumLoom"
  | "chronoThorn"
  | "sunRelic"
  | "springRelic"
  | "myceliumRelic"
  | "chronoRelic"
  | "seedRelic"
  | "spire"
  | "worldTree";

export type ToolType = BuildingType | "inspect" | "remove";
export type ResourceMap = Partial<Record<ResourceKey, number>>;
export type UnlockMap = Record<UnlockKey, boolean>;

export interface SavedBuildingDetails {
  stage?: number | null;
  fed?: ResourceMap | null;
  activated?: boolean;
}

export type CompactSavedBuilding =
  | [type: string, x: number, y: number]
  | [type: string, x: number, y: number, details: SavedBuildingDetails];

export interface LegacySavedBuilding extends SavedBuildingDetails {
  type: string;
  x: number;
  y: number;
}

export type SavedBuilding = CompactSavedBuilding | LegacySavedBuilding;

export interface SaveDataV1 {
  version: 1;
  createdAt: number;
  store: ResourceMap;
  unlocked?: Partial<UnlockMap>;
  won?: boolean;
  buildings: SavedBuilding[];
}

export interface NormalizedSavedBuilding extends SavedBuildingDetails {
  type: string;
  x: number;
  y: number;
}

export type NormalizedSaveDataV1 = Omit<SaveDataV1, "buildings"> & {
  buildings: NormalizedSavedBuilding[];
};

export interface SaveImportResult {
  ok: boolean;
  imported: number;
  skipped: number;
  warnings: string[];
}

export interface TerrainBonus {
  terrain: TerrainType;
  resource: ResourceKey;
  amount: number;
  radius: number;
}

export interface AuraDef {
  terrain?: TerrainType;
  speed?: number;
  radius: number;
}

export interface BuildingDef {
  name: string;
  desc: string;
  cost?: ResourceMap;
  size?: number;
  radius?: number;
  input?: ResourceMap;
  output?: ResourceMap;
  capacity?: ResourceMap;
  terrainBonus?: TerrainBonus;
  aura?: AuraDef;
  conduit?: boolean;
  requires?: UnlockKey;
  relic?: boolean;
  artifactUnlock?: UnlockKey;
  activationCost?: ResourceMap;
}

export interface TileState {
  x: number;
  y: number;
  terrain: TerrainType;
  shade: number;
  playable: boolean;
  controlled: boolean;
  building: number | null;
}

export interface BuildingState {
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  phase: number;
  progress: number;
  stage: number | null;
  fed: Record<ResourceKey, number> | null;
  free: boolean;
  activated?: boolean;
  active?: boolean;
  cleanseProgress?: number;
  cleansedRuins?: number;
}

export interface GameState {
  store: Record<ResourceKey, number>;
  unlocked: UnlockMap;
  activatedRelics: Set<number>;
  debug: { enabled: boolean };
  tiles: TileState[][];
  buildings: Map<number, BuildingState>;
  nextId: number;
  won: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface SpireAffinity {
  type: BuildingType;
  key: ResourceKey;
  name: string;
  color: string;
  resource: string;
  multiplier: number;
  count: number;
}

export type GameCommand =
  | { type: "selectTool"; tool: ToolType }
  | { type: "placeBuilding"; buildingType: BuildingType; x: number; y: number; quiet?: boolean }
  | { type: "removeBuilding"; x: number; y: number }
  | { type: "activateRelic"; id: number }
  | { type: "setDebugMode"; enabled: boolean };

export type GameEvent =
  | { type: "stateChanged"; dirty: DirtyFlags }
  | { type: "selectionChanged"; selectedId: number | null; hover: Point | null }
  | { type: "toastRequested"; message: string }
  | { type: "toolAvailabilityChanged" }
  | { type: "winReached" };

export interface DirtyFlags {
  terrain: boolean;
  control: boolean;
  buildings: boolean;
  vines: boolean;
  ui: boolean;
}
