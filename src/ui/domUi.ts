import { defs, feedRates, feedReserveFraction, resources, spireStages, terrainName, unlockLabels, worldTreeFeedDuration, worldTreeStages } from "../core/content";
import { GameCore } from "../core/GameCore";
import type { BuildingState, BuildingType, Point, ResourceKey, ResourceMap, ToolType } from "../core/types";
import { formatNumber, formatRateFormula, formatSignedRate } from "./format";
import { setupSaveSystem } from "./saveSystem";
import { shouldShowToolButton, toolButtonColor, toolDisplayOrder } from "./toolConfig";

const uiRefreshIntervalMs = 125;

export function createDomUi(core: GameCore): void {
  const resourceEl = mustGet("#resources");
  const panelTitle = mustGet("#panelTitle");
  const panelBody = mustGet("#panelBody");
  const phaseText = mustGet("#phaseText");
  const toast = mustGet("#toast");
  const debugToggle = document.querySelector<HTMLInputElement>("#debugMode");
  let toastTimer = 0;
  let uiRefreshTimer = 0;
  let lastUiRefreshAt = 0;

  orderToolButtons();

  const renderUi = () => {
    uiRefreshTimer = 0;
    lastUiRefreshAt = performance.now();
    renderResources(core, resourceEl);
    updatePhase(core, phaseText);
    updatePanel(core, panelTitle, panelBody);
  };

  const queueUiRender = () => {
    const now = performance.now();
    const delay = Math.max(0, uiRefreshIntervalMs - (now - lastUiRefreshAt));
    if (delay <= 0) {
      renderUi();
      return;
    }
    if (!uiRefreshTimer) uiRefreshTimer = window.setTimeout(renderUi, delay);
  };

  const showToast = (message: string) => {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3400);
  };

  setupSaveSystem(core, showToast);

  document.querySelectorAll<HTMLButtonElement>(".tool").forEach((button) => {
    button.dataset.baseTitle = button.title;
    setToolButtonColor(button);
    button.addEventListener("click", () => {
      core.selectTool(button.dataset.tool as ToolType, true);
      updateToolStates(core);
      updatePanel(core, panelTitle, panelBody);
    });
  });

  panelBody.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-activate-relic]");
    if (!button) return;
    core.execute({ type: "activateRelic", id: Number(button.dataset.activateRelic) });
  });

  debugToggle?.addEventListener("change", () => {
    core.execute({ type: "setDebugMode", enabled: debugToggle.checked });
    document.body.classList.toggle("debug-on", debugToggle.checked);
  });

  core.on((event) => {
    if (event.type === "toastRequested") showToast(event.message);
    if (event.type === "stateChanged" && event.dirty.ui) {
      queueUiRender();
    }
    if (event.type === "selectionChanged") {
      updatePanel(core, panelTitle, panelBody);
      updateToolStates(core);
    }
    if (event.type === "toolAvailabilityChanged") updateToolStates(core);
    if (event.type === "winReached") updatePhase(core, phaseText);
  });

  updateToolStates(core);
  renderUi();
  showToast("从中央母树出发：种基础设施，铺维管接入网络，再供养晶塔扩张。");
}

function mustGet(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing UI element: ${selector}`);
  return element;
}

function setToolButtonColor(button: HTMLButtonElement): void {
  const color = toolButtonColor(button.dataset.tool as ToolType);
  button.classList.toggle("has-color", Boolean(color));
  if (color) button.style.setProperty("--tool-color", color);
}

function updateToolStates(core: GameCore): void {
  document.querySelectorAll<HTMLButtonElement>(".tool").forEach((button) => {
    const tool = button.dataset.tool as ToolType;
    const reason = core.getToolLockReason(tool);
    button.hidden = !shouldShowToolButton(tool, reason);
    button.classList.toggle("active", tool === core.getSelectedTool());
    button.classList.toggle("locked", Boolean(reason));
    button.setAttribute("aria-disabled", reason ? "true" : "false");
    button.title = reason || button.dataset.baseTitle || button.title;
  });
}

function orderToolButtons(): void {
  const toolbar = document.querySelector<HTMLElement>(".toolbar");
  if (!toolbar) return;
  const buttons = new Map<ToolType, HTMLButtonElement>();
  toolbar.querySelectorAll<HTMLButtonElement>(".tool").forEach((button) => {
    buttons.set(button.dataset.tool as ToolType, button);
  });
  for (const tool of toolDisplayOrder) {
    const button = buttons.get(tool);
    if (button) toolbar.append(button);
  }
}

function renderResources(core: GameCore, resourceEl: HTMLElement): void {
  const cap = core.getCapacity();
  const rates = core.getResourceRates();
  resourceEl.innerHTML = Object.entries(resources)
    .map(([key, res]) => {
      const resourceKey = key as ResourceKey;
      const value = core.state.debug.enabled ? "∞" : Math.floor(core.state.store[resourceKey] || 0);
      const limit = Number.isFinite(cap[resourceKey]) ? Math.floor(cap[resourceKey] || 0) : "∞";
      const rate = rates[resourceKey] ?? 0;
      const rateClass = rate > 0.005 ? "positive" : rate < -0.005 ? "negative" : "neutral";
      return `<div class="resource"><i class="dot" style="background:${res.color}"></i><div><b>${value}/${limit}</b><span>${res.name}</span><em class="resource-rate ${rateClass}">${formatSignedRate(rate)}/秒</em></div></div>`;
    })
    .join("");
}

function updatePhase(core: GameCore, phaseText: HTMLElement): void {
  if (core.state.won) {
    phaseText.textContent = "世界树盛放";
    return;
  }
  const worldTree = core.getBuildingsByType("worldTree")[0];
  if (worldTree) {
    phaseText.textContent = `供养世界树：${worldTreeStages[worldTree.stage ?? 0].name}`;
    return;
  }
  const spires = core.getBuildingsByType("spire");
  if (!spires.length) phaseText.textContent = "母树苏醒";
  else if (!core.getWorldTreeLockReason()) phaseText.textContent = "培育世界树核心";
  else if (spires.some((building) => (building.stage ?? 0) >= 3)) phaseText.textContent = "寻找共生遗迹";
  else phaseText.textContent = `供养晶塔：${spireStages[Math.max(...spires.map((building) => building.stage ?? 0))].name}`;
}

function updatePanel(core: GameCore, panelTitle: HTMLElement, panelBody: HTMLElement): void {
  const selectedId = core.getSelectedId();
  if (selectedId) {
    const building = core.state.buildings.get(selectedId);
    if (building) {
      renderBuildingPanel(core, panelTitle, panelBody, building);
      return;
    }
  }

  const tool = core.getSelectedTool();
  const selectedType = tool !== "inspect" && tool !== "remove" ? tool : null;
  const selectedDef = selectedType ? defs[selectedType] : null;
  panelTitle.textContent = selectedDef?.name || (tool === "remove" ? "移除" : "查看");
  const pos = core.getHover();
  const tile = pos ? core.getTile(pos.x, pos.y) : null;
  const terrain = tile ? `地形：${terrainName(tile.terrain)}，${tile.controlled ? "已在控制范围内" : "未被控制"}` : "将鼠标移到地图上查看地块。";
  if (tool === "inspect") {
    panelBody.innerHTML = tutorialHtml(terrain);
    return;
  }
  if (tool === "remove") {
    panelBody.innerHTML = `<p>移除非核心设施，返还建造资源，并重新计算维管网络和控制范围。晶塔与世界树已经吸收的供养不会返还。</p><p class="hint">${terrain}</p>`;
    return;
  }
  const previewCapacity = selectedDef?.capacity && pos && selectedType ? getPreviewCapacity(core, selectedType, pos) : selectedDef?.capacity;
  const stats = selectedType ? facilityStatsHtml(core, selectedType, { pos, capacity: previewCapacity }) : "";
  const bonusText = selectedType && pos ? terrainBonusText(core, selectedType, pos.x, pos.y) : "";
  const lockText = selectedType === "worldTree" ? core.getWorldTreeLockReason() : "";
  const unlockText = selectedDef?.requires && !core.state.unlocked[selectedDef.requires] ? `<p class="hint">尚未解锁：${unlockLabels[selectedDef.requires] || "继续推进主线"}</p>` : "";
  const guideText = selectedType ? toolGuideText(selectedType) : "";
  panelBody.innerHTML = `<p>${selectedDef?.desc || "选择建筑或地块查看状态。"}</p><p class="hint">${terrain}</p>${stats}${bonusText ? `<p>${bonusText}</p>` : ""}${unlockText}${lockText ? `<p class="hint">${lockText}</p>` : ""}${guideText ? `<p class="hint">${guideText}</p>` : ""}`;
}

function renderBuildingPanel(core: GameCore, panelTitle: HTMLElement, panelBody: HTMLElement, building: BuildingState): void {
  const def = defs[building.type];
  panelTitle.textContent = def.name;
  const connected = core.isConnected(building);
  let progress = "";
  let extra = "";
  const stats = facilityStatsHtml(core, building.type, { building, capacity: core.getBuildingCapacity(building) });
  const bonusText = terrainBonusText(core, building.type, building.x, building.y);
  const guideText = toolGuideText(building.type);
  if (building.type === "spire") {
    const stage = spireStages[building.stage ?? 0];
    const affinity = core.getSpireAffinity(building);
    const affinityText = affinity ? `<p>晶塔专精：${affinity.name}（半径内${affinity.resource}生产建筑最多，同类生产 x${affinity.multiplier}）</p>` : "<p>晶塔专精：范围内还没有多数生产方向；出现唯一多数后，同类生产 x2</p>";
    const next = stage.need
      ? Object.entries(stage.need)
        .map(([key, need]) => progressMeter(key as ResourceKey, building.fed?.[key as ResourceKey] ?? 0, need))
        .join("")
      : "<p>晶塔已经成熟，控制范围稳定。</p>";
    progress += `<p>阶段：${stage.name}</p>${next}`;
    extra += `<p>控制半径：${stage.radius}</p>${affinityText}`;
  }
  if (building.type === "worldTree") {
    const stage = worldTreeStages[building.stage ?? 0];
    const next = stage.need
      ? Object.entries(stage.need)
        .map(([key, need]) => progressMeter(key as ResourceKey, building.fed?.[key as ResourceKey] ?? 0, need))
        .join("")
      : "<p>世界树已经盛放，Demo 目标完成。</p>";
    progress += `<p>阶段：${stage.name}</p>${next}`;
  }
  if (bonusText) extra += `<p>${bonusText}</p>`;
  if (guideText) extra += `<p class="hint">${guideText}</p>`;
  if (def.relic) {
    const unlockedName = def.artifactUnlock && defs[def.artifactUnlock as BuildingType]?.name ? defs[def.artifactUnlock as BuildingType].name : "第二座晶塔";
    extra += `<p>状态：${building.activated ? "已激活" : "未激活"}</p>`;
    extra += `<p>激活解锁：${unlockedName}</p>`;
    extra += `<p>激活成本：${core.formatCost(def.activationCost)}</p>`;
    if (!building.activated) extra += `<button class="panel-action" data-activate-relic="${building.id}">投入资源激活</button>`;
  }
  if (def.aura) {
    if (def.aura.terrain) {
      const range = building.type === "springBulb" ? "21 x 21" : `半径 ${def.aura.radius}`;
      extra += `<p>地形共鸣：制造${terrainName(def.aura.terrain)}加成，范围 ${range}</p>`;
    }
    if (def.aura.speed) extra += `<p>生产共鸣：速度 x${def.aura.speed}，半径 ${def.aura.radius}</p>`;
  }
  panelBody.innerHTML = `${progress}<p>${def.desc}</p><p class="hint">${networkStatusText(building.type, connected)}</p>${stats}${extra}`;
}

function facilityStatsHtml(core: GameCore, type: BuildingType, { building = null, pos = null, capacity = null }: { building?: BuildingState | null; pos?: Point | null; capacity?: ResourceMap | null } = {}): string {
  const def = defs[type];
  const rows: [string, string][] = [];
  const size = core.buildingSize(type);
  rows.push(["占地", `${size} x ${size}`]);
  if (def.cost && Object.keys(def.cost).length) rows.push(["成本", core.formatCost(def.cost)]);
  if (def.input) rows.push(["输入", `${formatRateList(def.input)}/秒`]);
  if (def.output) {
    const probe = building || (pos ? { type, x: pos.x, y: pos.y } : null);
    const factors = probe ? core.getProductionRateFactors(probe) : [];
    rows.push(["基础产出", `${formatRateList(def.output)}/秒`]);
    rows.push(["实际产出", formatRateFormulaList(def.output, factors)]);
  }
  if (capacity) rows.push(["容量", core.formatCost(capacity)]);
  if (def.conduit) rows.push(["连接", "四向相邻延伸城市网络"]);
  if (type === "mother") rows.push(["控制半径", core.state.debug.enabled ? "全图" : String(defs.mother.radius)]);
  if (type === "spire") {
    const stage = building ? spireStages[building.stage ?? 0] : spireStages[0];
    rows.push(["控制半径", String(stage.radius)]);
    rows.push(["供养速度", `每种需求 ${feedRates.spire}/秒，保留 ${formatNumber(feedReserveFraction * 100)}% 库存缓冲`]);
    rows.push(["专精加速", "幼塔及以上，范围内唯一多数生产类型 x2"]);
  }
  if (type === "worldTree") rows.push(["供养速度", `阶段目标 ${formatNumber(100 / worldTreeFeedDuration)}%/秒，保留 ${formatNumber(feedReserveFraction * 100)}% 库存缓冲`]);
  if (def.aura?.terrain) rows.push([type === "springBulb" ? "共鸣范围" : "共鸣半径", type === "springBulb" ? `21 x 21，制造${terrainName(def.aura.terrain)}加成` : `${def.aura.radius}，制造${terrainName(def.aura.terrain)}加成`]);
  if (def.aura?.speed) rows.push(["共鸣半径", `${def.aura.radius}，生产速度 x${def.aura.speed}`]);
  if (def.activationCost) rows.push(["激活成本", core.formatCost(def.activationCost)]);
  return `<div class="stats">${rows.map(([label, value]) => `<div><b>${label}</b><span>${value}</span></div>`).join("")}</div>`;
}

function formatRateList(values: ResourceMap = {}, multiplier = 1): string {
  return Object.entries(values)
    .map(([key, value]) => `${resources[key as ResourceKey].name} ${formatNumber((value ?? 0) * multiplier)}`)
    .join("，");
}

function formatRateFormulaList(values: ResourceMap = {}, factors: { label: string; multiplier: number }[]): string {
  return Object.entries(values)
    .map(([key, value]) => formatRateFormula(resources[key as ResourceKey].name, value ?? 0, factors))
    .join("，");
}

function progressMeter(key: ResourceKey, haveRaw: number, need: number): string {
  const have = Math.min(need, haveRaw);
  return `<p>${resources[key].name} ${Math.floor(have)} / ${need}</p><div class="meter"><span style="width:${(have / need) * 100}%"></span></div>`;
}

function tutorialHtml(terrain: string): string {
  return `
    <p>从中央母树出发，在工业废土上规划生产分区，把设施接入同一座生命城市。</p>
    <div class="tutorial-list">
      <p><b>1</b><span>在母树或晶塔控制范围内种植日光花、汲水根和养分荚，建立基础循环。</span></p>
      <p><b>2</b><span>用维管束把生产、仓储、晶塔和遗迹接入网络，资源才会共享。</span></p>
      <p><b>3</b><span>供养晶塔扩大控制范围；幼塔及以上会按范围内唯一多数生产类型专精，使同类生产 x2。</span></p>
      <p><b>4</b><span>利用地形加速：日光花靠近高地 x1.5，汲水根靠近水源 x2.2，养分荚种在旧工业遗址 x1.35。</span></p>
      <p><b>5</b><span>接入并激活遗迹，解锁神器植物，最后培育世界树核心。</span></p>
    </div>
    <p class="hint">建筑面板的“实际产出”会列出所有生效倍率，例如地形、晶塔专精和时光荆棘。</p>
    <p class="hint">鼠标点击放置或查看；按住鼠标可连续放置当前设施，适合铺设维管束。</p>
    <p class="hint">快捷键：WASD/方向键移动视角，F 查看，X 移除，E 维管束。</p>
    <p class="hint">${terrain}</p>
    <p class="hint">查看工具下，点击建筑可看状态；点击未激活遗迹会尝试投入资源激活。</p>
  `;
}

function toolGuideText(type: BuildingType): string {
  if (type === "vine") return "维管束可贴近已控制土地或已接入网络铺设，用来把设施、晶塔和遗迹接入城市。";
  if (type === "solar") return "靠近高地时阳光产出 x1.5；如果黄冠晶塔专精覆盖，还会再乘以 x2。";
  if (type === "water") return "距离水源 2 格内时水分产出 x2.2；涌泉球茎可把大片区域视作水源附近。";
  if (type === "nutrient") return "养分荚需要阳光和水分供给；种在旧工业遗址上时养分产出 x1.35。";
  if (type === "spire") return "晶塔接入网络后会自动吸收资源成长；幼塔及以上按范围内唯一多数生产类型专精，使同类生产 x2。";
  if (type === "storage") return "存储站必须接入维管网络才提供容量；相邻 n 个存储站形成仓储簇，提供 n^2 份容量。";
  if (type === "miner") return "开矿花只能种在矿化荒地上，用于把城市生产链推进到矿质阶段。";
  if (type === "solarLens") return "日冕透镜必须种在高地上；周围 7 x 7 空地越多，阳光产出越高，高地空地加成更强。";
  if (type === "springBulb") return "涌泉球茎必须种在水面上；供能后让中心 21 x 21 范围视作水源附近，触发汲水根 x2.2。";
  if (type === "myceliumLoom") return "菌丝织机会净化半径 3 内旧工业遗址；每净化 1 格，养分产出 +0.4 倍，最多 10 格。";
  if (type === "chronoThorn") return "时光荆棘接入并供能后，会让半径 5 内生产建筑速度 x1.5。";
  if (type === "worldTree") return "世界树核心是 Demo 终局目标，通常需要先补足产能和仓储再持续供养。";
  if (defs[type].relic) return "遗迹是固定探索目标：先用维管束接入城市网络，再投入激活成本解锁对应神器植物。";
  return "";
}

function networkStatusText(type: BuildingType, connected: boolean): string {
  if (type === "mother") return "中央母树是维管网络根节点，自动接入城市。";
  if (defs[type].relic) return connected ? "遗迹已接入维管网络，可以投入资源激活。" : "遗迹未接入维管网络，先铺维管束连接后才能激活。";
  if (type === "spire") return connected ? "晶塔已接入维管网络，会自动吸收库存资源成长。" : "晶塔未接入维管网络，暂时不会吸收资源成长。";
  if (type === "worldTree") return connected ? "世界树已接入维管网络，会自动吸收库存资源推进阶段。" : "世界树未接入维管网络，暂时不会吸收资源成长。";
  if (type === "vine") return connected ? "维管束已接入城市网络，可继续向外延伸。" : "维管束未接入城市网络，不能传递资源。";
  if (defs[type].aura) return connected ? "已接入维管网络，供能充足时生产或共鸣效果会生效。" : "未接入维管网络，生产或共鸣效果不会生效。";
  if (defs[type].capacity && !defs[type].output) return connected ? "已接入维管网络，容量已计入全城库存上限。" : "未接入维管网络，容量暂不计入全城库存上限。";
  if (defs[type].output) return connected ? "已接入维管网络，正在共享资源并参与全城生产。" : "未接入维管网络，暂时不会生产或共享资源。";
  return connected ? "已接入维管网络，可共享全城资源。" : "未接入维管网络，暂不能共享全城资源。";
}

function getPreviewCapacity(core: GameCore, type: BuildingType, pos: Point): ResourceMap | null {
  return core.getBuildingCapacity({ type, x: pos.x, y: pos.y });
}

function terrainBonusText(core: GameCore, type: BuildingType, x: number, y: number): string {
  const bonus = defs[type].terrainBonus;
  if (!bonus) return "";
  const active = core.nearTerrain(x, y, bonus.terrain, bonus.radius, core.buildingSize(type));
  return active
    ? `地形共鸣：靠近${terrainName(bonus.terrain)}，${resources[bonus.resource].name}容量 +${bonus.amount}`
    : `地形共鸣：靠近${terrainName(bonus.terrain)}时获得额外容量`;
}
