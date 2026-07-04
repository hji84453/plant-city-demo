import Phaser from "phaser";
import "../styles.css";
import { COLS, ROWS, TILE } from "./core/content";
import { GameCore } from "./core/GameCore";
import { BootScene } from "./phaser/BootScene";
import { GameScene } from "./phaser/GameScene";
import { createDomUi } from "./ui/domUi";

const core = new GameCore();
createDomUi(core);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game-root",
  width: 1152,
  height: 768,
  backgroundColor: "#dbe8ca",
  render: {
    pixelArt: false,
    antialias: true
  },
  fps: {
    target: 30,
    limit: 30
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [BootScene, new GameScene(core)]
});

Object.assign(window, {
  plantCity: {
    core,
    game,
    world: { cols: COLS, rows: ROWS, tile: TILE }
  }
});
