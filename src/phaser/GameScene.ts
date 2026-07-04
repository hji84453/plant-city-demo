import Phaser from "phaser";
import { COLS, ROWS, defs, spireStages, terrainElevationStep } from "../core/content";
import { GameCore } from "../core/GameCore";
import type { BuildingState, BuildingType, DirtyFlags, Point, TileState } from "../core/types";
import { shortcutTools } from "../ui/toolConfig";
import { BuildingBodyRenderer } from "./buildingBodyRenderer";
import { BuildingStatusRenderer } from "./buildingStatusRenderer";
import { spireSpriteAssets, spireSpriteKeys, worldTreeSpriteKeyForStage, worldTreeStageSpriteAssets } from "./assets";
import { ISO_H, ISO_W, TILE_THICKNESS, depthFor, footprintPoints, fromIso, lerpPoint, originX, originY, tilePoints, toIso, worldHeight, worldWidth, type IsoPoint } from "./isoMath";
import { ritualGround, ritualMetric2d } from "./ritualGrounds";
import {
  MINERAL_CRYSTAL,
  footprintColor,
  hexToNumber,
  placeholderColor,
  samePoint,
  shadeNumber,
  terrainBaseColor,
  tileNoise
} from "./visualTheme";

const WATER_FX_INTERVAL_MS = 1000 / 6;
const BUILDING_STATUS_INTERVAL_MS = 1000 / 6;
const TERRAIN_LAYER_Z = 16;
const TERRAIN_TEXTURE_KEY = "plant-city:terrain-layer";
const SPIRE_SPRITE_METRICS: VectorTextureMetrics = { width: 180, height: 260, centerX: 90, baseY: 220 };
const WORLD_TREE_SPRITE_WIDTH = 463;
const WORLD_TREE_SPRITE_HEIGHT = 874;
const WORLD_TREE_SPRITE_CENTER_X = 231;
const WORLD_TREE_FRONT_BASE_Y = 873;
const WORLD_TREE_FINAL_BASE_WIDTH = 463;
const WORLD_TREE_FINAL_BASE_CENTER_OFFSET_Y = 146;
const WORLD_TREE_STAGE_BASE_WIDTHS = [308, 312, 354, 463] as const;
const STATIC_SPRITE_BUILDING_TYPES = new Set<BuildingType>(["mother", "spire"]);

type VectorTextureMetrics = { width: number; height: number; centerX: number; baseY: number; scale?: number };
type VineAnchor = { x: number; y: number; level: number; iso: IsoPoint };

export class GameScene extends Phaser.Scene {
  private readonly buildingBodyRenderer: BuildingBodyRenderer;
  private readonly buildingStatusRenderer: BuildingStatusRenderer;
  private terrainLayer!: Phaser.GameObjects.Graphics;
  private waterFxLayer!: Phaser.GameObjects.Graphics;
  private controlLayer!: Phaser.GameObjects.Graphics;
  private vineLayer!: Phaser.GameObjects.Graphics;
  private buildingGraphics!: Phaser.GameObjects.Graphics;
  private buildingStatusLayer!: Phaser.GameObjects.Graphics;
  private overlayLayer!: Phaser.GameObjects.Graphics;
  private terrainImage: Phaser.GameObjects.Image | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private spriteObjects = new Map<number, Phaser.GameObjects.Image>();
  private hover: Point | null = null;
  private isPointerDown = false;
  private didDragPlace = false;
  private suppressNextClick = false;
  private lastDragTile = "";
  private buildingTick = 0;
  private isoTilesCache: TileState[] = [];
  private waterTilesCache: TileState[] = [];
  private nextWaterFxAt = 0;
  private nextBuildingStatusAt = 0;
  private overlayDirty = true;
  private lastRenderedSelectedId: number | null = null;

  constructor(private readonly core: GameCore) {
    super("GameScene");
    this.buildingBodyRenderer = new BuildingBodyRenderer(core, () => this.buildingTick);
    this.buildingStatusRenderer = new BuildingStatusRenderer(core);
  }

  preload(): void {
    for (const asset of spireSpriteAssets) this.load.image(asset.key, asset.path);
    for (const asset of worldTreeStageSpriteAssets) this.load.image(asset.key, asset.path);
  }

  create(): void {
    this.cameras.main.setBounds(0, 0, worldWidth, worldHeight);
    this.cameras.main.setRoundPixels(false);
    const cityCenter = toIso(47.5, 32.5);
    this.cameras.main.centerOn(cityCenter.x, cityCenter.y - 40);

    this.terrainLayer = this.add.graphics();
    this.waterFxLayer = this.add.graphics();
    this.controlLayer = this.add.graphics();
    this.vineLayer = this.add.graphics();
    this.buildingGraphics = this.add.graphics();
    this.buildingStatusLayer = this.add.graphics();
    this.overlayLayer = this.add.graphics();
    this.terrainLayer.setDepth(0);
    this.waterFxLayer.setDepth(8);
    this.controlLayer.setDepth(20);
    this.vineLayer.setDepth(30);
    this.buildingGraphics.setDepth(40);
    this.buildingStatusLayer.setDepth(4800);
    this.overlayLayer.setDepth(5000);
    this.add.text(14, 725, "WASD 移动视角 · F 查看倍率/状态 · X 移除 · E 维管束", {
      fontFamily: "sans-serif",
      fontSize: "12px",
      color: "#263421",
      backgroundColor: "rgba(250,253,240,0.78)",
      padding: { x: 14, y: 8 }
    }).setScrollFactor(0).setDepth(6000);

    this.keys = this.input.keyboard?.addKeys("W,A,S,D,UP,LEFT,DOWN,RIGHT,E,F,X") as Record<string, Phaser.Input.Keyboard.Key>;
    this.bindInput();
    this.core.on((event) => {
      if (event.type === "stateChanged") this.redraw(event.dirty);
      if (event.type === "selectionChanged") {
        this.overlayDirty = true;
        if (event.selectedId !== this.lastRenderedSelectedId) this.drawBuildings();
      }
    });
    this.redraw({ terrain: true, control: true, buildings: true, vines: true, ui: true });
  }

  update(time: number, delta: number): void {
    this.updateCamera(delta / 1000);
    this.core.simulate(delta / 1000);
    this.buildingTick = time / 1000;
    if (time >= this.nextWaterFxAt) this.drawWaterFx(time / 1000);
    if (time >= this.nextBuildingStatusAt) this.drawBuildingStatusLayer(time / 1000);
    this.pulseSprites(time / 1000);
    if (this.overlayDirty) {
      this.drawOverlay();
      this.overlayDirty = false;
    }
  }

  private bindInput(): void {
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      const nextHover = this.pointerToTile(pointer);
      if (!samePoint(this.hover, nextHover)) {
        this.hover = nextHover;
        this.core.setHover(this.hover);
      }
      if (this.isPointerDown && this.hover) {
        const before = this.core.getBuildings().length;
        this.applyToolAt(this.hover.x, this.hover.y, { batch: true, quiet: true });
        this.didDragPlace = this.didDragPlace || this.core.getBuildings().length !== before;
      }
    });

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0) return;
      this.isPointerDown = true;
      this.didDragPlace = false;
      this.lastDragTile = "";
      this.suppressNextClick = true;
      const pos = this.pointerToTile(pointer);
      if (pos) this.applyToolAt(pos.x, pos.y, { batch: false });
    });

    this.input.on("pointerup", () => this.endBatchPlacement());
    this.input.on("pointerout", () => {
      if (this.hover) {
        this.hover = null;
        this.core.setHover(null);
      }
      this.endBatchPlacement();
    });

    this.input.on("pointerupoutside", () => this.endBatchPlacement());

    this.input.on("gameobjectup", () => {
      this.endBatchPlacement();
    });

    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      if (this.suppressNextClick || this.didDragPlace) {
        this.suppressNextClick = false;
        this.didDragPlace = false;
        return;
      }
      const pos = this.pointerToTile(pointer);
      if (pos) this.applyToolAt(pos.x, pos.y, { batch: false });
    });
  }

  private applyToolAt(x: number, y: number, options: { batch: boolean; quiet?: boolean }): void {
    const tool = this.core.getSelectedTool();
    const dragKey = `${tool}:${x},${y}`;
    if (options.batch && dragKey === this.lastDragTile) return;
    if (options.batch) this.lastDragTile = dragKey;
    this.core.applyToolAt(x, y, options);
  }

  private endBatchPlacement(): void {
    this.isPointerDown = false;
    this.lastDragTile = "";
  }

  private pointerToTile(pointer: Phaser.Input.Pointer): Point | null {
    const world = pointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    const grid = fromIso(world.x, world.y);
    const baseX = Math.floor(grid.x);
    const baseY = Math.floor(grid.y);
    for (let y = baseY - 2; y <= baseY + 2; y += 1) {
      for (let x = baseX - 2; x <= baseX + 2; x += 1) {
        const tile = this.core.getTile(x, y);
        if (tile && this.pointInPolygon(world, this.tileSurfacePoints(tile))) return { x, y };
      }
    }
    return null;
  }

  private updateCamera(dt: number): void {
    const camera = this.cameras.main;
    let dx = 0;
    let dy = 0;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) dx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) dx += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) dy -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) dy += 1;
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.core.selectTool("vine", true);
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.core.selectTool(shortcutTools.F, true);
    if (Phaser.Input.Keyboard.JustDown(this.keys.X)) this.core.selectTool(shortcutTools.X, true);
    if (!dx && !dy) return;
    const length = Math.hypot(dx, dy);
    camera.scrollX = Phaser.Math.Clamp(camera.scrollX + (dx / length) * 720 * dt, 0, worldWidth - camera.width);
    camera.scrollY = Phaser.Math.Clamp(camera.scrollY + (dy / length) * 720 * dt, 0, worldHeight - camera.height);
  }

  private redraw(dirty: DirtyFlags): void {
    if (dirty.terrain) this.drawTerrain();
    if (dirty.control) this.drawControl();
    if (dirty.vines || dirty.buildings) this.drawVines();
    if (dirty.buildings) this.drawBuildings();
    if (dirty.terrain || dirty.control || dirty.buildings || dirty.vines) this.overlayDirty = true;
  }

  private drawTerrain(): void {
    const g = this.terrainLayer.clear();
    this.drawMapBackdrop(g);
    const tiles = this.refreshTileCaches();
    this.drawIslandDropShadow(g, tiles);
    for (const tile of tiles) {
      const shade = tile.shade + (tile.y - tile.x) * 0.0018;
      const color = shadeNumber(terrainBaseColor(tile.terrain), shade);
      this.drawTileSlab(g, tile, color, 1);
      this.drawTerrainDetail(g, tile);
      this.drawRitualGroundDetail(g, tile);
      this.drawShoreDetail(g, tile);
      g.lineStyle(1, 0x1f271c, tile.terrain === "water" ? 0.06 : 0.075);
      this.strokePoly(g, this.tileSurfacePoints(tile));
    }
    this.bakeTerrainLayer();
  }

  private bakeTerrainLayer(): void {
    this.terrainLayer.generateTexture(TERRAIN_TEXTURE_KEY, Math.ceil(worldWidth), Math.ceil(worldHeight));
    if (!this.terrainImage) {
      this.terrainImage = this.add.image(0, 0, TERRAIN_TEXTURE_KEY).setOrigin(0, 0).setDepth(0);
    } else {
      this.terrainImage.setTexture(TERRAIN_TEXTURE_KEY);
    }
    this.terrainLayer.clear();
    this.terrainLayer.setVisible(false);
    this.terrainImage.setVisible(true);
  }

  private drawMapBackdrop(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0x8fcdf0, 1);
    g.fillRect(0, 0, worldWidth, worldHeight);
    g.fillStyle(0xbde6fb, 0.72);
    g.fillRect(0, 0, worldWidth, originY + 260);
    g.fillStyle(0x67acd7, 0.32);
    g.fillEllipse(originX + 640, originY + 710, worldWidth * 0.46, 260);
    g.fillStyle(0xd9f3ff, 0.18);
    g.fillEllipse(originX + 90, originY + 90, worldWidth * 0.5, 150);
    this.drawSkyCloud(g, originX - 520, originY + 170, 1.2);
    this.drawSkyCloud(g, originX + 180, originY + 105, 0.9);
    this.drawSkyCloud(g, originX + 760, originY + 245, 1.05);
    g.lineStyle(1, 0xe9fbff, 0.11);
    for (let i = 0; i < 22; i += 1) {
      const y = originY + 80 + i * 44;
      g.lineBetween(originX - 900, y, originX + 1050, y + Math.sin(i * 0.8) * 28);
    }
  }

  private drawSkyCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    g.fillStyle(0xffffff, 0.42);
    g.fillEllipse(x, y, 150 * scale, 42 * scale);
    g.fillEllipse(x - 56 * scale, y + 8 * scale, 94 * scale, 34 * scale);
    g.fillEllipse(x + 62 * scale, y + 10 * scale, 104 * scale, 32 * scale);
    g.fillStyle(0xdff5ff, 0.2);
    g.fillEllipse(x + 24 * scale, y + 18 * scale, 162 * scale, 24 * scale);
  }

  private drawIslandDropShadow(g: Phaser.GameObjects.Graphics, tiles: TileState[]): void {
    g.fillStyle(0x030603, 0.28);
    for (const tile of tiles) {
      if (!this.isMapEdge(tile)) continue;
      const points = this.tileSurfacePoints(tile).map((point) => ({ x: point.x + 18, y: point.y + 26 }));
      this.fillPoly(g, points);
    }
  }

  private drawTerrainDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    if (tile.terrain === "water") {
      this.drawWaterDetail(g, tile);
      return;
    }
    if (tile.terrain === "fertile") {
      this.drawFertileDetail(g, tile);
      return;
    }
    if (tile.terrain === "highland") {
      this.drawHighlandDetail(g, tile);
      return;
    }
    if (tile.terrain === "mineral") {
      this.drawMineralDetail(g, tile);
      return;
    }
    if (tile.terrain === "ruins") {
      this.drawRuinsDetail(g, tile);
      return;
    }
    this.drawWastelandDetail(g, tile);
  }

  private drawWaterDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    const n = tileNoise(tile.x, tile.y, 2);
    const a = this.toTileIso(tile, 0.22, 0.42);
    const b = this.toTileIso(tile, 0.72, 0.52);
    g.fillStyle(n > 0.5 ? 0x54d6d0 : 0x073f44, n > 0.5 ? 0.14 : 0.1);
    this.fillPoly(g, [this.toTileIso(tile, 0.08, 0.34), this.toTileIso(tile, 0.42, 0.18), this.toTileIso(tile, 0.82, 0.52), this.toTileIso(tile, 0.5, 0.72)]);
    if (tileNoise(tile.x, tile.y, 9) > 0.54) {
      g.lineStyle(1.2, 0xa6ffef, 0.32);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  private drawFertileDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    if (tileNoise(tile.x, tile.y, 1) < 0.35) return;
    const center = this.toTileIso(tile, 0.5, 0.5);
    g.fillStyle(0xe2f3b9, 0.16);
    g.fillEllipse(center.x - 4, center.y - 2, 14, 5);
    g.fillStyle(0x7aa469, 0.24);
    g.fillEllipse(center.x + 3, center.y - 3, 9, 4);
  }

  private drawHighlandDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    g.lineStyle(1, 0xfff2a5, 0.22);
    const a = this.toTileIso(tile, 0.2, 0.68);
    const b = this.toTileIso(tile, 0.78, 0.32);
    g.lineBetween(a.x, a.y, b.x, b.y);
    if (tileNoise(tile.x, tile.y, 4) > 0.62) {
      const chip = this.toTileIso(tile, 0.55, 0.54);
      g.fillStyle(0xe9e1a2, 0.24);
      g.fillTriangle(chip.x, chip.y - 4, chip.x - 5, chip.y + 3, chip.x + 6, chip.y + 2);
    }
  }

  private drawMineralDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    g.lineStyle(1, 0xf7fff5, 0.16);
    const a = this.toTileIso(tile, 0.16, 0.55);
    const b = this.toTileIso(tile, 0.84, 0.45);
    g.lineBetween(a.x, a.y, b.x, b.y);
    if (tileNoise(tile.x, tile.y, 8) > 0.42) {
      g.fillStyle(0xf3fff8, 0.34);
      const c = this.toTileIso(tile, 0.48, 0.5);
      this.crystalChip(g, c.x, c.y, 4);
    }
  }

  private drawRuinsDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    const p = this.tileSurfacePoints(tile);
    g.lineStyle(1, 0xf0e6d2, 0.2);
    if (tileNoise(tile.x, tile.y, 6) > 0.42) {
      g.lineBetween((p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2 + 1, (p[2].x + p[3].x) / 2, (p[2].y + p[3].y) / 2 - 1);
    } else {
      g.lineBetween((p[0].x + p[3].x) / 2, (p[0].y + p[3].y) / 2, (p[1].x + p[2].x) / 2, (p[1].y + p[2].y) / 2);
    }
    if (tileNoise(tile.x, tile.y, 14) > 0.72) {
      const c = this.toTileIso(tile, 0.5, 0.52);
      g.fillStyle(0x2f322f, 0.18);
      g.fillEllipse(c.x, c.y, 10, 3);
    }
  }

  private drawWastelandDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    if (tileNoise(tile.x, tile.y, 3) > 0.56) {
      const a = this.toTileIso(tile, 0.34, 0.46);
      const b = this.toTileIso(tile, 0.67, 0.58);
      g.fillStyle(0x5d4024, 0.2);
      g.fillEllipse(a.x, a.y, 4, 1.8);
      g.fillStyle(0xc89b52, 0.16);
      g.fillEllipse(b.x, b.y, 3, 1.4);
    }
    if (tileNoise(tile.x, tile.y, 10) > 0.78) {
      const a = this.toTileIso(tile, 0.25, 0.34);
      const b = this.toTileIso(tile, 0.62, 0.62);
      g.lineStyle(1, 0x6c4726, 0.18);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  private drawRitualGroundDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    const ritual = ritualGround(tile.x, tile.y);
    if (!ritual) return;
    const metric = ritualMetric2d(tile.x, tile.y, ritual);
    const center = this.toTileIso(tile, 0.5, 0.5);
    const points = this.tileSurfacePoints(tile);
    const ring = Math.abs(metric - ritual.ring) < 0.42;
    const inner = metric < ritual.inner;
    const spoke = Math.abs(tile.x - ritual.cx) < 0.65 || Math.abs(tile.y - ritual.cy) < 0.65;

    if (inner) {
      g.fillStyle(ritual.fill, 0.12);
      this.fillPoly(g, [this.toTileIso(tile, 0.12, 0.5), this.toTileIso(tile, 0.5, 0.12), this.toTileIso(tile, 0.88, 0.5), this.toTileIso(tile, 0.5, 0.88)]);
    }

    if (ring || spoke) {
      g.lineStyle(ring ? 2 : 1.4, ritual.line, ring ? 0.42 : 0.26);
      if (ring) {
        g.lineBetween((points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2, (points[2].x + points[3].x) / 2, (points[2].y + points[3].y) / 2);
        g.lineBetween((points[0].x + points[3].x) / 2, (points[0].y + points[3].y) / 2, (points[1].x + points[2].x) / 2, (points[1].y + points[2].y) / 2);
      } else {
        g.lineBetween(points[0].x, points[0].y, points[2].x, points[2].y);
      }
    }

    if (tileNoise(tile.x, tile.y, ritual.salt) > 0.62 && metric < ritual.ring + 1.2) {
      g.fillStyle(ritual.line, 0.22);
      if (ritual.kind === "spring") {
        g.fillEllipse(center.x, center.y - 1, 11, 4);
      } else if (ritual.kind === "chrono") {
        this.crystalChip(g, center.x, center.y - 1, 4);
      } else if (ritual.kind === "seed" || ritual.kind === "mycelium") {
        g.fillCircle(center.x, center.y - 1, 2.4);
      } else {
        g.fillTriangle(center.x, center.y - 5, center.x - 4, center.y + 3, center.x + 4, center.y + 3);
      }
    }
  }

  private drawShoreDetail(g: Phaser.GameObjects.Graphics, tile: TileState): void {
    if (tile.terrain !== "water") return;
    const edges = [
      { dx: 0, dy: -1, ax: tile.x, ay: tile.y, bx: tile.x + 1, by: tile.y },
      { dx: 1, dy: 0, ax: tile.x + 1, ay: tile.y, bx: tile.x + 1, by: tile.y + 1 },
      { dx: 0, dy: 1, ax: tile.x + 1, ay: tile.y + 1, bx: tile.x, by: tile.y + 1 },
      { dx: -1, dy: 0, ax: tile.x, ay: tile.y + 1, bx: tile.x, by: tile.y }
    ];
    for (const edge of edges) {
      const neighbor = this.core.getTile(tile.x + edge.dx, tile.y + edge.dy);
      if (!neighbor || neighbor.terrain === "water") continue;
      const waterFrom = toIso(edge.ax, edge.ay, this.tileTopZ(tile));
      const waterTo = toIso(edge.bx, edge.by, this.tileTopZ(tile));
      const bankFrom = toIso(edge.ax, edge.ay, this.tileTopZ(neighbor));
      const bankTo = toIso(edge.bx, edge.by, this.tileTopZ(neighbor));
      g.fillStyle(0x173f35, 0.76);
      this.fillPoly(g, [bankFrom, bankTo, waterTo, waterFrom]);
      g.lineStyle(2, 0xb8fff0, 0.34);
      g.lineBetween(bankFrom.x, bankFrom.y - 0.5, bankTo.x, bankTo.y - 0.5);
      g.lineStyle(2, 0xb8fff0, 0.3);
      g.lineBetween(waterFrom.x, waterFrom.y - 0.5, waterTo.x, waterTo.y - 0.5);
      g.lineStyle(4, 0x0d5f61, 0.2);
      g.lineBetween(waterFrom.x, waterFrom.y + 1.5, waterTo.x, waterTo.y + 1.5);
    }
  }

  private isMapEdge(tile: TileState): boolean {
    return !this.core.getTile(tile.x + 1, tile.y) || !this.core.getTile(tile.x - 1, tile.y) || !this.core.getTile(tile.x, tile.y + 1) || !this.core.getTile(tile.x, tile.y - 1);
  }

  private drawWaterFx(tick: number): void {
    const g = this.waterFxLayer.clear();
    const view = this.cameras.main.worldView;
    for (const tile of this.waterTilesCache) {
      if (!this.isTileNearView(tile, view, ISO_W * 2)) continue;
      const phase = tick * 1.6 + tile.x * 0.37 + tile.y * 0.23;
      const pulse = (Math.sin(phase) + 1) / 2;
      const drift = (tick * 0.18 + tileNoise(tile.x, tile.y, 21)) % 1;

      if ((tile.x + tile.y + Math.floor(tick * 2)) % 3 === 0) {
        const a = this.toTileIso(tile, 0.14 + drift * 0.18, 0.36);
        const b = this.toTileIso(tile, 0.58 + drift * 0.2, 0.54);
        g.lineStyle(1.2, 0xc8fff4, 0.12 + pulse * 0.18);
        g.lineBetween(a.x, a.y - 1, b.x, b.y - 1);
      }

      if (tileNoise(tile.x, tile.y, 31) > 0.76) {
        const center = this.toTileIso(tile, 0.5, 0.5);
        g.fillStyle(0x8ff7eb, 0.035 + pulse * 0.045);
        g.fillEllipse(center.x, center.y, 16 + pulse * 7, 5 + pulse * 2);
      }
    }
    this.nextWaterFxAt = this.time.now + WATER_FX_INTERVAL_MS;
  }

  private drawControl(): void {
    const g = this.controlLayer.clear();
    g.fillStyle(0xaee8a0, 0.095);
    for (const tile of this.getIsoTiles()) {
      if (tile.controlled) this.fillPoly(g, this.tileSurfacePoints(tile));
    }
    for (const building of this.core.getBuildings()) {
      const radius = building.type === "mother" ? defs.mother.radius ?? 0 : building.type === "spire" ? spireStages[building.stage ?? 0].radius : 0;
      if (!radius) continue;
      const affinity = building.type === "spire" ? this.core.getSpireAffinity(building) : null;
      const color = affinity ? hexToNumber(affinity.color) : building.type === "spire" ? 0xedfff5 : 0x67f476;
      const alpha = affinity ? 0.58 : building.type === "spire" ? 0.48 : 0.35;
      this.drawInfluenceOutline(g, building, radius, color, alpha);
    }
    for (const building of this.core.getBuildings()) {
      const aura = defs[building.type].aura;
      if (!aura?.radius || (!aura.terrain && !aura.speed) || !this.core.isConnected(building)) continue;
      if (building.type === "springBulb" && !building.active) continue;
      const center = this.core.buildingCenter(building);
      const iso = toIso(center.x, center.y, this.buildingTopZ(building));
      const color = aura.speed ? 0xfff6b1 : aura.terrain === "water" ? 0x45d9ca : 0xffd65a;
      g.fillStyle(color, 0.06);
      g.lineStyle(2, color, 0.32);
      if (building.type === "springBulb") {
        const z = this.buildingTopZ(building);
        const points = [
          toIso(center.x - aura.radius, center.y - aura.radius, z),
          toIso(center.x + aura.radius, center.y - aura.radius, z),
          toIso(center.x + aura.radius, center.y + aura.radius, z),
          toIso(center.x - aura.radius, center.y + aura.radius, z)
        ];
        this.fillPoly(g, points);
        g.strokePoints(points, true);
      } else {
        g.fillEllipse(iso.x, iso.y + 2, aura.radius * ISO_W, aura.radius * ISO_H);
        g.strokeEllipse(iso.x, iso.y + 2, aura.radius * ISO_W, aura.radius * ISO_H);
      }
    }
  }

  private drawVines(): void {
    const g = this.vineLayer.clear();
    g.lineStyle(1, 0xffffff, 1);
    for (const building of this.core.getBuildings()) {
      if (!defs[building.type].conduit) continue;
      const from = this.networkAnchor(building, building.x, building.y);
      for (const point of this.core.neighbors(building.x, building.y)) {
        const next = this.core.state.buildings.get(this.core.getTile(point.x, point.y)?.building ?? -1);
        if (!next || !this.core.isNetworkNode(next.type)) continue;
        if (defs[next.type].conduit && next.id < building.id) continue;
        const live = this.core.isConnected(building) && this.core.isConnected(next);
        const to = this.networkAnchor(next, point.x, point.y);
        this.drawVineConnection(g, from, to, live, false);
      }
      this.drawVineNode(g, from.iso.x, from.iso.y, this.core.isConnected(building), false);
    }
  }

  private drawBuildings(): void {
    this.buildingGraphics.clear();
    this.buildingStatusLayer.clear();
    const activeSpriteIds = new Set<number>();
    const buildings = this.core.getBuildings().sort((a, b) => a.x + a.y + this.core.buildingSize(a.type) - (b.x + b.y + this.core.buildingSize(b.type)) || a.x - b.x);
    for (const building of buildings) {
      if (defs[building.type].conduit) continue;
      this.drawFootprintBase(this.buildingGraphics, building);
      if (this.trySpriteBuilding(building)) {
        activeSpriteIds.add(building.id);
        continue;
      }
      this.drawPlaceholderBuilding(this.buildingGraphics, building);
    }
    for (const [id, image] of this.spriteObjects.entries()) {
      if (activeSpriteIds.has(id)) continue;
      image.destroy();
      this.spriteObjects.delete(id);
    }
    this.lastRenderedSelectedId = this.core.getSelectedId();
    this.drawBuildingStatusLayer(this.buildingTick);
  }

  private trySpriteBuilding(building: BuildingState): boolean {
    const { key, metrics } = this.getBuildingTexture(building);

    const center = this.core.buildingCenter(building);
    const iso = toIso(center.x, center.y, this.buildingTopZ(building));
    let image = this.spriteObjects.get(building.id);
    if (!image) {
      image = this.add.image(iso.x, iso.y, key);
      image.setName(`building-${building.id}`);
      image.setData("buildingId", building.id);
      this.spriteObjects.set(building.id, image);
    } else if (image.texture.key !== key) {
      image.setTexture(key);
    }

    image.setPosition(iso.x, iso.y);
    image.setOrigin(metrics.centerX / metrics.width, metrics.baseY / metrics.height);
    image.setData("baseScale", metrics.scale ?? 1);
    image.setData("baseSpriteX", iso.x);
    image.setData("baseSpriteY", iso.y);
    image.setScale(metrics.scale ?? 1);
    image.setDepth(depthFor(building.x, building.y) + this.core.buildingSize(building.type));
    image.setAlpha(this.buildingSpriteAlpha(building));
    image.setVisible(true);
    return true;
  }

  private getBuildingTexture(building: BuildingState): { key: string; metrics: VectorTextureMetrics } {
    if (building.type === "spire") {
      return { key: this.getSpireSpriteKey(building), metrics: SPIRE_SPRITE_METRICS };
    }
    if (building.type === "worldTree") {
      return { key: worldTreeSpriteKeyForStage(building.stage), metrics: this.worldTreeSpriteMetricsForStage(building.stage) };
    }

    const key = this.getVectorTextureKey(building);
    return { key, metrics: this.ensureVectorTexture(building, key) };
  }

  private worldTreeSpriteMetricsForStage(stage: number | null): VectorTextureMetrics {
    const index = Math.min(Math.max(Math.trunc(stage ?? 0), 0), WORLD_TREE_STAGE_BASE_WIDTHS.length - 1);
    const baseWidth = WORLD_TREE_STAGE_BASE_WIDTHS[index];
    return {
      width: WORLD_TREE_SPRITE_WIDTH,
      height: WORLD_TREE_SPRITE_HEIGHT,
      centerX: WORLD_TREE_SPRITE_CENTER_X,
      baseY: Math.round(WORLD_TREE_FRONT_BASE_Y - WORLD_TREE_FINAL_BASE_CENTER_OFFSET_Y * (baseWidth / WORLD_TREE_FINAL_BASE_WIDTH)),
      scale: (ISO_W * 5) / baseWidth
    };
  }

  private pulseSprites(tick: number): void {
    for (const [id, image] of this.spriteObjects.entries()) {
      const building = this.core.state.buildings.get(id);
      if (!building) continue;
      const baseScale = Number(image.getData("baseScale") ?? image.scaleX);
      if (building.type === "worldTree") {
        this.animateWorldTreeSprite(image, building, baseScale, tick);
        continue;
      }
      if (STATIC_SPRITE_BUILDING_TYPES.has(building.type)) {
        image.setScale(baseScale);
        continue;
      }
      image.setScale(baseScale * (1 + Math.sin(tick * 3 + building.phase) * 0.02));
    }
  }

  private animateWorldTreeSprite(image: Phaser.GameObjects.Image, building: BuildingState, baseScale: number, tick: number): void {
    const stage = Math.min(Math.max(building.stage ?? 0, 0), 3);
    const maturity = stage / 3;
    const phase = tick + building.phase;
    const breath = Math.sin(phase * 1.05) * 0.006 + Math.sin(phase * 0.43) * 0.002;
    const bob = Math.sin(phase * 0.82) * (0.7 + maturity * 0.8);
    const shimmer = 0.965 + (Math.sin(phase * 1.7) * 0.5 + 0.5) * 0.035;
    const baseX = Number(image.getData("baseSpriteX") ?? image.x);
    const baseY = Number(image.getData("baseSpriteY") ?? image.y);
    image.setPosition(baseX, baseY + bob);
    image.setScale(baseScale * (1 + breath));
    image.setAlpha(this.buildingSpriteAlpha(building) * shimmer);
  }

  private drawBuildingStatusLayer(tick: number): void {
    const g = this.buildingStatusLayer.clear();
    const view = this.cameras.main.worldView;
    for (const [id] of this.spriteObjects.entries()) {
      const building = this.core.state.buildings.get(id);
      if (!building || !this.isBuildingNearView(building, view, ISO_W * 3)) continue;
      const center = this.core.buildingCenter(building);
      const iso = toIso(center.x, center.y, this.buildingTopZ(building));
      this.buildingStatusRenderer.drawBuildingStatus(g, building, iso.x, iso.y, this.buildingSpriteAlpha(building), tick + building.phase);
    }
    this.nextBuildingStatusAt = this.time.now + BUILDING_STATUS_INTERVAL_MS;
  }

  private drawPlaceholderBuilding(g: Phaser.GameObjects.Graphics, building: BuildingState): void {
    const center = this.core.buildingCenter(building);
    const iso = toIso(center.x, center.y, this.buildingTopZ(building));
    const x = iso.x;
    const y = iso.y;
    const connected = this.core.isConnected(building);
    const alpha = !connected && !["mother", "spire"].includes(building.type) ? 0.55 : 1;
    const color = placeholderColor(building.type);
    const phase = this.buildingTick + building.phase;
    this.buildingBodyRenderer.drawBuildingBody(g, building, x, y, alpha, phase, color);
    this.buildingStatusRenderer.drawBuildingStatus(g, building, x, y, alpha, phase);
  }

  private drawFootprintBase(g: Phaser.GameObjects.Graphics, building: BuildingState): void {
    const size = this.core.buildingSize(building.type);
    const z = this.buildingTopZ(building);
    const points = footprintPoints(building.x, building.y, size, z);
    const emphasized = this.core.getSelectedId() === building.id;
    const color = footprintColor(building.type);
    const fillAlpha = size > 1 ? (emphasized ? 0.26 : 0.18) : 0.06;
    const lineAlpha = size > 1 ? (emphasized ? 0.8 : 0.54) : 0.14;

    if (size > 1) {
      for (let y = building.y; y < building.y + size; y += 1) {
        for (let x = building.x; x < building.x + size; x += 1) {
          const cellPoints = tilePoints(x, y, z);
          g.fillStyle(color, fillAlpha);
          this.fillPoly(g, cellPoints);
          g.lineStyle(1, color, emphasized ? 0.2 : 0.12);
          this.strokePoly(g, cellPoints);
        }
      }
      g.lineStyle(emphasized ? 3 : 2, color, lineAlpha);
      this.strokePoly(g, points);
      this.drawFootprintCorners(g, points, color, emphasized ? 0.94 : 0.68);
      return;
    }

    g.fillStyle(0xe8f7dd, fillAlpha);
    g.lineStyle(1, 0xd8f8c8, lineAlpha);
    this.fillPoly(g, points);
    this.strokePoly(g, points);
  }

  private drawOverlay(): void {
    const g = this.overlayLayer.clear();
    const pos = this.hover;
    if (!pos) return;
    const tool = this.core.getSelectedTool();
    const type = tool !== "inspect" && tool !== "remove" ? tool : null;
    const size = type ? this.core.buildingSize(type) : 1;
    const issue = type ? this.core.getPlacementIssue(type, pos.x, pos.y) : "";
    g.lineStyle(2, issue ? 0xff6b6b : 0xedfff5, issue ? 0.78 : 0.62);
    g.fillStyle(issue ? 0xff6b6b : 0xedfff5, type ? 0.12 : 0.04);
    const tile = this.core.getTile(pos.x, pos.y);
    const z = type ? this.previewTopZ(type, pos.x, pos.y) : tile ? this.tileTopZ(tile) : 0;
    const points = footprintPoints(pos.x, pos.y, size, z);
    this.fillPoly(g, points);
    this.strokePoly(g, points);
  }

  private drawVineNode(g: Phaser.GameObjects.Graphics, x: number, y: number, live: boolean, thick: boolean): void {
    g.fillStyle(live ? 0xf5faf1 : 0x7f8779, live ? 0.92 : 0.78);
    g.lineStyle(1.5, live ? 0xffffff : 0xe2e5cd, live ? 0.76 : 0.24);
    g.fillEllipse(x, y, thick ? 12 : 8, thick ? 7 : 4.5);
    g.strokeEllipse(x, y, thick ? 12 : 8, thick ? 7 : 4.5);
  }

  private crystalChip(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
    g.fillTriangle(x, y - size, x - size, y + size, x + size, y + size);
  }

  private getVectorTextureKey(building: BuildingState): string {
    if (building.type === "spire") {
      const affinity = this.core.getSpireAffinity(building);
      return `vector-building:${building.type}:${building.stage ?? 0}:${affinity?.type ?? "plain"}`;
    }
    if (defs[building.type].relic) return `vector-building:${building.type}:${building.activated ? "active" : "dormant"}`;
    return `vector-building:${building.type}`;
  }

  private getSpireSpriteKey(building: BuildingState): string {
    const affinity = this.core.getSpireAffinity(building);
    if (affinity?.type === "solar") return spireSpriteKeys.solar;
    if (affinity?.type === "water") return spireSpriteKeys.water;
    if (affinity?.type === "nutrient") return spireSpriteKeys.nutrient;
    if (affinity?.type === "miner") return spireSpriteKeys.mineral;
    return spireSpriteKeys.plain;
  }

  private ensureVectorTexture(building: BuildingState, key: string): VectorTextureMetrics {
    const metrics = this.vectorTextureMetrics(building.type);
    if (this.textures.exists(key)) return metrics;

    const g = this.add.graphics();
    const textureBuilding = { ...building, phase: 0 };
    this.buildingBodyRenderer.drawBuildingBody(g, textureBuilding, metrics.centerX, metrics.baseY, 1, 0);
    g.generateTexture(key, metrics.width, metrics.height);
    g.destroy();
    return metrics;
  }

  private vectorTextureMetrics(type: BuildingType): VectorTextureMetrics {
    if (type === "mother") return { width: 150, height: 150, centerX: 75, baseY: 112 };
    if (type === "spire") return { width: 130, height: 180, centerX: 65, baseY: 148 };
    if (type === "storage") return { width: 96, height: 100, centerX: 48, baseY: 76 };
    if (type === "solarLens" || type === "springBulb" || type === "chronoThorn" || defs[type].relic) {
      return { width: 100, height: 120, centerX: 50, baseY: 88 };
    }
    return { width: 90, height: 105, centerX: 45, baseY: 78 };
  }

  private buildingSpriteAlpha(building: BuildingState): number {
    const connected = this.core.isConnected(building);
    return !connected && !["mother", "spire"].includes(building.type) ? 0.55 : 1;
  }

  private drawTileSlab(g: Phaser.GameObjects.Graphics, tile: TileState, color: number, alpha: number): void {
    const points = this.tileSurfacePoints(tile);
    const lower = points.map((point) => ({ x: point.x, y: point.y + TILE_THICKNESS }));
    const eastNeighbor = this.core.getTile(tile.x + 1, tile.y);
    const southNeighbor = this.core.getTile(tile.x, tile.y + 1);
    const eastMissing = !eastNeighbor;
    const southMissing = !southNeighbor;
    if (eastMissing) {
      g.fillStyle(shadeNumber(color, tile.terrain === "water" ? -0.22 : -0.26), tile.terrain === "water" ? 0.68 : 0.82);
      this.fillPoly(g, [points[1], points[2], lower[2], lower[1]]);
    } else if (this.tileTopZ(tile) > this.tileTopZ(eastNeighbor) && tile.terrain === "highland" && eastNeighbor.terrain !== "water") {
      this.drawHeightFace(g, points[1], points[2], toIso(tile.x + 1, tile.y + 1, this.tileTopZ(eastNeighbor)), toIso(tile.x + 1, tile.y, this.tileTopZ(eastNeighbor)), color, -0.25);
    }
    if (southMissing) {
      g.fillStyle(shadeNumber(color, tile.terrain === "water" ? -0.3 : -0.36), tile.terrain === "water" ? 0.64 : 0.78);
      this.fillPoly(g, [points[2], points[3], lower[3], lower[2]]);
    } else if (this.tileTopZ(tile) > this.tileTopZ(southNeighbor) && tile.terrain === "highland" && southNeighbor.terrain !== "water") {
      this.drawHeightFace(g, points[2], points[3], toIso(tile.x, tile.y + 1, this.tileTopZ(southNeighbor)), toIso(tile.x + 1, tile.y + 1, this.tileTopZ(southNeighbor)), color, -0.34);
    }
    g.fillStyle(color, alpha);
    this.fillPoly(g, points);
    g.fillStyle(0xffffff, tile.terrain === "water" ? 0.04 : 0.05);
    this.fillPoly(g, [points[0], points[1], this.toTileIso(tile, 0.82, 0.18), this.toTileIso(tile, 0.18, 0.18)]);
    if (eastMissing || southMissing) {
      g.lineStyle(1, 0xfff7d8, 0.16);
      if (eastMissing) g.lineBetween(points[1].x, points[1].y, points[2].x, points[2].y);
      if (southMissing) g.lineBetween(points[2].x, points[2].y, points[3].x, points[3].y);
    }
  }

  private drawFootprintCorners(g: Phaser.GameObjects.Graphics, points: IsoPoint[], color: number, alpha: number): void {
    const length = 0.22;
    g.lineStyle(3, color, alpha);
    for (let i = 0; i < points.length; i += 1) {
      const current = points[i];
      const previous = points[(i + points.length - 1) % points.length];
      const next = points[(i + 1) % points.length];
      const a = lerpPoint(current, previous, length);
      const b = lerpPoint(current, next, length);
      g.lineBetween(current.x, current.y - 1, a.x, a.y - 1);
      g.lineBetween(current.x, current.y - 1, b.x, b.y - 1);
    }
  }

  private drawInfluenceOutline(g: Phaser.GameObjects.Graphics, building: BuildingState, radius: number, color: number, alpha: number): void {
    const cells = this.influenceCells(building, radius);
    const inRange = new Set(cells.map((tile) => `${tile.x},${tile.y}`));
    g.lineStyle(3, color, alpha);
    for (const tile of cells) {
      const points = this.tileSurfacePoints(tile);
      if (!inRange.has(`${tile.x},${tile.y - 1}`)) g.lineBetween(points[0].x, points[0].y - 1, points[1].x, points[1].y - 1);
      if (!inRange.has(`${tile.x + 1},${tile.y}`)) g.lineBetween(points[1].x, points[1].y - 1, points[2].x, points[2].y - 1);
      if (!inRange.has(`${tile.x},${tile.y + 1}`)) g.lineBetween(points[2].x, points[2].y - 1, points[3].x, points[3].y - 1);
      if (!inRange.has(`${tile.x - 1},${tile.y}`)) g.lineBetween(points[3].x, points[3].y - 1, points[0].x, points[0].y - 1);
    }
  }

  private influenceCells(building: BuildingState, radius: number): TileState[] {
    const center = this.core.buildingCenter(building);
    const cells: TileState[] = [];
    for (let y = Math.max(0, building.y - radius); y <= Math.min(ROWS - 1, building.y + radius); y += 1) {
      for (let x = Math.max(0, building.x - radius); x <= Math.min(COLS - 1, building.x + radius); x += 1) {
        if (Math.hypot(x + 0.5 - center.x, y + 0.5 - center.y) > radius) continue;
        const tile = this.core.getTile(x, y);
        if (tile) cells.push(tile);
      }
    }
    return cells;
  }

  private tilesInIsoOrder(): TileState[] {
    const tiles: TileState[] = [];
    for (let diagonal = 0; diagonal <= COLS + ROWS - 2; diagonal += 1) {
      const minY = Math.max(0, diagonal - (COLS - 1));
      const maxY = Math.min(ROWS - 1, diagonal);
      for (let y = minY; y <= maxY; y += 1) {
        const x = diagonal - y;
        const tile = this.core.getTile(x, y);
        if (tile) tiles.push(tile);
      }
    }
    return tiles;
  }

  private refreshTileCaches(): TileState[] {
    this.isoTilesCache = this.tilesInIsoOrder();
    this.waterTilesCache = this.isoTilesCache.filter((tile) => tile.terrain === "water");
    return this.isoTilesCache;
  }

  private getIsoTiles(): TileState[] {
    return this.isoTilesCache.length ? this.isoTilesCache : this.refreshTileCaches();
  }

  private isTileNearView(tile: TileState, view: Phaser.Geom.Rectangle, margin: number): boolean {
    const center = this.toTileIso(tile, 0.5, 0.5);
    return center.x >= view.x - margin && center.x <= view.right + margin && center.y >= view.y - margin && center.y <= view.bottom + margin;
  }

  private isBuildingNearView(building: BuildingState, view: Phaser.Geom.Rectangle, margin: number): boolean {
    const center = this.core.buildingCenter(building);
    const iso = toIso(center.x, center.y, this.buildingTopZ(building));
    return iso.x >= view.x - margin && iso.x <= view.right + margin && iso.y >= view.y - margin && iso.y <= view.bottom + margin;
  }

  private tileTopZ(tile: TileState): number {
    return terrainElevationStep(tile.terrain) * TERRAIN_LAYER_Z;
  }

  private tileSurfacePoints(tile: TileState): IsoPoint[] {
    return tilePoints(tile.x, tile.y, this.tileTopZ(tile));
  }

  private toTileIso(tile: TileState, offsetX: number, offsetY: number): IsoPoint {
    return toIso(tile.x + offsetX, tile.y + offsetY, this.tileTopZ(tile));
  }

  private buildingTopZ(building: Pick<BuildingState, "type" | "x" | "y">): number {
    return this.footprintTopZ(building.type, building.x, building.y);
  }

  private previewTopZ(type: BuildingType, x: number, y: number): number {
    const tile = this.core.getTile(x, y);
    if (defs[type].conduit) return tile ? this.tileTopZ(tile) : 0;
    return this.footprintTopZ(type, x, y);
  }

  private footprintTopZ(type: BuildingType, x: number, y: number): number {
    const size = this.core.buildingSize(type);
    let topZ = -Infinity;
    for (let yy = y; yy < y + size; yy += 1) {
      for (let xx = x; xx < x + size; xx += 1) {
        const tile = this.core.getTile(xx, yy);
        if (tile) topZ = Math.max(topZ, this.tileTopZ(tile));
      }
    }
    return Number.isFinite(topZ) ? topZ : 0;
  }

  private networkAnchor(building: BuildingState, x: number, y: number): VineAnchor {
    const level = defs[building.type].conduit ? this.tileLevel(x, y) : Math.round(this.buildingTopZ(building) / TERRAIN_LAYER_Z);
    return {
      x: x + 0.5,
      y: y + 0.5,
      level,
      iso: toIso(x + 0.5, y + 0.5, level * TERRAIN_LAYER_Z)
    };
  }

  private tileLevel(x: number, y: number): number {
    const tile = this.core.getTile(x, y);
    return tile ? terrainElevationStep(tile.terrain) : 0;
  }

  private drawVineConnection(g: Phaser.GameObjects.Graphics, from: VineAnchor, to: VineAnchor, live: boolean, thick: boolean): void {
    const levelDiff = to.level - from.level;
    const layerSteps = Math.max(1, Math.abs(levelDiff));
    const sign = Math.sign(levelDiff);
    const points: IsoPoint[] = [from.iso];
    for (let i = 1; i < layerSteps; i += 1) {
      const t = i / layerSteps;
      points.push(toIso(this.lerp(from.x, to.x, t), this.lerp(from.y, to.y, t), (from.level + sign * i) * TERRAIN_LAYER_Z));
    }
    points.push(to.iso);

    for (let i = 0; i < points.length - 1; i += 1) {
      this.drawVineLine(g, points[i], points[i + 1], live, thick);
    }

    if (levelDiff === 0) return;
    for (let i = 1; i <= layerSteps; i += 1) {
      const t = (i - 0.5) / layerSteps;
      const level = from.level + sign * (i - 0.5);
      const point = toIso(this.lerp(from.x, to.x, t), this.lerp(from.y, to.y, t), level * TERRAIN_LAYER_Z);
      this.drawVineClimbMarker(g, point.x, point.y, live, thick);
    }
  }

  private drawVineLine(g: Phaser.GameObjects.Graphics, from: IsoPoint, to: IsoPoint, live: boolean, thick: boolean): void {
    g.lineStyle(thick ? 11 : 7, live ? 0xeaf2e8 : 0x9aa395, live ? 0.94 : 0.78);
    g.lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(thick ? 3.5 : 2, live ? 0xffffff : 0xf1f4e8, live ? 0.72 : 0.28);
    g.lineBetween(from.x, from.y - 1, to.x, to.y - 1);
  }

  private drawVineClimbMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, live: boolean, thick: boolean): void {
    g.fillStyle(live ? 0xf7fbf4 : 0x8d9588, live ? 0.88 : 0.76);
    g.lineStyle(1.4, live ? 0xffffff : 0xe2e5cd, live ? 0.62 : 0.24);
    g.fillEllipse(x, y - 1, thick ? 11 : 8, thick ? 8 : 5.5);
    g.strokeEllipse(x, y - 1, thick ? 11 : 8, thick ? 8 : 5.5);
  }

  private drawHeightFace(g: Phaser.GameObjects.Graphics, topA: IsoPoint, topB: IsoPoint, bottomB: IsoPoint, bottomA: IsoPoint, color: number, shade: number): void {
    g.fillStyle(shadeNumber(color, shade), 0.78);
    this.fillPoly(g, [topA, topB, bottomB, bottomA]);
    g.lineStyle(1, 0xfff4c2, 0.12);
    g.lineBetween(topA.x, topA.y, topB.x, topB.y);
  }

  private lerp(from: number, to: number, amount: number): number {
    return from + (to - from) * amount;
  }

  private pointInPolygon(point: IsoPoint, polygon: IsoPoint[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const a = polygon[i];
      const b = polygon[j];
      if ((a.y > point.y) === (b.y > point.y)) continue;
      const x = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
      if (point.x < x) inside = !inside;
    }
    return inside;
  }

  private fillPoly(g: Phaser.GameObjects.Graphics, points: IsoPoint[]): void {
    g.fillPoints(points, true);
  }

  private strokePoly(g: Phaser.GameObjects.Graphics, points: IsoPoint[]): void {
    g.strokePoints(points, true, true);
  }
}
