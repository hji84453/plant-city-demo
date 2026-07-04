import { COLS, ROWS, defs, feedRates, feedReserveFraction, productionAffinities, resources, spireStages, terrainElevationStep, terrainName, unlockLabels, worldTreeFeedDuration, worldTreeStages } from "./content";
import { makeTiles } from "./map";
import { applySavedBuildingState, normalizeResourceMap, normalizeSave, normalizeUnlockMap, resolveSavedBuildingType } from "./save";
import { defaultStore, defaultUnlocks, emptyDirty, networkNodeTypes } from "./stateDefaults";
import type {
  BuildingState,
  BuildingType,
  DirtyFlags,
  GameCommand,
  GameEvent,
  GameState,
  Point,
  ResourceKey,
  ResourceMap,
  SaveDataV1,
  SavedBuildingDetails,
  SaveImportResult,
  SpireAffinity,
  TerrainType,
  TileState,
  ToolType
} from "./types";

type Listener = (event: GameEvent) => void;
type ProductionRateFactor = { label: string; multiplier: number };
const MYCELIUM_CLEANSE_BONUS = 0.4;
const MYCELIUM_MAX_CLEANSED_RUINS = 10;

export class GameCore {
  readonly state: GameState = {
    store: defaultStore(),
    unlocked: defaultUnlocks(),
    activatedRelics: new Set(),
    debug: { enabled: false },
    tiles: [],
    buildings: new Map(),
    nextId: 1,
    won: false
  };

  private listeners = new Set<Listener>();
  private buildingsByType = new Map<BuildingType, Set<number>>();
  private connectedIdsCache: Set<number> | null = null;
  private capacityCache: Record<ResourceKey, number> | null = null;
  private spireAffinityCache = new Map<number, SpireAffinity | null>();
  private resourceRates: Record<ResourceKey, number> = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
  private dirty = emptyDirty();
  private selectedTool: ToolType = "inspect";
  private selectedId: number | null = null;
  private hover: Point | null = null;

  constructor() {
    this.init();
  }

  on(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  execute(command: GameCommand): boolean {
    if (command.type === "selectTool") return this.selectTool(command.tool, true);
    if (command.type === "placeBuilding") return this.placeBuilding(command.buildingType, command.x, command.y, command.quiet);
    if (command.type === "removeBuilding") return this.removeAt(command.x, command.y);
    if (command.type === "activateRelic") return this.activateRelic(command.id);
    if (command.type === "setDebugMode") {
      this.setDebugMode(command.enabled);
      return true;
    }
    return false;
  }

  getSelectedTool(): ToolType {
    return this.selectedTool;
  }

  getSelectedId(): number | null {
    return this.selectedId;
  }

  getHover(): Point | null {
    return this.hover;
  }

  exportSave(): SaveDataV1 {
    return {
      version: 1,
      createdAt: Date.now(),
      store: { ...this.state.store },
      unlocked: { ...this.state.unlocked },
      won: this.state.won,
      buildings: this.getBuildings().map((building) => {
        const details: SavedBuildingDetails = {};
        if (building.stage !== null && building.stage > 0) details.stage = building.stage;
        if (building.fed && this.hasFedProgress(building.fed)) details.fed = { ...building.fed };
        if (defs[building.type].relic && building.activated) details.activated = true;
        return Object.keys(details).length ? [building.type, building.x, building.y, details] : [building.type, building.x, building.y];
      })
    };
  }

  importSave(raw: unknown): SaveImportResult {
    const warnings: string[] = [];
    const save = normalizeSave(raw, warnings);
    if (!save) {
      return { ok: false, imported: 0, skipped: 0, warnings: ["存档格式无法识别。"] };
    }

    const debugEnabled = this.state.debug.enabled;
    this.resetForImport(save, debugEnabled);

    let imported = 0;
    let skipped = 0;
    for (const saved of save.buildings) {
      const type = resolveSavedBuildingType(saved.type);
      if (!type) {
        skipped += 1;
        warnings.push(`跳过未知建筑：${saved.type}`);
        continue;
      }
      const x = Math.trunc(Number(saved.x));
      const y = Math.trunc(Number(saved.y));
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        skipped += 1;
        warnings.push(`跳过坐标无效的${defs[type].name}。`);
        continue;
      }
      const building = this.addBuilding(type, x, y, true);
      if (!building) {
        skipped += 1;
        warnings.push(`跳过无法放置的${defs[type].name} (${x},${y})。`);
        continue;
      }
      applySavedBuildingState(building, saved, this.state);
      imported += 1;
    }

    if (!this.getBuildingsByType("mother").length) {
      warnings.push("存档缺少中央母树，已使用当前版本默认母树补齐。");
      this.addInitialBuilding("mother", 46, 31);
    }

    this.syncUnlocksFromBuildings();
    this.invalidateSpireAffinities();
    this.invalidateNetwork();
    this.restoreMyceliumCleansing();
    this.recomputeControl();
    this.clampStoreToCapacity();
    this.checkWin();
    this.selectedTool = "inspect";
    this.selectedId = null;
    this.markDirty({ terrain: true, control: true, buildings: true, vines: true, ui: true });
    this.emit({ type: "toolAvailabilityChanged" });
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: this.hover });
    this.flushDirty();

    return { ok: imported > 0, imported, skipped, warnings };
  }

  setHover(hover: Point | null): void {
    this.hover = hover;
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover });
  }

  selectTool(nextTool: ToolType, announce = false): boolean {
    const lockReason = this.getToolLockReason(nextTool);
    if (lockReason) {
      this.toast(lockReason);
      this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: this.hover });
      return false;
    }
    this.selectedTool = nextTool;
    this.selectedId = null;
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: this.hover });
    if (announce && nextTool === "vine") this.toast("已切换到维管束。贴着控制范围或城市网络拖动，可快速接入设施。");
    return true;
  }

  applyToolAt(x: number, y: number, options: { batch?: boolean; quiet?: boolean } = {}): boolean {
    const tile = this.getTile(x, y);
    if (!tile) return false;
    const { batch = false, quiet = false } = options;

    if (this.selectedTool === "inspect") {
      if (batch) return false;
      const building = this.state.buildings.get(tile.building ?? -1);
      if (building && defs[building.type].relic && !building.activated) {
        this.selectedId = building.id;
        this.activateRelic(building.id);
        this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: { x, y } });
        return true;
      }
      this.selectedId = tile.building;
      this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: { x, y } });
      return true;
    }

    if (this.selectedTool === "remove") return this.removeAt(x, y);
    return this.placeBuilding(this.selectedTool, x, y, quiet);
  }

  placeBuilding(type: BuildingType, x: number, y: number, quiet = false): boolean {
    const issue = this.getPlacementIssue(type, x, y);
    if (issue) {
      if (!quiet) this.toast(issue);
      return false;
    }

    if (!this.pay(defs[type].cost)) {
      if (!quiet) this.toast(`资源不足：${this.formatCost(defs[type].cost)}`);
      return false;
    }

    const building = this.addBuilding(type, x, y);
    if (!building) return false;
    this.recomputeControl();
    this.selectedId = building.id;
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: { x, y } });
    this.emit({ type: "toolAvailabilityChanged" });
    this.flushDirty();
    return true;
  }

  setDebugMode(enabled: boolean): void {
    this.state.debug.enabled = enabled;
    this.invalidateCapacity();
    this.recomputeControl();
    this.markDirty({ terrain: true, control: true, buildings: true, vines: true, ui: true });
    this.emit({ type: "toolAvailabilityChanged" });
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: this.hover });
    this.toast(enabled ? "Debug 已开启：资源无限，母树控制全图，仅用于测试。" : "Debug 已关闭。");
    this.flushDirty();
  }

  simulate(dt: number): void {
    const multiplier = Math.min(0.05, dt);
    let uiDirty = false;

    for (const building of this.state.buildings.values()) {
      if (building.type === "chronoThorn") {
        const active = this.isConnected(building) && this.consumeScaled(defs.chronoThorn.input, multiplier);
        if (building.active !== active) {
          building.active = active;
          this.markDirty({ control: true });
        }
        uiDirty = true;
      }
      if (building.type === "springBulb") {
        const active = this.isConnected(building) && this.consumeScaled(defs.springBulb.input, multiplier);
        if (building.active !== active) {
          building.active = active;
          this.markDirty({ buildings: true });
        }
        uiDirty = true;
      }
      if (building.type === "myceliumLoom" && this.isConnected(building)) {
        if (this.cleanseRuinsAround(building, multiplier)) {
          this.markDirty({ terrain: true, control: true });
        }
      }
    }

    for (const building of this.getProducerBuildings()) {
      if (!this.isConnected(building) && !["mother", "spire"].includes(building.type)) continue;
      const def = defs[building.type];
      if (!def.output) continue;
      const rateBonus = this.getProductionRateBonus(building);
      if (!this.canAcceptOutput(def.output)) continue;
      if (def.input && !this.consumeScaled(def.input, multiplier)) continue;
      let produced = false;
      for (const [key, amount] of Object.entries(def.output) as [ResourceKey, number][]) {
        produced = this.addResource(key, amount * multiplier * rateBonus) > 0 || produced;
      }
      if (!produced) continue;
      building.progress = (building.progress + multiplier * rateBonus) % 1;
      uiDirty = true;
    }

    for (const building of this.getBuildingsByType("spire")) uiDirty = this.feedSpire(building, multiplier) || uiDirty;
    for (const building of this.getBuildingsByType("worldTree")) uiDirty = this.feedWorldTree(building, multiplier) || uiDirty;

    this.clampStoreToCapacity();
    this.checkWin();
    uiDirty = this.updateResourceRates(multiplier) || uiDirty;
    if (uiDirty) this.markDirty({ ui: true });
    this.flushDirty();
  }

  getResourceRates(): Record<ResourceKey, number> {
    return { ...this.resourceRates };
  }

  getTile(x: number, y: number): TileState | null {
    const tile = this.state.tiles[y]?.[x] ?? null;
    return tile?.playable ? tile : null;
  }

  getBuildings(): BuildingState[] {
    return [...this.state.buildings.values()];
  }

  getBuildingsByType(type: BuildingType): BuildingState[] {
    const ids = this.buildingsByType.get(type);
    if (!ids) return [];
    return [...ids].map((id) => this.state.buildings.get(id)).filter(Boolean) as BuildingState[];
  }

  isNetworkNode(type: BuildingType): boolean {
    return networkNodeTypes.has(type);
  }

  buildingSize(type: BuildingType): number {
    return defs[type].size ?? 1;
  }

  buildingCenter(building: Pick<BuildingState, "type" | "x" | "y">): Point {
    const size = this.buildingSize(building.type);
    return { x: building.x + size / 2, y: building.y + size / 2 };
  }

  neighbors(x: number, y: number): Point[] {
    return [
      { x: x + 1, y },
      { x: x - 1, y },
      { x, y: y + 1 },
      { x, y: y - 1 }
    ].filter((point) => this.getTile(point.x, point.y));
  }

  footprintNeighbors(building: Pick<BuildingState, "type" | "x" | "y">): Point[] {
    const size = this.buildingSize(building.type);
    const cells: Point[] = [];
    for (let x = building.x; x < building.x + size; x += 1) {
      cells.push({ x, y: building.y - 1 }, { x, y: building.y + size });
    }
    for (let y = building.y; y < building.y + size; y += 1) {
      cells.push({ x: building.x - 1, y }, { x: building.x + size, y });
    }
    return cells.filter((point) => this.getTile(point.x, point.y));
  }

  getToolLockReason(type: ToolType): string {
    if (this.state.debug.enabled) return "";
    if (type === "inspect" || type === "remove") return "";
    const def = defs[type];
    if (def.requires && !this.state.unlocked[def.requires]) {
      return `${def.name}尚未解锁：${unlockLabels[def.requires] || "继续推进主线"}。`;
    }
    if (type === "spire") {
      const spires = this.getBuildingsByType("spire").length;
      if (spires >= 1 && !this.state.unlocked.secondSpire) {
        return "先把第一座晶塔供养到生长阶段，才能种第二座晶塔。";
      }
    }
    if (type === "worldTree") return this.getWorldTreeLockReason();
    return "";
  }

  getPlacementIssue(type: BuildingType, x: number, y: number): string {
    const def = defs[type];
    const tile = this.getTile(x, y);
    if (!def || !tile) return "这里超出了地图边界。";

    const lockReason = this.getToolLockReason(type);
    if (lockReason) return lockReason;

    const footprintIssue = this.getFootprintIssue(type, x, y);
    if (footprintIssue) return footprintIssue;

    if (!this.isPlacementControlled(type, x, y) && !def.conduit) return "这里未被母树或晶塔控制，暂时不能种植设施。";
    if (def.conduit && !this.canPlaceConduit(x, y)) return "维管束要贴近已控制土地或已接入城市网络，才能继续延伸。";
    if (type === "miner" && tile.terrain !== "mineral") return "开矿花必须种在矿化荒地上。";
    if (!this.canPay(def.cost)) return `资源不足：${this.formatCost(def.cost)}`;
    return "";
  }

  getCapacity(): Record<ResourceKey, number> {
    if (this.capacityCache) return this.capacityCache;
    if (this.state.debug.enabled) {
      this.capacityCache = { sunlight: Infinity, water: Infinity, nutrient: Infinity, mineral: Infinity };
      return this.capacityCache;
    }
    const cap = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
    for (const building of this.state.buildings.values()) {
      const capacity = this.getBuildingCapacity(building);
      if (!capacity) continue;
      if (building.type !== "mother" && !this.isConnected(building)) continue;
      for (const [key, amount] of Object.entries(capacity) as [ResourceKey, number][]) {
        cap[key] += amount;
      }
    }
    this.capacityCache = cap;
    return this.capacityCache;
  }

  getBuildingCapacity(building: Pick<BuildingState, "type" | "x" | "y">): ResourceMap | null {
    const def = defs[building.type];
    if (!def.capacity) return null;
    const multiplier = building.type === "storage" ? this.getStorageClusterSize(building) : 1;
    const capacity = { ...def.capacity };
    for (const key of Object.keys(capacity) as ResourceKey[]) {
      capacity[key] = (capacity[key] ?? 0) * multiplier;
    }
    const bonus = def.terrainBonus;
    if (bonus && this.nearTerrain(building.x, building.y, bonus.terrain, bonus.radius, this.buildingSize(building.type))) {
      capacity[bonus.resource] = (capacity[bonus.resource] ?? 0) + bonus.amount;
    }
    return capacity;
  }

  getWorldTreeLockReason(): string {
    if (this.state.debug.enabled) return "";
    const worldTrees = this.getBuildingsByType("worldTree");
    if (worldTrees.length) return "世界树核心只能培育一棵。";
    if (!this.state.unlocked.worldTree) return "先激活共生遗迹，才能培育世界树核心。";
    return "";
  }

  getProductionRateBonus(building: Pick<BuildingState, "type" | "x" | "y" | "cleansedRuins">): number {
    return this.getProductionRateFactors(building).reduce((rateBonus, factor) => rateBonus * factor.multiplier, 1);
  }

  getProductionRateFactors(building: Pick<BuildingState, "type" | "x" | "y" | "cleansedRuins">): ProductionRateFactor[] {
    const factors: ProductionRateFactor[] = [];
    if (building.type === "water" && this.nearTerrain(building.x, building.y, "water", 2)) factors.push({ label: "水源", multiplier: 2.2 });
    if (building.type === "solar" && this.nearTerrain(building.x, building.y, "highland", 1)) factors.push({ label: "高地", multiplier: 1.5 });
    if (building.type === "nutrient" && this.getTile(building.x, building.y)?.terrain === "ruins") factors.push({ label: "遗址", multiplier: 1.35 });
    if (building.type === "myceliumLoom") {
      const multiplier = 1 + Math.min(building.cleansedRuins ?? 0, MYCELIUM_MAX_CLEANSED_RUINS) * MYCELIUM_CLEANSE_BONUS;
      if (multiplier !== 1) factors.push({ label: "净化", multiplier });
    }
    if (building.type === "solarLens") {
      factors.push({ label: "空地", multiplier: this.getSolarLensEmptyLandMultiplier(building) });
    }
    const spireFactor = this.getSpireProductionFactor(building);
    if (spireFactor) factors.push(spireFactor);
    const chronoFactor = this.getChronoProductionFactor(building);
    if (chronoFactor) factors.push(chronoFactor);
    return factors;
  }

  getSpireAffinity(spire: BuildingState): SpireAffinity | null {
    if (this.spireAffinityCache.has(spire.id)) return this.spireAffinityCache.get(spire.id) ?? null;
    const counts: Partial<Record<ResourceKey, number>> = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
    for (const building of this.state.buildings.values()) {
      const affinity = productionAffinities[building.type];
      if (!affinity) continue;
      if (this.isBuildingInSpireRange(building, spire)) counts[affinity.key] = (counts[affinity.key] ?? 0) + 1;
    }
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]) as [ResourceKey, number][];
    if (!entries[0] || entries[0][1] <= 0 || (entries[1] && entries[0][1] === entries[1][1])) {
      this.spireAffinityCache.set(spire.id, null);
      return null;
    }
    const affinityDef = Object.values(productionAffinities).find((affinity) => affinity?.key === entries[0][0]);
    const type = (Object.entries(productionAffinities).find(([, affinity]) => affinity?.key === entries[0][0])?.[0] ?? "nutrient") as BuildingType;
    if (!affinityDef) return null;
    const affinity = { type, count: entries[0][1], ...affinityDef };
    this.spireAffinityCache.set(spire.id, affinity);
    return affinity;
  }

  isConnected(building: BuildingState | null | undefined): boolean {
    if (!building) return false;
    const connectedIds = this.getConnectedIds();
    if (connectedIds.has(building.id)) return true;
    if (this.isNetworkNode(building.type)) return false;
    return this.footprintNeighbors(building).some((point) => {
      const neighbor = this.state.buildings.get(this.getTile(point.x, point.y)?.building ?? -1);
      return Boolean(neighbor && connectedIds.has(neighbor.id));
    });
  }

  nearTerrain(x: number, y: number, terrain: TerrainType, radius: number, size = 1): boolean {
    for (let yy = y - radius; yy <= y + size - 1 + radius; yy += 1) {
      for (let xx = x - radius; xx <= x + size - 1 + radius; xx += 1) {
        if (this.getTile(xx, yy)?.terrain === terrain) return true;
      }
    }
    return this.nearTerrainAura(x, y, terrain, size);
  }

  formatCost(cost: ResourceMap = {}): string {
    return Object.entries(cost)
      .map(([key, value]) => `${resources[key as ResourceKey].name} ${value}`)
      .join("，");
  }

  private resetForImport(save: SaveDataV1, debugEnabled: boolean): void {
    this.state.store = { ...defaultStore(), ...normalizeResourceMap(save.store) };
    this.state.unlocked = { ...defaultUnlocks(), ...normalizeUnlockMap(save.unlocked) };
    this.state.activatedRelics = new Set();
    this.state.debug.enabled = debugEnabled;
    this.state.tiles = [];
    this.state.buildings = new Map();
    this.state.nextId = 1;
    this.state.won = Boolean(save.won);
    this.resourceRates = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
    this.buildingsByType.clear();
    this.connectedIdsCache = null;
    this.capacityCache = null;
    this.spireAffinityCache = new Map();
    this.dirty = emptyDirty();
    this.selectedId = null;
    this.hover = null;
    makeTiles(this.state);
  }

  private syncUnlocksFromBuildings(): void {
    for (const spire of this.getBuildingsByType("spire")) {
      if ((spire.stage ?? 0) >= 2) {
        this.state.unlocked.mining = true;
        this.state.unlocked.secondSpire = true;
      }
    }
    for (const relic of this.state.buildings.values()) {
      const def = defs[relic.type];
      if (def.relic && relic.activated && def.artifactUnlock) {
        this.state.activatedRelics.add(relic.id);
        this.state.unlocked[def.artifactUnlock] = true;
      }
    }
  }

  private init(): void {
    makeTiles(this.state);
    this.addInitialBuilding("mother", 46, 31);
    this.addInitialBuilding("vine", 49, 32);
    this.addInitialBuilding("vine", 50, 32);
    this.addInitialBuilding("vine", 45, 32);
    this.addInitialBuilding("vine", 47, 34);
    this.addRelics();
    this.recomputeControl();
    this.markDirty({ terrain: true, control: true, buildings: true, vines: true, ui: true });
  }

  private addInitialBuilding(type: BuildingType, x: number, y: number): BuildingState | null {
    const building = this.addBuilding(type, x, y, true);
    if (!building) console.warn(`Initial building failed: ${type} at ${x},${y}`);
    return building;
  }

  private addRelics(): void {
    this.addInitialBuilding("sunRelic", 73, 15);
    this.addInitialBuilding("springRelic", 79, 41);
    this.addInitialBuilding("myceliumRelic", 50, 44);
    this.addInitialBuilding("chronoRelic", 64, 56);
    this.addInitialBuilding("seedRelic", 20, 36);
  }

  private addBuilding(type: BuildingType, x: number, y: number, free = false): BuildingState | null {
    if (!this.canOccupy(type, x, y)) return null;
    const id = this.state.nextId;
    this.state.nextId += 1;
    const building: BuildingState = {
      id,
      type,
      x,
      y,
      phase: Math.random() * Math.PI * 2,
      progress: 0,
      stage: type === "spire" ? 0 : null,
      fed: type === "spire" ? { nutrient: 0, sunlight: 0, water: 0, mineral: 0 } : null,
      free
    };
    if (type === "worldTree") {
      building.stage = 0;
      building.fed = { nutrient: 0, sunlight: 0, water: 0, mineral: 0 };
    }
    if (defs[type].relic) building.activated = false;
    this.state.buildings.set(id, building);
    this.addToTypeIndex(building);
    this.forEachFootprint(building, (tile) => {
      tile.building = id;
    });
    this.invalidateSpireAffinities();
    this.invalidateNetwork();
    this.markDirty({ buildings: true, vines: true, ui: true });
    return building;
  }

  private removeAt(x: number, y: number): boolean {
    const tile = this.getTile(x, y);
    const building = this.state.buildings.get(tile?.building ?? -1);
    if (!building) return false;
    if (building.type === "mother") {
      this.toast("中央母树是城市根节点，不能移除。");
      return false;
    }
    if (defs[building.type].relic) {
      this.toast("遗迹是固定探索目标，不能移除。");
      return false;
    }
    this.forEachFootprint(building, (occupiedTile) => {
      occupiedTile.building = null;
    });
    this.state.buildings.delete(building.id);
    this.removeFromTypeIndex(building);
    if (building.type === "worldTree") this.state.won = false;
    this.selectedId = null;
    this.invalidateSpireAffinities();
    this.invalidateNetwork();
    this.recomputeControl();
    this.refundCost(defs[building.type].cost);
    this.clampStoreToCapacity();
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: this.hover });
    this.emit({ type: "toolAvailabilityChanged" });
    this.markDirty({ terrain: true, control: true, buildings: true, vines: true, ui: true });
    this.flushDirty();
    return true;
  }

  private activateRelic(id: number): boolean {
    const relic = this.state.buildings.get(id);
    const def = relic ? defs[relic.type] : null;
    if (!relic || !def?.relic || !def.artifactUnlock) return false;
    if (relic.activated) {
      this.toast("这座遗迹已经激活。");
      return false;
    }
    if (!this.isConnected(relic)) {
      this.toast("遗迹需要先接入维管网络，才能投入资源激活。");
      return false;
    }
    if (!this.pay(def.activationCost)) {
      this.toast(`激活资源不足：${this.formatCost(def.activationCost)}`);
      return false;
    }
    relic.activated = true;
    this.state.activatedRelics.add(relic.id);
    this.state.unlocked[def.artifactUnlock] = true;
    this.toast(`${def.name}已激活，${defs[def.artifactUnlock as BuildingType]?.name || "新的分形能力"}已解锁。`);
    this.emit({ type: "toolAvailabilityChanged" });
    this.emit({ type: "selectionChanged", selectedId: this.selectedId, hover: this.hover });
    this.markDirty({ buildings: true, ui: true });
    this.flushDirty();
    return true;
  }

  private getFootprintIssue(type: BuildingType, x: number, y: number): string {
    let issue = "";
    let elevation: number | null = null;
    let mixedElevation = false;
    if (!this.forEachFootprint({ type, x, y }, (tile) => {
      if (issue) return;
      if (tile.building) {
        const building = this.state.buildings.get(tile.building);
        issue = `这里已经有${defs[building?.type ?? "mother"].name || "建筑"}。`;
        return;
      }
      const terrainIssue = this.getTerrainPlacementIssue(type, tile.terrain);
      if (terrainIssue) issue = terrainIssue;
      const nextElevation = terrainElevationStep(tile.terrain);
      if (elevation === null) elevation = nextElevation;
      else if (elevation !== nextElevation) mixedElevation = true;
    })) {
      return "这里超出了地图边界。";
    }
    if (!issue && this.isLargeLevelFootprint(type) && mixedElevation) {
      return `${defs[type].name}需要放在同一高度的地块上。`;
    }
    return issue;
  }

  private canPlaceConduit(x: number, y: number): boolean {
    const tile = this.getTile(x, y);
    if (!tile) return false;
    if (tile.controlled) return true;
    return this.neighbors(x, y).some((point) => {
      const building = this.state.buildings.get(this.getTile(point.x, point.y)?.building ?? -1);
      return Boolean(building && this.isNetworkNode(building.type) && this.isConnected(building));
    });
  }

  private getTerrainPlacementIssue(type: BuildingType, terrain: TerrainType): string {
    if (this.canBuildOnTerrain(type, terrain)) return "";
    if (type === "solarLens") return "日冕透镜必须种在高地上，才能获得聚光空地加成。";
    if (type === "springBulb") return "涌泉球茎必须种在水面上，才能扩展水源加成。";
    if (terrain === "water") return "除维管束和涌泉球茎外，设施不能种在水面上。";
    return `${terrainName(terrain)}不能种植这种设施。`;
  }

  private recomputeControl(): void {
    for (const row of this.state.tiles) {
      for (const tile of row) tile.controlled = false;
    }
    if (this.getBuildingsByType("worldTree").some((building) => (building.stage ?? 0) >= 3)) {
      for (const row of this.state.tiles) {
        for (const tile of row) {
          if (tile.playable) tile.controlled = true;
        }
      }
    }
    for (const building of this.state.buildings.values()) {
      let radius = 0;
      if (building.type === "mother") radius = this.state.debug.enabled ? Math.max(COLS, ROWS) * 2 : defs.mother.radius ?? 0;
      if (building.type === "spire") radius = spireStages[building.stage ?? 0].radius;
      if (!radius) continue;
      const center = this.buildingCenter(building);
      for (let y = Math.max(0, building.y - radius); y <= Math.min(ROWS - 1, building.y + radius); y += 1) {
        for (let x = Math.max(0, building.x - radius); x <= Math.min(COLS - 1, building.x + radius); x += 1) {
          const dist = Math.hypot(x + 0.5 - center.x, y + 0.5 - center.y);
          if (dist <= radius) {
            const tile = this.getTile(x, y);
            if (tile) tile.controlled = true;
          }
        }
      }
    }
    for (const row of this.state.tiles) {
      for (const tile of row) {
        if (tile.controlled && tile.terrain === "wasteland") tile.terrain = "fertile";
      }
    }
    this.markDirty({ terrain: true, control: true });
  }

  private forEachFootprint(target: Pick<BuildingState, "type" | "x" | "y">, visit?: (tile: TileState, x: number, y: number) => void): boolean {
    const size = this.buildingSize(target.type);
    if (target.x < 0 || target.y < 0 || target.x + size > COLS || target.y + size > ROWS) return false;
    for (let yy = target.y; yy < target.y + size; yy += 1) {
      for (let xx = target.x; xx < target.x + size; xx += 1) {
        const tile = this.getTile(xx, yy);
        if (!tile) return false;
        visit?.(tile, xx, yy);
      }
    }
    return true;
  }

  private canOccupy(type: BuildingType, x: number, y: number): boolean {
    let ok = true;
    if (!this.forEachFootprint({ type, x, y }, (tile) => {
      if (tile.building) ok = false;
      if (!this.canBuildOnTerrain(type, tile.terrain)) ok = false;
    })) {
      ok = false;
    }
    if (ok && this.isLargeLevelFootprint(type) && !this.hasFlatFootprint(type, x, y)) ok = false;
    return ok;
  }

  private isLargeLevelFootprint(type: BuildingType): boolean {
    return !defs[type].conduit && this.buildingSize(type) > 1;
  }

  private hasFlatFootprint(type: BuildingType, x: number, y: number): boolean {
    let elevation: number | null = null;
    let flat = true;
    if (!this.forEachFootprint({ type, x, y }, (tile) => {
      const nextElevation = terrainElevationStep(tile.terrain);
      if (elevation === null) {
        elevation = nextElevation;
        return;
      }
      if (elevation !== nextElevation) flat = false;
    })) {
      return false;
    }
    return flat;
  }

  private canBuildOnTerrain(type: BuildingType, terrain: TerrainType): boolean {
    if (defs[type].conduit) return true;
    if (type === "solarLens") return terrain === "highland";
    if (type === "springBulb") return terrain === "water";
    return terrain !== "water";
  }

  private isPlacementControlled(type: BuildingType, x: number, y: number): boolean {
    let ok = true;
    this.forEachFootprint({ type, x, y }, (tile) => {
      if (!tile.controlled) ok = false;
    });
    return ok;
  }

  private pay(cost: ResourceMap = {}): boolean {
    if (this.state.debug.enabled) return true;
    if (!this.canPay(cost)) return false;
    for (const [key, amount] of Object.entries(cost) as [ResourceKey, number][]) {
      this.state.store[key] -= amount;
    }
    this.markDirty({ ui: true });
    return true;
  }

  private canPay(cost: ResourceMap = {}): boolean {
    if (this.state.debug.enabled) return true;
    for (const [key, amount] of Object.entries(cost) as [ResourceKey, number][]) {
      if ((this.state.store[key] ?? 0) < amount) return false;
    }
    return true;
  }

  private canPayScaled(cost: ResourceMap = {}, scale: number): boolean {
    if (this.state.debug.enabled) return true;
    for (const [key, amount] of Object.entries(cost) as [ResourceKey, number][]) {
      if ((this.state.store[key] ?? 0) < amount * scale) return false;
    }
    return true;
  }

  private addResource(key: ResourceKey, amount: number): number {
    if (this.state.debug.enabled) return amount;
    const cap = this.getCapacity();
    const before = this.state.store[key] ?? 0;
    this.state.store[key] = Math.min(cap[key] ?? 0, before + amount);
    return this.state.store[key] - before;
  }

  private refundCost(cost: ResourceMap = {}): void {
    if (this.state.debug.enabled) return;
    let refunded = false;
    for (const [key, amount] of Object.entries(cost) as [ResourceKey, number][]) {
      refunded = this.addResource(key, amount) > 0 || refunded;
    }
    if (refunded) this.markDirty({ ui: true });
  }

  private canAcceptOutput(output: ResourceMap = {}): boolean {
    if (this.state.debug.enabled) return true;
    const cap = this.getCapacity();
    return Object.keys(output).some((key) => (this.state.store[key as ResourceKey] ?? 0) < (cap[key as ResourceKey] ?? 0));
  }

  private clampStoreToCapacity(): void {
    if (this.state.debug.enabled) return;
    const cap = this.getCapacity();
    for (const key of Object.keys(resources) as ResourceKey[]) {
      this.state.store[key] = Math.min(this.state.store[key] ?? 0, cap[key] ?? 0);
    }
  }

  private cleanseRuinsAround(building: BuildingState, dt: number): boolean {
    building.cleanseProgress = (building.cleanseProgress ?? 0) + dt;
    if (building.cleanseProgress < 1.6) return false;
    building.cleanseProgress = 0;
    return this.cleanseRuinsNow(building, 1);
  }

  private restoreMyceliumCleansing(): void {
    for (const building of this.getBuildingsByType("myceliumLoom")) {
      building.cleanseProgress = 0;
      building.cleansedRuins = 0;
      if (this.isConnected(building)) this.cleanseRuinsNow(building, MYCELIUM_MAX_CLEANSED_RUINS);
    }
  }

  private cleanseRuinsNow(building: BuildingState, limit: number): boolean {
    if ((building.cleansedRuins ?? 0) >= MYCELIUM_MAX_CLEANSED_RUINS) return false;
    const center = this.buildingCenter(building);
    let changed = false;
    let cleansed = 0;
    for (let y = Math.max(0, Math.floor(center.y - 3)); y <= Math.min(ROWS - 1, Math.ceil(center.y + 3)); y += 1) {
      for (let x = Math.max(0, Math.floor(center.x - 3)); x <= Math.min(COLS - 1, Math.ceil(center.x + 3)); x += 1) {
        const tile = this.getTile(x, y);
        if (tile?.terrain === "ruins") {
          tile.terrain = "fertile";
          building.cleansedRuins = Math.min((building.cleansedRuins ?? 0) + 1, MYCELIUM_MAX_CLEANSED_RUINS);
          changed = true;
          cleansed += 1;
          if (cleansed >= limit || building.cleansedRuins >= MYCELIUM_MAX_CLEANSED_RUINS) return true;
        }
      }
    }
    return changed;
  }

  private getSolarLensEmptyLandMultiplier(building: Pick<BuildingState, "type" | "x" | "y">): number {
    let multiplier = 1;
    for (let y = building.y - 2; y <= building.y + 4; y += 1) {
      for (let x = building.x - 2; x <= building.x + 4; x += 1) {
        const tile = this.getTile(x, y);
        if (!tile || tile.building !== null || !this.canBuildOnTerrain("solar", tile.terrain)) continue;
        multiplier += tile.terrain === "highland" ? 1 : 0.5;
      }
    }
    return multiplier;
  }

  private getStorageClusterSize(storage: Pick<BuildingState, "type" | "x" | "y">): number {
    if (storage.type !== "storage") return 1;
    const seen = new Set<string>();
    const queue: Pick<BuildingState, "type" | "x" | "y">[] = [storage];

    while (queue.length) {
      const current = queue.shift();
      if (!current) continue;
      const key = `${current.x},${current.y}`;
      if (seen.has(key)) continue;
      seen.add(key);

      for (const point of this.footprintNeighbors(current)) {
        const neighbor = this.state.buildings.get(this.getTile(point.x, point.y)?.building ?? -1);
        if (!neighbor || neighbor.type !== "storage") continue;
        const neighborKey = `${neighbor.x},${neighbor.y}`;
        if (!seen.has(neighborKey)) queue.push(neighbor);
      }
    }

    return seen.size;
  }

  private getSpireProductionFactor(building: Pick<BuildingState, "type" | "x" | "y">): ProductionRateFactor | null {
    const affinity = productionAffinities[building.type];
    if (!affinity) return null;
    for (const spire of this.getBuildingsByType("spire")) {
      if ((spire.stage ?? 0) < 1) continue;
      if (!this.isBuildingInSpireRange(building, spire)) continue;
      if (this.getSpireAffinity(spire)?.key === affinity.key) return { label: "晶塔", multiplier: affinity.multiplier };
    }
    return null;
  }

  private getChronoProductionFactor(building: Pick<BuildingState, "type" | "x" | "y">): ProductionRateFactor | null {
    if (!defs[building.type].output) return null;
    for (const artifact of this.getBuildingsByType("chronoThorn")) {
      if (!artifact.active) continue;
      if (this.isBuildingInAuraRange(building, artifact)) return { label: "时光荆棘", multiplier: defs.chronoThorn.aura?.speed ?? 1 };
    }
    return null;
  }

  private isBuildingInSpireRange(building: Pick<BuildingState, "type" | "x" | "y">, spire: BuildingState): boolean {
    const radius = spireStages[spire.stage ?? 0].radius;
    const a = this.buildingCenter(building);
    const b = this.buildingCenter(spire);
    return Math.hypot(a.x - b.x, a.y - b.y) <= radius;
  }

  private isBuildingInAuraRange(building: Pick<BuildingState, "type" | "x" | "y">, source: BuildingState): boolean {
    const radius = defs[source.type].aura?.radius ?? 0;
    const a = this.buildingCenter(building);
    const b = this.buildingCenter(source);
    return Math.hypot(a.x - b.x, a.y - b.y) <= radius;
  }

  private consumeScaled(input: ResourceMap | undefined, scale: number): boolean {
    if (!input) return true;
    if (!this.canPayScaled(input, scale)) return false;
    for (const [key, amount] of Object.entries(input) as [ResourceKey, number][]) {
      this.state.store[key] -= amount * scale;
    }
    this.markDirty({ ui: true });
    return true;
  }

  private feedSpire(building: BuildingState, dt: number): boolean {
    const stage = spireStages[building.stage ?? 0];
    if (!stage.need || !this.isConnected(building) || !building.fed) return false;
    const feedRate = feedRates.spire * dt;
    let changed = false;
    const need = stage.need as ResourceMap;
    for (const key of Object.keys(need) as ResourceKey[]) {
      const missing = (need[key] ?? 0) - building.fed[key];
      if (missing <= 0) continue;
      const amount = this.takeFeedResource(key, missing, feedRate);
      building.fed[key] += amount;
      changed = amount > 0 || changed;
    }
    const complete = Object.entries(need).every(([key, amount]) => building.fed?.[key as ResourceKey] !== undefined && building.fed[key as ResourceKey] >= (amount ?? 0));
    if (complete) {
      building.stage = (building.stage ?? 0) + 1;
      building.fed = { nutrient: 0, sunlight: 0, water: 0, mineral: 0 };
      this.invalidateSpireAffinities();
      this.recomputeControl();
      this.markDirty({ control: true, buildings: true, ui: true });
      if (building.stage === 2) {
        this.state.unlocked.secondSpire = true;
        this.state.unlocked.mining = true;
        this.emit({ type: "toolAvailabilityChanged" });
        this.toast("晶塔进入生长阶段：第二座晶塔与开矿花已解锁。");
      } else if (building.stage === 3) {
        this.emit({ type: "toolAvailabilityChanged" });
        this.toast("第一座晶塔成熟了：控制范围稳定，可继续向遗迹和矿区扩张。");
      } else {
        this.emit({ type: "toolAvailabilityChanged" });
        this.toast(`晶塔成长为${spireStages[building.stage].name}，控制范围扩大。`);
      }
    }
    return changed || complete;
  }

  private feedWorldTree(building: BuildingState, dt: number): boolean {
    const stage = worldTreeStages[building.stage ?? 0];
    if (!stage.need || !this.isConnected(building) || !building.fed) return false;
    let changed = false;
    const need = stage.need as ResourceMap;
    for (const key of Object.keys(need) as ResourceKey[]) {
      const missing = (need[key] ?? 0) - building.fed[key];
      if (missing <= 0) continue;
      const feedRate = ((need[key] ?? 0) / worldTreeFeedDuration) * dt;
      const amount = this.takeFeedResource(key, missing, feedRate);
      building.fed[key] += amount;
      changed = amount > 0 || changed;
    }
    const complete = Object.entries(need).every(([key, amount]) => building.fed?.[key as ResourceKey] !== undefined && building.fed[key as ResourceKey] >= (amount ?? 0));
    if (complete) {
      building.stage = (building.stage ?? 0) + 1;
      building.fed = { nutrient: 0, sunlight: 0, water: 0, mineral: 0 };
      if (building.stage >= 3) this.recomputeControl();
      this.markDirty({ buildings: true, ui: true });
      this.toast(building.stage >= 3 ? "世界树盛放了。荒地中的第一座植物城完成了。" : `世界树进入${worldTreeStages[building.stage].name}阶段，继续供养它。`);
    }
    return changed || complete;
  }

  private takeFeedResource(key: ResourceKey, missing: number, feedRate: number): number {
    const amount = Math.min(missing, feedRate);
    if (this.state.debug.enabled) return amount;
    const available = this.state.store[key] ?? 0;
    const reserve = (this.getCapacity()[key] ?? 0) * feedReserveFraction;
    const surplus = available - reserve;
    if (surplus <= 0) return 0;
    const taken = Math.min(amount, surplus);
    this.state.store[key] -= taken;
    return taken;
  }

  private hasFedProgress(fed: Record<ResourceKey, number>): boolean {
    return (Object.keys(resources) as ResourceKey[]).some((key) => (fed[key] ?? 0) > 0);
  }

  private updateResourceRates(scale: number): boolean {
    const next = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
    for (const building of this.getProducerBuildings()) {
      if (!this.isConnected(building) && !["mother", "spire"].includes(building.type)) continue;
      const def = defs[building.type];
      if (!def.output) continue;
      if (def.input && !this.canPayScaled(def.input, scale)) continue;
      this.addResourceRates(next, def.input, -1);
      const rateBonus = this.getProductionRateBonus(building);
      for (const [key, amount] of Object.entries(def.output) as [ResourceKey, number][]) {
        next[key] += amount * rateBonus;
      }
    }
    for (const building of this.state.buildings.values()) {
      const def = defs[building.type];
      if (!def.input || def.output || !this.isConnected(building) || !this.canPayScaled(def.input, scale)) continue;
      this.addResourceRates(next, def.input, -1);
    }
    for (const building of this.getBuildingsByType("spire")) {
      const stage = spireStages[building.stage ?? 0];
      if (!stage.need || !this.isConnected(building) || !building.fed) continue;
      const need = stage.need as ResourceMap;
      for (const key of Object.keys(need) as ResourceKey[]) {
        const missing = (need[key] ?? 0) - building.fed[key];
        if (missing <= 0) continue;
        next[key] -= this.getFeedResourceRate(key, missing, feedRates.spire, scale);
      }
    }
    const changed = (Object.keys(resources) as ResourceKey[]).some((key) => Math.abs(next[key] - this.resourceRates[key]) >= 0.005);
    this.resourceRates = next;
    return changed;
  }

  private addResourceRates(rates: Record<ResourceKey, number>, values: ResourceMap | undefined, multiplier: number): void {
    for (const [key, amount] of Object.entries(values ?? {}) as [ResourceKey, number][]) {
      rates[key] += amount * multiplier;
    }
  }

  private getFeedResourceRate(key: ResourceKey, missing: number, rate: number, scale: number): number {
    const requested = Math.min(missing, rate);
    if (this.state.debug.enabled) return requested;
    const available = this.state.store[key] ?? 0;
    const reserve = (this.getCapacity()[key] ?? 0) * feedReserveFraction;
    const surplus = available - reserve;
    if (surplus <= 0) return 0;
    return Math.min(requested, surplus / scale);
  }

  private getConnectedIds(): Set<number> {
    if (this.connectedIdsCache) return this.connectedIdsCache;
    const connected = new Set<number>();
    const queue: BuildingState[] = [];
    for (const mother of this.getBuildingsByType("mother")) {
      connected.add(mother.id);
      queue.push(mother);
    }
    while (queue.length) {
      const building = queue.shift();
      if (!building) continue;
      for (const point of this.footprintNeighbors(building)) {
        const neighbor = this.state.buildings.get(this.getTile(point.x, point.y)?.building ?? -1);
        if (!neighbor || connected.has(neighbor.id) || !this.isNetworkNode(neighbor.type)) continue;
        connected.add(neighbor.id);
        queue.push(neighbor);
      }
    }
    this.connectedIdsCache = connected;
    return connected;
  }

  private nearTerrainAura(x: number, y: number, terrain: TerrainType, size = 1): boolean {
    const auraSources = [...this.getBuildingsByType("solarLens"), ...this.getBuildingsByType("springBulb")];
    for (const building of auraSources) {
      const aura = defs[building.type].aura;
      if (!aura || aura.terrain !== terrain || !this.isConnected(building)) continue;
      if (building.type === "springBulb" && !building.active) continue;
      for (let yy = y; yy < y + size; yy += 1) {
        for (let xx = x; xx < x + size; xx += 1) {
          if (this.isTerrainAuraTileInRange(xx, yy, building)) return true;
        }
      }
    }
    return false;
  }

  private isTerrainAuraTileInRange(x: number, y: number, source: BuildingState): boolean {
    const aura = defs[source.type].aura;
    if (!aura) return false;
    if (source.type === "springBulb") {
      const center = this.buildingCenter(source);
      return Math.abs(x + 0.5 - center.x) <= aura.radius && Math.abs(y + 0.5 - center.y) <= aura.radius;
    }
    return this.isBuildingInAuraRange({ type: "vine", x, y }, source);
  }

  private getProducerBuildings(): BuildingState[] {
    const producers: BuildingState[] = [];
    for (const building of this.state.buildings.values()) {
      if (defs[building.type].output) producers.push(building);
    }
    return producers;
  }

  private checkWin(): void {
    if (this.state.won) return;
    const worldTree = this.getBuildingsByType("worldTree")[0];
    if ((worldTree?.stage ?? 0) >= 3) {
      this.state.won = true;
      this.toast("世界树盛放。第一座植物城完成。");
      this.emit({ type: "winReached" });
      this.markDirty({ ui: true });
    }
  }

  private addToTypeIndex(building: BuildingState): void {
    const ids = this.buildingsByType.get(building.type) ?? new Set<number>();
    ids.add(building.id);
    this.buildingsByType.set(building.type, ids);
  }

  private removeFromTypeIndex(building: BuildingState): void {
    this.buildingsByType.get(building.type)?.delete(building.id);
  }

  private invalidateNetwork(): void {
    this.connectedIdsCache = null;
    this.invalidateCapacity();
  }

  private invalidateCapacity(): void {
    this.capacityCache = null;
  }

  private invalidateSpireAffinities(): void {
    this.spireAffinityCache = new Map();
  }

  private markDirty(flags: Partial<DirtyFlags>): void {
    this.dirty = {
      terrain: this.dirty.terrain || Boolean(flags.terrain),
      control: this.dirty.control || Boolean(flags.control),
      buildings: this.dirty.buildings || Boolean(flags.buildings),
      vines: this.dirty.vines || Boolean(flags.vines),
      ui: this.dirty.ui || Boolean(flags.ui)
    };
  }

  private flushDirty(): void {
    if (!Object.values(this.dirty).some(Boolean)) return;
    const dirty = this.dirty;
    this.dirty = emptyDirty();
    this.emit({ type: "stateChanged", dirty });
  }

  private emit(event: GameEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private toast(message: string): void {
    this.emit({ type: "toastRequested", message });
  }
}
