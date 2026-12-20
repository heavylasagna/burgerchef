import {
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  isPausedForSettings,
  syncStationSlotArraysToTargetCount,
  getActionDurationSeconds,
  isInstantFinishActive,
  getBurnDurationSeconds,
  isNoBurnActive,
  saveStock,
  saveDirtyStock,
  saveGlowingStock,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  consumeBoardProducePreferClean,
  consumePreparedItemPreferClean,
  showToast
} from './state.js';
import { SOUNDS, playSound } from './audio.js';

let sizzlingAudioInstance = null;
let cuttingAudioInstance = null;
let washingAudioInstance = null;

export function manageSizzlingAudio(isActive) {
  if (isPausedForSettings()) {
    if (sizzlingAudioInstance) {
      try { sizzlingAudioInstance.pause(); sizzlingAudioInstance.currentTime = 0; } catch (e) {}
      sizzlingAudioInstance = null;
    }
    return;
  }
  if (isActive) {
    if (!sizzlingAudioInstance && SOUNDS.sizzling) {
      sizzlingAudioInstance = SOUNDS.sizzling;
      sizzlingAudioInstance.loop = true;
      playSound(sizzlingAudioInstance);
    }
  } else if (sizzlingAudioInstance) {
    try { sizzlingAudioInstance.pause(); sizzlingAudioInstance.currentTime = 0; } catch (e) {}
    sizzlingAudioInstance = null;
  }
}

export function manageCuttingAudio(hasActiveCutting) {
  if (isPausedForSettings() || (!hasActiveCutting && cuttingAudioInstance)) {
    if (cuttingAudioInstance) {
      try { cuttingAudioInstance.pause(); cuttingAudioInstance.currentTime = 0; } catch (e) {}
      cuttingAudioInstance = null;
    }
  }
}

export function manageWashingAudio(isPlaying) {
  if (isPausedForSettings()) {
    if (washingAudioInstance) {
      try { washingAudioInstance.pause(); washingAudioInstance.currentTime = 0; } catch (e) {}
      washingAudioInstance = null;
    }
    return;
  }
  if (isPlaying) {
    if (!washingAudioInstance && SOUNDS.washing) {
      washingAudioInstance = SOUNDS.washing;
      washingAudioInstance.loop = true;
      playSound(washingAudioInstance);
    }
  } else if (washingAudioInstance) {
    try { washingAudioInstance.pause(); washingAudioInstance.currentTime = 0; } catch (e) {}
    washingAudioInstance = null;
  }
}

export function stopAllStationAudio() {
  manageSizzlingAudio(false);
  manageCuttingAudio(false);
  manageWashingAudio(false);
}

function returnStockItemWithFlags(stockId, isDirty, isGlowing, qty = 1) {
  if (!stockId) return;
  if (state.currentGameMode === 'sandbox') {
    if (isGlowing) {
      state.glowingStock[stockId] = (state.glowingStock[stockId] ?? 0) + qty;
      saveGlowingStock();
    }
    if (isDirty) {
      state.dirtyStock[stockId] = (state.dirtyStock[stockId] ?? 0) + qty;
      saveDirtyStock();
    }
    return;
  }
  state.ingredientStock[stockId] = (state.ingredientStock[stockId] ?? 0) + qty;
  saveStock();
  if (isDirty) {
    state.dirtyStock[stockId] = (state.dirtyStock[stockId] ?? 0) + qty;
    saveDirtyStock();
  }
  if (isGlowing) {
    state.glowingStock[stockId] = (state.glowingStock[stockId] ?? 0) + qty;
    saveGlowingStock();
  }
}

function triggerElementTransientClass(el, className, durationMs) {
  if (!el || !className) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  setTimeout(() => {
    el.classList.remove(className);
  }, durationMs);
}

function resolveGrillCharredSprite(config, rawId) {
  if (config?.cookedImage) return config.cookedImage;
  if (rawId === 'raw-egg' || rawId === 'egg') {
    return GRILLABLE_ITEMS['fried-egg']?.rawImage || 'fried-egg.png';
  }
  return config?.rawImage || '';
}

function buildGrillOilBubblesHtml() {
  let html = '';
  for (let i = 0; i < 8; i++) {
    const leftPct = 8 + i * 12 + (Math.random() * 5 - 2.5);
    const bottomPx = 1 + Math.round(Math.random() * 6);
    const size = Math.round(4 + Math.random() * 4);
    const delay = (Math.random() * 0.35).toFixed(2);
    html += `<div class="grill-oil-bubble" style="left: ${Math.max(4, Math.min(90, leftPct))}%; bottom: ${bottomPx}px; width: ${size}px; height: ${size}px; animation-delay: ${delay}s;"></div>`;
  }
  return html;
}

export function applyStationMobileResponsiveLayout() {
  const isMobile = window.innerWidth <= 900;
  const stationConfigs = [
    { id: 'grillCookingArea', slots: state.grillSlots },
    { id: 'boardCookingArea', slots: state.boardSlots },
    { id: 'sinkCookingArea', slots: state.sinkSlots }
  ];

  stationConfigs.forEach(({ id, slots }) => {
    const area = document.getElementById(id);
    if (!area) return;
    const slotCount = Array.isArray(slots) ? slots.length : (area.children.length || 3);

    if (isMobile) {
      Object.assign(area.style, {
        width: '100%', maxWidth: '100%', minWidth: '240px', boxSizing: 'border-box',
        display: 'grid', gridAutoFlow: 'column', gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
        gridTemplateColumns: '', gridAutoColumns: 'minmax(0, 1fr)', gap: '8px 14px',
        padding: '64px 52px 14px 52px'
      });
      area.querySelectorAll('.grill-slot').forEach(slot => {
        slot.style.gridColumn = '';
        slot.style.gridRow = '';
        slot.style.minWidth = '0';
        slot.style.width = '100%';
        slot.style.boxSizing = 'border-box';
      });
    } else if (slotCount >= 4) {
      const topCount = slotCount === 4 ? 2 : 3;
      const bottomCount = slotCount - topCount;
      Object.assign(area.style, {
        width: '', maxWidth: '', minWidth: '', boxSizing: '',
        display: 'grid',
        gridAutoFlow: 'row',
        gridTemplateRows: 'repeat(2, auto)',
        gridTemplateColumns: `repeat(${topCount * 2}, max-content)`,
        gridAutoColumns: '',
        gap: '12px 10px',
        alignContent: 'center',
        justifyContent: 'center',
        justifyItems: 'center',
        padding: '20px 18px'
      });

      const slotEls = Array.from(area.querySelectorAll('.grill-slot'));
      slotEls.forEach((slot, idx) => {
        slot.style.minWidth = '';
        slot.style.width = '';
        slot.style.boxSizing = '';
        if (idx < topCount) {
          slot.style.gridRow = '1';
          const startCol = idx * 2 + 1;
          slot.style.gridColumn = `${startCol} / span 2`;
        } else {
          slot.style.gridRow = '2';
          const bottomIdx = idx - topCount;
          if (topCount === 3 && bottomCount === 2) {
            const startCol = bottomIdx === 0 ? 2 : 4;
            slot.style.gridColumn = `${startCol} / span 2`;
          } else {
            const startCol = bottomIdx * 2 + 1;
            slot.style.gridColumn = `${startCol} / span 2`;
          }
        }
      });
    } else {
      Object.assign(area.style, {
        width: '', maxWidth: '', minWidth: '', boxSizing: '',
        display: '', gridAutoFlow: '', gridTemplateRows: '', gridTemplateColumns: '',
        gridAutoColumns: '', gap: '', padding: ''
      });
      area.querySelectorAll('.grill-slot').forEach(slot => {
        slot.style.gridColumn = '';
        slot.style.gridRow = '';
        slot.style.minWidth = '';
        slot.style.width = '';
        slot.style.boxSizing = '';
      });
    }
  });
}

// --- SINK ---
export function initSinkStructure() {
  syncStationSlotArraysToTargetCount();
  const area = document.getElementById('sinkCookingArea');
  if (!area) return;
  area.innerHTML = '';
  state.sinkSlots.forEach((_, index) => {
    const slotEl = document.createElement('div');
    slotEl.className = 'grill-slot';
    slotEl.dataset.index = index;
    slotEl.onclick = () => {
      if (state.isBinSelectMode) toggleSinkSlotSelectionForBin(index);
      else handleSinkSlotClick(index);
    };
    area.appendChild(slotEl);
  });
}

export function addToSink(unwashedId) {
  if (state.isPutAwayMode) callHook('setPutAwayMode', false, true);
  syncStationSlotArraysToTargetCount();
  const emptyIndex = state.sinkSlots.findIndex(slot => slot === null);
  if (emptyIndex === -1) { showToast('Sink is full!', '', 'warning'); return; }
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[unwashedId] = (state.ingredientStock[unwashedId] ?? 0) - 1;
    saveStock();
  }
  const instant = isInstantFinishActive();
  state.sinkSlots[emptyIndex] = {
    unwashedId,
    state: instant ? 'ready' : 'idle',
    startTime: null,
    notified: instant,
    isGlowing: false,
    isDirtyResult: false
  };
  playSound(SOUNDS.ingridients);
  saveSinkState();
  callHook('renderSinkUnwashedMenu');
  renderSink();
}

function startWashingSlot(index) {
  const slot = state.sinkSlots[index];
  if (!slot || slot.state !== 'idle') return;
  slot.state = 'washing';
  slot.startTime = Date.now();
  manageWashingAudio(true);
  saveSinkState();
  renderSink();
  callHook('tryStartStationMinigame', 'sink', index);
}

export function updateSinkLogic() {
  if (isPausedForSettings() || callHook('isMinigameActive')) {
    manageWashingAudio(false);
    return;
  }
  const now = Date.now();
  let needsSave = false;
  let activeWashingCount = 0;
  state.sinkSlots.forEach(slot => {
    if (!slot) return;
    if (slot.state === 'idle' && isInstantFinishActive()) {
      slot.state = 'ready'; slot.notified = true; needsSave = true; return;
    }
    if (slot.state === 'washing') {
      activeWashingCount++;
      const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
      if ((now - slot.startTime) / 1000 >= getActionDurationSeconds(config.washTime)) {
        slot.state = 'ready';
        if (!slot.notified) { playSound(SOUNDS.notification); slot.notified = true; }
        needsSave = true;
      }
    }
  });
  if (activeWashingCount === 0) manageWashingAudio(false);
  if (needsSave) saveSinkState();
}

function getSinkSlotProgress(slot) {
  if (!slot || slot.state !== 'washing') return 0;
  const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
  const duration = Math.max(0.05, getActionDurationSeconds(config.washTime));
  const refTime = isPausedForSettings() && typeof state.pausedAtTimestamp === 'number' ? state.pausedAtTimestamp : Date.now();
  return Math.min(100, (((refTime - slot.startTime) / 1000) / duration) * 100);
}

function collectSinkReadySlot(index) {
  const slot = state.sinkSlots[index];
  if (!slot || slot.state !== 'ready') return;
  const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
  const isDirtyRes = Boolean(slot.isDirtyResult);
  const isGlow = Boolean(slot.isGlowing);

  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[config.washedId] = (state.ingredientStock[config.washedId] ?? 0) + 1;
    saveStock();
  }
  if (isDirtyRes) {
    state.dirtyStock[config.washedId] = (state.dirtyStock[config.washedId] ?? 0) + 1;
    saveDirtyStock();
  }
  if (isGlow) {
    state.glowingStock[config.washedId] = (state.glowingStock[config.washedId] ?? 0) + 1;
    saveGlowingStock();
  }

  playSound(SOUNDS.buttons);
  callHook('logAction', 'stations', `Washed ${config.name} in Sink`);
  state.sinkSlots[index] = null;
  saveSinkState();
  callHook('renderSinkUnwashedMenu');
  callHook('renderSinkWashedInventory');
  renderSink();
}

function handleSinkSlotClick(index) {
  const slot = state.sinkSlots[index];
  if (!slot) return;
  if (slot.state === 'ready') {
    collectSinkReadySlot(index);
    return;
  }
  if (state.isPutAwayMode) {
    const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
    returnStockItemWithFlags(slot.unwashedId, false, Boolean(slot.isGlowing), 1);
    playSound(SOUNDS.buttons);
    callHook('logAction', 'stations', `Returned ${config?.name || slot.unwashedId} from Sink`);
    state.sinkSlots[index] = null;
    saveSinkState();
    callHook('renderSinkUnwashedMenu');
    callHook('renderSinkWashedInventory');
    renderSink();
    return;
  }
  if (slot.state === 'idle') startWashingSlot(index);
}

function toggleSinkSlotSelectionForBin(index) {
  if (!state.sinkSlots[index]) return;
  const pos = state.selectedSinkIndicesForBin.indexOf(index);
  if (pos > -1) state.selectedSinkIndicesForBin.splice(pos, 1);
  else state.selectedSinkIndicesForBin.push(index);
  renderSink();
}

export function renderSink() {
  updateSinkLogic();
  if (state.currentScreen !== 'sink') { callHook('updateStationNotificationDots'); return; }
  const area = document.getElementById('sinkCookingArea');
  if (!area || area.children.length !== state.sinkSlots.length) initSinkStructure();
  const slotElements = area.querySelectorAll('.grill-slot');
  let hasWashing = false;

  state.sinkSlots.forEach((slotData, index) => {
    const slotEl = slotElements[index];
    if (!slotEl) return;
    const isPutAwayTarget = Boolean(state.isPutAwayMode && slotData && slotData.state !== 'charred');
    slotEl.className = `grill-slot ${state.selectedSinkIndicesForBin.includes(index) ? 'selected-for-bin' : ''} ${isPutAwayTarget ? 'put-away-target' : ''}`;
    if (!slotData) {
      slotEl.innerHTML = '';
      slotEl.dataset.renderSig = '';
      return;
    }
    const config = SINK_WASHABLE_ITEMS[slotData.unwashedId];
    const glowClass = slotData.isGlowing ? 'orange-glow-item' : '';

    if (slotData.state === 'idle') {
      slotEl.innerHTML = `<div class="flip-badge" style="background:#42a5f5; color:#fff;">Wash!</div><div class="grill-item-wrapper"><img src="${config.rawImage}" class="grill-item unwashed-filter ${glowClass}"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
      slotEl.dataset.renderSig = `idle|${slotData.unwashedId}|${slotData.isGlowing}`;
    } else if (slotData.state === 'washing') {
      hasWashing = true;
      const progress = getSinkSlotProgress(slotData);
      const washAnimClass = !isPausedForSettings() ? 'sink-wash-work-anim' : '';
      const sig = `washing|${slotData.unwashedId}|${slotData.isGlowing}|${washAnimClass}`;
      if (slotEl.dataset.renderSig !== sig) {
        let bubblesHtml = '';
        for (let i = 0; i < 10; i++) {
          const leftPct = 6 + (i * 9.5) + (Math.random() * 4 - 2);
          const bottomPct = Math.random() * 20;
          const size = 5 + Math.random() * 7;
          const dy = -(45 + Math.random() * 55);
          bubblesHtml += `<div class="sink-bubble" style="left: ${Math.max(4, Math.min(92, leftPct))}%; bottom: ${bottomPct}%; width: ${size}px; height: ${size}px; animation-delay: ${(Math.random() * 0.7).toFixed(2)}s; --dy: ${dy.toFixed(0)}px;"></div>`;
        }
        slotEl.innerHTML = `<div class="grill-item-wrapper"><div class="sink-water-container"><img src="${config.rawImage}" class="grill-item unwashed-filter ${glowClass} ${washAnimClass}"><div class="sink-bubble-splash-container">${bubblesHtml}</div></div></div><div class="grill-progress-container"><div class="grill-progress-bar" style="width: ${progress}%"></div></div>`;
        slotEl.dataset.renderSig = sig;
      } else {
        const barEl = slotEl.querySelector('.grill-progress-bar');
        if (barEl) barEl.style.width = `${progress}%`;
      }
    } else if (slotData.state === 'ready') {
      const dirtyFilter = slotData.isDirtyResult ? 'unwashed-filter' : '';
      slotEl.innerHTML = `<div class="flip-badge" style="background:#689f38; color:#fff;">Collect!</div><div class="grill-item-wrapper"><img src="${config.washedImage}" class="grill-item ${dirtyFilter} ${glowClass}"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
      slotEl.dataset.renderSig = `ready|${slotData.unwashedId}|${slotData.isDirtyResult}|${slotData.isGlowing}`;
    }
  });

  if (!isPausedForSettings() && !callHook('isMinigameActive')) manageWashingAudio(hasWashing);
  applyStationMobileResponsiveLayout();
  callHook('updateStationNotificationDots');
  callHook('updatePutAwayButtonState');
}

// --- BOARD ---
export function initBoardStructure() {
  syncStationSlotArraysToTargetCount();
  const area = document.getElementById('boardCookingArea');
  if (!area) return;
  area.innerHTML = '';
  state.boardSlots.forEach((_, index) => {
    const slotEl = document.createElement('div');
    slotEl.className = 'grill-slot';
    slotEl.dataset.index = index;
    slotEl.onclick = () => {
      if (state.isBinSelectMode) toggleBoardSlotSelectionForBin(index);
      else handleBoardSlotClick(index);
    };
    area.appendChild(slotEl);
  });
}

export function addToBoard(produceKey) {
  if (state.isPutAwayMode) callHook('setPutAwayMode', false, true);
  syncStationSlotArraysToTargetCount();
  const emptyIndex = state.boardSlots.findIndex(slot => slot === null);
  if (emptyIndex === -1) { showToast('Board is full!', '', 'warning'); return; }
  const itemConfig = BOARD_PRODUCE_ITEMS[produceKey];
  if (!itemConfig) return;
  const consumed = consumeBoardProducePreferClean(itemConfig);
  if (!consumed) { showToast('Out of stock!', 'Buy more in shop.', 'warning'); return; }
  const instant = isInstantFinishActive();
  state.boardSlots[emptyIndex] = {
    produceKey,
    consumedStockId: consumed.consumedStockId || itemConfig.cleanUncutId,
    state: instant ? 'ready' : 'uncut',
    startTime: null,
    notified: instant,
    isDirty: Boolean(consumed.isDirty),
    isGlowing: Boolean(consumed.isGlowing),
    isSpoiled: false,
    yieldCount: 3
  };
  playSound(SOUNDS.ingridients);
  saveBoardState();
  callHook('renderBoardUncutMenu');
  renderBoard();
}

export function startCuttingSlot(index) {
  const slot = state.boardSlots[index];
  if (!slot || slot.state !== 'uncut') return;
  slot.state = 'cutting';
  slot.startTime = Date.now();
  if (cuttingAudioInstance) {
    try { cuttingAudioInstance.pause(); cuttingAudioInstance.currentTime = 0; } catch (e) {}
    cuttingAudioInstance = null;
  }
  if (SOUNDS.cutting) {
    cuttingAudioInstance = SOUNDS.cutting;
    cuttingAudioInstance.loop = false;
    cuttingAudioInstance.onended = () => { cuttingAudioInstance = null; };
    playSound(cuttingAudioInstance);
  } else {
    playSound(SOUNDS.chop);
  }
  saveBoardState();
  renderBoard();
  callHook('tryStartStationMinigame', 'board', index);
}

function getBoardItemConfig(slot) {
  if (!slot) return null;
  if (slot.produceKey && BOARD_PRODUCE_ITEMS[slot.produceKey]) return BOARD_PRODUCE_ITEMS[slot.produceKey];
  if (slot.uncutId) {
    const cleanName = slot.uncutId.replace('unwashed-uncut-', '').replace('uncut-', '');
    return BOARD_PRODUCE_ITEMS[cleanName] || null;
  }
  return null;
}

export function updateBoardLogic() {
  if (isPausedForSettings() || callHook('isMinigameActive')) return;
  const now = Date.now();
  let needsSave = false;
  state.boardSlots.forEach(slot => {
    if (!slot) return;
    if (slot.state === 'uncut' && isInstantFinishActive()) {
      slot.state = 'ready';
      slot.yieldCount = slot.yieldCount || 3;
      slot.notified = true;
      needsSave = true;
      return;
    }
    if (slot.state === 'cutting') {
      const config = getBoardItemConfig(slot);
      if (!config) return;
      if ((now - slot.startTime) / 1000 >= getActionDurationSeconds(config.cutTime)) {
        slot.state = 'ready';
        slot.yieldCount = slot.yieldCount || 3;
        if (!slot.notified) { playSound(SOUNDS.notification); slot.notified = true; }
        needsSave = true;
      }
    }
  });
  if (needsSave) saveBoardState();
}

function getBoardSlotProgress(slot) {
  if (!slot || slot.state !== 'cutting') return 0;
  const config = getBoardItemConfig(slot);
  if (!config) return 0;
  const duration = Math.max(0.05, getActionDurationSeconds(config.cutTime));
  const refTime = isPausedForSettings() && typeof state.pausedAtTimestamp === 'number' ? state.pausedAtTimestamp : Date.now();
  return Math.min(100, (((refTime - slot.startTime) / 1000) / duration) * 100);
}

function collectBoardReadySlot(index) {
  const slot = state.boardSlots[index];
  if (!slot || slot.state !== 'ready') return;
  const config = getBoardItemConfig(slot);
  if (!config) return;
  const yieldQty = slot.yieldCount || 3;

  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[config.slicedId] = (state.ingredientStock[config.slicedId] ?? 0) + yieldQty;
    saveStock();
  }
  if (slot.isDirty) {
    state.dirtyStock[config.slicedId] = (state.dirtyStock[config.slicedId] ?? 0) + yieldQty;
    saveDirtyStock();
  }
  if (slot.isGlowing) {
    state.glowingStock[config.slicedId] = (state.glowingStock[config.slicedId] ?? 0) + yieldQty;
    saveGlowingStock();
  }

  playSound(SOUNDS.buttons);
  callHook('trackQuestProgress', 'slice_items', 1);
  callHook('logAction', 'stations', `Sliced ${config.name} (x${yieldQty}) on Board`);
  state.boardSlots[index] = null;
  saveBoardState();
  callHook('renderBoardUncutMenu');
  callHook('renderBoardSlicedInventory');
  renderBoard();
}

function handleBoardSlotClick(index) {
  const slot = state.boardSlots[index];
  if (!slot) return;
  const config = getBoardItemConfig(slot);
  if (!config) return;
  if (slot.state === 'spoiled') {
    showToast('Spoiled produce!', 'Discard it in the bin.', 'error');
    return;
  }
  if (slot.state === 'ready') {
    collectBoardReadySlot(index);
    return;
  }
  if (state.isPutAwayMode) {
    const restoreId = slot.consumedStockId || (slot.isDirty && config.dirtyUncutId ? config.dirtyUncutId : config.cleanUncutId);
    const keepDirtyFlag = slot.isDirty && restoreId === config.cleanUncutId;
    returnStockItemWithFlags(restoreId, keepDirtyFlag, Boolean(slot.isGlowing), 1);
    playSound(SOUNDS.buttons);
    callHook('logAction', 'stations', `Returned ${config.name} from Board`);
    state.boardSlots[index] = null;
    saveBoardState();
    callHook('renderBoardUncutMenu');
    callHook('renderBoardSlicedInventory');
    renderBoard();
    return;
  }
  if (slot.state === 'uncut') startCuttingSlot(index);
}

function toggleBoardSlotSelectionForBin(index) {
  if (!state.boardSlots[index]) return;
  const pos = state.selectedBoardIndicesForBin.indexOf(index);
  if (pos > -1) state.selectedBoardIndicesForBin.splice(pos, 1);
  else state.selectedBoardIndicesForBin.push(index);
  renderBoard();
}

export function renderBoard() {
  updateBoardLogic();
  if (state.currentScreen !== 'board') { callHook('updateStationNotificationDots'); return; }
  const area = document.getElementById('boardCookingArea');
  if (!area || area.children.length !== state.boardSlots.length) initBoardStructure();
  const slotElements = area.querySelectorAll('.grill-slot');

  state.boardSlots.forEach((slotData, index) => {
    const slotEl = slotElements[index];
    if (!slotEl) return;
    const isPutAwayTarget = Boolean(state.isPutAwayMode && slotData && slotData.state !== 'charred');
    slotEl.className = `grill-slot ${state.selectedBoardIndicesForBin.includes(index) ? 'selected-for-bin' : ''} ${isPutAwayTarget ? 'put-away-target' : ''}`;
    if (!slotData) {
      slotEl.innerHTML = '';
      slotEl.dataset.renderSig = '';
      return;
    }
    const config = getBoardItemConfig(slotData);
    if (!config) return;
    const dirtyClass = slotData.isDirty ? 'unwashed-filter' : '';
    const glowClass = slotData.isGlowing ? 'orange-glow-item' : '';

    if (slotData.state === 'ready') {
      const yieldQty = slotData.yieldCount || 3;
      if (yieldQty === 1) {
        slotEl.innerHTML = `<div class="flip-badge" style="background:#689f38; color:#fff;">x1 Collect</div><div class="grill-item-wrapper"><img src="${config.slicedImage}" class="grill-item ${dirtyClass} ${glowClass}"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
      } else {
        slotEl.innerHTML = `<div class="flip-badge" style="background:#689f38; color:#fff;">x${yieldQty} Collect</div><div style="position:relative; width:100px; height:105px; display:flex; align-items:center; justify-content:center;"><img src="${config.slicedImage}" class="${dirtyClass} ${glowClass}" style="width:60px; height:60px; position:absolute; transform: translate(-18px, -12px) rotate(-15deg); object-fit:contain;"><img src="${config.slicedImage}" class="${dirtyClass} ${glowClass}" style="width:60px; height:60px; position:absolute; transform: translate(18px, -12px) rotate(15deg); object-fit:contain;"><img src="${config.slicedImage}" class="${dirtyClass} ${glowClass}" style="width:60px; height:60px; position:absolute; transform: translate(0px, 12px); object-fit:contain;"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
      }
      slotEl.dataset.renderSig = `ready|${slotData.produceKey}|${yieldQty}|${slotData.isDirty}|${slotData.isGlowing}`;
      return;
    }

    const extraHtml = slotData.state === 'uncut' ? `<div class="flip-badge" style="background:#8d6e63; color:#fff;">Chop!</div>` : '';
    const chopAnimClass = slotData.state === 'cutting' && !isPausedForSettings() ? 'board-chop-work-anim' : '';
    const progressPercent = getBoardSlotProgress(slotData);
    const sig = `${slotData.state}|${slotData.produceKey}|${slotData.isDirty}|${slotData.isGlowing}|${chopAnimClass}`;

    if (slotEl.dataset.renderSig !== sig) {
      const progressHtml = slotData.state === 'uncut'
        ? '<div class="grill-progress-container" style="visibility:hidden;"></div>'
        : `<div class="grill-progress-container"><div class="grill-progress-bar" style="width: ${progressPercent}%"></div></div>`;
      slotEl.innerHTML = `${extraHtml}<div class="grill-item-wrapper"><img src="${config.rawImage}" class="grill-item ${dirtyClass} ${glowClass} ${chopAnimClass}"></div>${progressHtml}`;
      slotEl.dataset.renderSig = sig;
    } else {
      const barEl = slotEl.querySelector('.grill-progress-bar');
      if (barEl) barEl.style.width = `${progressPercent}%`;
    }
  });

  applyStationMobileResponsiveLayout();
  callHook('updateStationNotificationDots');
  callHook('updatePutAwayButtonState');
}

// --- GRILL ---
export function addToGrill(rawId) {
  if (state.isPutAwayMode) callHook('setPutAwayMode', false, true);
  syncStationSlotArraysToTargetCount();
  const emptyIndex = state.grillSlots.findIndex(slot => slot === null);
  if (emptyIndex === -1) { showToast('Grill is full!', '', 'warning'); return; }
  const consumed = consumePreparedItemPreferClean(rawId);
  if (!consumed) { showToast('Out of stock!', 'Buy more in shop.', 'warning'); return; }

  const instant = isInstantFinishActive();
  state.grillSlots[emptyIndex] = {
    rawId,
    isDirty: Boolean(consumed.isDirty),
    isGlowing: Boolean(consumed.isGlowing),
    state: instant ? 'ready' : 'cooking',
    startTime: Date.now(),
    flipStartTime: null,
    burnStartTime: instant ? Date.now() : null,
    isFlipped: instant,
    notified: instant
  };
  playSound(SOUNDS.ingridients);
  saveGrillState();
  callHook('renderGrillIngredientsMenu');
  renderGrill();
  callHook('tryStartStationMinigame', 'grill', emptyIndex);
}

export function updateGrillLogic() {
  if (isPausedForSettings() || callHook('isMinigameActive')) {
    manageSizzlingAudio(false);
    return;
  }
  const now = Date.now();
  let needsSave = false;
  const instant = isInstantFinishActive();
  const noBurn = isNoBurnActive();

  state.grillSlots.forEach(slot => {
    if (!slot) return;
    if (slot.pendingBurnStartOnResume) {
      slot.burnStartTime = now;
      delete slot.pendingBurnStartOnResume;
      needsSave = true;
    }
    const config = GRILLABLE_ITEMS[slot.rawId];
    const cookTotal = getActionDurationSeconds(config.cookTime);
    const halfTime = Math.max(0.05, cookTotal / 2);
    const burnLimit = getBurnDurationSeconds(config.burnTime);
    const elapsed = (now - slot.startTime) / 1000;

    if (instant && slot.state !== 'ready' && slot.state !== 'charred') {
      slot.state = 'ready'; slot.isFlipped = true; slot.burnStartTime = now; slot.notified = true; needsSave = true;
    } else if (slot.state === 'cooking' && !slot.isFlipped) {
      if (config.needsFlip) {
        if (elapsed >= halfTime) { slot.state = 'needsFlip'; slot.burnStartTime = now; if (!slot.notified) { playSound(SOUNDS.notification); slot.notified = true; } needsSave = true; }
      } else if (elapsed >= cookTotal) {
        slot.state = 'ready'; slot.burnStartTime = now; if (!slot.notified) { playSound(SOUNDS.notification); slot.notified = true; } needsSave = true;
      }
    } else if (slot.state === 'needsFlip' && !noBurn && slot.burnStartTime && (now - slot.burnStartTime) / 1000 >= burnLimit) {
      slot.state = 'charred'; slot.isGlowing = false; slot.justBurned = true; playSound(SOUNDS.burnt); callHook('logAction', 'stations', `Burned ${config.name} on Grill`); showToast('Burnt!', `${config.name} turned into charcoal!`, 'error'); needsSave = true;
    } else if (slot.isFlipped && slot.state === 'cooking' && (now - slot.flipStartTime) / 1000 >= halfTime) {
      slot.state = 'ready'; slot.burnStartTime = now; if (!slot.notified) { playSound(SOUNDS.notification); slot.notified = true; } needsSave = true;
    } else if (slot.state === 'ready' && !noBurn && slot.burnStartTime && (now - slot.burnStartTime) / 1000 >= burnLimit) {
      slot.state = 'charred'; slot.isGlowing = false; slot.justBurned = true; playSound(SOUNDS.burnt); callHook('logAction', 'stations', `Burned ${config.name} on Grill`); showToast('Burnt!', `${config.name} turned into charcoal!`, 'error'); needsSave = true;
    }
  });
  if (needsSave) saveGrillState();
}

function getSlotProgress(slot) {
  if (!slot) return 0;
  const config = GRILLABLE_ITEMS[slot.rawId];
  const cookTotal = getActionDurationSeconds(config.cookTime);
  const halfTime = Math.max(0.05, cookTotal / 2);
  const burnLimit = getBurnDurationSeconds(config.burnTime);
  const now = isPausedForSettings() && typeof state.pausedAtTimestamp === 'number' ? state.pausedAtTimestamp : Date.now();
  const elapsed = (now - slot.startTime) / 1000;

  if (slot.state === 'ready') {
    if (isNoBurnActive() || !isFinite(burnLimit)) return 100;
    if (!slot.burnStartTime) return 100;
    const burnElapsed = Math.max(0, (now - slot.burnStartTime) / 1000);
    return Math.max(0, Math.min(100, 100 - (burnElapsed / burnLimit) * 100));
  }

  if (!config.needsFlip) {
    return Math.min(100, (elapsed / Math.max(0.05, cookTotal)) * 100);
  }
  if (slot.state === 'cooking' && !slot.isFlipped) return Math.min(100, (elapsed / halfTime) * 100);
  if (slot.state === 'needsFlip') {
    if (isNoBurnActive() || !isFinite(burnLimit)) return 100;
    const burnElapsed = slot.burnStartTime ? (now - slot.burnStartTime) / 1000 : 0;
    return Math.max(0, 100 - (burnElapsed / burnLimit) * 100);
  }
  if (slot.isFlipped) {
    const activeElapsed = slot.flipStartTime ? (now - slot.flipStartTime) / 1000 : cookTotal;
    return Math.min(100, (activeElapsed / halfTime) * 100);
  }
  return 0;
}

export function initGrillStructure() {
  syncStationSlotArraysToTargetCount();
  const area = document.getElementById('grillCookingArea');
  if (!area) return;
  area.innerHTML = '';
  state.grillSlots.forEach((_, index) => {
    const slotEl = document.createElement('div');
    slotEl.className = 'grill-slot';
    slotEl.dataset.index = index;
    slotEl.onclick = () => {
      if (state.isBinSelectMode) toggleGrillSlotSelectionForBin(index);
      else handleGrillSlotClick(index);
    };
    area.appendChild(slotEl);
  });
}

function toggleGrillSlotSelectionForBin(index) {
  if (!state.grillSlots[index]) return;
  const pos = state.selectedGrillIndicesForBin.indexOf(index);
  if (pos > -1) state.selectedGrillIndicesForBin.splice(pos, 1);
  else state.selectedGrillIndicesForBin.push(index);
  renderGrill();
}

export function renderGrill() {
  updateGrillLogic();
  if (state.currentScreen !== 'grill') { callHook('updateStationNotificationDots'); return; }
  const area = document.getElementById('grillCookingArea');
  if (!area || area.children.length !== state.grillSlots.length) initGrillStructure();
  let hasActiveCooking = false;
  const slotElements = area.querySelectorAll('.grill-slot');

  state.grillSlots.forEach((slotData, index) => {
    const slotEl = slotElements[index];
    if (!slotEl) return;
    const isPutAwayTarget = Boolean(state.isPutAwayMode && slotData && slotData.state !== 'charred');
    slotEl.className = `grill-slot ${state.selectedGrillIndicesForBin.includes(index) ? 'selected-for-bin' : ''} ${isPutAwayTarget ? 'put-away-target' : ''}`;
    if (!slotData) {
      slotEl.innerHTML = '';
      slotEl.dataset.renderSig = '';
      return;
    }
    if (slotData.state !== 'charred') hasActiveCooking = true;
    const config = GRILLABLE_ITEMS[slotData.rawId];
    let imgsrc = config.rawImage;
    let extraHtml = '';
    if (slotData.state === 'cooking') imgsrc = slotData.isFlipped ? config.flip2Image : config.rawImage;
    else if (slotData.state === 'needsFlip') { imgsrc = config.flip1Image; extraHtml = `<div class="flip-badge">Flip!</div>`; }
    else if (slotData.state === 'ready') { imgsrc = config.cookedImage; extraHtml = `<div class="flip-badge" style="background:#689f38; color:#fff;">Collect!</div>`; }
    else if (slotData.state === 'charred') imgsrc = resolveGrillCharredSprite(config, slotData.rawId);

    const progressPercent = getSlotProgress(slotData);
    const isBurnPhase = slotData.state === 'ready' || slotData.state === 'needsFlip';
    const hideBurnBarOnMaxSlowBurn = isBurnPhase && isNoBurnActive();
    const showProgressBar = slotData.state !== 'charred' && !hideBurnBarOnMaxSlowBurn;
    const isBurningBar = isBurnPhase && !hideBurnBarOnMaxSlowBurn;
    const stateFilterClass = slotData.state === 'charred' ? 'charred' : (slotData.isDirty ? 'unwashed-filter' : '');
    const glowClass = (slotData.state !== 'charred' && slotData.isGlowing) ? 'orange-glow-item' : '';
    const sizzleWorkClass = slotData.state !== 'charred' && !isPausedForSettings() ? 'grill-sizzle-work-anim' : '';
    const progressBarHtml = showProgressBar
      ? `<div class="grill-progress-container"><div class="grill-progress-bar ${isBurningBar ? 'burning' : ''}" style="width: ${progressPercent}%"></div></div>`
      : `<div class="grill-progress-container" style="visibility:hidden;"></div>`;

    const oilBubblesHtml = slotData.state !== 'charred' && !isPausedForSettings()
      ? `<div class="grill-oil-bubble-container">${buildGrillOilBubblesHtml()}</div>`
      : '';

    const structureSig = `${slotData.rawId}|${slotData.state}|${Boolean(slotData.isFlipped)}|${Boolean(slotData.isDirty)}|${Boolean(slotData.isGlowing)}|${showProgressBar}|${isBurningBar}|${Boolean(oilBubblesHtml)}|${sizzleWorkClass}`;

    if (slotEl.dataset.renderSig !== structureSig) {
      slotEl.innerHTML = `${extraHtml}<div class="grill-item-wrapper"><img src="${imgsrc}" class="grill-item ${stateFilterClass} ${glowClass} ${sizzleWorkClass}">${oilBubblesHtml}</div>${progressBarHtml}`;
      slotEl.dataset.renderSig = structureSig;
    } else {
      const barEl = slotEl.querySelector('.grill-progress-bar');
      if (barEl) barEl.style.width = `${progressPercent}%`;
    }

    const imgEl = slotEl.querySelector('.grill-item');
    if (imgEl && slotData.justFlipped) {
      triggerElementTransientClass(imgEl, 'grill-flip-anim', 460);
      slotData.justFlipped = false;
      saveGrillState();
    }
    if (imgEl && slotData.justBurned) {
      triggerElementTransientClass(imgEl, 'grill-burn-shake-anim', 420);
      slotData.justBurned = false;
      saveGrillState();
    }
  });

  if (!isPausedForSettings() && !callHook('isMinigameActive')) manageSizzlingAudio(hasActiveCooking);
  applyStationMobileResponsiveLayout();
  callHook('updateStationNotificationDots');
  callHook('updatePutAwayButtonState');
}

function collectGrillReadySlot(index) {
  const slot = state.grillSlots[index];
  if (!slot || slot.state !== 'ready') return;
  const config = GRILLABLE_ITEMS[slot.rawId];
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[config.cookedId] = (state.ingredientStock[config.cookedId] ?? 0) + 1;
    saveStock();
  }
  if (slot.isDirty) {
    state.dirtyStock[config.cookedId] = (state.dirtyStock[config.cookedId] ?? 0) + 1;
    saveDirtyStock();
  }
  if (slot.isGlowing) {
    state.glowingStock[config.cookedId] = (state.glowingStock[config.cookedId] ?? 0) + 1;
    saveGlowingStock();
  }
  playSound(SOUNDS.buttons);
  callHook('trackQuestProgress', 'cook_patties', 1);
  callHook('logAction', 'stations', `Cooked ${config.name} on Grill`);
  state.grillSlots[index] = null;
  saveGrillState();
  callHook('renderGrillIngredientsMenu');
  callHook('renderGrillCookedInventory');
  renderGrill();
}

function handleGrillSlotClick(index) {
  const slot = state.grillSlots[index];
  if (!slot) return;
  const config = GRILLABLE_ITEMS[slot.rawId];
  if (slot.state === 'ready') {
    collectGrillReadySlot(index);
    return;
  }
  if (state.isPutAwayMode) {
    if (slot.state === 'charred') {
      showToast("Can't be put away", '', 'warning');
      return;
    }
    returnStockItemWithFlags(slot.rawId, Boolean(slot.isDirty), Boolean(slot.isGlowing), 1);
    playSound(SOUNDS.buttons);
    callHook('logAction', 'stations', `Returned ${config?.name || slot.rawId} from Grill`);
    state.grillSlots[index] = null;
    saveGrillState();
    callHook('renderGrillIngredientsMenu');
    callHook('renderGrillCookedInventory');
    renderGrill();
    return;
  }
  if (slot.state === 'needsFlip' && config.needsFlip && !slot.isFlipped) {
    slot.isFlipped = true; slot.state = 'cooking'; slot.flipStartTime = Date.now(); slot.burnStartTime = null; slot.notified = false; slot.justFlipped = true;
    playSound(SOUNDS.buttons);
    saveGrillState();
    renderGrill();
  }
}

registerHook('initGrillStructure', initGrillStructure);
registerHook('renderGrill', renderGrill);
registerHook('initBoardStructure', initBoardStructure);
registerHook('renderBoard', renderBoard);
registerHook('initSinkStructure', initSinkStructure);
registerHook('renderSink', renderSink);
registerHook('stopAllStationAudio', stopAllStationAudio);
