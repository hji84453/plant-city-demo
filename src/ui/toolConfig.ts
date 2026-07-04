import type { ToolType } from "../core/types";

export const toolDisplayOrder: ToolType[] = [
  "inspect",
  "solar",
  "water",
  "nutrient",
  "vine",
  "spire",
  "storage",
  "miner",
  "solarLens",
  "springBulb",
  "myceliumLoom",
  "chronoThorn",
  "worldTree",
  "remove"
];

export const shortcutTools = {
  F: "inspect",
  X: "remove"
} as const satisfies Partial<Record<string, ToolType>>;

const toolColors: Partial<Record<ToolType, string>> = {
  vine: "#ffffff",
  spire: "#ffffff",
  storage: "#ffffff",
  worldTree: "#ffffff",
  solar: "#f0b429",
  solarLens: "#f0b429",
  water: "#1aa6a6",
  springBulb: "#1aa6a6",
  nutrient: "#4caf50",
  myceliumLoom: "#4caf50",
  miner: "#9277c8",
  chronoThorn: "#d5c45f"
};

export function shouldShowToolButton(tool: ToolType, lockReason: string): boolean {
  return tool === "inspect" || tool === "remove" || !lockReason;
}

export function toolButtonColor(tool: ToolType): string | null {
  return toolColors[tool] ?? null;
}
