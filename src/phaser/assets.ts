const assetPath = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

export const buildingSpritePaths = {
  mother: assetPath("assets/buildings/mother.png"),
  vine: assetPath("assets/buildings/vine.png"),
  solar: assetPath("assets/buildings/solar.png"),
  water: assetPath("assets/buildings/water.png"),
  nutrient: assetPath("assets/buildings/nutrient.png"),
  spire: assetPath("assets/buildings/spire.png"),
  "spire-solar": assetPath("assets/buildings/spire-solar.png"),
  "spire-water": assetPath("assets/buildings/spire-water.png"),
  "spire-nutrient": assetPath("assets/buildings/spire-nutrient.png"),
  "spire-mineral": assetPath("assets/buildings/spire-mineral.png")
};

export const spireSpriteAssets = [
  { key: "building-spire", path: buildingSpritePaths.spire },
  { key: "building-spire-solar", path: buildingSpritePaths["spire-solar"] },
  { key: "building-spire-water", path: buildingSpritePaths["spire-water"] },
  { key: "building-spire-nutrient", path: buildingSpritePaths["spire-nutrient"] },
  { key: "building-spire-mineral", path: buildingSpritePaths["spire-mineral"] }
] as const;

export const worldTreeStageSpriteAssets = [
  { key: "building-worldTree-stage-1", path: assetPath("assets/buildings/worldTree-stages/worldTree-stage-1.png") },
  { key: "building-worldTree-stage-2", path: assetPath("assets/buildings/worldTree-stages/worldTree-stage-2.png") },
  { key: "building-worldTree-stage-3", path: assetPath("assets/buildings/worldTree-stages/worldTree-stage-3.png") },
  { key: "building-worldTree-stage-4", path: assetPath("assets/buildings/worldTree-stages/worldTree-stage-4.png") }
] as const;

export function worldTreeSpriteKeyForStage(stage: number | null): (typeof worldTreeStageSpriteAssets)[number]["key"] {
  const index = Math.min(Math.max(Math.trunc(stage ?? 0), 0), worldTreeStageSpriteAssets.length - 1);
  return worldTreeStageSpriteAssets[index].key;
}

export const spireSpriteKeys = {
  plain: "building-spire",
  solar: "building-spire-solar",
  water: "building-spire-water",
  nutrient: "building-spire-nutrient",
  mineral: "building-spire-mineral"
} as const;
