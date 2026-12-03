import {
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS,
  ITEM_IMAGES,
  DISPLAY_NAMES,
  ITEM_PRICES
} from './config.js';
import {
  state,
  callHook,
  getTargetSlotCount,
  getGrillSpeedMultiplier,
  getBoardSpeedMultiplier,
  getSinkSpeedMultiplier,
  saveStock,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  saveBurgerStack,
  showToast
} from './state.js';
import { SOUNDS, playSound } from './audio.js';
import {
  tryTriggerMinigame,
  isMinigamePausingTimers,
  getGlowingItemBonusPerUnit
} from './minigames.js';

export const grillAudioMap = {};
export const boardAudioMap = {};
export const sinkAudioMap = {};

export function stopGrillAudio(slotIndex) {
  const audio = grillAudioMap[slotIndex];
  if (audio) {
    try { audio.pause(); audio.currentTime = 0; } catch (e) {}
    delete grillAudioMap[slotIndex];
  }
}

export function stopAllGrillAudio() {
  Object.keys(grillAudioMap).forEach(k => stopGrillAudio(Number(k)));
}

export function stopBoardAudio(slotIndex) {
  const audio = boardAudioMap[slotIndex];
  if (audio) {
    try { audio.pause(); audio.currentTime = 0; } catch (e) {}
    delete boardAudioMap[slotIndex];
  }
}

export function stopAllBoardAudio() {
  Object.keys(boardAudioMap).forEach(k => stopBoardAudio(Number(k)));
}

export function stopSinkAudio(slotIndex) {
  const audio = sinkAudioMap[slotIndex];
  if (audio) {
    try { audio.pause(); audio.currentTime = 0; } catch (e) {}
    delete sinkAudioMap[slotIndex];
  }
}

export function stopAllSinkAudio() {
  Object.keys(sinkAudioMap).forEach(k => stopSinkAudio(Number(k)));
}

export function stopAllStationAudio() {
  stopAllGrillAudio();
  stopAllBoardAudio();
  stopAllSinkAudio();
}

function getSafeStockCount(itemId) {
  const val = parseInt(state.ingredientStock[itemId], 10);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function addGlowingStock(itemId, amount = 1) {
  if (!itemId || amount <= 0) return;
  const cur = parseInt(state.glowingStock[itemId], 10) || 0;
  state.glowingStock[itemId] = cur + amount;
}

function consumeGlowingStock(itemId, amount = 1) {
  const cur = parseInt(state.glowingStock[itemId], 10) || 0;
  if (cur <= 0) return false;
  const next = Math.max(0, cur - amount);
  if (next === 0) delete state.glowingStock[itemId];
  else state.glowingStock[itemId] = next;
  return true;
}

export function initGrillStructure() {
  const grid = document.getElementById('grillSlotsGrid');
  if (!grid) return;
  const slotCount = getTargetSlotCount();
  if (!Array.isArray(state.grillSlots) || state.grillSlots.length !== slotCount) {
    const nextSlots = [];
    for (let i = 0; i < slotCount; i++) nextSlots.push(state.grillSlots?.[i] || null);
    state.grillSlots = nextSlots;
    saveGrillState();
  }
  grid.innerHTML = '';
  for (let i = 0; i < slotCount; i++) {
    const slotEl = document.createElement('div');
    slotEl.className = 'grill-slot';
    slotEl.id = `grillSlot-${i}`;
    slotEl.dataset.index = String(i);
    slotEl.innerHTML = `
      <span class="grill-slot-label">Slot ${i + 1}</span>
      <div class="grill-slot-content" id="grillSlotContent-${i}"></div>
      <div class="grill-progress-wrap" id="grillProgressWrap-${i}" style="display:none;">
        <div class="grill-progress-bar" id="grillProgressBar-${i}"></div>
      </div>
      <div class="grill-status-text" id="grillStatus-${i}">Empty</div>
      <div class="grill-slot-actions" id="grillActions-${i}"></div>
    `;
    grid.appendChild(slotEl);
  }
}

export function putItemOnGrill(rawId) {
  const config = GRILLABLE_ITEMS[rawId];
  if (!config) return;
  const slotCount = getTargetSlotCount();
  const emptyIdx = state.grillSlots.findIndex(s => !s);
  if (emptyIdx === -1) {
    showToast('Grill is full!', `All ${slotCount} grill slots are occupied.`, 'warning');
    return;
  }
  if (state.currentGameMode !== 'sandbox') {
    const currentCount = getSafeStockCount(rawId);
    if (currentCount <= 0) {
      showToast('Out of stock!', `No ${config.name} left in inventory.`, 'error');
      return;
    }
    state.ingredientStock[rawId] = currentCount - 1;
    saveStock();
  }
  state.grillSlots[emptyIdx] = {
    rawId,
    state: 'cooking',
    startTime: Date.now(),
    pausedElapsed: 0,
    isFlipped: false,
    burnStartTime: null,
    notified: false,
    hasOrangeGlow: false
  };
  saveGrillState();
  playSound(SOUNDS.add);
  callHook('renderGrillIngredientsMenu');
  renderGrill();
}

export function returnGrillSlotToStock(index) {
  const slot = state.grillSlots[index];
  if (!slot) return;
  if (slot.state === 'charred') {
    discardGrillSlot(index);
    return;
  }
  stopGrillAudio(index);
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[slot.rawId] = getSafeStockCount(slot.rawId) + 1;
    saveStock();
  }
  state.grillSlots[index] = null;
  saveGrillState();
  playSound(SOUNDS.remove);
  callHook('renderGrillIngredientsMenu');
  renderGrill();
}

export function flipGrillSlot(index) {
  const slot = state.grillSlots[index];
  if (!slot || slot.state !== 'ready' || slot.isFlipped) return;
  stopGrillAudio(index);
  const triggered = tryTriggerMinigame('grill', index);
  if (triggered) return;

  slot.isFlipped = true;
  slot.state = 'ready';
  slot.burnStartTime = Date.now();
  slot.notified = true;
  saveGrillState();
  playSound(SOUNDS.add);
  renderGrill();
}

export function collectGrillSlot(index) {
  const slot = state.grillSlots[index];
  if (!slot || slot.state !== 'ready') return;
  const config = GRILLABLE_ITEMS[slot.rawId];
  if (!config) {
    state.grillSlots[index] = null;
    saveGrillState();
    renderGrill();
    return;
  }
  if (config.requiresFlip && !slot.isFlipped) return;
  stopGrillAudio(index);
  const targetId = config.cookedId;
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[targetId] = getSafeStockCount(targetId) + 1;
    if (slot.hasOrangeGlow) {
      addGlowingStock(targetId, 1);
    }
    saveStock();
  }
  callHook('trackQuestProgress', 'cook_items', 1);
  state.grillSlots[index] = null;
  saveGrillState();
  playSound(SOUNDS.add);
  showToast('Cooked!', `${config.name}${slot.hasOrangeGlow ? ' ✨' : ''} added to inventory.`, 'success');
  callHook('renderGrillCookedInventory');
  renderGrill();
}

export function discardGrillSlot(index) {
  if (!state.grillSlots[index]) return;
  stopGrillAudio(index);
  state.grillSlots[index] = null;
  saveGrillState();
  playSound(SOUNDS.trash);
  renderGrill();
}

export function updateGrillLogic() {
  if (!Array.isArray(state.grillSlots)) return;
  const now = Date.now();
  let changed = false;
  const speedMult = getGrillSpeedMultiplier();

  state.grillSlots.forEach((slot, idx) => {
    if (!slot) return;
    const config = GRILLABLE_ITEMS[slot.rawId];
    if (!config) {
      stopGrillAudio(idx);
      state.grillSlots[idx] = null;
      changed = true;
      return;
    }

    if (slot.state === 'cooking') {
      if (isMinigamePausingTimers()) {
        if (typeof slot.lastTickAt === 'number') {
          slot.pausedElapsed = (slot.pausedElapsed || 0) + Math.max(0, now - slot.lastTickAt);
        }
        slot.lastTickAt = now;
        return;
      }
      if (typeof slot.lastTickAt === 'number') {
        const dt = Math.max(0, now - slot.lastTickAt);
        slot.pausedElapsed = (slot.pausedElapsed || 0) + dt * speedMult;
      } else {
        slot.pausedElapsed = Math.max(0, (now - (slot.startTime || now)) * speedMult);
      }
      slot.lastTickAt = now;

      if (slot.pausedElapsed >= config.cookDuration) {
        slot.state = 'ready';
        slot.burnStartTime = now;
        slot.lastBurnTickAt = now;
        changed = true;
        if (!slot.notified) {
          slot.notified = true;
          playSound(SOUNDS.notification);
          if (state.currentScreen === 'grill') {
            showToast('Ready to Flip / Collect!', `${config.name} is cooked!`, 'info');
          }
        }
      }
    } else if (slot.state === 'ready') {
      if (isMinigamePausingTimers()) {
        slot.lastBurnTickAt = now;
        return;
      }
      if (typeof slot.lastBurnTickAt === 'number') {
        const dt = Math.max(0, now - slot.lastBurnTickAt);
        slot.burnElapsed = (slot.burnElapsed || 0) + dt;
      } else {
        slot.burnElapsed = Math.max(0, now - (slot.burnStartTime || now));
      }
      slot.lastBurnTickAt = now;

      if (slot.burnElapsed >= config.burnDuration) {
        stopGrillAudio(idx);
        slot.state = 'charred';
        slot.hasOrangeGlow = false;
        changed = true;
        playSound(SOUNDS.burnt);
        if (state.currentScreen === 'grill') {
          showToast('Burnt!', `${config.name} turned into charcoal!`, 'error');
        }
      }
    }
  });

  if (changed) saveGrillState();
  if (state.currentScreen === 'grill') renderGrill();
}

export function renderGrill() {
  const slotCount = getTargetSlotCount();
  if (!Array.isArray(state.grillSlots) || state.grillSlots.length !== slotCount) {
    initGrillStructure();
  }
  const now = Date.now();
  for (let i = 0; i < slotCount; i++) {
    const slot = state.grillSlots[i];
    const slotEl = document.getElementById(`grillSlot-${i}`);
    const contentEl = document.getElementById(`grillSlotContent-${i}`);
    const progressWrap = document.getElementById(`grillProgressWrap-${i}`);
    const progressBar = document.getElementById(`grillProgressBar-${i}`);
    const statusEl = document.getElementById(`grillStatus-${i}`);
    const actionsEl = document.getElementById(`grillActions-${i}`);
    if (!slotEl || !contentEl || !progressWrap || !progressBar || !statusEl || !actionsEl) continue;

    slotEl.className = 'grill-slot';
    contentEl.innerHTML = '';
    actionsEl.innerHTML = '';

    if (!slot) {
      statusEl.innerText = 'Empty';
      progressWrap.style.display = 'none';
      continue;
    }

    const config = GRILLABLE_ITEMS[slot.rawId];
    if (!config) {
      statusEl.innerText = 'Empty';
      progressWrap.style.display = 'none';
      continue;
    }

    if (slot.hasOrangeGlow && slot.state !== 'charred') {
      slotEl.classList.add('minigame-glow');
    }

    const img = document.createElement('img');
    img.className = 'grill-item-img';
    if (slot.state === 'cooking') {
      slotEl.classList.add('cooking');
      img.src = config.rawImage;
      const elapsed = slot.pausedElapsed || 0;
      const pct = Math.min(100, Math.max(0, (elapsed / config.cookDuration) * 100));
      progressWrap.style.display = 'block';
      progressBar.style.width = `${pct}%`;
      progressBar.className = 'grill-progress-bar';
      const remSec = Math.max(0.1, ((config.cookDuration - elapsed) / 1000)).toFixed(1);
      statusEl.innerText = `Cooking... ${remSec}s`;
      const returnBtn = document.createElement('button');
      returnBtn.className = 'grill-btn grill-btn-return';
      returnBtn.innerText = '↩ Return';
      returnBtn.onclick = () => returnGrillSlotToStock(i);
      actionsEl.appendChild(returnBtn);
    } else if (slot.state === 'ready') {
      const needsFlipFirst = Boolean(config.requiresFlip && !slot.isFlipped);
      slotEl.classList.add(needsFlipFirst ? 'ready-flip' : 'ready-collect');
      img.src = slot.isFlipped || !config.requiresFlip ? config.cookedImage : config.rawImage;
      if (slot.isFlipped) img.classList.add('flipped');
      const burnElapsed = slot.burnElapsed || Math.max(0, now - (slot.burnStartTime || now));
      const burnPct = Math.min(100, Math.max(0, (burnElapsed / config.burnDuration) * 100));
      progressWrap.style.display = 'block';
      progressBar.style.width = `${100 - burnPct}%`;
      progressBar.className = 'grill-progress-bar burning';
      const burnRemSec = Math.max(0.1, ((config.burnDuration - burnElapsed) / 1000)).toFixed(1);
      if (needsFlipFirst) {
        statusEl.innerText = `Flip! (Burns in ${burnRemSec}s)`;
        const flipBtn = document.createElement('button');
        flipBtn.className = 'grill-btn grill-btn-flip';
        flipBtn.innerText = '🔄 Flip';
        flipBtn.onclick = () => flipGrillSlot(i);
        actionsEl.appendChild(flipBtn);
      } else {
        statusEl.innerText = `Ready! (Burns in ${burnRemSec}s)`;
        const collectBtn = document.createElement('button');
        collectBtn.className = 'grill-btn grill-btn-collect';
        collectBtn.innerText = '✅ Collect';
        collectBtn.onclick = () => collectGrillSlot(i);
        actionsEl.appendChild(collectBtn);
      }
      const returnBtn = document.createElement('button');
      returnBtn.className = 'grill-btn grill-btn-return';
      returnBtn.innerText = '↩ Return';
      returnBtn.onclick = () => returnGrillSlotToStock(i);
      actionsEl.appendChild(returnBtn);
    } else if (slot.state === 'charred') {
      slotEl.classList.add('charred');
      img.src = config.cookedImage;
      img.classList.add('charred-filter');
      progressWrap.style.display = 'none';
      statusEl.innerText = '🔥 Burnt / Charcoal!';
      const discardBtn = document.createElement('button');
      discardBtn.className = 'grill-btn grill-btn-discard';
      discardBtn.innerText = '🗑️ Discard';
      discardBtn.onclick = () => discardGrillSlot(i);
      actionsEl.appendChild(discardBtn);
    }
    contentEl.appendChild(img);
  }
}

export function initBoardStructure() {
  const grid = document.getElementById('boardSlotsGrid');
  if (!grid) return;
  const slotCount = getTargetSlotCount();
  if (!Array.isArray(state.boardSlots) || state.boardSlots.length !== slotCount) {
    const nextSlots = [];
    for (let i = 0; i < slotCount; i++) nextSlots.push(state.boardSlots?.[i] || null);
    state.boardSlots = nextSlots;
    saveBoardState();
  }
  grid.innerHTML = '';
  for (let i = 0; i < slotCount; i++) {
    const slotEl = document.createElement('div');
    slotEl.className = 'board-slot';
    slotEl.id = `boardSlot-${i}`;
    slotEl.dataset.index = String(i);
    slotEl.innerHTML = `
      <span class="board-slot-label">Board ${i + 1}</span>
      <div class="board-slot-content" id="boardSlotContent-${i}"></div>
      <div class="board-progress-wrap" id="boardProgressWrap-${i}" style="display:none;">
        <div class="board-progress-bar" id="boardProgressBar-${i}"></div>
      </div>
      <div class="board-status-text" id="boardStatus-${i}">Empty</div>
      <div class="board-slot-actions" id="boardActions-${i}"></div>
    `;
    grid.appendChild(slotEl);
  }
}

export function putItemOnBoard(produceKey) {
  const config = BOARD_PRODUCE_ITEMS[produceKey];
  if (!config) return;
  const slotCount = getTargetSlotCount();
  const emptyIdx = state.boardSlots.findIndex(s => !s);
  if (emptyIdx === -1) {
    showToast('Cutting board is full!', `All ${slotCount} board slots are occupied.`, 'warning');
    return;
  }
  if (state.currentGameMode !== 'sandbox') {
    const currentCount = getSafeStockCount(produceKey);
    if (currentCount <= 0) {
      showToast('Out of stock!', `No ${config.name} left in inventory.`, 'error');
      return;
    }
    state.ingredientStock[produceKey] = currentCount - 1;
    saveStock();
  }
  const dirtyCount = parseInt(state.dirtyStock[produceKey], 10) || 0;
  const wasDirty = state.currentGameMode !== 'sandbox' && dirtyCount > 0;
  if (wasDirty) {
    state.dirtyStock[produceKey] = Math.max(0, dirtyCount - 1);
    saveStock();
  }
  state.boardSlots[emptyIdx] = {
    produceKey,
    state: 'cutting',
    startTime: Date.now(),
    cutElapsed: 0,
    notified: false,
    isDirty: wasDirty,
    hasOrangeGlow: false,
    bonusYield: 0,
    isSpoiled: false,
    spoiledYield: 0
  };
  saveBoardState();
  playSound(SOUNDS.chop);
  callHook('renderBoardUncutMenu');
  renderBoard();
}

export function returnBoardSlotToStock(index) {
  const slot = state.boardSlots[index];
  if (!slot) return;
  stopBoardAudio(index);
  if (slot.isSpoiled) {
    discardBoardSlot(index);
    return;
  }
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[slot.produceKey] = getSafeStockCount(slot.produceKey) + 1;
    if (slot.isDirty) {
      state.dirtyStock[slot.produceKey] = (parseInt(state.dirtyStock[slot.produceKey], 10) || 0) + 1;
    }
    saveStock();
  }
  state.boardSlots[index] = null;
  saveBoardState();
  playSound(SOUNDS.remove);
  callHook('renderBoardUncutMenu');
  renderBoard();
}

export function collectBoardSlot(index) {
  const slot = state.boardSlots[index];
  if (!slot || slot.state !== 'ready') return;
  const config = BOARD_PRODUCE_ITEMS[slot.produceKey];
  if (!config) {
    state.boardSlots[index] = null;
    saveBoardState();
    renderBoard();
    return;
  }
  if (slot.isSpoiled) {
    discardBoardSlot(index);
    return;
  }
  stopBoardAudio(index);
  const totalAmount = 1 + (parseInt(slot.bonusYield, 10) || 0);
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[slot.produceKey] = getSafeStockCount(slot.produceKey) + totalAmount;
    if (slot.isDirty) {
      state.dirtyStock[slot.produceKey] = (parseInt(state.dirtyStock[slot.produceKey], 10) || 0) + totalAmount;
    }
    if (slot.hasOrangeGlow) {
      addGlowingStock(slot.produceKey, totalAmount);
    }
    saveStock();
  }
  callHook('trackQuestProgress', 'cut_items', totalAmount);
  state.boardSlots[index] = null;
  saveBoardState();
  playSound(SOUNDS.add);
  showToast('Sliced!', `${config.name}${totalAmount > 1 ? ` x${totalAmount}` : ''}${slot.hasOrangeGlow ? ' ✨' : ''} ready for burger!`, 'success');
  callHook('renderBoardSlicedInventory');
  renderBoard();
}

export function discardBoardSlot(index) {
  if (!state.boardSlots[index]) return;
  stopBoardAudio(index);
  state.boardSlots[index] = null;
  saveBoardState();
  playSound(SOUNDS.trash);
  renderBoard();
}

export function updateBoardLogic() {
  if (!Array.isArray(state.boardSlots)) return;
  const now = Date.now();
  let changed = false;
  const speedMult = getBoardSpeedMultiplier();

  state.boardSlots.forEach((slot, idx) => {
    if (!slot || slot.state !== 'cutting') return;
    const config = BOARD_PRODUCE_ITEMS[slot.produceKey];
    if (!config) {
      stopBoardAudio(idx);
      state.boardSlots[idx] = null;
      changed = true;
      return;
    }
    if (isMinigamePausingTimers()) {
      slot.lastTickAt = now;
      return;
    }
    if (typeof slot.lastTickAt === 'number') {
      const dt = Math.max(0, now - slot.lastTickAt);
      slot.cutElapsed = (slot.cutElapsed || 0) + dt * speedMult;
    } else {
      slot.cutElapsed = Math.max(0, (now - (slot.startTime || now)) * speedMult);
    }
    slot.lastTickAt = now;

    if (slot.cutElapsed >= config.cutDuration) {
      slot.state = 'ready';
      changed = true;
      if (!slot.notified) {
        slot.notified = true;
        const triggered = tryTriggerMinigame('board', idx);
        if (!triggered) {
          playSound(SOUNDS.notification);
          if (state.currentScreen === 'board') {
            showToast('Chopped!', `${config.name} is sliced and ready!`, 'info');
          }
        }
      }
    }
  });

  if (changed) saveBoardState();
  if (state.currentScreen === 'board') renderBoard();
}

export function renderBoard() {
  const slotCount = getTargetSlotCount();
  if (!Array.isArray(state.boardSlots) || state.boardSlots.length !== slotCount) {
    initBoardStructure();
  }
  for (let i = 0; i < slotCount; i++) {
    const slot = state.boardSlots[i];
    const slotEl = document.getElementById(`boardSlot-${i}`);
    const contentEl = document.getElementById(`boardSlotContent-${i}`);
    const progressWrap = document.getElementById(`boardProgressWrap-${i}`);
    const progressBar = document.getElementById(`boardProgressBar-${i}`);
    const statusEl = document.getElementById(`boardStatus-${i}`);
    const actionsEl = document.getElementById(`boardActions-${i}`);
    if (!slotEl || !contentEl || !progressWrap || !progressBar || !statusEl || !actionsEl) continue;

    slotEl.className = 'board-slot';
    contentEl.innerHTML = '';
    actionsEl.innerHTML = '';

    if (!slot) {
      statusEl.innerText = 'Empty';
      progressWrap.style.display = 'none';
      continue;
    }

    const config = BOARD_PRODUCE_ITEMS[slot.produceKey];
    if (!config) {
      statusEl.innerText = 'Empty';
      progressWrap.style.display = 'none';
      continue;
    }

    if (slot.hasOrangeGlow && !slot.isSpoiled) {
      slotEl.classList.add('minigame-glow');
    }

    const img = document.createElement('img');
    img.className = 'board-item-img';
    if (slot.isDirty) img.classList.add('unwashed-filter');

    if (slot.state === 'cutting') {
      slotEl.classList.add('cutting');
      img.src = config.rawImage;
      const elapsed = slot.cutElapsed || 0;
      const pct = Math.min(100, Math.max(0, (elapsed / config.cutDuration) * 100));
      progressWrap.style.display = 'block';
      progressBar.style.width = `${pct}%`;
      const remSec = Math.max(0.1, ((config.cutDuration - elapsed) / 1000)).toFixed(1);
      statusEl.innerText = `Chopping... ${remSec}s`;
      const returnBtn = document.createElement('button');
      returnBtn.className = 'board-btn board-btn-return';
      returnBtn.innerText = '↩ Return';
      returnBtn.onclick = () => returnBoardSlotToStock(i);
      actionsEl.appendChild(returnBtn);
    } else if (slot.state === 'ready') {
      if (slot.isSpoiled) {
        slotEl.classList.add('charred');
        img.src = config.rawImage;
        img.classList.add('charred-filter');
        progressWrap.style.display = 'none';
        statusEl.innerText = 'Spoiled! (1x, bin only)';
        const discardBtn = document.createElement('button');
        discardBtn.className = 'board-btn board-btn-discard';
        discardBtn.innerText = '🗑️ Bin';
        discardBtn.onclick = () => discardBoardSlot(i);
        actionsEl.appendChild(discardBtn);
      } else {
        slotEl.classList.add('ready');
        img.src = config.cutImage;
        progressWrap.style.display = 'none';
        const bonusTxt = slot.bonusYield ? ` (+${slot.bonusYield} bonus)` : '';
        statusEl.innerText = `Ready to Collect!${bonusTxt}`;
        const collectBtn = document.createElement('button');
        collectBtn.className = 'board-btn board-btn-collect';
        collectBtn.innerText = '✅ Collect';
        collectBtn.onclick = () => collectBoardSlot(i);
        const returnBtn = document.createElement('button');
        returnBtn.className = 'board-btn board-btn-return';
        returnBtn.innerText = '↩ Return';
        returnBtn.onclick = () => returnBoardSlotToStock(i);
        actionsEl.appendChild(collectBtn);
        actionsEl.appendChild(returnBtn);
      }
    }
    contentEl.appendChild(img);
  }
}

export function initSinkStructure() {
  const grid = document.getElementById('sinkSlotsGrid');
  if (!grid) return;
  const slotCount = getTargetSlotCount();
  if (!Array.isArray(state.sinkSlots) || state.sinkSlots.length !== slotCount) {
    const nextSlots = [];
    for (let i = 0; i < slotCount; i++) nextSlots.push(state.sinkSlots?.[i] || null);
    state.sinkSlots = nextSlots;
    saveSinkState();
  }
  grid.innerHTML = '';
  for (let i = 0; i < slotCount; i++) {
    const slotEl = document.createElement('div');
    slotEl.className = 'sink-slot';
    slotEl.id = `sinkSlot-${i}`;
    slotEl.dataset.index = String(i);
    slotEl.innerHTML = `
      <span class="sink-slot-label">Basin ${i + 1}</span>
      <div class="sink-slot-content" id="sinkSlotContent-${i}"></div>
      <div class="sink-progress-wrap" id="sinkProgressWrap-${i}" style="display:none;">
        <div class="sink-progress-bar" id="sinkProgressBar-${i}"></div>
      </div>
      <div class="sink-status-text" id="sinkStatus-${i}">Empty</div>
      <div class="sink-slot-actions" id="sinkActions-${i}"></div>
    `;
    grid.appendChild(slotEl);
  }
}

export function putItemInSink(unwashedId) {
  const config = SINK_WASHABLE_ITEMS[unwashedId];
  if (!config) return;
  const slotCount = getTargetSlotCount();
  const emptyIdx = state.sinkSlots.findIndex(s => !s);
  if (emptyIdx === -1) {
    showToast('Sink is full!', `All ${slotCount} sink basins are occupied.`, 'warning');
    return;
  }
  if (state.currentGameMode !== 'sandbox') {
    const dirtyCount = parseInt(state.dirtyStock[unwashedId], 10) || 0;
    const stockCount = getSafeStockCount(unwashedId);
    if (dirtyCount <= 0 || stockCount <= 0) {
      showToast('Nothing to wash!', `No dirty ${config.name} in sink queue.`, 'warning');
      return;
    }
    state.dirtyStock[unwashedId] = Math.max(0, dirtyCount - 1);
    state.ingredientStock[unwashedId] = Math.max(0, stockCount - 1);
    saveStock();
  }
  state.sinkSlots[emptyIdx] = {
    unwashedId,
    state: 'washing',
    startTime: Date.now(),
    washElapsed: 0,
    notified: false,
    hasOrangeGlow: false
  };
  saveSinkState();
  playSound(SOUNDS.add);
  callHook('renderSinkUnwashedMenu');
  renderSink();
}

export function returnSinkSlotToStock(index) {
  const slot = state.sinkSlots[index];
  if (!slot) return;
  stopSinkAudio(index);
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[slot.unwashedId] = getSafeStockCount(slot.unwashedId) + 1;
    state.dirtyStock[slot.unwashedId] = (parseInt(state.dirtyStock[slot.unwashedId], 10) || 0) + 1;
    saveStock();
  }
  state.sinkSlots[index] = null;
  saveSinkState();
  playSound(SOUNDS.remove);
  callHook('renderSinkUnwashedMenu');
  renderSink();
}

export function collectSinkSlot(index) {
  const slot = state.sinkSlots[index];
  if (!slot || slot.state !== 'ready') return;
  const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
  if (!config) {
    state.sinkSlots[index] = null;
    saveSinkState();
    renderSink();
    return;
  }
  stopSinkAudio(index);
  const washedId = config.washedId;
  if (state.currentGameMode !== 'sandbox') {
    state.ingredientStock[washedId] = getSafeStockCount(washedId) + 1;
    if (slot.hasOrangeGlow) {
      addGlowingStock(washedId, 1);
    }
    saveStock();
  }
  callHook('trackQuestProgress', 'wash_items', 1);
  state.sinkSlots[index] = null;
  saveSinkState();
  playSound(SOUNDS.add);
  showToast('Washed!', `${config.name}${slot.hasOrangeGlow ? ' ✨' : ''} is clean and ready!`, 'success');
  callHook('renderSinkWashedInventory');
  renderSink();
}

export function updateSinkLogic() {
  if (!Array.isArray(state.sinkSlots)) return;
  const now = Date.now();
  let changed = false;
  const speedMult = getSinkSpeedMultiplier();

  state.sinkSlots.forEach((slot, idx) => {
    if (!slot || slot.state !== 'washing') return;
    const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
    if (!config) {
      stopSinkAudio(idx);
      state.sinkSlots[idx] = null;
      changed = true;
      return;
    }
    if (isMinigamePausingTimers()) {
      slot.lastTickAt = now;
      return;
    }
    if (typeof slot.lastTickAt === 'number') {
      const dt = Math.max(0, now - slot.lastTickAt);
      slot.washElapsed = (slot.washElapsed || 0) + dt * speedMult;
    } else {
      slot.washElapsed = Math.max(0, (now - (slot.startTime || now)) * speedMult);
    }
    slot.lastTickAt = now;

    if (slot.washElapsed >= config.washDuration) {
      slot.state = 'ready';
      changed = true;
      if (!slot.notified) {
        slot.notified = true;
        const triggered = tryTriggerMinigame('sink', idx);
        if (!triggered) {
          playSound(SOUNDS.notification);
          if (state.currentScreen === 'sink') {
            showToast('Clean!', `${config.name} is washed and ready!`, 'info');
          }
        }
      }
    }
  });

  if (changed) saveSinkState();
  if (state.currentScreen === 'sink') renderSink();
}

export function renderSink() {
  const slotCount = getTargetSlotCount();
  if (!Array.isArray(state.sinkSlots) || state.sinkSlots.length !== slotCount) {
    initSinkStructure();
  }
  for (let i = 0; i < slotCount; i++) {
    const slot = state.sinkSlots[i];
    const slotEl = document.getElementById(`sinkSlot-${i}`);
    const contentEl = document.getElementById(`sinkSlotContent-${i}`);
    const progressWrap = document.getElementById(`sinkProgressWrap-${i}`);
    const progressBar = document.getElementById(`sinkProgressBar-${i}`);
    const statusEl = document.getElementById(`sinkStatus-${i}`);
    const actionsEl = document.getElementById(`sinkActions-${i}`);
    if (!slotEl || !contentEl || !progressWrap || !progressBar || !statusEl || !actionsEl) continue;

    slotEl.className = 'sink-slot';
    contentEl.innerHTML = '';
    actionsEl.innerHTML = '';

    if (!slot) {
      statusEl.innerText = 'Empty';
      progressWrap.style.display = 'none';
      continue;
    }

    const config = SINK_WASHABLE_ITEMS[slot.unwashedId];
    if (!config) {
      statusEl.innerText = 'Empty';
      progressWrap.style.display = 'none';
      continue;
    }

    if (slot.hasOrangeGlow) {
      slotEl.classList.add('minigame-glow');
    }

    const img = document.createElement('img');
    img.className = 'sink-item-img';
    if (slot.state === 'washing') {
      slotEl.classList.add('washing');
      img.src = config.rawImage;
      img.classList.add('unwashed-filter');
      const elapsed = slot.washElapsed || 0;
      const pct = Math.min(100, Math.max(0, (elapsed / config.washDuration) * 100));
      progressWrap.style.display = 'block';
      progressBar.style.width = `${pct}%`;
      const remSec = Math.max(0.1, ((config.washDuration - elapsed) / 1000)).toFixed(1);
      statusEl.innerText = `Washing... ${remSec}s`;
      const returnBtn = document.createElement('button');
      returnBtn.className = 'sink-btn sink-btn-return';
      returnBtn.innerText = '↩ Return';
      returnBtn.onclick = () => returnSinkSlotToStock(i);
      actionsEl.appendChild(returnBtn);
    } else if (slot.state === 'ready') {
      slotEl.classList.add('ready');
      img.src = config.washedImage;
      progressWrap.style.display = 'none';
      statusEl.innerText = 'Clean & Ready!';
      const collectBtn = document.createElement('button');
      collectBtn.className = 'sink-btn sink-btn-collect';
      collectBtn.innerText = '✅ Collect';
      collectBtn.onclick = () => collectSinkSlot(i);
      const returnBtn = document.createElement('button');
      returnBtn.className = 'sink-btn sink-btn-return';
      returnBtn.innerText = '↩ Return';
      returnBtn.onclick = () => returnSinkSlotToStock(i);
      actionsEl.appendChild(collectBtn);
      actionsEl.appendChild(returnBtn);
    }
    contentEl.appendChild(img);
  }
}

export function addIngredient(id, isRaw = false, rawId = null, isDirty = false) {
  if (state.isEating || state.isSqueezed) return;
  const effectiveRawId = rawId || id;
  let hasGlow = false;

  if (state.currentGameMode !== 'sandbox') {
    const stockVal = getSafeStockCount(id);
    if (stockVal <= 0) {
      showToast('Out of stock!', `${DISPLAY_NAMES[id] || id} is out of stock! Buy more in Shop.`, 'error');
      return;
    }
    state.ingredientStock[id] = stockVal - 1;
    hasGlow = consumeGlowingStock(id, 1);
    if (isDirty) {
      const dirtyVal = parseInt(state.dirtyStock[id], 10) || 0;
      if (dirtyVal > 0) {
        const nextDirty = dirtyVal - 1;
        if (nextDirty === 0) delete state.dirtyStock[id];
        else state.dirtyStock[id] = nextDirty;
      }
    }
    saveStock();
    callHook('renderIngredientsMenu');
    if (state.currentScreen === 'board') callHook('renderBoardSlicedInventory');
    if (state.currentScreen === 'sink') callHook('renderSinkWashedInventory');
  }

  const basePrice = ITEM_PRICES[id] || 2;
  const glowBonus = hasGlow ? getGlowingItemBonusPerUnit(basePrice) : 0;

  state.currentBurger.push({
    id,
    name: DISPLAY_NAMES[id] || id,
    src: isRaw && ITEM_IMAGES[effectiveRawId] ? ITEM_IMAGES[effectiveRawId] : ITEM_IMAGES[id],
    isRaw: Boolean(isRaw),
    rawId: isRaw ? effectiveRawId : null,
    isDirty: Boolean(isDirty),
    hasGlow,
    glowBonus
  });
  saveBurgerStack();
  playSound(SOUNDS.add);
  callHook('updateBurgerDisplay', true);
  callHook('checkSpecialCombos');
}

export function removeIngredient(index) {
  if (state.isEating || state.isSqueezed) return;
  if (index < 0 || index >= state.currentBurger.length) return;
  const removed = state.currentBurger[index];
  state.currentBurger.splice(index, 1);
  if (state.currentGameMode !== 'sandbox' && removed) {
    state.ingredientStock[removed.id] = getSafeStockCount(removed.id) + 1;
    if (removed.hasGlow) {
      addGlowingStock(removed.id, 1);
    }
    if (removed.isDirty) {
      state.dirtyStock[removed.id] = (parseInt(state.dirtyStock[removed.id], 10) || 0) + 1;
    }
    saveStock();
    callHook('renderIngredientsMenu');
    if (state.currentScreen === 'board') callHook('renderBoardSlicedInventory');
    if (state.currentScreen === 'sink') callHook('renderSinkWashedInventory');
  }
  saveBurgerStack();
  playSound(SOUNDS.remove);
  callHook('updateBurgerDisplay', false);
}

export function clearBurger(playAudio = true) {
  if (state.isEating || state.isSqueezed) return;
  if (state.currentBurger.length === 0) return;
  if (state.currentGameMode !== 'sandbox') {
    state.currentBurger.forEach(item => {
      state.ingredientStock[item.id] = getSafeStockCount(item.id) + 1;
      if (item.hasGlow) {
        addGlowingStock(item.id, 1);
      }
      if (item.isDirty) {
        state.dirtyStock[item.id] = (parseInt(state.dirtyStock[item.id], 10) || 0) + 1;
      }
    });
    saveStock();
    callHook('renderIngredientsMenu');
    if (state.currentScreen === 'board') callHook('renderBoardSlicedInventory');
    if (state.currentScreen === 'sink') callHook('renderSinkWashedInventory');
  }
  state.currentBurger = [];
  saveBurgerStack();
  if (playAudio) playSound(SOUNDS.trash);
  callHook('updateBurgerDisplay', false);
}
