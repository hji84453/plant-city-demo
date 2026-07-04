import type { BuildingDef, BuildingType, ResourceKey, TerrainType } from "./types";

export const COLS = 96;
export const ROWS = 64;
export const TILE = 24;

export const resources: Record<ResourceKey, { name: string; color: string }> = {
  sunlight: { name: "阳光", color: "#ffd65a" },
  water: { name: "水分", color: "#45d9ca" },
  nutrient: { name: "养分", color: "#5ee06d" },
  mineral: { name: "矿质", color: "#d9c7ff" }
};

export const productionAffinities: Partial<Record<BuildingType, { key: ResourceKey; name: string; color: string; resource: string; multiplier: number }>> = {
  solar: { key: "sunlight", name: "黄冠", color: "#ffd65a", resource: "阳光", multiplier: 2 },
  solarLens: { key: "sunlight", name: "黄冠", color: "#ffd65a", resource: "阳光", multiplier: 2 },
  water: { key: "water", name: "蓝根", color: "#45d9ca", resource: "水分", multiplier: 2 },
  nutrient: { key: "nutrient", name: "绿荚", color: "#5ee06d", resource: "养分", multiplier: 2 },
  myceliumLoom: { key: "nutrient", name: "绿荚", color: "#5ee06d", resource: "养分", multiplier: 2 },
  miner: { key: "mineral", name: "紫晶", color: "#d9c7ff", resource: "矿质", multiplier: 2 }
};

export const feedReserveFraction = 0.3;
export const feedRates = {
  spire: 9
};
export const worldTreeFeedDuration = 10;

export const defs: Record<BuildingType, BuildingDef> = {
  mother: {
    name: "中央母树",
    cost: {},
    size: 3,
    radius: 7,
    output: { sunlight: 1, water: 1, nutrient: 1 },
    capacity: { sunlight: 60, water: 60, nutrient: 80, mineral: 30 },
    desc: "植物城的根节点，提供初始控制范围、基础产出和资源储存。"
  },
  vine: {
    name: "维管束",
    cost: { nutrient: 1 },
    conduit: true,
    desc: "把生产、仓储、遗迹和晶塔接入同一座生命城市，共享资源。"
  },
  solar: {
    name: "日光花",
    cost: { nutrient: 4 },
    output: { sunlight: 1.1 },
    desc: "基础阳光设施。靠近高地时阳光产出 x1.5，适合围绕高地成片建设。"
  },
  water: {
    name: "汲水根",
    cost: { nutrient: 4 },
    output: { water: 0.8 },
    desc: "基础水分设施。距离水源 2 格内时水分产出 x2.2，适合沿水系展开。"
  },
  nutrient: {
    name: "养分荚",
    cost: { nutrient: 6 },
    input: { sunlight: 1, water: 1 },
    output: { nutrient: 1.2 },
    desc: "基础转化设施。消耗阳光和水分产出养分，种在旧工业遗址上时养分产出 x1.35。"
  },
  miner: {
    name: "开矿花",
    cost: { nutrient: 9, water: 4 },
    input: { nutrient: 0.35, water: 0.25 },
    output: { mineral: 0.35 },
    requires: "mining",
    desc: "中期矿质设施。必须种在矿化荒地上，消耗养分和水分产出矿质，支撑晶塔成熟和后期神器植物。"
  },
  storage: {
    name: "存储站",
    cost: { nutrient: 14, water: 8 },
    size: 3,
    capacity: { sunlight: 45, water: 45, nutrient: 55, mineral: 35 },
    desc: "接入维管网络后提高库存上限。相邻存储站会形成仓储簇，n 个存储站提供 n^2 份总容量。"
  },
  solarLens: {
    name: "日冕透镜",
    cost: { nutrient: 18, mineral: 8 },
    size: 3,
    input: { nutrient: 10 },
    output: { sunlight: 1 },
    requires: "solarLens",
    desc: "神器植物。必须种在高地上并接入网络；消耗养分聚光，周围 7 x 7 范围内空地越多，阳光产出越高，高地空地加成更强。"
  },
  springBulb: {
    name: "涌泉球茎",
    cost: { sunlight: 200, nutrient: 200 },
    size: 5,
    input: { nutrient: 10 },
    aura: { terrain: "water", radius: 10 },
    requires: "springBulb",
    desc: "神器植物。必须种在水面上并接入网络；持续消耗养分，让中心 21 x 21 范围内的建筑视作靠近水源。"
  },
  myceliumLoom: {
    name: "菌丝织机",
    cost: { water: 18, mineral: 10 },
    size: 2,
    input: { water: 2, mineral: 0.5 },
    output: { nutrient: 4 },
    requires: "myceliumLoom",
    desc: "神器植物。接入网络后消耗水分和矿质生产养分，并持续净化半径 3 内旧工业遗址；每净化 1 格，养分产出 +0.4 倍，最多 10 格。"
  },
  chronoThorn: {
    name: "时光荆棘",
    cost: { sunlight: 100, nutrient: 100, mineral: 25 },
    size: 3,
    input: { sunlight: 10, nutrient: 10 },
    aura: { speed: 1.5, radius: 5 },
    requires: "chronoThorn",
    desc: "神器植物。接入并供能后，消耗阳光和养分，使半径 5 内生产建筑速度 x1.5。"
  },
  sunRelic: {
    name: "日冕遗迹",
    size: 2,
    relic: true,
    artifactUnlock: "solarLens",
    activationCost: { sunlight: 45, nutrient: 40 },
    desc: "高地聚光遗迹。接入维管网络并投入资源后，解锁日冕透镜。"
  },
  springRelic: {
    name: "涌泉遗迹",
    size: 2,
    relic: true,
    artifactUnlock: "springBulb",
    activationCost: { water: 45, nutrient: 40 },
    desc: "湿地边缘的旧泵核。接入维管网络并投入资源后，解锁涌泉球茎。"
  },
  myceliumRelic: {
    name: "菌丝遗迹",
    size: 2,
    relic: true,
    artifactUnlock: "myceliumLoom",
    activationCost: { water: 35, mineral: 22, nutrient: 35 },
    desc: "被旧工业遗毒包裹的菌丝中枢。接入维管网络并投入资源后，解锁菌丝织机。"
  },
  chronoRelic: {
    name: "时光遗迹",
    size: 2,
    relic: true,
    artifactUnlock: "chronoThorn",
    activationCost: { sunlight: 70, nutrient: 70, mineral: 35 },
    desc: "保存化石种的旧文明针塔。接入维管网络并投入资源后，解锁时光荆棘。"
  },
  seedRelic: {
    name: "共生遗迹",
    size: 2,
    relic: true,
    artifactUnlock: "worldTree",
    activationCost: { sunlight: 35, water: 35, nutrient: 55 },
    desc: "记录终极共生结构的遗迹。接入维管网络并投入资源后，可培育世界树核心。"
  },
  spire: {
    name: "晶塔",
    cost: { nutrient: 16, sunlight: 8 },
    size: 3,
    capacity: { sunlight: 35, water: 35, nutrient: 45, mineral: 20 },
    desc: "扩张核心。接入维管网络后持续吸收资源成长，扩大控制范围；幼塔及以上会按范围内最多的生产类型形成专精，使同类生产 x2。"
  },
  worldTree: {
    name: "世界树核心",
    cost: { sunlight: 80, water: 80, nutrient: 120, mineral: 45 },
    size: 5,
    capacity: { sunlight: 120, water: 120, nutrient: 160, mineral: 80 },
    desc: "终局目标。激活共生遗迹后可培育，需要全城持续供养到盛放。"
  }
};

export const spireStages = [
  { name: "种子", radius: 2, need: { nutrient: 18, sunlight: 10 } },
  { name: "幼塔", radius: 6, need: { nutrient: 28, water: 18 } },
  { name: "生长塔", radius: 10, need: { mineral: 10 } },
  { name: "成熟塔", radius: 13, need: null }
] as const;

export const worldTreeStages = [
  { name: "扎根", need: { water: 300, nutrient: 300 } },
  { name: "抽枝", need: { sunlight: 1000, mineral: 200 } },
  { name: "开花", need: { sunlight: 10000, water: 10000, nutrient: 10000, mineral: 2000 } },
  { name: "盛放", need: null }
] as const;

export const terrainColors: Record<TerrainType, string> = {
  wasteland: "#9f8148",
  fertile: "#8fbf72",
  water: "#287a7c",
  mineral: "#8e8b76",
  highland: "#9c9867",
  ruins: "#6f6b63"
};

export function terrainElevationStep(terrain: TerrainType): number {
  if (terrain === "water") return -1;
  if (terrain === "highland") return 1;
  return 0;
}

export const unlockLabels = {
  mining: "晶塔进入生长阶段",
  secondSpire: "第一座晶塔进入生长阶段",
  solarLens: "激活日冕遗迹",
  springBulb: "激活涌泉遗迹",
  myceliumLoom: "激活菌丝遗迹",
  chronoThorn: "激活时光遗迹",
  worldTree: "激活共生遗迹"
};

export function terrainName(terrain: TerrainType): string {
  return {
    wasteland: "荒地",
    fertile: "净化土地",
    water: "水源",
    mineral: "矿化荒地",
    highland: "高地",
    ruins: "旧工业遗址"
  }[terrain];
}
