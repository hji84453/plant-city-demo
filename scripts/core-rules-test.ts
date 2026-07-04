import { defs, spireStages, worldTreeStages } from "../src/core/content";
import { GameCore } from "../src/core/GameCore";
import type { BuildingType, ResourceKey, SaveDataV1, TerrainType } from "../src/core/types";

declare const require: (id: string) => { readFileSync(path: string, encoding: string): string };

const { readFileSync } = require("fs");
const readDefaultSave = (path: string): SaveDataV1 => JSON.parse(readFileSync(path, "utf8")) as SaveDataV1;
const defaultSaves = {
  seedlingCity: readDefaultSave("configs/开局阶段"),
  matureCity: readDefaultSave("configs/成熟城区"),
  worldTreeEve: readDefaultSave("configs/游戏通关")
};

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

function assertDeepEqual(actual: unknown, expected: unknown, message: string): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) throw new Error(`${message}: expected ${expectedJson}, got ${actualJson}`);
}

function assertOk(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function assertGreaterThan(actual: number, expected: number, message: string): void {
  if (actual <= expected) throw new Error(`${message}: expected greater than ${expected}, got ${actual}`);
}

function assertNear(actual: number, expected: number, message: string): void {
  if (Math.abs(actual - expected) > 0.0001) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

function setStore(core: GameCore, values: Partial<Record<ResourceKey, number>>): void {
  for (const [key, value] of Object.entries(values) as [ResourceKey, number][]) {
    core.state.store[key] = value;
  }
}

function findPlacement(core: GameCore, type: BuildingType): { x: number; y: number } {
  for (let y = 0; y < core.state.tiles.length; y += 1) {
    for (let x = 0; x < (core.state.tiles[y]?.length ?? 0); x += 1) {
      if (!core.getPlacementIssue(type, x, y)) return { x, y };
    }
  }
  throw new Error(`No placement found for ${type}`);
}

function assertTerrain(core: GameCore, x: number, y: number, terrain: TerrainType): void {
  assertEqual(core.getTile(x, y)?.terrain, terrain, `tile ${x},${y} should be ${terrain}`);
}

{
  const stage = spireStages[2];
  assertDeepEqual(stage.need, { mineral: 10 }, "spire third growth stage should only require mineral");
}

{
  assertDeepEqual(worldTreeStages[0].need, { water: 300, nutrient: 300 }, "world tree first stage feed target should match balance");
  assertDeepEqual(worldTreeStages[1].need, { sunlight: 1000, mineral: 200 }, "world tree second stage feed target should match balance");
  assertDeepEqual(worldTreeStages[2].need, { sunlight: 10000, water: 10000, nutrient: 10000, mineral: 2000 }, "world tree final stage feed target should match balance");
}

{
  assertDeepEqual(defs.myceliumLoom.input, { water: 2, mineral: 0.5 }, "mycelium loom input should match balance");
  assertDeepEqual(defs.myceliumLoom.output, { nutrient: 4 }, "mycelium loom output should match balance");
  assertEqual(defs.seedRelic.artifactUnlock, "worldTree", "symbiosis relic should unlock world tree");
}

{
  const core = new GameCore();
  assertDeepEqual(core.getProductionRateFactors({ type: "solar", x: 45, y: 13 }), [{ label: "高地", multiplier: 1.5 }], "solar production factors should name highland bonus");
  assertEqual(core.getProductionRateBonus({ type: "myceliumLoom", x: 0, y: 0, cleansedRuins: 3 }), 2.2, "mycelium loom should gain 40% per cleansed ruin");
  assertDeepEqual(core.getProductionRateFactors({ type: "myceliumLoom", x: 0, y: 0, cleansedRuins: 3 }), [{ label: "净化", multiplier: 2.2 }], "mycelium loom production factors should name cleanse bonus");
  assertEqual(core.getProductionRateBonus({ type: "myceliumLoom", x: 0, y: 0, cleansedRuins: 20 }), 5, "mycelium loom cleanse bonus should cap at 10 ruins");
}

{
  const core = new GameCore();
  assertTerrain(core, 48, 33, "fertile");
  assertTerrain(core, 76, 41, "water");
  assertTerrain(core, 35, 32, "water");
  assertTerrain(core, 34, 25, "highland");
  assertTerrain(core, 65, 55, "mineral");
  assertTerrain(core, 21, 37, "ruins");

  assertDeepEqual(
    core.getBuildings()
      .filter((building) => defs[building.type].relic)
      .map((building) => ({ type: building.type, x: building.x, y: building.y })),
    [
      { type: "sunRelic", x: 73, y: 15 },
      { type: "springRelic", x: 79, y: 41 },
      { type: "myceliumRelic", x: 50, y: 44 },
      { type: "chronoRelic", x: 64, y: 56 },
      { type: "seedRelic", x: 20, y: 36 }
    ],
    "initial relics should sit on walled garden city landmarks"
  );
}

{
  const core = new GameCore();
  assertEqual(core.getWorldTreeLockReason(), "先激活共生遗迹，才能培育世界树核心。", "world tree should require symbiosis relic unlock");
  core.state.unlocked.worldTree = true;
  assertEqual(core.getWorldTreeLockReason(), "", "world tree should be available after symbiosis relic unlock");
}

{
  assertDeepEqual(Object.keys(defaultSaves), ["seedlingCity", "matureCity", "worldTreeEve"], "default saves should include early, mature, and final presets");
  for (const [name, save] of Object.entries(defaultSaves)) {
    const core = new GameCore();
    assertEqual(core.importSave(save).ok, true, `${name} default save should import`);
  }
}

{
  const core = new GameCore();
  const save = core.exportSave();
  assertDeepEqual(save.buildings[0], ["mother", 46, 31], "exported saves should store simple buildings as compact position rows");

  assertEqual(core.importSave(defaultSaves.worldTreeEve).ok, true, "world tree default save should import before compact export check");
  const expectedWorldTree = defaultSaves.worldTreeEve.buildings.find((building) => Array.isArray(building) && building[0] === "worldTree");
  const worldTree = core.exportSave().buildings.find((building) => Array.isArray(building) && building[0] === "worldTree");
  assertDeepEqual(
    worldTree,
    expectedWorldTree,
    "exported saves should keep building state in the optional compact row payload"
  );
}

{
  const core = new GameCore();
  const result = core.importSave({
    version: 1,
    createdAt: 0,
    store: {},
    buildings: [{ type: "mother", x: 46, y: 31 }]
  });
  assertEqual(result.ok, true, "legacy object building saves should still import");
  assertEqual(core.getBuildingsByType("mother")[0]?.x, 46, "legacy imported mother should keep x position");
}

{
  const core = new GameCore();
  assertEqual(core.importSave(defaultSaves.worldTreeEve).ok, true, "world tree test save should import");
  core.execute({ type: "setDebugMode", enabled: true });
  const worldTree = core.getBuildingsByType("worldTree")[0];
  assertOk(worldTree?.fed, "placed world tree should have feed state");

  worldTree.stage = 0;
  worldTree.fed = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
  for (let i = 0; i < 20; i += 1) core.simulate(0.05);
  assertNear(worldTree.fed.water, 30, "world tree first stage should feed water at 10% of target per second");
  assertNear(worldTree.fed.nutrient, 30, "world tree first stage should feed nutrient at 10% of target per second");

  worldTree.stage = 2;
  worldTree.fed = { sunlight: 0, water: 0, nutrient: 0, mineral: 0 };
  for (let i = 0; i < 20; i += 1) core.simulate(0.05);
  assertNear(worldTree.fed.sunlight, 1000, "world tree final stage should feed sunlight at 10% of target per second");
  assertNear(worldTree.fed.water, 1000, "world tree final stage should feed water at 10% of target per second");
  assertNear(worldTree.fed.nutrient, 1000, "world tree final stage should feed nutrient at 10% of target per second");
  assertNear(worldTree.fed.mineral, 200, "world tree final stage should feed mineral at 10% of target per second");
}

{
  const core = new GameCore();
  setStore(core, { nutrient: 20 });
  const before = core.state.store.nutrient;
  const pos = findPlacement(core, "solar");

  assertEqual(core.execute({ type: "placeBuilding", buildingType: "solar", ...pos }), true, "solar should be placed");
  assertEqual(core.state.store.nutrient, before - 4, "solar placement should spend nutrient");

  assertEqual(core.execute({ type: "removeBuilding", ...pos }), true, "solar should be removed");
  assertEqual(core.state.store.nutrient, before, "removing solar should refund build cost");
}

{
  const core = new GameCore();
  setStore(core, { sunlight: 30, nutrient: 30, water: 30, mineral: 30 });
  const before = { ...core.state.store };
  const pos = findPlacement(core, "spire");

  assertEqual(core.execute({ type: "placeBuilding", buildingType: "spire", ...pos }), true, "spire should be placed");
  const spire = core.getBuildingsByType("spire")[0];
  assertOk(spire, "placed spire should exist");
  if (spire.fed) spire.fed.nutrient = 10;

  assertEqual(core.execute({ type: "removeBuilding", ...pos }), true, "spire should be removed");
  assertEqual(core.state.store.sunlight, before.sunlight, "removing spire should refund sunlight build cost");
  assertEqual(core.state.store.nutrient, before.nutrient, "removing spire should not refund fed nutrient");
}

{
  const core = new GameCore();
  setStore(core, core.getCapacity());

  core.simulate(1);
  const rates = core.getResourceRates();

  assertGreaterThan(rates.sunlight, 0, "full sunlight storage should still show current production rate");
  assertGreaterThan(rates.water, 0, "full water storage should still show current production rate");
  assertGreaterThan(rates.nutrient, 0, "full nutrient storage should still show current production rate");
}
