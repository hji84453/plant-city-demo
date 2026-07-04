import { defaultSaves } from "../core/defaultSaves";
import { GameCore } from "../core/GameCore";

const saveKey = "plant-city-save-v1";
const legacyDebugSaveKey = "plant-city-debug-save-v1";

const defaultSaveLabels: Record<keyof typeof defaultSaves, string> = {
  seedlingCity: "开局阶段",
  matureCity: "成熟城区",
  worldTreeEve: "游戏通关"
};

type Toast = (message: string) => void;

export function setupSaveSystem(core: GameCore, showToast: Toast): void {
  const root = document.querySelector<HTMLElement>("#saveSystem");
  const menu = document.querySelector<HTMLElement>("#saveMenu");
  const toggle = root?.querySelector<HTMLButtonElement>("[data-save-action='toggle']");
  const jsonBox = document.querySelector<HTMLTextAreaElement>("#saveJson");
  if (!root || !menu || !toggle || !jsonBox) return;

  const setOpen = (open: boolean) => {
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  };

  root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const saveButton = target.closest<HTMLButtonElement>("[data-save-action]");
    const presetButton = target.closest<HTMLButtonElement>("[data-default-save]");

    if (saveButton) {
      const action = saveButton.dataset.saveAction;
      if (action === "toggle") {
        setOpen(menu.hidden);
        return;
      }
      if (action === "quickSave") {
        saveLocal(core, showToast);
        return;
      }
      if (action === "quickLoad") {
        loadLocal(core, showToast);
        return;
      }
      if (action === "exportJson") {
        exportJson(core, jsonBox, showToast);
        return;
      }
      if (action === "importJson") {
        importJson(core, jsonBox, showToast);
        return;
      }
    }

    if (presetButton) {
      const key = presetButton.dataset.defaultSave as keyof typeof defaultSaves;
      const save = defaultSaves[key];
      if (!save) return;
      showToast(importResultText(core.importSave(save), defaultSaveLabels[key]));
    }
  });

  document.addEventListener("click", (event) => {
    if (root.contains(event.target as Node)) return;
    setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
}

function saveLocal(core: GameCore, showToast: Toast): void {
  try {
    window.localStorage.setItem(saveKey, JSON.stringify(core.exportSave()));
    showToast("存档已保存。");
  } catch {
    showToast("保存失败：浏览器拒绝写入本地存储。");
  }
}

function loadLocal(core: GameCore, showToast: Toast): void {
  try {
    const raw = window.localStorage.getItem(saveKey) || window.localStorage.getItem(legacyDebugSaveKey);
    if (!raw) {
      showToast("还没有本地存档。");
      return;
    }
    showToast(importResultText(core.importSave(JSON.parse(raw)), "本地存档"));
  } catch {
    showToast("读取失败：本地存档内容无法解析。");
  }
}

function exportJson(core: GameCore, jsonBox: HTMLTextAreaElement, showToast: Toast): void {
  const json = JSON.stringify(core.exportSave(), null, 2);
  jsonBox.value = json;
  jsonBox.focus();
  jsonBox.select();

  if (!navigator.clipboard?.writeText) {
    showToast("当前存档 JSON 已生成。");
    return;
  }

  void navigator.clipboard.writeText(json).then(
    () => showToast("当前存档 JSON 已生成并复制。"),
    () => showToast("当前存档 JSON 已生成。")
  );
}

function importJson(core: GameCore, jsonBox: HTMLTextAreaElement, showToast: Toast): void {
  const raw = jsonBox.value.trim();
  if (!raw) {
    showToast("请先粘贴存档 JSON。");
    return;
  }
  try {
    showToast(importResultText(core.importSave(JSON.parse(raw)), "JSON 存档"));
  } catch {
    showToast("读取失败：JSON 无法解析。");
  }
}

function importResultText(result: ReturnType<GameCore["importSave"]>, name: string): string {
  if (!result.ok) return `${name}读取失败。`;
  if (result.skipped > 0) return `${name}已读取：恢复 ${result.imported} 项，跳过 ${result.skipped} 项。`;
  return `${name}已读取：恢复 ${result.imported} 项。`;
}
