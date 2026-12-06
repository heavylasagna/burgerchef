import {
  ITEM_NAMES,
  ITEM_IMAGES,
  ASSEMBLY_CATEGORIES,
  GRILL_RAW_ITEMS,
  GRILL_COOKED_ITEMS,
  RAW_ITEM_IMAGES,
  BOARD_UNCUT_ITEMS,
  BOARD_SLICED_ITEMS,
  SINK_UNWASHED_ITEMS,
  SINK_WASHED_ITEMS
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  getTargetSlotCount,
  syncStationSlotArraysToTargetCount,
  getActionDurationSeconds,
  isInstantFinishActive,
  getBurnDurationSeconds,
  isNoBurnActive,
  consumeStockUnitWithPriority,
  consumeBoardProducePreferClean,
  addProducedItemToStock,
  consumePreparedItemPreferClean,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  showToast,
  recordStatEvent
} from './state.js';
import { SOUNDS, playSound } from './audio.js';
import {
  handlePutAwaySlotClick,
  positionServeButtonOnMobile,
  updateStationNotificationDots
} from './assembly.js';
import { openMinigame } from './minigames.js';

registerHook('saveGrillState', saveGrillState);
registerHook('saveBoardState', saveBoardState);
registerHook('saveSinkState', saveSinkState);

let selectedGrillRawCategory = 'all';
let selectedGrillCookedCategory = 'all';
let selectedBoardUncutCategory = 'all';
let selectedBoardSlicedCategory = 'all';
let selectedSinkUnwashedCategory = 'all';
let selectedSinkWashedCategory = 'all';

function getCategoryTabsHtml(callbackName, activeCat) {
  return `
    <div class="panel-category-tabs" id="cat-tabs-${callbackName}">
      ${ASSEMBLY_CATEGORIES.map(c => `
        <button class="panel-tab-btn ${activeCat === c.id ? 'active' : ''}" onclick="handleTabClick('${callbackName}', '${c.id}')">${c.name}</button>
      `).join('')}
    </div>
  `;
}

function matchesCategory(itemId, catId) {
  if (catId === 'all') return true;
  const cat = ASSEMBLY_CATEGORIES.find(c => c.id === catId);
  return cat ? cat.items.includes(itemId) : true;
}

window.setGrillRawCategory = function (catId, scrollPos = 0) {
  selectedGrillRawCategory = catId;
  renderGrillMenu();
  const tabsEl = document.querySelector('#cat-tabs-setGrillRawCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

window.setGrillCookedCategory = function (catId, scrollPos = 0) {
  selectedGrillCookedCategory = catId;
  renderGrillMenu();
  const tabsEl = document.querySelector('#cat-tabs-setGrillCookedCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

window.setBoardUncutCategory = function (catId, scrollPos = 0) {
  selectedBoardUncutCategory = catId;
  renderBoardMenu();
  const tabsEl = document.querySelector('#cat-tabs-setBoardUncutCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

window.setBoardSlicedCategory = function (catId, scrollPos = 0) {
  selectedBoardSlicedCategory = catId;
  renderBoardMenu();
  const tabsEl = document.querySelector('#cat-tabs-setBoardSlicedCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

window.setSinkUnwashedCategory = function (catId, scrollPos = 0) {
  selectedSinkUnwashedCategory = catId;
  renderSinkMenu();
  const tabsEl = document.querySelector('#cat-tabs-setSinkUnwashedCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

window.setSinkWashedCategory = function (catId, scrollPos = 0) {
  selectedSinkWashedCategory = catId;
  renderSinkMenu();
  const tabsEl = document.querySelector('#cat-tabs-setSinkWashedCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

function syncOilBubbleTimers(slot, slotIndex) {
  if (!slot || !slot.oilBubbleTimers) {
    if (slot) slot.oilBubbleTimers = [];
    return;
  }
  const shouldBubble = slot.state === 'cooking_side1' || slot.state === 'cooking_side2';
  const currentCount = slot.oilBubbleTimers.length;
  if (shouldBubble && currentCount === 0) {
    slot.oilBubbleTimers = Array.from({ length: 5 }, (_, i) => ({
      id: `oil_${slotIndex}_${i}_${Date.now()}`,
      leftPct: 12 + i * 19 + Math.floor(Math.random() * 6),
      sizePx: 4 + (i % 3) * 2,
      delayMs: i * 95
    }));
  } else if (!shouldBubble && currentCount > 0) {
    slot.oilBubbleTimers = [];
  }
}

function renderOilBubblesHtml(slot) {
  if (!slot || !Array.isArray(slot.oilBubbleTimers) || slot.oilBubbleTimers.length === 0) return '';
  return `
    <div class="grill-oil-bubble-container">
      ${slot.oilBubbleTimers.map(b => `
        <span class="grill-oil-bubble" style="left:${b.leftPct}%; bottom:${(b.sizePx % 3) * 2 + 1}px; width:${b.sizePx}px; height:${b.sizePx}px; animation-delay:${b.delayMs}ms;"></span>
      `).join('')}
    </div>
  `;
}

function renderSinkBubblesHtml(slot, slotIndex) {
  const isWashing = slot && slot.state === 'washing';
  if (!isWashing) return '';
  const bubbles = Array.from({ length: 8 }, (_, idx) => {
    const leftPct = 10 + ((idx * 12) % 80);
    const sizePx = 5 + (idx % 4) * 2;
    const delaySec = ((idx * 0.17) % 1.1).toFixed(2);
    const dyPx = -(42 + (idx % 3) * 14);
    return `<span class="sink-bubble" style="left:${leftPct}%; width:${sizePx}px; height:${sizePx}px; animation-delay:${delaySec}s; --dy:${dyPx}px;"></span>`;
  });
  return `<div class="sink-bubble-splash-container" data-sink-bubbles="${slotIndex}">${bubbles.join('')}</div>`;
}

export function renderGrillMenu() {
  const titleEl = document.getElementById('ingredientsTitle');
  const menu = document.getElementById('ingredientsMenu');
  if (!menu) return;
  if (titleEl) titleEl.innerText = 'Grill';

  const existingTabs = menu.parentElement.querySelector('.panel-category-tabs');
  if (existingTabs) existingTabs.remove();
  menu.parentElement.insertBefore(getCategoryTabsHtml('setGrillRawCategory', selectedGrillRawCategory), menu);

  menu.innerHTML = '';
  GRILL_RAW_ITEMS.filter(item => matchesCategory(item.id, selectedGrillRawCategory)).forEach(item => {
    const count = state.ingredientStock[item.id] ?? 0;
    const isDirty = (state.dirtyStock[item.id] ?? 0) >= count && count > 0;
    const isGlowing = (state.glowingStock[item.id] ?? 0) > 0;
    const card = document.createElement('div');
    card.className = 'ingredient-card';
    if (state.currentGameMode !== 'sandbox' && count <= 0) card.classList.add('disabled');
    card.innerHTML = `
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${item.image}" alt="${ITEM_NAMES[item.id] || item.id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
          <span class="ingredient-name">${ITEM_NAMES[item.id] || item.id}</span>
        </div>
        ${state.currentGameMode !== 'sandbox' ? `<span class="ingredient-stock-count">x${count}</span>` : ''}
      </div>
    `;
    card.onclick = () => addItemToGrill(item);
    menu.appendChild(card);
  });

  const subTitle2 = document.createElement('div');
  subTitle2.className = 'panel-title';
  subTitle2.style.marginTop = '12px';
  subTitle2.innerText = 'Ready';
  menu.appendChild(subTitle2);

  const cookedTabsWrap = document.createElement('div');
  cookedTabsWrap.innerHTML = getCategoryTabsHtml('setGrillCookedCategory', selectedGrillCookedCategory);
  menu.appendChild(cookedTabsWrap.firstElementChild);

  GRILL_COOKED_ITEMS.filter(c => matchesCategory(c.id, selectedGrillCookedCategory)).forEach(c => {
    const count = state.ingredientStock[c.id] ?? 0;
    const isDirty = (state.dirtyStock[c.id] ?? 0) >= count && count > 0;
    const isGlowing = (state.glowingStock[c.id] ?? 0) > 0;
    const card = document.createElement('div');
    card.className = 'ingredient-card';
    if (state.currentGameMode !== 'sandbox' && count <= 0) card.classList.add('disabled');
    card.innerHTML = `
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${c.image}" alt="${ITEM_NAMES[c.id] || c.id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
          <span class="ingredient-name">${ITEM_NAMES[c.id] || c.id}</span>
        </div>
        ${state.currentGameMode !== 'sandbox' ? `<span class="ingredient-stock-count">x${count}</span>` : ''}
      </div>
    `;
    card.onclick = () => addCookedItemToAssemblyFromGrill(c);
    menu.appendChild(card);
  });
  positionServeButtonOnMobile();
}

export function addItemToGrill(itemConfig) {
  syncStationSlotArraysToTargetCount();
  const emptyIndex = state.grillSlots.findIndex(slot => slot === null);
  if (emptyIndex === -1) {
    showToast('Grill is full!', '', 'warning');
    return;
  }

  let isDirty = false;
  let isGlowing = false;
  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumeStockUnitWithPriority(itemConfig.id);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[itemConfig.id] || itemConfig.id} left!`, '', 'error');
      return;
    }
    isDirty = consumed.isDirty;
    isGlowing = consumed.isGlowing;
    recordStatEvent('item_used', { itemId: itemConfig.id, qty: 1 });
  } else {
    const consumed = consumeStockUnitWithPriority(itemConfig.id);
    isDirty = consumed.isDirty;
    isGlowing = consumed.isGlowing;
    recordStatEvent('item_used', { itemId: itemConfig.id, qty: 1 });
  }

  if (isInstantFinishActive()) {
    recordStatEvent('station_cooked');
    const cookedTargetId = itemConfig.cookedId;
    addProducedItemToStock(cookedTargetId, { isDirty, isGlowing });
    playSound(SOUNDS.complete);
    showToast('Cooked!', `${ITEM_NAMES[cookedTargetId] || cookedTargetId} is ready`, 'success');
    renderGrillMenu();
    return;
  }

  const sideDurationMs = getActionDurationSeconds(itemConfig.cookTime || 5) * 1000;
  state.grillSlots[emptyIndex] = {
    itemId: itemConfig.id,
    cookedId: itemConfig.cookedId,
    stockId: itemConfig.id,
    rawImage: RAW_ITEM_IMAGES[itemConfig.id] || itemConfig.image,
    cookedImage: ITEM_IMAGES[itemConfig.cookedId],
    state: 'cooking_side1',
    startTime: Date.now(),
    sideDuration: sideDurationMs,
    burnTime: getBurnDurationSeconds(itemConfig.burnTime || 10) * 1000,
    burnStartTime: null,
    isBurned: false,
    isDirty,
    isGlowing,
    oilBubbleTimers: []
  };
  saveGrillState();
  renderGrillMenu();
  renderGrill();
  playSound(SOUNDS.addItem);
}

export function addCookedItemToAssemblyFromGrill(cookedConfig) {
  if (state.currentBurger.length >= 30) {
    callHook('showLimitWarning');
    return;
  }

  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumePreparedItemPreferClean(cookedConfig.id);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[cookedConfig.id] || cookedConfig.id} left!`, '', 'error');
      return;
    }
    state.currentBurger.push({
      id: cookedConfig.id,
      stockKey: cookedConfig.id,
      name: ITEM_NAMES[cookedConfig.id] || cookedConfig.id,
      image: cookedConfig.image,
      isSauce: false,
      isRaw: false,
      rawId: null,
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing
    });
  } else {
    const consumed = consumeStockUnitWithPriority(cookedConfig.id);
    state.currentBurger.push({
      id: cookedConfig.id,
      stockKey: cookedConfig.id,
      name: ITEM_NAMES[cookedConfig.id] || cookedConfig.id,
      image: cookedConfig.image,
      isSauce: false,
      isRaw: false,
      rawId: null,
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing
    });
  }

  recordStatEvent('burger_assembled');
  callHook('saveBurgerState');
  renderGrillMenu();
  callHook('updateBurgerDisplay', true);
  playSound(SOUNDS.addItem);
}

export function updateGrillLogic() {
  const now = Date.now();
  let changed = false;
  state.grillSlots.forEach((slot, idx) => {
    if (!slot) return;

    if (slot.state === 'cooking_side1') {
      const elapsed = now - slot.startTime;
      if (elapsed >= slot.sideDuration) {
        slot.state = 'ready_to_flip';
        changed = true;
      }
    } else if (slot.state === 'cooking_side2') {
      const elapsed = now - slot.startTime;
      if (elapsed >= slot.sideDuration) {
        slot.state = 'cooked';
        recordStatEvent('station_cooked');
        slot.burnStartTime = now;
        changed = true;
      }
    } else if (slot.state === 'cooked' && !slot.isBurned && !isNoBurnActive()) {
      if (slot.burnStartTime && now - slot.burnStartTime >= slot.burnTime) {
        slot.state = 'burned';
        slot.isBurned = true;
        changed = true;
      }
    }

    const prevCount = Array.isArray(slot.oilBubbleTimers) ? slot.oilBubbleTimers.length : 0;
    syncOilBubbleTimers(slot, idx);
    const nextCount = Array.isArray(slot.oilBubbleTimers) ? slot.oilBubbleTimers.length : 0;
    if (prevCount !== nextCount) changed = true;
  });
  if (changed) saveGrillState();
}

export function handleGrillSlotClick(index) {
  if (state.isPutAwayMode) {
    handlePutAwaySlotClick(index);
    return;
  }

  const slot = state.grillSlots[index];
  if (!slot) return;

  if (slot.state === 'burned' || slot.isBurned) {
    playSound(SOUNDS.trash);
    state.grillSlots[index] = null;
    saveGrillState();
    renderGrill();
    return;
  }

  if (slot.state === 'ready_to_flip') {
    const rawCfg = GRILL_RAW_ITEMS.find(r => r.id === slot.itemId) || { id: slot.itemId, image: slot.rawImage };
    if (state.minigamesEnabled) {
      openMinigame({
        station: 'grill',
        slotIndex: index,
        title: 'Flip on the Grill!',
        itemId: slot.itemId,
        image: slot.rawImage,
        isDirty: slot.isDirty,
        isGlowing: slot.isGlowing,
        onWin: () => {
          const s = state.grillSlots[index];
          if (!s) return;
          s.state = 'cooking_side2';
          s.startTime = Date.now();
          s.justFlipped = true;
          saveGrillState();
          renderGrill();
          setTimeout(() => {
            if (state.grillSlots[index]) { state.grillSlots[index].justFlipped = false; renderGrill(); }
          }, 500);
        },
        onFail: () => {
          const s = state.grillSlots[index];
          if (!s) return;
          s.state = 'burned';
          s.isBurned = true;
          s.justBurned = true;
          saveGrillState();
          renderGrill();
          setTimeout(() => {
            if (state.grillSlots[index]) { state.grillSlots[index].justBurned = false; renderGrill(); }
          }, 450);
        }
      });
      return;
    }
    slot.state = 'cooking_side2';
    slot.startTime = Date.now();
    slot.justFlipped = true;
    playSound(SOUNDS.addItem);
    saveGrillState();
    renderGrill();
    setTimeout(() => {
      if (state.grillSlots[index]) { state.grillSlots[index].justFlipped = false; renderGrill(); }
    }, 500);
    return;
  }

  if (slot.state === 'cooked') {
    addProducedItemToStock(slot.cookedId, { isDirty: slot.isDirty, isGlowing: slot.isGlowing });
    playSound(SOUNDS.complete);
    state.grillSlots[index] = null;
    saveGrillState();
    renderGrillMenu();
    renderGrill();
  }
}

export function renderGrill() {
  syncStationSlotArraysToTargetCount();
  const area = document.getElementById('grillCookingArea');
  if (!area) return;
  const now = Date.now();
  area.innerHTML = '';

  state.grillSlots.forEach((slot, idx) => {
    const div = document.createElement('div');
    div.className = 'grill-slot';
    div.dataset.index = idx;
    if (state.isPutAwayMode && slot) {
      div.classList.add('put-away-target');
    }

    if (slot) {
      let imgSrc = slot.rawImage;
      let progressPct = 0;
      let isBurning = false;
      let showFlipBadge = false;

      if (slot.state === 'cooking_side1') {
        progressPct = Math.min(100, ((now - slot.startTime) / slot.sideDuration) * 100);
      } else if (slot.state === 'ready_to_flip') {
        progressPct = 100;
        showFlipBadge = true;
      } else if (slot.state === 'cooking_side2') {
        imgSrc = slot.cookedImage;
        progressPct = Math.min(100, ((now - slot.startTime) / slot.sideDuration) * 100);
      } else if (slot.state === 'cooked') {
        imgSrc = slot.cookedImage;
        if (!isNoBurnActive() && slot.burnStartTime) {
          progressPct = Math.min(100, ((now - slot.burnStartTime) / slot.burnTime) * 100);
          isBurning = true;
        } else {
          progressPct = 100;
        }
      } else if (slot.state === 'burned' || slot.isBurned) {
        imgSrc = slot.cookedImage;
        progressPct = 100;
        isBurning = true;
      }

      const animClasses = [
        slot.justFlipped ? 'grill-flip-anim' : '',
        slot.justBurned ? 'grill-burn-shake-anim' : '',
        (slot.state === 'cooking_side1' || slot.state === 'cooking_side2') ? 'grill-sizzle-work-anim' : ''
      ].filter(Boolean).join(' ');

      const itemClasses = [
        'grill-item',
        slot.isDirty ? 'unwashed-filter' : '',
        slot.isGlowing ? 'orange-glow-item' : '',
        (slot.state === 'burned' || slot.isBurned) ? 'charred' : ''
      ].filter(Boolean).join(' ');

      div.innerHTML = `
        ${showFlipBadge ? '<span class="flip-badge">FLIP!</span>' : ''}
        <div class="grill-item-wrapper ${animClasses}">
          <img src="${imgSrc}" class="${itemClasses}" alt="">
          ${renderOilBubblesHtml(slot)}
        </div>
        <div class="grill-progress-container">
          <div class="grill-progress-bar ${isBurning ? 'burning' : ''}" style="width: ${progressPct}%"></div>
        </div>
      `;
    }
    div.onclick = () => handleGrillSlotClick(idx);
    area.appendChild(div);
  });
}

export function renderBoardMenu() {
  const titleEl = document.getElementById('ingredientsTitle');
  const menu = document.getElementById('ingredientsMenu');
  if (!menu) return;
  if (titleEl) titleEl.innerText = 'Cutting board';

  const existingTabs = menu.parentElement.querySelector('.panel-category-tabs');
  if (existingTabs) existingTabs.remove();
  menu.parentElement.insertBefore(getCategoryTabsHtml('setBoardUncutCategory', selectedBoardUncutCategory), menu);

  menu.innerHTML = '';
  BOARD_UNCUT_ITEMS.filter(item => matchesCategory(item.id, selectedBoardUncutCategory)).forEach(item => {
    const cleanCount = state.ingredientStock[item.cleanUncutId] ?? 0;
    const dirtyCount = item.dirtyUncutId ? (state.ingredientStock[item.dirtyUncutId] ?? 0) : 0;
    const totalCount = cleanCount + dirtyCount;
    const isDirty = cleanCount <= 0 && dirtyCount > 0;
    const isGlowing = (state.glowingStock[item.cleanUncutId] ?? 0) > 0 || (item.dirtyUncutId ? (state.glowingStock[item.dirtyUncutId] ?? 0) > 0 : false);

    const card = document.createElement('div');
    card.className = 'ingredient-card';
    if (state.currentGameMode !== 'sandbox' && totalCount <= 0) card.classList.add('disabled');
    card.innerHTML = `
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${item.image}" alt="${ITEM_NAMES[item.id] || item.id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
          <span class="ingredient-name">${ITEM_NAMES[item.id] || item.id}</span>
        </div>
        ${state.currentGameMode !== 'sandbox' ? `<span class="ingredient-stock-count">x${totalCount}</span>` : ''}
      </div>
    `;
    card.onclick = () => addItemToBoard(item);
    menu.appendChild(card);
  });

  const subTitle2 = document.createElement('div');
  subTitle2.className = 'panel-title';
  subTitle2.style.marginTop = '12px';
  subTitle2.innerText = 'Sliced';
  menu.appendChild(subTitle2);

  const slicedTabsWrap = document.createElement('div');
  slicedTabsWrap.innerHTML = getCategoryTabsHtml('setBoardSlicedCategory', selectedBoardSlicedCategory);
  menu.appendChild(slicedTabsWrap.firstElementChild);

  BOARD_SLICED_ITEMS.filter(s => matchesCategory(s.id, selectedBoardSlicedCategory)).forEach(s => {
    const count = state.ingredientStock[s.id] ?? 0;
    const isDirty = (state.dirtyStock[s.id] ?? 0) >= count && count > 0;
    const isGlowing = (state.glowingStock[s.id] ?? 0) > 0;
    const card = document.createElement('div');
    card.className = 'ingredient-card';
    if (state.currentGameMode !== 'sandbox' && count <= 0) card.classList.add('disabled');
    card.innerHTML = `
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${s.image}" alt="${ITEM_NAMES[s.id] || s.id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
          <span class="ingredient-name">${ITEM_NAMES[s.id] || s.id}</span>
        </div>
        ${state.currentGameMode !== 'sandbox' ? `<span class="ingredient-stock-count">x${count}</span>` : ''}
      </div>
    `;
    card.onclick = () => addSlicedItemToAssemblyFromBoard(s);
    menu.appendChild(card);
  });
  positionServeButtonOnMobile();
}

export function addItemToBoard(itemConfig) {
  syncStationSlotArraysToTargetCount();
  const emptyIndex = state.boardSlots.findIndex(slot => slot === null);
  if (emptyIndex === -1) {
    showToast('Cutting board is full!', '', 'warning');
    return;
  }

  let isDirty = false;
  let isGlowing = false;
  let consumedStockId = itemConfig.cleanUncutId;

  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumeBoardProducePreferClean(itemConfig);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[itemConfig.id] || itemConfig.id} left!`, '', 'error');
      return;
    }
    isDirty = consumed.isDirty;
    isGlowing = consumed.isGlowing;
    consumedStockId = consumed.consumedStockId;
    recordStatEvent('item_used', { itemId: consumedStockId, qty: 1 });
  } else {
    const consumed = consumeBoardProducePreferClean(itemConfig);
    isDirty = consumed.isDirty;
    isGlowing = consumed.isGlowing;
    consumedStockId = consumed.consumedStockId;
    recordStatEvent('item_used', { itemId: consumedStockId, qty: 1 });
  }

  const cutDurationMs = getActionDurationSeconds(itemConfig.cutTime || 3) * 1000;
  if (isInstantFinishActive()) {
    recordStatEvent('station_cut');
    addProducedItemToStock(itemConfig.slicedId, { isDirty, isGlowing });
    playSound(SOUNDS.complete);
    showToast('Sliced!', `${ITEM_NAMES[itemConfig.slicedId] || itemConfig.slicedId} is ready`, 'success');
    renderBoardMenu();
    return;
  }

  state.boardSlots[emptyIndex] = {
    itemId: itemConfig.id,
    slicedId: itemConfig.slicedId,
    stockId: consumedStockId,
    uncutImage: itemConfig.image,
    slicedImage: ITEM_IMAGES[itemConfig.slicedId],
    state: 'uncut',
    startTime: null,
    cutDuration: cutDurationMs,
    isDirty,
    isGlowing
  };
  saveBoardState();
  renderBoardMenu();
  renderBoard();
  playSound(SOUNDS.addItem);
}

export function startCuttingSlot(index) {
  const slot = state.boardSlots[index];
  if (!slot || slot.state !== 'uncut') return;
  if (state.minigamesEnabled) {
    openMinigame({
      station: 'board',
      slotIndex: index,
      title: 'Chop Ingredient!',
      itemId: slot.itemId,
      image: slot.uncutImage,
      isDirty: slot.isDirty,
      isGlowing: slot.isGlowing,
      onWin: () => {
        const s = state.boardSlots[index];
        if (!s) return;
        s.state = 'sliced';
        recordStatEvent('station_cut');
        saveBoardState();
        renderBoard();
      },
      onFail: () => {
        const s = state.boardSlots[index];
        if (!s) return;
        s.state = 'uncut';
        s.startTime = null;
        saveBoardState();
        renderBoard();
      }
    });
    return;
  }
  slot.state = 'cutting';
  slot.startTime = Date.now();
  saveBoardState();
  renderBoard();
}

export function addSlicedItemToAssemblyFromBoard(slicedConfig) {
  if (state.currentBurger.length >= 30) {
    callHook('showLimitWarning');
    return;
  }

  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumePreparedItemPreferClean(slicedConfig.id);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[slicedConfig.id] || slicedConfig.id} left!`, '', 'error');
      return;
    }
    state.currentBurger.push({
      id: slicedConfig.id,
      stockKey: slicedConfig.id,
      name: ITEM_NAMES[slicedConfig.id] || slicedConfig.id,
      image: slicedConfig.image,
      isSauce: false,
      isRaw: false,
      rawId: null,
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing
    });
  } else {
    const consumed = consumeStockUnitWithPriority(slicedConfig.id);
    state.currentBurger.push({
      id: slicedConfig.id,
      stockKey: slicedConfig.id,
      name: ITEM_NAMES[slicedConfig.id] || slicedConfig.id,
      image: slicedConfig.image,
      isSauce: false,
      isRaw: false,
      rawId: null,
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing
    });
  }

  recordStatEvent('burger_assembled');
  callHook('saveBurgerState');
  renderBoardMenu();
  callHook('updateBurgerDisplay', true);
  playSound(SOUNDS.addItem);
}

export function updateBoardLogic() {
  const now = Date.now();
  let changed = false;
  state.boardSlots.forEach(slot => {
    if (!slot) return;
    if (slot.state === 'cutting') {
      if (now - slot.startTime >= slot.cutDuration) {
        slot.state = 'sliced';
        recordStatEvent('station_cut');
        changed = true;
      }
    }
  });
  if (changed) saveBoardState();
}

export function handleBoardSlotClick(index) {
  if (state.isPutAwayMode) {
    handlePutAwaySlotClick(index);
    return;
  }
  const slot = state.boardSlots[index];
  if (!slot) return;
  if (slot.state === 'uncut') {
    startCuttingSlot(index);
  } else if (slot.state === 'sliced') {
    addProducedItemToStock(slot.slicedId, { isDirty: slot.isDirty, isGlowing: slot.isGlowing });
    playSound(SOUNDS.complete);
    state.boardSlots[index] = null;
    saveBoardState();
    renderBoardMenu();
    renderBoard();
  }
}

export function renderBoard() {
  syncStationSlotArraysToTargetCount();
  const area = document.getElementById('boardCookingArea');
  if (!area) return;
  const now = Date.now();
  area.innerHTML = '';

  state.boardSlots.forEach((slot, idx) => {
    const div = document.createElement('div');
    div.className = 'grill-slot';
    div.dataset.index = idx;
    if (state.isPutAwayMode && slot) {
      div.classList.add('put-away-target');
    }

    if (slot) {
      let imgSrc = slot.uncutImage;
      let progressPct = 0;
      if (slot.state === 'cutting') {
        imgSrc = slot.slicedImage;
        progressPct = Math.min(100, ((now - slot.startTime) / slot.cutDuration) * 100);
      } else if (slot.state === 'sliced') {
        imgSrc = slot.slicedImage;
        progressPct = 100;
      }

      const itemClasses = [
        'grill-item',
        slot.state === 'cutting' ? 'board-chop-work-anim' : '',
        slot.isDirty ? 'unwashed-filter' : '',
        slot.isGlowing ? 'orange-glow-item' : ''
      ].filter(Boolean).join(' ');

      div.innerHTML = `
        <div class="grill-item-wrapper">
          <img src="${imgSrc}" class="${itemClasses}" alt="">
        </div>
        <div class="grill-progress-container">
          <div class="grill-progress-bar" style="width: ${progressPct}%"></div>
        </div>
      `;
    }
    div.onclick = () => handleBoardSlotClick(idx);
    area.appendChild(div);
  });
}

export function renderSinkMenu() {
  const titleEl = document.getElementById('ingredientsTitle');
  const menu = document.getElementById('ingredientsMenu');
  if (!menu) return;
  if (titleEl) titleEl.innerText = 'Sink';

  const existingTabs = menu.parentElement.querySelector('.panel-category-tabs');
  if (existingTabs) existingTabs.remove();
  menu.parentElement.insertBefore(getCategoryTabsHtml('setSinkUnwashedCategory', selectedSinkUnwashedCategory), menu);

  menu.innerHTML = '';
  SINK_UNWASHED_ITEMS.filter(item => matchesCategory(item.id, selectedSinkUnwashedCategory)).forEach(item => {
    const count = state.ingredientStock[item.id] ?? 0;
    const isDirty = (state.dirtyStock[item.id] ?? 0) >= count && count > 0;
    const isGlowing = (state.glowingStock[item.id] ?? 0) > 0;
    const card = document.createElement('div');
    card.className = 'ingredient-card';
    if (state.currentGameMode !== 'sandbox' && count <= 0) card.classList.add('disabled');
    card.innerHTML = `
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${item.image}" alt="${ITEM_NAMES[item.id] || item.id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
          <span class="ingredient-name">${ITEM_NAMES[item.id] || item.id}</span>
        </div>
        ${state.currentGameMode !== 'sandbox' ? `<span class="ingredient-stock-count">x${count}</span>` : ''}
      </div>
    `;
    card.onclick = () => addItemToSink(item);
    menu.appendChild(card);
  });

  const subTitle2 = document.createElement('div');
  subTitle2.className = 'panel-title';
  subTitle2.style.marginTop = '12px';
  subTitle2.innerText = 'Washed';
  menu.appendChild(subTitle2);

  const washedTabsWrap = document.createElement('div');
  washedTabsWrap.innerHTML = getCategoryTabsHtml('setSinkWashedCategory', selectedSinkWashedCategory);
  menu.appendChild(washedTabsWrap.firstElementChild);

  SINK_WASHED_ITEMS.filter(w => matchesCategory(w.id, selectedSinkWashedCategory)).forEach(w => {
    const count = state.ingredientStock[w.id] ?? 0;
    const isDirty = (state.dirtyStock[w.id] ?? 0) >= count && count > 0;
    const isGlowing = (state.glowingStock[w.id] ?? 0) > 0;
    const card = document.createElement('div');
    card.className = 'ingredient-card';
    if (state.currentGameMode !== 'sandbox' && count <= 0) card.classList.add('disabled');
    card.innerHTML = `
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${w.image}" alt="${ITEM_NAMES[w.id] || w.id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
          <span class="ingredient-name">${ITEM_NAMES[w.id] || w.id}</span>
        </div>
        ${state.currentGameMode !== 'sandbox' ? `<span class="ingredient-stock-count">x${count}</span>` : ''}
      </div>
    `;
    card.onclick = () => addWashedItemToAssemblyFromSink(w);
    menu.appendChild(card);
  });
  positionServeButtonOnMobile();
}

export function addItemToSink(itemConfig) {
  syncStationSlotArraysToTargetCount();
  const emptyIndex = state.sinkSlots.findIndex(slot => slot === null);
  if (emptyIndex === -1) {
    showToast('Sink is full!', '', 'warning');
    return;
  }

  let isGlowing = false;
  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumeStockUnitWithPriority(itemConfig.id);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[itemConfig.id] || itemConfig.id} left!`, '', 'error');
      return;
    }
    isGlowing = consumed.isGlowing;
    recordStatEvent('item_used', { itemId: itemConfig.id, qty: 1 });
  } else {
    const consumed = consumeStockUnitWithPriority(itemConfig.id);
    isGlowing = consumed.isGlowing;
    recordStatEvent('item_used', { itemId: itemConfig.id, qty: 1 });
  }

  if (isInstantFinishActive()) {
    recordStatEvent('station_washed');
    addProducedItemToStock(itemConfig.washedId, { isDirty: false, isGlowing });
    playSound(SOUNDS.complete);
    showToast('Washed!', `${ITEM_NAMES[itemConfig.washedId] || itemConfig.washedId} is clean`, 'success');
    renderSinkMenu();
    return;
  }

  const washDurationMs = getActionDurationSeconds(itemConfig.washTime || 3) * 1000;
  state.sinkSlots[emptyIndex] = {
    itemId: itemConfig.id,
    washedId: itemConfig.washedId,
    stockId: itemConfig.id,
    unwashedImage: itemConfig.image,
    washedImage: ITEM_IMAGES[itemConfig.washedId],
    state: 'unwashed',
    startTime: null,
    washDuration: washDurationMs,
    isDirty: true,
    isGlowing
  };
  saveSinkState();
  renderSinkMenu();
  renderSink();
  playSound(SOUNDS.addItem);
}

export function startWashingSlot(index) {
  const slot = state.sinkSlots[index];
  if (!slot || slot.state !== 'unwashed') return;
  if (state.minigamesEnabled) {
    openMinigame({
      station: 'sink',
      slotIndex: index,
      title: 'Wash Ingredient!',
      itemId: slot.itemId,
      image: slot.unwashedImage,
      isDirty: slot.isDirty,
      isGlowing: slot.isGlowing,
      onWin: () => {
        const s = state.sinkSlots[index];
        if (!s) return;
        s.state = 'washed';
        s.isDirty = false;
        recordStatEvent('station_washed');
        saveSinkState();
        renderSink();
      },
      onFail: () => {
        const s = state.sinkSlots[index];
        if (!s) return;
        s.state = 'unwashed';
        s.startTime = null;
        saveSinkState();
        renderSink();
      }
    });
    return;
  }
  slot.state = 'washing';
  slot.startTime = Date.now();
  saveSinkState();
  renderSink();
}

export function addWashedItemToAssemblyFromSink(washedConfig) {
  if (state.currentBurger.length >= 30) {
    callHook('showLimitWarning');
    return;
  }

  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumePreparedItemPreferClean(washedConfig.id);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[washedConfig.id] || washedConfig.id} left!`, '', 'error');
      return;
    }
    state.currentBurger.push({
      id: washedConfig.id,
      stockKey: washedConfig.id,
      name: ITEM_NAMES[washedConfig.id] || washedConfig.id,
      image: washedConfig.image,
      isSauce: false,
      isRaw: false,
      rawId: null,
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing
    });
  } else {
    const consumed = consumeStockUnitWithPriority(washedConfig.id);
    state.currentBurger.push({
      id: washedConfig.id,
      stockKey: washedConfig.id,
      name: ITEM_NAMES[washedConfig.id] || washedConfig.id,
      image: washedConfig.image,
      isSauce: false,
      isRaw: false,
      rawId: null,
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing
    });
  }

  recordStatEvent('burger_assembled');
  callHook('saveBurgerState');
  renderSinkMenu();
  callHook('updateBurgerDisplay', true);
  playSound(SOUNDS.addItem);
}

export function updateSinkLogic() {
  const now = Date.now();
  let changed = false;
  state.sinkSlots.forEach(slot => {
    if (!slot) return;
    if (slot.state === 'washing') {
      if (now - slot.startTime >= slot.washDuration) {
        slot.state = 'washed';
        slot.isDirty = false;
        recordStatEvent('station_washed');
        changed = true;
      }
    }
  });
  if (changed) saveSinkState();
}

export function handleSinkSlotClick(index) {
  if (state.isPutAwayMode) {
    handlePutAwaySlotClick(index);
    return;
  }
  const slot = state.sinkSlots[index];
  if (!slot) return;
  if (slot.state === 'unwashed') {
    startWashingSlot(index);
  } else if (slot.state === 'washed') {
    addProducedItemToStock(slot.washedId, { isDirty: false, isGlowing: slot.isGlowing });
    playSound(SOUNDS.complete);
    state.sinkSlots[index] = null;
    saveSinkState();
    renderSinkMenu();
    renderSink();
  }
}

export function renderSink() {
  syncStationSlotArraysToTargetCount();
  const area = document.getElementById('sinkCookingArea');
  if (!area) return;
  const now = Date.now();
  area.innerHTML = '';

  state.sinkSlots.forEach((slot, idx) => {
    const div = document.createElement('div');
    div.className = 'grill-slot';
    div.dataset.index = idx;
    if (state.isPutAwayMode && slot) {
      div.classList.add('put-away-target');
    }

    if (slot) {
      let imgSrc = slot.unwashedImage;
      let progressPct = 0;
      if (slot.state === 'washing') {
        imgSrc = slot.washedImage;
        progressPct = Math.min(100, ((now - slot.startTime) / slot.washDuration) * 100);
      } else if (slot.state === 'washed') {
        imgSrc = slot.washedImage;
        progressPct = 100;
      }

      const submergedClasses = [
        'sink-water-submerged',
        slot.state === 'washing' ? 'sink-wash-work-anim' : '',
        (slot.state === 'unwashed' || slot.state === 'washing') ? 'unwashed-filter' : '',
        slot.isGlowing ? 'orange-glow-item' : ''
      ].filter(Boolean).join(' ');

      div.innerHTML = `
        <div class="sink-water-container">
          <img src="${imgSrc}" class="${submergedClasses}" alt="">
          ${renderSinkBubblesHtml(slot, idx)}
        </div>
        <div class="grill-progress-container">
          <div class="grill-progress-bar" style="width: ${progressPct}%"></div>
        </div>
      `;
    }
    div.onclick = () => handleSinkSlotClick(idx);
    area.appendChild(div);
  });
}
