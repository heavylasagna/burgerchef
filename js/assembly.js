import {
  MAX_INGREDIENTS,
  ITEM_IMAGES,
  ITEM_PRICES,
  INGREDIENTS,
  SAUCES,
  ASSEMBLY_RAW_FALLBACK,
  RAW_TO_COOKED_RECIPE_ITEM,
  RAW_ITEM_IMAGES
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  getModeKey,
  getTargetSlotCount,
  syncStationSlotArraysToTargetCount,
  resolveLayerDisplayImage,
  getAssemblyAvailableStock,
  consumeStockUnitWithPriority,
  consumeAssemblyIngredient,
  returnBurgerLayerToStock,
  saveBurgerState,
  showToast,
  updateMoneyPopupPosition,
  recordStatEvent
} from './state.js';
import { SOUNDS, playSound, positionMusicToast } from './audio.js';
import { updateCriticModifierBadge } from './orders.js';

const ITEM_NAMES = {};
INGREDIENTS.forEach(i => { ITEM_NAMES[i.id] = i.name; });
SAUCES.forEach(s => { ITEM_NAMES[s.id] = s.name; });

const SAUCE_IDS = SAUCES.map(s => s.id);

const ASSEMBLY_CATEGORIES = [
  { id: 'all', name: 'All', items: [] },
  { id: 'bread', name: 'Bread', items: INGREDIENTS.filter(i => i.category === 'bread').map(i => i.id) },
  { id: 'patty', name: 'Patty', items: INGREDIENTS.filter(i => i.category === 'patty').map(i => i.id) },
  { id: 'vegetables', name: 'Vegetables', items: INGREDIENTS.filter(i => i.category === 'vegetables').map(i => i.id) },
  { id: 'protein', name: 'Protein', items: INGREDIENTS.filter(i => i.category === 'protein').map(i => i.id) }
];

const SQUEEZE_OFFSETS = {
  'top-bun': 4,
  'bottom-bun': 4,
  'beef-patty': 6,
  'chicken-patty': 6,
  'fish-patty': 6,
  'cheese': 5
};

let selectedAssemblyCategory = 'all';
let isUiHidden = false;
let isMobileOrderActive = false;

const MOBILE_MAX_WIDTH = 900;
const isMobileViewport = () => window.innerWidth <= MOBILE_MAX_WIDTH;

export function setPutAwayMode(enabled, silent = false) {
  const next = Boolean(enabled);
  if (state.isPutAwayMode === next) return;
  state.isPutAwayMode = next;
  if (!silent) {
    playSound(SOUNDS.buttons);
  }
  updateActionButtonsVisibility();
  if (state.currentScreen === 'grill') callHook('renderGrill');
  else if (state.currentScreen === 'board') callHook('renderBoard');
  else if (state.currentScreen === 'sink') callHook('renderSink');
}

export function togglePutAwayMode() {
  if (state.currentScreen === 'assembly') return;
  setPutAwayMode(!state.isPutAwayMode, false);
}

export function getPutAwayTargetArray() {
  if (state.currentScreen === 'grill') return state.grillSlots;
  if (state.currentScreen === 'board') return state.boardSlots;
  if (state.currentScreen === 'sink') return state.sinkSlots;
  return null;
}

export function handlePutAwaySlotClick(index) {
  const arr = getPutAwayTargetArray();
  if (!arr || !arr[index]) return false;

  const slot = arr[index];
  const stockId = slot.stockId || slot.originalId || slot.itemId;
  if (stockId) {
    if (state.currentGameMode !== 'sandbox') {
      state.ingredientStock[stockId] = (state.ingredientStock[stockId] ?? 0) + 1;
      localStorage.setItem(getModeKey('burger_ingredient_stock'), JSON.stringify(state.ingredientStock));
    }
    if (slot.isDirty) {
      state.dirtyStock[stockId] = (state.dirtyStock[stockId] ?? 0) + 1;
      localStorage.setItem(getModeKey('burger_dirty_stock'), JSON.stringify(state.dirtyStock));
    }
    if (slot.isGlowing) {
      state.glowingStock[stockId] = (state.glowingStock[stockId] ?? 0) + 1;
      localStorage.setItem(getModeKey('burger_glowing_stock'), JSON.stringify(state.glowingStock));
    }
  }

  arr[index] = null;
  if (state.currentScreen === 'grill') {
    callHook('saveGrillState');
    callHook('renderGrill');
  } else if (state.currentScreen === 'board') {
    callHook('saveBoardState');
    callHook('renderBoard');
  } else if (state.currentScreen === 'sink') {
    callHook('saveSinkState');
    callHook('renderSink');
  }

  renderIngredientsMenu();
  playSound(SOUNDS.buttons);
  return true;
}

export function clearAllPutAwayMarks() {
  if (state.isPutAwayMode) {
    state.isPutAwayMode = false;
    updateActionButtonsVisibility();
  }
}

export function updateStationNotificationDots() {
  const checkSlots = (slots) => {
    if (!Array.isArray(slots)) return false;
    return slots.some(slot => {
      if (!slot) return false;
      if (slot.state === 'ready_to_flip' || slot.state === 'burned' || slot.isBurned) return true;
      if (slot.state === 'cooked' && slot.burnStartTime && Date.now() >= slot.burnStartTime) return true;
      return false;
    });
  };

  const setDot = (btnId, hasAttention) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    let wrapper = btn.parentElement;
    if (!wrapper || !wrapper.classList.contains('screen-btn-wrapper')) {
      wrapper = document.createElement('div');
      wrapper.className = 'screen-btn-wrapper';
      btn.parentNode.insertBefore(wrapper, btn);
      wrapper.appendChild(btn);
    }
    let dot = wrapper.querySelector('.screen-notification-dot');
    if (hasAttention) {
      if (!dot) {
        dot = document.createElement('span');
        dot.className = 'screen-notification-dot';
        wrapper.appendChild(dot);
      }
    } else if (dot) {
      dot.remove();
    }
  };

  setDot('switchToGrillBtn', checkSlots(state.grillSlots));
  setDot('switchToBoardBtn', checkSlots(state.boardSlots));
  setDot('switchToSinkBtn', checkSlots(state.sinkSlots));
}
registerHook('updateStationNotificationDots', updateStationNotificationDots);

export function positionServeButtonOnMobile() {
  const serveBtn = document.getElementById('serveFloatingBtn');
  const putAwayBtn = document.getElementById('putAwayFloatingBtn');
  const rightPanel = document.getElementById('rightPanel');

  if (!serveBtn && !putAwayBtn) return;

  if (!isMobileViewport()) {
    if (serveBtn) {
      serveBtn.classList.remove('serve-btn-above-ingredients', 'hidden-serve-btn');
      serveBtn.style.top = '';
      serveBtn.style.bottom = '110px';
      serveBtn.style.right = '250px';
    }
    if (putAwayBtn) {
      putAwayBtn.classList.remove('serve-btn-above-ingredients', 'hidden-serve-btn');
      putAwayBtn.style.top = '';
      putAwayBtn.style.bottom = '110px';
      putAwayBtn.style.right = '250px';
    }
    return;
  }

  let topPx = null;
  if (rightPanel) {
    const rect = rightPanel.getBoundingClientRect();
    topPx = Math.max(8, Math.round(rect.top - 34));
  }

  if (serveBtn) {
    serveBtn.classList.add('serve-btn-above-ingredients');
    if (topPx !== null) {
      serveBtn.style.top = `${topPx}px`;
      serveBtn.style.bottom = 'auto';
    }
  }

  if (putAwayBtn) {
    putAwayBtn.classList.add('serve-btn-above-ingredients');
    if (topPx !== null) {
      putAwayBtn.style.top = `${topPx}px`;
      putAwayBtn.style.bottom = 'auto';
    }
  }
}

export function updateActionButtonsVisibility() {
  const submitBtn = document.getElementById('submitOrderBtn');
  const serveFloatingBtn = document.getElementById('serveFloatingBtn');
  const putAwayFloatingBtn = document.getElementById('putAwayFloatingBtn');
  const skipBtn = document.getElementById('skipOrderBtn');
  const forceBtn = document.getElementById('forceOrderBtn');
  const squeezeBtn = document.getElementById('squeezeBtn');
  const eatBtn = document.getElementById('eatBtn');
  const resetBtn = document.getElementById('resetBtn');
  const mobileOrderWidget = document.getElementById('topOrderWidget');

  const isOrderActive = Boolean(state.currentActiveOrder);
  isMobileOrderActive = isOrderActive;

  if (submitBtn) submitBtn.style.display = 'none';

  const onStation = state.currentScreen !== 'assembly';

  if (serveFloatingBtn) {
    if (onStation || !isOrderActive) {
      serveFloatingBtn.style.display = 'none';
      serveFloatingBtn.classList.add('hidden-serve-btn');
    } else {
      serveFloatingBtn.style.display = 'flex';
      serveFloatingBtn.classList.remove('hidden-serve-btn');
      const hasBurgerLayers = Array.isArray(state.currentBurger) && state.currentBurger.length > 0;
      serveFloatingBtn.classList.toggle('active', hasBurgerLayers);
      serveFloatingBtn.disabled = false;
    }
  }

  if (putAwayFloatingBtn) {
    if (!onStation) {
      putAwayFloatingBtn.style.display = 'none';
      putAwayFloatingBtn.classList.add('hidden-serve-btn');
    } else {
      putAwayFloatingBtn.style.display = 'flex';
      putAwayFloatingBtn.classList.remove('hidden-serve-btn');
      putAwayFloatingBtn.classList.toggle('active', Boolean(state.isPutAwayMode));
      putAwayFloatingBtn.disabled = false;
    }
  }

  if (skipBtn) skipBtn.style.display = isOrderActive ? 'flex' : 'none';
  if (forceBtn) {
    if (state.currentGameMode === 'turbo' || state.currentGameMode === 'sandbox') {
      forceBtn.style.display = 'none';
    } else {
      const currentSpeed = callHook('getCurrentSpeed');
      forceBtn.style.display = (currentSpeed === 'no-orders' || isOrderActive) ? 'none' : 'flex';
    }
  }

  if (onStation) {
    if (squeezeBtn) squeezeBtn.style.display = 'none';
    if (eatBtn) eatBtn.style.display = 'none';
    if (resetBtn) resetBtn.style.display = 'none';
  } else {
    if (squeezeBtn) squeezeBtn.style.display = 'flex';
    if (eatBtn) eatBtn.style.display = 'flex';
    if (resetBtn) resetBtn.style.display = 'flex';
  }

  if (mobileOrderWidget) {
    mobileOrderWidget.style.display = (state.currentGameMode === 'sandbox' && !isOrderActive) ? 'none' : 'flex';
  }
  updateCriticModifierBadge();
  positionServeButtonOnMobile();
}
registerHook('updateActionButtonsVisibility', updateActionButtonsVisibility);

export function switchScreen(screenName, silent = false) {
  if (state.currentScreen === screenName && !silent) return;
  if (state.isPutAwayMode) {
    state.isPutAwayMode = false;
  }
  state.currentScreen = screenName;
  localStorage.setItem('burger_current_screen', screenName);

  const centerStage = document.getElementById('centerStage');
  const grillStage = document.getElementById('grillStage');
  const boardStage = document.getElementById('boardStage');
  const sinkStage = document.getElementById('sinkStage');
  const leftPanel = document.getElementById('leftPanel');
  const rightPanel = document.getElementById('rightPanel');
  const desktopSauces = document.getElementById('desktopSaucesGroup');
  const mobileSauces = document.getElementById('mobileSaucesGroup');

  if (centerStage) centerStage.style.display = (screenName === 'assembly') ? 'flex' : 'none';
  if (grillStage) grillStage.style.display = (screenName === 'grill') ? 'flex' : 'none';
  if (boardStage) boardStage.style.display = (screenName === 'board') ? 'flex' : 'none';
  if (sinkStage) sinkStage.style.display = (screenName === 'sink') ? 'flex' : 'none';

  document.body.classList.remove('grill-active', 'board-active', 'sink-active');
  if (screenName === 'grill') document.body.classList.add('grill-active');
  else if (screenName === 'board') document.body.classList.add('board-active');
  else if (screenName === 'sink') document.body.classList.add('sink-active');

  if (leftPanel) leftPanel.style.display = (screenName === 'assembly') ? 'flex' : 'none';
  if (rightPanel) rightPanel.style.display = 'flex';
  if (desktopSauces) desktopSauces.classList.toggle('hidden-on-grill', screenName !== 'assembly');
  if (mobileSauces) mobileSauces.classList.toggle('hidden-on-grill', screenName !== 'assembly');

  document.getElementById('switchToAssemblyBtn')?.classList.toggle('active', screenName === 'assembly');
  document.getElementById('switchToGrillBtn')?.classList.toggle('active', screenName === 'grill');
  document.getElementById('switchToBoardBtn')?.classList.toggle('active', screenName === 'board');
  document.getElementById('switchToSinkBtn')?.classList.toggle('active', screenName === 'sink');

  syncStationSlotArraysToTargetCount();
  if (screenName === 'grill') callHook('renderGrill');
  else if (screenName === 'board') callHook('renderBoard');
  else if (screenName === 'sink') callHook('renderSink');

  renderIngredientsMenu();
  updateActionButtonsVisibility();
  updateStationNotificationDots();
  if (!silent) playSound(SOUNDS.buttons);
}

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

window.setAssemblyCategory = function (catId, scrollPos = 0) {
  selectedAssemblyCategory = catId;
  renderIngredientsMenu();
  const tabsEl = document.querySelector('#cat-tabs-setAssemblyCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

export function renderSauces() {
  const renderToGroup = (container) => {
    if (!container) return;
    container.innerHTML = '';
    SAUCES.forEach(s => {
      const chip = document.createElement('div');
      chip.className = 'sauce-chip';
      chip.id = `sauce-${s.id}`;
      chip.innerText = s.name;
      chip.onclick = () => addSauce(s.id);
      container.appendChild(chip);
    });
  };
  renderToGroup(document.getElementById('desktopSaucesGroup'));
  renderToGroup(document.getElementById('mobileSaucesGroup'));
}

export function renderIngredientsMenu() {
  if (state.currentScreen === 'grill') { callHook('renderGrillMenu'); return; }
  if (state.currentScreen === 'board') { callHook('renderBoardMenu'); return; }
  if (state.currentScreen === 'sink') { callHook('renderSinkMenu'); return; }

  const titleEl = document.getElementById('ingredientsTitle');
  const menu = document.getElementById('ingredientsMenu');
  if (!menu) return;
  if (titleEl) titleEl.innerText = 'Ingredients';

  const existingTabs = menu.parentElement.querySelector('.panel-category-tabs');
  if (existingTabs) existingTabs.remove();
  menu.insertAdjacentHTML('beforebegin', getCategoryTabsHtml('setAssemblyCategory', selectedAssemblyCategory));

  menu.innerHTML = '';
  const filteredItems = INGREDIENTS.filter(item => matchesCategory(item.id, selectedAssemblyCategory));

  filteredItems.forEach(item => {
    const id = item.id;
    const rawId = ASSEMBLY_RAW_FALLBACK[id];
    const cleanCooked = Math.max(0, (state.ingredientStock[id] ?? 0) - (state.dirtyStock[id] ?? 0));
    const dirtyCooked = state.dirtyStock[id] ?? 0;
    const cleanRaw = rawId ? Math.max(0, (state.ingredientStock[rawId] ?? 0) - (state.dirtyStock[rawId] ?? 0)) : 0;
    const dirtyRaw = rawId ? (state.dirtyStock[rawId] ?? 0) : 0;
    const totalCount = getAssemblyAvailableStock(id);

    const card = document.createElement('div');
    card.className = 'ingredient-card';
    card.id = `ing-card-${id}`;
    if (state.currentGameMode !== 'sandbox' && totalCount <= 0) card.classList.add('disabled');

    const img = document.createElement('img');
    const useRawPreview = (state.ingredientStock[id] ?? 0) <= 0 && rawId && (state.ingredientStock[rawId] ?? 0) > 0;
    img.src = useRawPreview ? (RAW_ITEM_IMAGES[rawId] || item.image || ITEM_IMAGES[id]) : (item.image || ITEM_IMAGES[id]);
    img.alt = item.name;

    const isItemDirty = (state.ingredientStock[id] ?? 0) > 0
      ? ((state.dirtyStock[id] ?? 0) >= (state.ingredientStock[id] ?? 0))
      : (rawId ? ((state.dirtyStock[rawId] ?? 0) >= (state.ingredientStock[rawId] ?? 0) && (state.ingredientStock[rawId] ?? 0) > 0) : false);
    const isItemGlowing = (state.glowingStock[id] ?? 0) > 0 || (rawId ? (state.glowingStock[rawId] ?? 0) > 0 : false);

    if (isItemDirty) img.classList.add('unwashed-filter');
    if (isItemGlowing) img.classList.add('orange-glow-item');

    const nameSpan = document.createElement('span');
    nameSpan.className = 'ingredient-name';
    nameSpan.innerText = item.name;

    const infoRow = document.createElement('div');
    infoRow.className = 'ingredient-info-row';
    infoRow.appendChild(img);
    infoRow.appendChild(nameSpan);

    const topRow = document.createElement('div');
    topRow.className = 'ingredient-card-top';
    topRow.appendChild(infoRow);

    if (state.currentGameMode !== 'sandbox') {
      const countBadge = document.createElement('span');
      countBadge.className = 'ingredient-stock-count';
      countBadge.innerText = `x${totalCount}`;
      topRow.appendChild(countBadge);
    }

    card.appendChild(topRow);

    if (state.currentGameMode !== 'sandbox') {
      const parts = [];
      if (cleanCooked > 0) parts.push(`clean: ${cleanCooked}`);
      if (dirtyCooked > 0) parts.push(`dirty: ${dirtyCooked}`);
      if (rawId && cleanRaw > 0) parts.push(`raw: ${cleanRaw}`);
      if (rawId && dirtyRaw > 0) parts.push(`dirty raw: ${dirtyRaw}`);
      const subText = parts.length > 0 ? parts.join(' • ') : 'empty';

      const subcountsEl = document.createElement('div');
      subcountsEl.className = 'ingredient-subcounts';
      subcountsEl.innerText = subText;
      card.appendChild(subcountsEl);
    }

    card.onclick = () => addIngredient(id);
    menu.appendChild(card);
  });

  positionServeButtonOnMobile();
}

export function addIngredient(id) {
  if (state.isEating || state.isAddingInProgress) return;
  if (state.currentBurger.length >= MAX_INGREDIENTS) { showLimitWarning(); return; }

  const consumed = consumeAssemblyIngredient(id);
  if (!consumed) {
    playSound(SOUNDS.wrongOrder);
    showToast(`No ${ITEM_NAMES[id] || id} left!`, 'Buy more in the Shop', 'error');
    return;
  }

  state.isAddingInProgress = true;
  const imgUrl = resolveLayerDisplayImage(id, ITEM_IMAGES[id], consumed.isRaw, consumed.rawId);
  const displayName = consumed.isRaw && consumed.rawId && ITEM_NAMES[consumed.rawId]
    ? ITEM_NAMES[consumed.rawId]
    : (ITEM_NAMES[id] || id);

  state.currentBurger.push({
    id,
    stockKey: consumed.stockKey || id,
    name: displayName,
    image: imgUrl,
    isSauce: false,
    isRaw: consumed.isRaw,
    rawId: consumed.rawId,
    isDirty: consumed.isDirty,
    isGlowing: consumed.isGlowing
  });

  recordStatEvent('burger_assembled');
  saveBurgerState();
  renderIngredientsMenu();
  updateBurgerDisplay(true);
  playSound(SOUNDS.addItem);

  setTimeout(() => { state.isAddingInProgress = false; }, 100);
}

export function addSauce(id) {
  if (state.isEating || state.isAddingInProgress) return;
  if (state.currentBurger.length >= MAX_INGREDIENTS) { showLimitWarning(); return; }

  if (state.currentGameMode !== 'sandbox') {
    const consumed = consumeStockUnitWithPriority(id);
    if (!consumed) {
      playSound(SOUNDS.wrongOrder);
      showToast(`No ${ITEM_NAMES[id] || id} left!`, 'Buy more in the Shop', 'error');
      return;
    }
  } else {
    consumeStockUnitWithPriority(id);
  }

  recordStatEvent('item_used', { itemId: id, qty: 1 });
  recordStatEvent('burger_assembled');

  state.isAddingInProgress = true;
  state.currentBurger.push({
    id,
    stockKey: id,
    name: ITEM_NAMES[id] || id,
    image: ITEM_IMAGES[id],
    isSauce: true,
    isRaw: false,
    rawId: null,
    isDirty: false,
    isGlowing: false
  });
  saveBurgerState();
  renderIngredientsMenu();
  updateBurgerDisplay(true);
  playSound(SOUNDS.addSauce);

  setTimeout(() => { state.isAddingInProgress = false; }, 100);
}

export function moveLayer(index, direction) {
  if (state.isEating) return;
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= state.currentBurger.length) return;
  const temp = state.currentBurger[index];
  state.currentBurger[index] = state.currentBurger[newIndex];
  state.currentBurger[newIndex] = temp;
  saveBurgerState();
  updateBurgerDisplay(false);
  playSound(SOUNDS.buttons);
}

export function removeLayer(index) {
  if (state.isEating) return;
  const removed = state.currentBurger[index];
  if (removed && state.currentGameMode !== 'sandbox') {
    returnBurgerLayerToStock(removed);
  }
  state.currentBurger.splice(index, 1);
  saveBurgerState();
  renderIngredientsMenu();
  updateBurgerDisplay(false);
  playSound(SOUNDS.remove);
}

export function getSqueezeOffsetPx(layerId, index) {
  if (SQUEEZE_OFFSETS[layerId] !== undefined) return SQUEEZE_OFFSETS[layerId];
  return (index % 2 === 0) ? 7 : 9;
}

export function updateBurgerDisplay(isNew = false) {
  const stack = document.getElementById('burgerStack');
  const layersList = document.getElementById('layersList');
  const layersTitle = document.getElementById('layersTitle');
  if (!stack || !layersList || !layersTitle) return;

  layersTitle.innerText = `Layers (${state.currentBurger.length}/${MAX_INGREDIENTS})`;
  stack.innerHTML = '';
  layersList.innerHTML = '';

  let zIndexCounter = 1;
  state.currentBurger.forEach((layer, idx) => {
    const img = document.createElement('img');
    img.src = resolveLayerDisplayImage(layer.id, layer.image, layer.isRaw, layer.rawId);
    img.alt = layer.name;
    img.className = 'burger-layer-img';
    if (layer.id === 'raw-cheese') img.classList.add('raw-cheese-layer');
    if (isNew && idx === state.currentBurger.length - 1) img.classList.add('new-layer');
    const sqOffset = getSqueezeOffsetPx(layer.id, idx);
    img.style.setProperty('--sq-offset', `${sqOffset}px`);
    if (state.isSqueezed) img.classList.add('squeezed');
    if (layer.isDirty) img.classList.add('unwashed-filter');
    if (layer.isGlowing) img.classList.add('orange-glow-item');
    img.style.zIndex = zIndexCounter++;
    stack.appendChild(img);

    const itemDiv = document.createElement('div');
    itemDiv.className = 'layer-item';
    const previewImg = document.createElement('img');
    previewImg.src = resolveLayerDisplayImage(layer.id, layer.image, layer.isRaw, layer.rawId);
    previewImg.alt = layer.name;
    previewImg.className = 'layer-preview';
    if (layer.isDirty) previewImg.classList.add('unwashed-filter');
    if (layer.isGlowing) previewImg.classList.add('orange-glow-item');

    const controlsDiv = document.createElement('div');
    controlsDiv.className = 'layer-controls';

    const upBtn = document.createElement('button');
    upBtn.className = 'btn-control';
    upBtn.innerText = '↑';
    upBtn.disabled = (idx === state.currentBurger.length - 1);
    upBtn.onclick = () => moveLayer(idx, 1);

    const downBtn = document.createElement('button');
    downBtn.className = 'btn-control';
    downBtn.innerText = '↓';
    downBtn.disabled = (idx === 0);
    downBtn.onclick = () => moveLayer(idx, -1);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-control delete';
    delBtn.innerText = '✕';
    delBtn.onclick = () => removeLayer(idx);

    controlsDiv.appendChild(upBtn);
    controlsDiv.appendChild(downBtn);
    controlsDiv.appendChild(delBtn);
    itemDiv.appendChild(previewImg);
    itemDiv.appendChild(controlsDiv);
    layersList.appendChild(itemDiv);
  });

  layersList.classList.add('assembly-mode');
  updateActionButtonsVisibility();
}

export function showLimitWarning() {
  const warn = document.getElementById('limitWarning');
  if (!warn) return;
  warn.classList.add('show');
  setTimeout(() => { warn.classList.remove('show'); }, 2000);
}

export function handleSqueezeClick() {
  if (state.isEating || state.currentBurger.length === 0) return;
  state.isSqueezed = !state.isSqueezed;
  recordStatEvent('burger_squeezed');
  document.querySelectorAll('.burger-layer-img').forEach((img, idx) => {
    img.style.setProperty('--sq-offset', `${getSqueezeOffsetPx(state.currentBurger[idx]?.id, idx)}px`);
    img.classList.toggle('squeezed', state.isSqueezed);
  });
  playSound(SOUNDS.squeeze);
}

export function handleResetClick() {
  if (state.isEating || state.currentBurger.length === 0) return;
  if (state.currentGameMode !== 'sandbox') {
    state.currentBurger.forEach(layer => returnBurgerLayerToStock(layer));
  }
  state.currentBurger = [];
  state.isSqueezed = false;
  recordStatEvent('burger_reset');
  saveBurgerState();
  renderIngredientsMenu();
  updateBurgerDisplay(false);
  playSound(SOUNDS.trash);
}

export function handleEatClick() {
  if (state.isEating || state.currentBurger.length === 0) return;
  state.isEating = true;
  state.isSqueezed = false;
  recordStatEvent('burger_eaten');
  playSound(SOUNDS.eating);
  const stack = document.getElementById('burgerStack');
  if (stack) stack.classList.add('eating');
  setTimeout(() => {
    state.currentBurger = [];
    if (stack) stack.classList.remove('eating');
    state.isEating = false;
    saveBurgerState();
    updateBurgerDisplay(false);
  }, 2000);
}

export function handleDownloadPngClick() {
  if (state.currentBurger.length === 0) { showToast('Nothing to download!', 'Add ingredients to your burger first', 'warning'); return; }
  if (typeof html2canvas === 'undefined') { showToast('Library not loaded!', '', 'error'); return; }
  playSound(SOUNDS.buttons);
  const burgerStack = document.getElementById('burgerStack');
  const burgerWrapper = document.querySelector('.burger-wrapper');
  const originalTransform = burgerStack.style.transform;
  const originalWrapperMinHeight = burgerWrapper ? burgerWrapper.style.minHeight : '';
  const originalWrapperJustify = burgerWrapper ? burgerWrapper.style.justifyContent : '';

  burgerStack.style.transform = 'none';
  burgerStack.classList.add('capturing-png');
  if (burgerWrapper) { burgerWrapper.style.minHeight = 'auto'; burgerWrapper.style.justifyContent = 'flex-start'; }

  html2canvas(burgerStack, { backgroundColor: null, scale: 2, useCORS: true, logging: false }).then(canvas => {
    const link = document.createElement('a');
    link.download = `burger-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }).catch(() => {
    showToast('Error generating PNG', '', 'error');
  }).finally(() => {
    burgerStack.style.transform = originalTransform;
    burgerStack.classList.remove('capturing-png');
    if (burgerWrapper) { burgerWrapper.style.minHeight = originalWrapperMinHeight; burgerWrapper.style.justifyContent = originalWrapperJustify; }
  });
}

const toggleUiBtn = document.getElementById('toggleUiBtn');
if (toggleUiBtn) {
  toggleUiBtn.onclick = () => {
    isUiHidden = !isUiHidden;
    document.body.classList.toggle('ui-hidden', isUiHidden);
    toggleUiBtn.innerText = isUiHidden ? '🙈' : '👁️';
    positionServeButtonOnMobile();
    updateMoneyPopupPosition();
    positionMusicToast();
    updateCriticModifierBadge();
  };
}
