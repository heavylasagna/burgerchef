import {
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  isSettingsModalOpen,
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
import { SOUNDS, playSound, pauseAllSfxForSettings, resumePausedSfxAfterSettings } from './audio.js';

let sizzlingAudioInstance = null;
let cuttingAudioInstance = null;
let washingAudioInstance = null;
const grillFlipAnimIndices = new Set();

export function manageSizzlingAudio(isActive) {
  if (isSettingsModalOpen()) {
    if (sizzlingAudioInstance) {
      try { sizzlingAudioInstance.pause(); } catch (e) {}
    }
    return;
  }
  if (isActive) {
    if (!sizzlingAudioInstance && SOUNDS.sizzling) {
      sizzlingAudioInstance = SOUNDS.sizzling;
      sizzlingAudioInstance.loop = true;
      playSound(sizzlingAudioInstance);
    } else if (sizzlingAudioInstance && sizzlingAudioInstance.paused) {
      const p = sizzlingAudioInstance.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } else if (sizzlingAudioInstance) {
    try { sizzlingAudioInstance.pause(); sizzlingAudioInstance.currentTime = 0; } catch (e) {}
    sizzlingAudioInstance = null;
  }
}

export function manageCuttingAudio(hasActiveCutting) {
  if (isSettingsModalOpen()) {
    if (cuttingAudioInstance) {
      try { cuttingAudioInstance.pause(); } catch (e) {}
    }
    return;
  }
  if (!hasActiveCutting && cuttingAudioInstance) {
    try { cuttingAudioInstance.pause(); cuttingAudioInstance.currentTime = 0; } catch (e) {}
    cuttingAudioInstance = null;
  }
}

export function manageWashingAudio(isPlaying) {
  if (isSettingsModalOpen()) {
    if (washingAudioInstance) {
      try { washingAudioInstance.pause(); } catch (e) {}
    }
    return;
  }
  if (isPlaying) {
    if (!washingAudioInstance && SOUNDS.washing) {
      washingAudioInstance = SOUNDS.washing;
      washingAudioInstance.loop = true;
      playSound(washingAudioInstance);
    } else if (washingAudioInstance && washingAudioInstance.paused) {
      const p = washingAudioInstance.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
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

export function pauseStationsForSettings() {
  pauseAllSfxForSettings();
  if (sizzlingAudioInstance) {
    try { sizzlingAudioInstance.pause(); } catch (e) {}
  }
  if (cuttingAudioInstance) {
    try { cuttingAudioInstance.pause(); } catch (e) {}
  }
  if (washingAudioInstance) {
    try { washingAudioInstance.pause(); } catch (e) {}
  }
}

export function resumeStationsAfterSettings(deltaMs) {
  const safeDelta = Math.max(0, Number(deltaMs) || 0);
  if (safeDelta > 0) {
    let grillChanged = false;
    state.grillSlots.forEach(slot => {
      if (!slot) return;
      if (typeof slot.startTime === 'number') slot.startTime += safeDelta;
      if (typeof slot.flipStartTime === 'number') slot.flipStartTime += safeDelta;
      if (typeof slot.burnStartTime === 'number') slot.burnStartTime += safeDelta;
      grillChanged = true;
    });
    if (grillChanged) saveGrillState();

    let boardChanged = false;
    state.boardSlots.forEach(slot => {
      if (!slot) return;
      if (typeof slot.startTime === 'number') slot.startTime += safeDelta;
      boardChanged = true;
    });
    if (boardChanged) saveBoardState();

    let sinkChanged = false;
    state.sinkSlots.forEach(slot => {
      if (!slot) return;
      if (typeof slot.startTime === 'number') slot.startTime += safeDelta;
      sinkChanged = true;
    });
    if (sinkChanged) saveSinkState();
  }

  resumePausedSfxAfterSettings();

  if (!callHook('isMinigameActive')) {
    const hasGrillActive = state.grillSlots.some(s => s && s.state !== 'charred');
    const hasSinkWashing = state.currentScreen === 'sink' && state.sinkSlots.some(s => s && s.state === 'washing');
    if (hasGrillActive) {
      if (sizzlingAudioInstance && sizzlingAudioInstance.paused) {
        const p = sizzlingAudioInstance.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        manageSizzlingAudio(true);
      }
    }
    if (hasSinkWashing) {
      if (washingAudioInstance && washingAudioInstance.paused) {
        const p = washingAudioInstance.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        manageWashingAudio(true);
      }
    }
    if (cuttingAudioInstance && cuttingAudioInstance.paused) {
      const p = cuttingAudioInstance.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }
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

function getDesktopSlotLayout(count) {
  if (count === 3) return { cols: 3, rows: 1 };
  if (count === 4) return { cols: 2, rows: 2 };
  if (count === 5) return { cols: 3, rows: 2 };
  return { cols: 3, rows: 2 };
}

export function applyStationMobileResponsiveLayout() {
  const isMobile = window.innerWidth <= 900;
  ['grillCookingArea', 'boardCookingArea', 'sinkCookingArea'].forEach(id => {
    const area = document.getElementById(id);
    if (!area) return;
    const slotCount = area.querySelectorAll('.grill-slot').length || 3;

    if (isMobile) {
      Object.assign(area.style, {
        width: '100%', maxWidth: '100%', minWidth: '240px', boxSizing: 'border-box',
        display: 'grid', gridAutoFlow: 'column', gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
        gridTemplateColumns: '', gridAutoColumns: 'minmax(0, 1fr)', gap: '8px 14px',
        padding: '64px 52px 14px 52px'
      });
      area.querySelectorAll('.grill-slot').forEach(slot => {
        slot.style.minWidth = '0';
        slot.style.width = '100%';
        slot.style.height = '';
        slot.style.boxSizing = 'border-box';
        slot.style.gridColumn = '';
        slot.style.gridRow = '';
      });
    } else {
      const { cols, rows } = getDesktopSlotLayout(slotCount);
      Object.assign(area.style, {
        width: '100%',
        maxWidth: '780px',
        minWidth: '280px',
        boxSizing: 'border-box',
        display: 'grid',
        gridAutoFlow: 'row',
        gridTemplateColumns: `repeat(${cols}, minmax(150px, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(145px, 1fr))`,
        gridAutoColumns: '',
        gap: '16px 22px',
        padding: '24px 28px',
        justifyContent: 'center',
        alignContent: 'center'
      });

      const slots = Array.from(area.querySelectorAll('.grill-slot'));
      slots.forEach((slot, idx) => {
        slot.style.minWidth = '150px';
        slot.style.width = '100%';
        slot.style.minHeight = '145px';
        slot.style.boxSizing = 'border-box';
        if (slotCount === 5 && idx === 3) {
          slot.style.gridColumn = '1 / 2';
          slot.style.gridRow = '2';
        } else if (slotCount === 5 && idx === 4) {
          slot.style.gridColumn = '2 / 3';
          slot.style.gridRow = '2';
        } else {
          slot.style.gridColumn = '';
          slot.style.gridRow = '';
        }
        const img = slot.querySelector('.grill-item');
        if (img) {
          img.style.width = '96px';
          img.style.height = '96px';
        }
      });
    }
  });
}

function spawnGrillOilSplashes(containerEl, count = 4) {
  if (!containerEl || isSettingsModalOpen()) return;
  for (let i = 0; i < count; i++) {
    const drop = document.createElement('div');
    drop.className = 'oil-splash-drop';
    const angle = Math.random() * Math.PI * 2;
    const dist = 16 + Math.random() * 26;
    drop.style.left = `${30 + Math.random() * 40}%`;
    drop.style.top = `${35 + Math.random() * 35}%`;
    drop.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    drop.style.setProperty('--dy', `${(Math.sin(angle) * dist - 8).toFixed(1)}px`);
    const size = 4 + Math.floor(Math.random() * 5);
    drop.style.width = `${size}px`;
    drop.style.height = `${size}px`;
    containerEl.appendChild(drop);
    setTimeout(() => drop.remove(), 550);
  }
}

function updateGrillOilSplashes() {
  if (state.currentScreen !== 'grill' || isSettingsModalOpen() || callHook('isMinigameActive')) return;
  state.grillSlots.forEach((slotData, index) => {
    if (!slotData || slotData.state === 'charred') return;
    const splashEl = document.getElementById(`splash-container-${index}`);
    if (!splashEl) return;
    if (Math.random() < 0.55) {
      spawnGrillOilSplashes(splashEl, 2 + Math.floor(Math.random() * 2));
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
  if (isSettingsModalOpen()) {
    manageWashingAudio(false);
    return;
  }
  if (callHook('isMinigameActive')) {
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
  return Math.min(100, (((Date.now() - slot.startTime) / 1000) / duration) * 100);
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
    returnStockItemWithFlags(slot.unwashedId, false, Boolean(slot.isGlowing), 1);
    playSound(SOUNDS.buttons);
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
    const isPutAwayTarget = state.isPutAwayMode && slotData && slotData.state !== 'ready';
    slotEl.className = `grill-slot ${state.selectedSinkIndicesForBin.includes(index) ? 'selected-for-bin' : ''} ${isPutAwayTarget ? 'put-away-target' : ''}`;
    if (!slotData) { slotEl.innerHTML = ''; return; }
    const config = SINK_WASHABLE_ITEMS[slotData.unwashedId];
    const glowClass = slotData.isGlowing ? 'orange-glow-item' : '';

    if (slotData.state === 'idle') {
      slotEl.innerHTML = `<div class="flip-badge" style="background:#42a5f5; color:#fff;">Wash!</div><div class="grill-item-wrapper"><img src="${config.rawImage}" class="grill-item unwashed-filter ${glowClass}"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
    } else if (slotData.state === 'washing') {
      hasWashing = true;
      const progress = getSinkSlotProgress(slotData);
      let bubblesHtml = '';
      for (let i = 0; i < 6; i++) {
        bubblesHtml += `<div class="sink-bubble" style="left: ${10 + Math.random() * 80}px; width: ${5 + Math.random() * 6}px; height: ${5 + Math.random() * 6}px; animation-delay: ${Math.random() * 0.5}s; --dy: ${-(15 + Math.random() * 15)}px;"></div>`;
      }
      slotEl.innerHTML = `<div class="grill-item-wrapper"><div class="sink-water-container"><img src="${config.rawImage}" class="grill-item unwashed-filter ${glowClass}"><div class="sink-bubble-splash-container">${bubblesHtml}</div></div></div><div class="grill-progress-container"><div class="grill-progress-bar" style="width: ${progress}%"></div></div>`;
    } else if (slotData.state === 'ready') {
      const dirtyFilter = slotData.isDirtyResult ? 'unwashed-filter' : '';
      slotEl.innerHTML = `<div class="flip-badge ready-pulse" style="background:#689f38; color:#fff;">Collect!</div><div class="grill-item-wrapper"><img src="${config.washedImage}" class="grill-item ${dirtyFilter} ${glowClass}"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
    }
  });

  if (!callHook('isMinigameActive') && !isSettingsModalOpen()) manageWashingAudio(hasWashing);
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
  if (isSettingsModalOpen() || callHook('isMinigameActive')) return;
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
  return Math.min(100, (((Date.now() - slot.startTime) / 1000) / duration) * 100);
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
    const isPutAwayTarget = state.isPutAwayMode && slotData && slotData.state !== 'ready' && slotData.state !== 'spoiled';
    slotEl.className = `grill-slot ${state.selectedBoardIndicesForBin.includes(index) ? 'selected-for-bin' : ''} ${isPutAwayTarget ? 'put-away-target' : ''}`;
    if (!slotData) { slotEl.innerHTML = ''; return; }
    const config = getBoardItemConfig(slotData);
    if (!config) return;
    const dirtyClass = slotData.isDirty ? 'unwashed-filter' : '';
    const glowClass = slotData.isGlowing ? 'orange-glow-item' : '';

    if (slotData.state === 'ready') {
      const yieldQty = slotData.yieldCount || 3;
      if (yieldQty === 1) {
        slotEl.innerHTML = `<div class="flip-badge ready-pulse" style="background:#689f38; color:#fff;">x1 Collect</div><div class="grill-item-wrapper"><img src="${config.slicedImage}" class="grill-item ${dirtyClass} ${glowClass}"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
      } else {
        slotEl.innerHTML = `<div class="flip-badge ready-pulse" style="background:#689f38; color:#fff;">x${yieldQty} Collect</div><div style="position:relative; width:100px; height:105px; display:flex; align-items:center; justify-content:center;"><img src="${config.slicedImage}" class="${dirtyClass} ${glowClass}" style="width:60px; height:60px; position:absolute; transform: translate(-18px, -12px) rotate(-15deg); object-fit:contain;"><img src="${config.slicedImage}" class="${dirtyClass} ${glowClass}" style="width:60px; height:60px; position:absolute; transform: translate(18px, -12px) rotate(15deg); object-fit:contain;"><img src="${config.slicedImage}" class="${dirtyClass} ${glowClass}" style="width:60px; height:60px; position:absolute; transform: translate(0px, 12px); object-fit:contain;"></div><div class="grill-progress-container" style="visibility:hidden;"></div>`;
      }
      return;
    }

    const extraHtml = slotData.state === 'uncut' ? `<div class="flip-badge" style="background:#8d6e63; color:#fff;">Chop!</div>` : '';
    const progressPercent = getBoardSlotProgress(slotData);
    const progressHtml = slotData.state === 'uncut'
      ? '<div class="grill-progress-container" style="visibility:hidden;"></div>'
      : `<div class="grill-progress-container"><div class="grill-progress-bar" style="width: ${progressPercent}%"></div></div>`;

    slotEl.innerHTML = `${extraHtml}<div class="grill-item-wrapper"><img src="${config.rawImage}" class="grill-item ${dirtyClass} ${glowClass}"></div>${progressHtml}`;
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
  if (isSettingsModalOpen()) {
    manageSizzlingAudio(false);
    return;
  }
  if (callHook('isMinigameActive')) {
    manageSizzlingAudio(false);
    return;
  }
  const now = Date.now();
  let needsSave = false;
  const instant = isInstantFinishActive();
  const noBurn = isNoBurnActive();

  state.grillSlots.forEach((slot, idx) => {
    if (!slot) return;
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
      slot.state = 'charred'; slot.isGlowing = false; grillFlipAnimIndices.delete(idx); playSound(SOUNDS.burnt); showToast('Burnt!', `${config.name} turned into charcoal!`, 'error'); needsSave = true;
    } else if (slot.isFlipped && slot.state === 'cooking' && (now - slot.flipStartTime) / 1000 >= halfTime) {
      slot.state = 'ready'; slot.burnStartTime = now; if (!slot.notified) { playSound(SOUNDS.notification); slot.notified = true; } needsSave = true;
    } else if (slot.state === 'ready' && !noBurn && slot.burnStartTime && (now - slot.burnStartTime) / 1000 >= burnLimit) {
      slot.state = 'charred'; slot.isGlowing = false; grillFlipAnimIndices.delete(idx); playSound(SOUNDS.burnt); showToast('Burnt!', `${config.name} turned into charcoal!`, 'error'); needsSave = true;
    }
  });
  if (needsSave) saveGrillState();
  updateGrillOilSplashes();
}

function getSlotProgress(slot) {
  if (!slot) return 0;
  const config = GRILLABLE_ITEMS[slot.rawId];
  const cookTotal = getActionDurationSeconds(config.cookTime);
  const halfTime = Math.max(0.05, cookTotal / 2);
  const burnLimit = getBurnDurationSeconds(config.burnTime);
  const now = Date.now();
  const elapsed = (now - slot.startTime) / 1000;

  if (!config.needsFlip) {
    if (slot.state === 'ready') {
      if (isNoBurnActive() || !isFinite(burnLimit)) return 100;
      const burnElapsed = slot.burnStartTime ? (now - slot.burnStartTime) / 1000 : 0;
      return Math.max(0, 100 - (burnElapsed / burnLimit) * 100);
    }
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
    if (slot.state === 'ready') {
      if (isNoBurnActive() || !isFinite(burnLimit)) return 100;
      const burnElapsed = slot.burnStartTime ? (now - slot.burnStartTime) / 1000 : 0;
      return Math.max(0, 100 - (burnElapsed / burnLimit) * 100);
    }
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
    const isPutAwayTarget = state.isPutAwayMode && slotData && slotData.state !== 'ready' && slotData.state !== 'charred';
    slotEl.className = `grill-slot ${state.selectedGrillIndicesForBin.includes(index) ? 'selected-for-bin' : ''} ${isPutAwayTarget ? 'put-away-target' : ''}`;
    if (!slotData) { slotEl.innerHTML = ''; return; }
    if (slotData.state !== 'charred') hasActiveCooking = true;
    const config = GRILLABLE_ITEMS[slotData.rawId];
    let imgsrc = config.rawImage;
    let extraHtml = '';
    if (slotData.state === 'cooking') imgsrc = slotData.isFlipped ? config.flip2Image : config.rawImage;
    else if (slotData.state === 'needsFlip') { imgsrc = config.flip1Image; extraHtml = `<div class="flip-badge">Flip!</div>`; }
    else if (slotData.state === 'ready') { imgsrc = config.cookedImage; extraHtml = `<div class="flip-badge ready-pulse" style="background:#689f38; color:#fff;">Collect!</div>`; }
    else if (slotData.state === 'charred') imgsrc = config.cookedImage;

    const progressPercent = getSlotProgress(slotData);
    const isBurnPhase = slotData.state === 'ready' || slotData.state === 'needsFlip';
    const hideBurnBarOnMaxSlowBurn = isBurnPhase && isNoBurnActive();
    const showProgressBar = slotData.state !== 'charred' && !hideBurnBarOnMaxSlowBurn;
    const isBurningBar = isBurnPhase && !hideBurnBarOnMaxSlowBurn;
    const stateFilterClass = slotData.state === 'charred' ? 'charred burn-flash-shake' : (slotData.isDirty ? 'unwashed-filter' : '');
    const glowClass = (slotData.state !== 'charred' && slotData.isGlowing) ? 'orange-glow-item' : '';
    const flipAnimClass = grillFlipAnimIndices.has(index) ? 'grill-flip-anim' : '';
    const progressBarHtml = showProgressBar
      ? `<div class="grill-progress-container"><div class="grill-progress-bar ${isBurningBar ? 'burning' : ''}" style="width: ${progressPercent}%"></div></div>`
      : `<div class="grill-progress-container" style="visibility:hidden;"></div>`;

    slotEl.innerHTML = `${extraHtml}<div class="grill-item-wrapper"><img src="${imgsrc}" class="grill-item ${stateFilterClass} ${glowClass} ${flipAnimClass}"><div class="oil-splash-container" id="splash-container-${index}"></div></div>${progressBarHtml}`;
    if (grillFlipAnimIndices.has(index)) {
      grillFlipAnimIndices.delete(index);
      setTimeout(() => {
        const img = slotEl.querySelector('.grill-item');
        if (img) img.classList.remove('grill-flip-anim');
      }, 460);
    }
    if (slotData.state !== 'charred' && !isSettingsModalOpen()) {
      const splashEl = document.getElementById(`splash-container-${index}`);
      if (splashEl && splashEl.children.length === 0) {
        spawnGrillOilSplashes(splashEl, 3);
      }
    }
  });

  if (!callHook('isMinigameActive') && !isSettingsModalOpen()) manageSizzlingAudio(hasActiveCooking);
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
    state.grillSlots[index] = null;
    saveGrillState();
    callHook('renderGrillIngredientsMenu');
    callHook('renderGrillCookedInventory');
    renderGrill();
    return;
  }
  if (slot.state === 'needsFlip' && config.needsFlip && !slot.isFlipped) {
    slot.isFlipped = true; slot.state = 'cooking'; slot.flipStartTime = Date.now(); slot.burnStartTime = null; slot.notified = false;
    grillFlipAnimIndices.add(index);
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
registerHook('pauseStationsForSettings', pauseStationsForSettings);
registerHook('resumeStationsAfterSettings', resumeStationsAfterSettings);
