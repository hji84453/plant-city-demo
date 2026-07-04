import Phaser from "phaser";
import { defs, productionAffinities, spireStages } from "../core/content";
import { GameCore } from "../core/GameCore";
import type { BuildingState, BuildingType, ResourceKey } from "../core/types";
import { footprintPoints, type IsoPoint } from "./isoMath";
import { MINERAL_CRYSTAL, hexToNumber, primaryOutputResource, resourceColor, shadeNumber } from "./visualTheme";

type BuildingVisualStatus = {
  producer: boolean;
  disconnected: boolean;
  blocked: boolean;
  inputStarved: boolean;
  rate: number;
  outputResource: ResourceKey | null;
  terrainKind: "sun" | "water" | "ruins" | "mineral" | null;
  terrainColor: number | null;
  capacityResource: ResourceKey | null;
  capacityBonusColor: number | null;
  spireBoostColor: number | null;
  chronoBoost: boolean;
  auraActiveColor: number | null;
};

export class BuildingStatusRenderer {
  constructor(private readonly core: GameCore) {}

  drawBuildingStatus(g: Phaser.GameObjects.Graphics, building: BuildingState, x: number, y: number, alpha: number, phase: number): void {
    const status = this.getBuildingVisualStatus(building);
    if (status.disconnected) {
      this.drawOfflineMarker(g, x, y, alpha);
      return;
    }

    if (status.terrainColor && status.terrainKind) {
      this.drawTerrainBonusMarker(g, x, y, status.terrainColor, status.terrainKind, alpha, phase);
    }
    if (status.capacityBonusColor && status.capacityResource) {
      this.drawCapacityBonusMarker(g, building, status.capacityBonusColor, status.capacityResource, alpha, phase);
    }
    if (status.spireBoostColor) {
      this.drawSpireBoostMarker(g, x, y, status.spireBoostColor, alpha, phase);
    }
    if (status.chronoBoost) {
      this.drawChronoBoostMarker(g, x, y, alpha, phase);
    }
    if (status.auraActiveColor) {
      this.drawAuraActiveMarker(g, x, y, status.auraActiveColor, alpha, phase);
    }

    if (status.producer) {
      this.drawProductionMeter(g, x, y, status, alpha, phase);
    }
  }

  private getBuildingVisualStatus(building: BuildingState): BuildingVisualStatus {
    const def = defs[building.type];
    const producer = Boolean(def.output);
    const connected = this.core.isConnected(building) || building.type === "mother" || building.type === "spire";
    const disconnected = producer && !connected;
    const blocked = producer ? this.isOutputBlocked(def.output) : false;
    const inputStarved = producer ? this.isInputStarved(def.input) : false;
    const rate = producer && !disconnected && !blocked && !inputStarved ? this.core.getProductionRateBonus(building) : 0;

    return {
      producer,
      disconnected,
      blocked,
      inputStarved,
      rate,
      outputResource: primaryOutputResource(def.output),
      terrainKind: connected ? this.getTerrainMechanismKind(building) : null,
      terrainColor: connected ? this.getTerrainMechanismColor(building) : null,
      capacityResource: connected ? this.getCapacityBonusResource(building) : null,
      capacityBonusColor: connected ? this.getCapacityBonusColor(building) : null,
      spireBoostColor: connected ? this.getSpireBoostColor(building) : null,
      chronoBoost: connected && this.hasChronoBoost(building),
      auraActiveColor: connected ? this.getAuraActiveColor(building) : null
    };
  }

  private isOutputBlocked(output: typeof defs[BuildingType]["output"]): boolean {
    if (!output) return false;
    const capacity = this.core.getCapacity();
    return Object.entries(output).every(([key]) => {
      const resource = key as ResourceKey;
      return (this.core.state.store[resource] ?? 0) >= (capacity[resource] ?? 0) - 0.01;
    });
  }

  private isInputStarved(input: typeof defs[BuildingType]["input"]): boolean {
    if (!input) return false;
    return Object.entries(input).some(([key]) => (this.core.state.store[key as ResourceKey] ?? 0) < 0.1);
  }

  private getTerrainMechanismColor(building: BuildingState): number | null {
    const kind = this.getTerrainMechanismKind(building);
    if (kind === "sun") return 0xffdd66;
    if (kind === "water") return 0x68f2e7;
    if (kind === "ruins") return 0xa8f0a3;
    if (kind === "mineral") return MINERAL_CRYSTAL;
    return null;
  }

  private getTerrainMechanismKind(building: BuildingState): BuildingVisualStatus["terrainKind"] {
    if (building.type === "solar" && this.core.nearTerrain(building.x, building.y, "highland", 1)) return "sun";
    if (building.type === "water" && this.core.nearTerrain(building.x, building.y, "water", 2)) return "water";
    if (building.type === "nutrient" && this.core.getTile(building.x, building.y)?.terrain === "ruins") return "ruins";
    if (building.type === "miner" && this.core.getTile(building.x, building.y)?.terrain === "mineral") return "mineral";
    return null;
  }

  private getCapacityBonusColor(building: BuildingState): number | null {
    const resource = this.getCapacityBonusResource(building);
    return resource ? resourceColor(resource) : null;
  }

  private getCapacityBonusResource(building: BuildingState): ResourceKey | null {
    const bonus = defs[building.type].terrainBonus;
    if (!bonus || !this.core.nearTerrain(building.x, building.y, bonus.terrain, bonus.radius, this.core.buildingSize(building.type))) return null;
    return bonus.resource;
  }

  private getSpireBoostColor(building: BuildingState): number | null {
    const buildingAffinity = productionAffinities[building.type];
    if (!buildingAffinity || !defs[building.type].output) return null;
    for (const spire of this.core.getBuildingsByType("spire")) {
      const affinity = this.core.getSpireAffinity(spire);
      if (affinity?.key !== buildingAffinity.key) continue;
      const radius = spireStages[spire.stage ?? 0].radius;
      const a = this.core.buildingCenter(building);
      const b = this.core.buildingCenter(spire);
      if (Math.hypot(a.x - b.x, a.y - b.y) <= radius) return hexToNumber(affinity.color);
    }
    return null;
  }

  private hasChronoBoost(building: BuildingState): boolean {
    if (!defs[building.type].output) return false;
    for (const chrono of this.core.getBuildingsByType("chronoThorn")) {
      if (!chrono.active) continue;
      const radius = defs.chronoThorn.aura?.radius ?? 0;
      const a = this.core.buildingCenter(building);
      const b = this.core.buildingCenter(chrono);
      if (Math.hypot(a.x - b.x, a.y - b.y) <= radius) return true;
    }
    return false;
  }

  private getAuraActiveColor(building: BuildingState): number | null {
    const aura = defs[building.type].aura;
    if (!aura || !this.core.isConnected(building)) return null;
    if (aura.speed) return 0xfff6b1;
    if (aura.terrain === "water") return 0x68f2e7;
    if (aura.terrain === "highland") return 0xffdd66;
    return null;
  }

  private drawOfflineMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number): void {
    g.lineStyle(2, 0xd8dfd2, alpha * 0.42);
    g.lineBetween(x - 8, y - 30, x + 8, y - 18);
    g.lineBetween(x + 8, y - 30, x - 8, y - 18);
  }

  private drawTerrainBonusMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, kind: NonNullable<BuildingVisualStatus["terrainKind"]>, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 2.4) * 0.5 + 0.5;
    if (kind === "sun") {
      g.lineStyle(2, color, alpha * (0.38 + pulse * 0.28));
      for (let i = 0; i < 6; i += 1) {
        const angle = i * Math.PI / 3;
        g.lineBetween(x + Math.cos(angle) * 8, y + 2 + Math.sin(angle) * 2.8, x + Math.cos(angle) * (15 + pulse * 2), y + 2 + Math.sin(angle) * (5 + pulse));
      }
      g.fillStyle(color, alpha * (0.18 + pulse * 0.14));
      g.fillEllipse(x, y + 2, 16 + pulse * 3, 6 + pulse);
      return;
    }
    if (kind === "water") {
      g.lineStyle(2, color, alpha * (0.34 + pulse * 0.28));
      for (let i = 0; i < 3; i += 1) {
        g.strokeEllipse(x, y + 3 + i * 3, 18 + i * 7 + pulse * 3, 5 + i * 1.5);
      }
      return;
    }
    if (kind === "ruins") {
      g.lineStyle(1.6, color, alpha * (0.32 + pulse * 0.22));
      const nodes = [
        { x: x - 15, y: y + 5 },
        { x: x - 5, y: y - 3 },
        { x: x + 8, y: y + 4 },
        { x: x + 15, y: y - 4 }
      ];
      for (let i = 0; i < nodes.length - 1; i += 1) g.lineBetween(nodes[i].x, nodes[i].y, nodes[i + 1].x, nodes[i + 1].y);
      g.fillStyle(color, alpha * (0.24 + pulse * 0.16));
      for (const node of nodes) g.fillCircle(node.x, node.y, 2 + pulse * 0.5);
      return;
    }
    g.lineStyle(2, color, alpha * (0.36 + pulse * 0.3));
    for (const dx of [-10, 0, 10]) {
      g.strokeTriangle(x + dx, y - 7 - pulse, x + dx - 5, y + 6, x + dx + 5, y + 6);
    }
  }

  private drawCapacityBonusMarker(g: Phaser.GameObjects.Graphics, building: BuildingState, color: number, resource: ResourceKey, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 1.8) * 0.5 + 0.5;
    const points = footprintPoints(building.x, building.y, this.core.buildingSize(building.type));
    g.lineStyle(2, color, alpha * (0.34 + pulse * 0.22));
    for (const point of points) this.drawResourceGlyph(g, resource, point.x, point.y - 3, 0.78 + pulse * 0.16, alpha * (0.46 + pulse * 0.22), color);
  }

  private drawSpireBoostMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha: number, phase: number): void {
    const spin = phase * 1.35;
    g.lineStyle(1.4, color, alpha * 0.24);
    g.strokeEllipse(x, y - 23, 39, 12);
    g.fillStyle(color, alpha * 0.72);
    for (let i = 0; i < 3; i += 1) {
      const angle = spin + i * ((Math.PI * 2) / 3);
      const px = x + Math.cos(angle) * 17;
      const py = y - 23 + Math.sin(angle) * 5;
      this.fillPoly(g, [
        { x: px, y: py - 4 },
        { x: px + 4, y: py },
        { x: px, y: py + 4 },
        { x: px - 4, y: py }
      ]);
    }
  }

  private drawChronoBoostMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 3.2) * 0.5 + 0.5;
    g.lineStyle(2, 0xfff6b1, alpha * (0.36 + pulse * 0.32));
    g.strokeEllipse(x, y - 39, 30 + pulse * 5, 8 + pulse * 1.4);
    g.lineStyle(1.5, 0xffffff, alpha * (0.28 + pulse * 0.18));
    g.lineBetween(x - 4, y - 39, x + 6, y - 39 - pulse * 4);
  }

  private drawAuraActiveMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 1.5) * 0.5 + 0.5;
    g.lineStyle(2, color, alpha * (0.35 + pulse * 0.24));
    g.strokeEllipse(x, y - 12, 45 + pulse * 5, 13 + pulse);
  }

  private drawProductionMeter(g: Phaser.GameObjects.Graphics, x: number, y: number, status: BuildingVisualStatus, alpha: number, phase: number): void {
    if (status.blocked) {
      this.drawProductionStateBadge(g, x, y, 0xedfff5, alpha, "blocked");
      return;
    }
    if (status.inputStarved) {
      this.drawProductionStateBadge(g, x, y, 0xff8a65, alpha, "starved");
      return;
    }
    if (status.rate <= 0) return;

    const normalized = Phaser.Math.Clamp(status.rate / 3.2, 0.28, 1);
    const count = Math.max(1, Math.min(4, Math.ceil(status.rate)));
    const resource = status.outputResource ?? "nutrient";
    const color = status.rate >= 2 ? shadeNumber(resourceColor(resource), 0.16) : resourceColor(resource);
    const pulse = Math.sin(phase * 2.2) * 0.5 + 0.5;
    this.drawEfficiencyCrown(g, x, y, color, normalized, alpha, phase);
    for (let i = 0; i < count; i += 1) {
      const t = (phase * (0.25 + normalized * 0.12) + i / count) % 1;
      const px = x - 13 + i * 8;
      const py = y - 16 - t * (18 + normalized * 10);
      this.drawResourceGlyph(g, resource, px, py, 0.42 + normalized * 0.28 + pulse * 0.04, alpha * (0.38 + normalized * 0.42), color);
    }
    g.lineStyle(1.5, color, alpha * (0.2 + normalized * 0.25));
    g.strokeEllipse(x, y - 12, 25 + normalized * 10, 7 + normalized * 2);
  }

  private drawEfficiencyCrown(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, normalized: number, alpha: number, phase: number): void {
    const tiers = normalized > 0.76 ? 3 : normalized > 0.48 ? 2 : 1;
    const sweep = 0.34 + normalized * 0.16;
    for (let i = 0; i < tiers; i += 1) {
      const radius = 11 + i * 5;
      const offset = phase * (0.45 + i * 0.12);
      const left = x + Math.cos(offset + Math.PI * (1 - sweep)) * radius;
      const leftY = y - 31 + Math.sin(offset + Math.PI * (1 - sweep)) * radius * 0.28;
      const mid = x + Math.cos(offset + Math.PI) * radius;
      const midY = y - 31 + Math.sin(offset + Math.PI) * radius * 0.28 - 1;
      const right = x + Math.cos(offset + Math.PI * (1 + sweep)) * radius;
      const rightY = y - 31 + Math.sin(offset + Math.PI * (1 + sweep)) * radius * 0.28;
      g.lineStyle(1.2, color, alpha * (0.18 + normalized * 0.22) * (1 - i * 0.18));
      g.beginPath();
      g.moveTo(left, leftY);
      g.lineTo(mid, midY);
      g.lineTo(right, rightY);
      g.strokePath();
    }
  }

  private drawResourceGlyph(g: Phaser.GameObjects.Graphics, resource: ResourceKey, x: number, y: number, scale: number, alpha: number, color = resourceColor(resource)): void {
    g.fillStyle(color, alpha);
    g.lineStyle(1.4, shadeNumber(color, 0.24), alpha * 0.72);
    if (resource === "sunlight") {
      for (let i = 0; i < 4; i += 1) {
        const angle = i * Math.PI / 2;
        g.lineBetween(x + Math.cos(angle) * 3 * scale, y + Math.sin(angle) * 1.5 * scale, x + Math.cos(angle) * 7 * scale, y + Math.sin(angle) * 3.5 * scale);
      }
      g.fillCircle(x, y, 3.4 * scale);
      return;
    }
    if (resource === "water") {
      this.fillPoly(g, [
        { x, y: y - 7 * scale },
        { x: x + 5 * scale, y: y + 1 * scale },
        { x: x + 2 * scale, y: y + 6 * scale },
        { x: x - 3 * scale, y: y + 5 * scale },
        { x: x - 5 * scale, y }
      ]);
      return;
    }
    if (resource === "mineral") {
      this.fillPoly(g, [
        { x, y: y - 7 * scale },
        { x: x + 5 * scale, y: y - 1 * scale },
        { x: x + 2 * scale, y: y + 6 * scale },
        { x: x - 4 * scale, y: y + 4 * scale },
        { x: x - 5 * scale, y: y - 2 * scale }
      ]);
      g.strokePoints([
        { x, y: y - 7 * scale },
        { x: x + 2 * scale, y: y + 6 * scale }
      ], false);
      return;
    }
    g.fillEllipse(x - 2 * scale, y, 7 * scale, 4 * scale);
    g.fillEllipse(x + 2 * scale, y - 1 * scale, 7 * scale, 4 * scale);
  }

  private drawProductionStateBadge(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha: number, state: "blocked" | "starved"): void {
    g.lineStyle(2, color, alpha * 0.52);
    g.strokeEllipse(x, y - 18, 19, 7);
    if (state === "blocked") {
      g.lineBetween(x - 6, y - 18, x + 6, y - 18);
    } else {
      g.lineBetween(x - 5, y - 21, x + 5, y - 15);
      g.lineBetween(x + 5, y - 21, x - 5, y - 15);
    }
  }

  private fillPoly(g: Phaser.GameObjects.Graphics, points: IsoPoint[]): void {
    g.fillPoints(points, true);
  }
}
