import Phaser from "phaser";
import { defs } from "../core/content";
import { GameCore } from "../core/GameCore";
import type { BuildingState } from "../core/types";
import type { IsoPoint } from "./isoMath";
import { MINERAL_CRYSTAL, MINERAL_CRYSTAL_LIGHT, MINERAL_CRYSTAL_SIDE, hexToNumber, placeholderColor, shadeNumber } from "./visualTheme";

export class BuildingBodyRenderer {
  constructor(
    private readonly core: GameCore,
    private readonly getTick: () => number
  ) {}

  drawBuildingBody(g: Phaser.GameObjects.Graphics, building: BuildingState, x: number, y: number, alpha: number, phase: number, color = placeholderColor(building.type)): void {
    g.fillStyle(color, alpha);
    g.lineStyle(2, 0xedfff5, alpha * 0.45);
    if (building.type === "mother") {
      this.drawMotherTree(g, x, y, alpha, phase);
    } else if (building.type === "spire") {
      this.drawIsoSpire(g, building, x, y, alpha);
    } else if (building.type === "solar") {
      this.drawSolarBloom(g, x, y, alpha, phase);
    } else if (building.type === "water") {
      this.drawWaterRoot(g, x, y, alpha, phase);
    } else if (building.type === "nutrient") {
      this.drawNutrientPods(g, x, y, alpha, phase);
    } else if (building.type === "miner") {
      this.drawMinerBloom(g, x, y, alpha, phase);
    } else if (building.type === "storage") {
      this.drawStorageCluster(g, x, y, alpha, phase);
    } else if (building.type === "solarLens") {
      this.drawLensArtifact(g, x, y, 0xffd65a, alpha, phase);
    } else if (building.type === "springBulb") {
      this.drawLensArtifact(g, x, y, 0x45d9ca, alpha, phase);
    } else if (building.type === "myceliumLoom") {
      this.drawLoomArtifact(g, x, y, alpha, phase);
    } else if (building.type === "chronoThorn") {
      this.drawChronoThorn(g, x, y, alpha, phase);
    } else if (building.type === "worldTree") {
      this.drawWorldTree(g, x, y, alpha, phase, building.stage ?? 0);
    } else if (defs[building.type].relic) {
      this.drawIsoColumn(g, x, y, 36, 30 + Math.sin(phase * 1.2) * 1.2, color, alpha);
      g.lineStyle(2, building.activated ? 0xfff6b1 : 0x31352c, 0.7);
      g.strokeEllipse(x, y - 30 - Math.sin(phase * 1.2) * 1.2, 30, 10);
    } else {
      const size = this.core.buildingSize(building.type);
      this.drawIsoColumn(g, x, y, size * 18, 18 + size * 5 + Math.sin(phase * 1.5) * 1.2, color, alpha);
    }
  }

  private drawIsoColumn(g: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number, color: number, alpha: number): void {
    const half = width / 2;
    const topY = y - height;
    g.fillStyle(shadeNumber(color, -0.28), alpha);
    this.fillPoly(g, [
      { x: x + half * 0.28, y: topY + 4 },
      { x: x + half, y: y - 2 },
      { x: x + half * 0.38, y },
      { x: x + half * 0.12, y: topY + 8 }
    ]);
    g.fillStyle(shadeNumber(color, -0.08), alpha);
    this.fillPoly(g, [
      { x: x - half * 0.28, y: topY + 4 },
      { x: x - half, y: y - 2 },
      { x: x - half * 0.38, y },
      { x: x - half * 0.12, y: topY + 8 }
    ]);
    g.fillStyle(shadeNumber(color, 0.18), alpha);
    g.fillEllipse(x, topY + 4, width * 0.62, 10);
  }

  private drawMotherTree(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 1.45) * 0.5 + 0.5;
    const sway = Math.sin(phase * 0.75) * 1.4;

    g.fillStyle(0x476e30, alpha * 0.22);
    this.fillPoly(g, [
      { x: x - 38, y: y + 13 },
      { x, y: y - 5 },
      { x: x + 38, y: y + 13 },
      { x, y: y + 28 }
    ]);
    g.lineStyle(2, 0xb9f3a5, alpha * (0.2 + pulse * 0.12));
    g.strokeEllipse(x, y + 10, 62 + pulse * 3, 16 + pulse);

    g.lineStyle(4, 0x694322, alpha);
    for (const root of [
      { x1: -7, y1: 4, x2: -33, y2: 19 },
      { x1: -2, y1: 8, x2: -17, y2: 27 },
      { x1: 7, y1: 4, x2: 32, y2: 18 },
      { x1: 2, y1: 9, x2: 15, y2: 27 },
      { x1: 0, y1: 9, x2: 0, y2: 30 }
    ]) g.lineBetween(x + root.x1, y + root.y1, x + root.x2, y + root.y2);

    g.fillStyle(0x72431f, alpha);
    this.fillPoly(g, [
      { x: x - 14, y: y + 11 },
      { x: x - 9 + sway * 0.08, y: y - 40 },
      { x: x - 2 + sway * 0.28, y: y - 64 },
      { x: x + 11 + sway * 0.12, y: y - 42 },
      { x: x + 14, y: y + 11 },
      { x, y: y + 20 }
    ]);
    g.fillStyle(0xc5873c, alpha * 0.76);
    this.fillPoly(g, [
      { x: x - 2, y: y - 42 },
      { x: x + 7, y: y - 38 },
      { x: x + 8, y: y + 3 },
      { x: x + 2, y: y + 15 }
    ]);
    g.lineStyle(3, 0x6b3f20, alpha * 0.88);
    g.lineBetween(x - 5 + sway * 0.2, y - 35, x - 24 + sway, y - 58);
    g.lineBetween(x + 6 + sway * 0.2, y - 36, x + 25 + sway, y - 59);
    g.lineBetween(x + sway * 0.25, y - 49, x + sway, y - 74);

    const leaves = [
      { dx: -25, dy: -72, w: 42, h: 24, c: 0x6bb33a, s: -8 },
      { dx: 24, dy: -72, w: 42, h: 24, c: 0x5fa734, s: 8 },
      { dx: 0, dy: -90, w: 52, h: 28, c: 0xabe047, s: 0 },
      { dx: -6, dy: -62, w: 54, h: 25, c: 0x82c83e, s: -2 },
      { dx: 12, dy: -82, w: 44, h: 23, c: 0x95d842, s: 4 }
    ];
    for (const leaf of leaves) {
      this.drawLeafShape(g, x + leaf.dx + sway, y + leaf.dy - pulse, leaf.w + pulse * 2, leaf.h + pulse, leaf.s, leaf.c, alpha);
    }
    g.lineStyle(1.1, 0xe6ff9c, alpha * 0.24);
    for (const vein of [-17, -6, 7, 18]) g.lineBetween(x + vein + sway, y - 82, x + vein * 0.55 + sway, y - 68);

    g.fillStyle(0x20d8de, alpha * (0.74 + pulse * 0.2));
    this.fillPoly(g, [
      { x, y: y - 43 },
      { x: x + 10, y: y - 25 },
      { x: x + 4, y: y - 7 },
      { x: x - 8, y: y - 9 },
      { x: x - 11, y: y - 27 }
    ]);
    g.fillStyle(0xeaffff, alpha * (0.52 + pulse * 0.28));
    this.fillPoly(g, [
      { x, y: y - 36 },
      { x: x + 4, y: y - 25 },
      { x, y: y - 14 },
      { x: x - 4, y: y - 25 }
    ]);
    g.lineStyle(1.8, 0x9fffff, alpha * (0.26 + pulse * 0.22));
    g.strokeEllipse(x, y - 25, 27 + pulse * 3, 10 + pulse);
  }

  private drawWorldTree(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number, stage: number): void {
    const pulse = Math.sin(phase * 1.05) * 0.5 + 0.5;
    const sway = Math.sin(phase * 0.55) * 1.8;
    const bloom = Math.max(0, stage - 1) / 2;
    const heightBoost = 8 + stage * 7;

    g.fillStyle(0xe9f3df, alpha * 0.28);
    this.fillPoly(g, [
      { x: x - 78, y: y + 23 },
      { x, y: y - 18 },
      { x: x + 78, y: y + 23 },
      { x, y: y + 54 }
    ]);
    g.lineStyle(3, 0xf7fff1, alpha * 0.5);
    g.strokeEllipse(x, y + 20, 136, 32);
    g.lineStyle(2, 0x8ff8e7, alpha * (0.2 + pulse * 0.18));
    g.strokeEllipse(x, y + 20, 96 + pulse * 7, 23 + pulse * 2);

    const trunks = [
      { base: -34, mid: -22, top: -9, h: 154, w: 13, c: 0xe7f1e8 },
      { base: 34, mid: 22, top: 10, h: 154, w: 13, c: 0xddebe4 },
      { base: -13, mid: -8, top: -18, h: 184, w: 15, c: 0xf7fbf2 },
      { base: 13, mid: 8, top: 18, h: 184, w: 15, c: 0xeef5ee },
      { base: 0, mid: 0, top: 0, h: 206, w: 18, c: 0xffffff }
    ];
    for (const trunk of trunks) {
      const topY = y - trunk.h - heightBoost;
      const midY = y - trunk.h * 0.54 - heightBoost * 0.35;
      g.fillStyle(trunk.c, alpha);
      this.fillPoly(g, [
        { x: x + trunk.base - trunk.w, y: y + 18 },
        { x: x + trunk.mid - trunk.w * 0.55 + sway * 0.25, y: midY },
        { x: x + trunk.top - trunk.w * 0.25 + sway, y: topY },
        { x: x + trunk.top + trunk.w * 0.45 + sway, y: topY - 7 },
        { x: x + trunk.mid + trunk.w * 0.55 + sway * 0.25, y: midY + 2 },
        { x: x + trunk.base + trunk.w, y: y + 17 },
        { x: x + trunk.base, y: y + 31 }
      ]);
      g.fillStyle(0xb7d8c8, alpha * 0.22);
      this.fillPoly(g, [
        { x: x + trunk.base + trunk.w * 0.15, y: y + 14 },
        { x: x + trunk.mid + trunk.w * 0.25 + sway * 0.25, y: midY },
        { x: x + trunk.top + trunk.w * 0.42 + sway, y: topY - 5 },
        { x: x + trunk.base + trunk.w, y: y + 17 },
        { x: x + trunk.base, y: y + 31 }
      ]);
    }

    g.lineStyle(4, 0xe9f1e8, alpha * 0.94);
    for (const rib of [
      { sx: -34, sy: -86, ex: -72, ey: -134 },
      { sx: 34, sy: -86, ex: 72, ey: -134 },
      { sx: -15, sy: -128, ex: -46, ey: -174 },
      { sx: 15, sy: -128, ex: 46, ey: -174 },
      { sx: 0, sy: -158, ex: 0, ey: -210 }
    ]) {
      g.lineBetween(x + rib.sx + sway * 0.12, y + rib.sy - heightBoost * 0.5, x + rib.ex + sway, y + rib.ey - heightBoost);
    }

    const petals = [
      { dx: 0, dy: -224, w: 70, h: 42, s: 0, c: 0xffffff },
      { dx: -43, dy: -206, w: 66, h: 36, s: -15, c: 0xf5f5ec },
      { dx: 43, dy: -206, w: 66, h: 36, s: 15, c: 0xf4f7ef },
      { dx: -20, dy: -246, w: 52, h: 36, s: -8, c: 0xffffff },
      { dx: 22, dy: -246, w: 52, h: 36, s: 8, c: 0xf9f7ef },
      { dx: 0, dy: -190, w: 82, h: 37, s: 0, c: 0xe8f2dc },
      { dx: -62, dy: -182, w: 48, h: 27, s: -12, c: 0xddeccf },
      { dx: 63, dy: -182, w: 48, h: 27, s: 12, c: 0xd8e9ce }
    ];
    for (const petal of petals) {
      this.drawLeafShape(g, x + petal.dx + sway, y + petal.dy - heightBoost - pulse * 1.5, petal.w + pulse * 2, petal.h + pulse, petal.s, petal.c, alpha * 0.96);
      this.drawLeafShape(g, x + petal.dx - petal.w * 0.1 + sway, y + petal.dy - heightBoost - petal.h * 0.08 - pulse, petal.w * 0.34, petal.h * 0.28, petal.s * 0.4, 0xcdeaa7, alpha * 0.16);
    }
    for (const leaf of [
      { dx: -66, dy: -162, w: 48, h: 20, s: -12 },
      { dx: 67, dy: -162, w: 48, h: 20, s: 12 },
      { dx: -32, dy: -178, w: 38, h: 18, s: -5 },
      { dx: 34, dy: -178, w: 38, h: 18, s: 5 }
    ]) this.drawLeafShape(g, x + leaf.dx + sway, y + leaf.dy - heightBoost, leaf.w, leaf.h, leaf.s, 0xaed865, alpha * 0.78);

    const coreY = y - 92 - heightBoost * 0.35;
    g.fillStyle(0x69f7e7, alpha * (0.5 + pulse * 0.24));
    g.fillEllipse(x, coreY, 28 + pulse * 5, 52 + pulse * 7);
    g.fillStyle(0xffffff, alpha * (0.45 + pulse * 0.3));
    g.fillEllipse(x - 3, coreY - 7, 10 + pulse, 30 + pulse * 2);
    g.lineStyle(2, 0xbffff6, alpha * (0.26 + pulse * 0.32));
    g.strokeEllipse(x, coreY, 48 + pulse * 8, 18 + pulse * 3);
    g.strokeEllipse(x, y - 25, 118 + pulse * 10, 26 + pulse * 3);

    if (bloom > 0) {
      g.fillStyle(0xfff6b1, alpha * (0.42 + pulse * 0.3));
      for (let i = 0; i < 10; i += 1) {
        const angle = phase * 0.35 + i * ((Math.PI * 2) / 10);
        g.fillEllipse(x + Math.cos(angle) * (58 + bloom * 12), y - 191 - heightBoost + Math.sin(angle) * (22 + bloom * 5), 8 + bloom * 4, 4 + bloom);
      }
    }
  }

  private drawSolarBloom(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 2.2) * 0.5 + 0.5;
    const bob = Math.sin(phase * 1.7) * 1.6;
    g.fillStyle(0x32562f, alpha * 0.86);
    this.fillPoly(g, [
      { x: x - 18, y: y - 2 },
      { x, y: y - 10 },
      { x: x + 18, y: y - 2 },
      { x, y: y + 7 }
    ]);
    g.fillStyle(0x5fa443, alpha);
    g.fillEllipse(x - 7, y - 6, 18, 9);
    g.fillEllipse(x + 7, y - 5, 18, 9);
    g.fillStyle(0xffd65a, alpha * (0.86 + pulse * 0.14));
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI * 2 * i) / 6;
      g.fillEllipse(x + Math.cos(angle) * (6 + pulse), y - 18 + bob + Math.sin(angle) * 4, 10 + pulse * 1.4, 5 + pulse * 0.6);
    }
    g.fillStyle(0xfff6b1, alpha);
    g.fillCircle(x, y - 18 + bob, 4 + pulse * 0.6);
  }

  private drawWaterRoot(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 2) * 0.5 + 0.5;
    const bob = Math.sin(phase * 1.35) * 1.5;
    g.lineStyle(3, 0x7c5f2d, alpha * 0.7);
    g.lineBetween(x, y - 6, x - 14, y + 5);
    g.lineBetween(x, y - 6, x + 14, y + 5);
    g.lineStyle(2, 0xcaa95c, alpha * 0.55);
    g.lineBetween(x - 4, y - 3, x - 20, y + 4);
    g.lineBetween(x + 4, y - 3, x + 20, y + 4);
    g.fillStyle(0x12808e, alpha);
    this.fillPoly(g, [
      { x, y: y - 34 + bob },
      { x: x + 12, y: y - 16 + bob },
      { x: x + 5, y: y - 5 },
      { x: x - 7, y: y - 8 },
      { x: x - 12, y: y - 18 + bob }
    ]);
    g.fillStyle(0x6ef4f6, alpha * (0.68 + pulse * 0.24));
    this.fillPoly(g, [
      { x: x - 2, y: y - 29 + bob },
      { x: x + 5, y: y - 16 + bob },
      { x: x + 1, y: y - 9 },
      { x: x - 6, y: y - 15 + bob }
    ]);
  }

  private drawNutrientPods(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    g.fillStyle(0x35562a, alpha);
    this.fillPoly(g, [
      { x: x - 17, y: y - 2 },
      { x, y: y - 10 },
      { x: x + 17, y: y - 2 },
      { x, y: y + 7 }
    ]);
    const pods = [
      { x: x - 9, y: y - 12, r: 7 },
      { x, y: y - 18, r: 8 },
      { x: x + 9, y: y - 12, r: 7 },
      { x: x - 2, y: y - 8, r: 6 }
    ];
    pods.forEach((pod, index) => {
      const pulse = Math.sin(phase * 1.9 + index * 0.8) * 0.5 + 0.5;
      g.fillStyle(0x70d943, alpha);
      g.fillEllipse(pod.x, pod.y - pulse * 0.8, pod.r * (1.62 + pulse * 0.1), pod.r * (1.08 + pulse * 0.08));
      g.fillStyle(0xd5ff7a, alpha * 0.58);
      g.fillEllipse(pod.x - 2, pod.y - 2 - pulse * 0.8, pod.r * 0.8, pod.r * 0.38);
    });
  }

  private drawMinerBloom(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const glint = Math.sin(phase * 2.6) * 0.5 + 0.5;
    g.fillStyle(0x52625d, alpha);
    this.fillPoly(g, [
      { x: x - 18, y: y - 2 },
      { x, y: y - 11 },
      { x: x + 18, y: y - 2 },
      { x, y: y + 8 }
    ]);
    for (const shard of [
      { dx: -9, h: 24, w: 8 },
      { dx: 1, h: 34, w: 10 },
      { dx: 11, h: 20, w: 7 }
    ]) {
      g.fillStyle(MINERAL_CRYSTAL_LIGHT, alpha);
      this.fillPoly(g, [
        { x: x + shard.dx, y: y - shard.h },
        { x: x + shard.dx + shard.w, y: y - 8 },
        { x: x + shard.dx, y: y - 3 },
        { x: x + shard.dx - shard.w, y: y - 9 }
      ]);
      g.fillStyle(MINERAL_CRYSTAL_SIDE, alpha);
      this.fillPoly(g, [
        { x: x + shard.dx, y: y - shard.h },
        { x: x + shard.dx + shard.w, y: y - 8 },
        { x: x + shard.dx + 1, y: y - 4 }
      ]);
    }
    g.lineStyle(1.6, 0xffffff, alpha * glint * 0.7);
    g.lineBetween(x - 6, y - 30 + glint * 5, x + 7, y - 18 + glint * 4);
  }

  private drawBankPlatform(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 1.8) * 0.5 + 0.5;
    this.drawIsoColumn(g, x, y, 42, 18 + pulse, shadeNumber(color, -0.24), alpha);
    g.fillStyle(color, alpha * (0.84 + pulse * 0.12));
    g.fillEllipse(x, y - 26 - pulse * 1.2, 30 + pulse * 2, 10 + pulse);
    g.lineStyle(2, shadeNumber(color, 0.3), alpha * (0.66 + pulse * 0.26));
    g.strokeEllipse(x, y - 36 - pulse * 1.8, 34 + pulse * 4, 10 + pulse);
    g.lineBetween(x - 10, y - 28, x - 16, y - 18);
    g.lineBetween(x + 10, y - 28, x + 16, y - 18);
  }

  private drawStorageCluster(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    this.drawIsoColumn(g, x - 10, y + 1, 24, 20 + Math.sin(phase * 1.2) * 0.8, 0x9ad982, alpha);
    this.drawIsoColumn(g, x + 10, y + 1, 24, 18 + Math.sin(phase * 1.1 + 1) * 0.8, 0x72a86b, alpha);
    this.drawIsoColumn(g, x, y - 5, 28, 26 + Math.sin(phase * 1.3 + 2) * 0.9, 0xc7dfa5, alpha);
  }

  private drawLensArtifact(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 1.7) * 0.5 + 0.5;
    this.drawIsoColumn(g, x, y, 42, 24 + pulse * 1.4, shadeNumber(color, -0.35), alpha);
    g.fillStyle(color, alpha * (0.44 + pulse * 0.18));
    g.fillTriangle(x, y - 56 - pulse * 2, x - 13, y - 22, x + 13, y - 22);
    g.lineStyle(3, color, alpha * (0.68 + pulse * 0.26));
    g.strokeEllipse(x, y - 58 - pulse * 2, 34 + pulse * 5, 11 + pulse);
  }

  private drawLoomArtifact(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 1.9) * 0.5 + 0.5;
    this.drawIsoColumn(g, x, y, 42, 18, 0x438d48, alpha);
    g.lineStyle(2, 0xcaffc4, alpha * (0.52 + pulse * 0.26));
    for (let i = -2; i <= 2; i += 1) {
      g.lineBetween(x - 18, y - 18 + i * 4 + pulse, x + 18, y - 12 - i * 4 - pulse);
    }
    g.fillStyle(0x78d970, alpha);
    g.fillEllipse(x, y - 24 - pulse, 34 + pulse * 2, 10 + pulse);
  }

  private drawChronoThorn(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, phase: number): void {
    const pulse = Math.sin(phase * 2.1) * 0.5 + 0.5;
    this.drawIsoColumn(g, x, y, 50, 22, 0x9b9f78, alpha);
    g.lineStyle(4, 0xfff6b1, alpha * (0.52 + pulse * 0.32));
    g.lineBetween(x, y - 8, x + Math.sin(phase * 1.1) * 1.8, y - 58);
    g.lineStyle(3, 0x6f8f62, alpha);
    g.lineBetween(x, y - 28, x - 16, y - 42);
    g.lineBetween(x, y - 24, x + 17, y - 38);
    g.fillStyle(0xfff6b1, alpha * (0.32 + pulse * 0.32));
    g.fillEllipse(x, y - 62, 24 + pulse * 5, 9 + pulse);
  }

  private drawIsoSpire(g: Phaser.GameObjects.Graphics, building: BuildingState, x: number, y: number, alpha: number): void {
    const stage = building.stage ?? 0;
    const affinity = this.core.getSpireAffinity(building);
    const glow = affinity ? hexToNumber(affinity.color) : 0xedfff5;
    const phase = this.getTick() + building.phase;
    const pulse = Math.sin(phase * 1.7) * 0.5 + 0.5;
    const shimmer = Math.sin(phase * 2.8) * 0.5 + 0.5;
    const height = 42 + stage * 23 + pulse * 2;
    const baseHalf = 24 + stage * 3 + pulse * 0.8;
    const topHalf = 5 + stage * 1.2;
    g.fillStyle(0xe9f0ee, alpha);
    this.fillPoly(g, [
      { x: x - baseHalf, y: y - 6 },
      { x, y: y - 16 },
      { x: x + baseHalf, y: y - 6 },
      { x, y: y + 6 }
    ]);
    g.fillStyle(0xbec7c3, alpha);
    this.fillPoly(g, [
      { x: x + baseHalf, y: y - 6 },
      { x, y: y + 6 },
      { x, y: y + 14 },
      { x: x + baseHalf, y }
    ]);
    g.fillStyle(0xf7fbfb, alpha);
    this.fillPoly(g, [
      { x: x - topHalf, y: y - height },
      { x: x + topHalf, y: y - height - 2 },
      { x: x + baseHalf * 0.34, y: y - 11 },
      { x: x - baseHalf * 0.18, y: y - 7 }
    ]);
    g.fillStyle(0xcfd9d8, alpha);
    this.fillPoly(g, [
      { x: x + topHalf, y: y - height - 2 },
      { x: x + baseHalf * 0.46, y: y - 10 },
      { x: x + baseHalf * 0.34, y: y - 11 },
      { x: x + topHalf * 0.45, y: y - height }
    ]);
    g.lineStyle(2, glow, alpha * (0.48 + shimmer * 0.3));
    g.lineBetween(x, y - height + 4, x, y - 12);
    g.lineStyle(1, 0xffffff, alpha * shimmer * 0.54);
    g.lineBetween(x - 4, y - height + 12, x + 2, y - 22);
    g.lineStyle(1, 0x6f7873, alpha * 0.42);
    g.strokeTriangle(x, y - height - 13, x - 10, y - height + 6, x + 10, y - height + 6);
    g.fillStyle(glow, 0.22 + stage * 0.06 + pulse * 0.14);
    g.fillEllipse(x, y - height - 12, 28 + stage * 4 + pulse * 6, 10 + stage + pulse * 2);
    g.fillStyle(0xffffff, 0.56 + shimmer * 0.24);
    g.fillCircle(x, y - height - 12, 4 + stage + pulse * 0.8);
  }

  private drawLeafShape(g: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number, slant: number, color: number, alpha: number): void {
    const tip = { x: x + slant, y: y - height / 2 };
    const left = { x: x - width / 2, y: y };
    const base = { x: x - slant * 0.2, y: y + height / 2 };
    const right = { x: x + width / 2, y: y + height * 0.04 };
    g.fillStyle(color, alpha);
    this.fillPoly(g, [tip, right, base, left]);
    g.fillStyle(0xf1ffb5, alpha * 0.18);
    g.fillEllipse(x - width * 0.12 + slant * 0.2, y - height * 0.12, width * 0.42, height * 0.22);
    g.lineStyle(1.2, 0xe7ff9a, alpha * 0.22);
    g.lineBetween(base.x, base.y, tip.x, tip.y);
  }

  private fillPoly(g: Phaser.GameObjects.Graphics, points: IsoPoint[]): void {
    g.fillPoints(points, true);
  }
}
