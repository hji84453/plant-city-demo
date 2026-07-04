import openingStageRaw from "../../configs/开局阶段?raw";
import matureCityRaw from "../../configs/成熟城区?raw";
import completedGameRaw from "../../configs/游戏通关?raw";
import type { SaveDataV1 } from "./types";

function parseDefaultSave(raw: string): SaveDataV1 {
  return JSON.parse(raw) as SaveDataV1;
}

export const defaultSaves = {
  seedlingCity: parseDefaultSave(openingStageRaw),
  matureCity: parseDefaultSave(matureCityRaw),
  worldTreeEve: parseDefaultSave(completedGameRaw)
} satisfies Record<string, SaveDataV1>;
