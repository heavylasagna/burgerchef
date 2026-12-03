import {
  SHOP_ITEMS,
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS,
  SAUCES_LIST,
  ITEM_IMAGES,
  DISPLAY_NAMES,
  INGREDIENT_HEIGHTS
} from './config.js';
import {
  state,
  registerHook,
  getModeKey,
  saveStock,
  saveBurgerStack,
  showToast
} from './state.js';
import { SOUNDS, playSound } from './audio.js';
import {
  stopAllStationAudio,
  initGrillStructure,
  renderGrill,
  initBoardStructure,
  renderBoard,
  initSinkStructure,
  renderSink,
  putItemOnGrill,
  putItemOnBoard,
  putItemInSink,
  addIngredient,
  removeIngredient,
  clearBurger
} from './stations.js';

export function setupWheelScrollForContainer(container) {
  if (!container || container.dataset.wheelBound === 'true') return;
  container.dataset.wheelBound = 'true';
  container.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && container.scrollWidth > container.clientWidth) {
      e.preventDefault();
      container.scrollLeft += e.deltaY;
    }
  }, { passive: false });
}

export function positionServeButtonOnMobile() {
  const serveBtn = document.getElementById('serveBtn');
  if (!serveBtn) return;
  if (window.innerWidth > 900) {
    serveBtn.style.position = '';
    serveBtn.style.left = '';
    serveBtn.style.right = '';
    serveBtn.style.bottom = '';
    serveBtn.style.top = '';
    serveBtn.style.zIndex = '';
    return;
  }
  const bottomPanel = document.getElementById('bottomPanel');
  const bottomRect = bottomPanel && !document.body.classList.contains('ui-hidden')
    ? bottomPanel.getBoundingClientRect()
    : null;
  const bottomPx = bottomRect ? Math.max(14, Math.round(window.innerHeight - bottomRect.top + 10)) : 18;
  serveBtn.style.position = 'fixed';
  serveBtn.style.right = '14px';
  serveBtn.style.left = 'auto';
  serveBtn.style.top = 'auto';
  serveBtn.style.bottom = `${bottomPx}px`;
  serveBtn.style.zIndex = '165';
}

export function updateActionButtonsVisibility() {
  const serveBtn = document.getElementById('serveBtn');
  if (serveBtn) {
    const hasOrder = Boolean(state.currentActiveOrder);
    serveBtn.style.display = hasOrder ? 'inline-flex' : 'none';
    positionServeButtonOnMobile();
  }
}

export function resetAssemblyUiState() {
  state.isEating = false;
  state.isSqueezed = false;
  state.currentBurger = [];
  const stackEl = document.getElementById('burgerStack');
  if (stackEl) {
    stackEl.classList.remove('eating', 'squeezed');
    stackEl.innerHTML = '';
  }
  const layersEl = document.getElementById('burgerLayersList');
  if (layersEl) layersEl.innerHTML = '';
  updateActionButtonsVisibility();
}

function getSafeQty(mapObj, id) {
  const n = parseInt(mapObj?.[id], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function renderIngredientsMenu() {
  const container = document.getElementById('ingredientsGrid') || document.getElementById('ingredientsMenu');
  if (!container) return;
  container.innerHTML = '';

  const isInfinite = state.currentGameMode === 'sandbox';
  SHOP_ITEMS.forEach(item => {
    const stockCount = getSafeQty(state.ingredientStock, item.id);
    const glowCount = getSafeQty(state.glowingStock, item.id);
    const dirtyCount = getSafeQty(state.dirtyStock, item.id);
    const isGrillRaw = Boolean(GRILLABLE_ITEMS[item.id]);
    const isRaw = isGrillRaw && item.id !== 'hashbrown';
    const isDirty = !isInfinite && dirtyCount > 0;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ingredient-btn';
    if (!isInfinite && stockCount <= 0) btn.classList.add('out-of-stock');
    if (!isInfinite && glowCount > 0) btn.classList.add('has-glow');
    if (isDirty) btn.classList.add('is-dirty');
    btn.disabled = !isInfinite && stockCount <= 0;

    const badgeText = isInfinite ? '∞' : `${stockCount}${glowCount > 0 ? ` ✨${glowCount}` : ''}`;
    btn.innerHTML = `
      <img src="${item.image}" alt="${item.name}" class="${isDirty ? 'unwashed-filter' : ''}">
      <span class="ingredient-name">${item.name}</span>
      <span class="ingredient-stock">${badgeText}</span>
    `;
    btn.onclick = () => addIngredient(item.id, isRaw, isRaw ? item.id : null, isDirty);
    container.appendChild(btn);
  });
}

export function renderGrillIngredientsMenu() {
  const container = document.getElementById('grillIngredientsList');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  Object.values(GRILLABLE_ITEMS).forEach(cfg => {
    const stockCount = getSafeQty(state.ingredientStock, cfg.rawId);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'station-source-btn';
    btn.disabled = !isInfinite && stockCount <= 0;
    btn.innerHTML = `
      <img src="${cfg.menuImage}" alt="${cfg.name}">
      <div class="station-source-info">
        <span class="station-source-name">${cfg.name}</span>
        <span class="station-source-stock">Stock: ${isInfinite ? '∞' : stockCount}</span>
      </div>
    `;
    btn.onclick = () => putItemOnGrill(cfg.rawId);
    container.appendChild(btn);
  });
}

export function renderGrillCookedInventory() {
  const container = document.getElementById('grillCookedList');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  Object.values(GRILLABLE_ITEMS).forEach(cfg => {
    const count = getSafeQty(state.ingredientStock, cfg.cookedId);
    const glow = getSafeQty(state.glowingStock, cfg.cookedId);
    const row = document.createElement('div');
    row.className = 'station-stock-row';
    row.innerHTML = `
      <img src="${cfg.cookedImage}" alt="${cfg.name}">
      <span class="station-stock-name">${cfg.name}${glow > 0 ? ` ✨${glow}` : ''}</span>
      <span class="station-stock-count">${isInfinite ? '∞' : count}</span>
    `;
    container.appendChild(row);
  });
}

export function renderBoardUncutMenu() {
  const container = document.getElementById('boardUncutList');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  Object.values(BOARD_PRODUCE_ITEMS).forEach(cfg => {
    const stockCount = getSafeQty(state.ingredientStock, cfg.produceKey);
    const dirtyCount = getSafeQty(state.dirtyStock, cfg.produceKey);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'station-source-btn';
    btn.disabled = !isInfinite && stockCount <= 0;
    btn.innerHTML = `
      <img src="${cfg.rawImage}" alt="${cfg.name}" class="${!isInfinite && dirtyCount > 0 ? 'unwashed-filter' : ''}">
      <div class="station-source-info">
        <span class="station-source-name">${cfg.name}</span>
        <span class="station-source-stock">Stock: ${isInfinite ? '∞' : stockCount}${!isInfinite && dirtyCount > 0 ? ` (🧼${dirtyCount})` : ''}</span>
      </div>
    `;
    btn.onclick = () => putItemOnBoard(cfg.produceKey);
    container.appendChild(btn);
  });
}

export function renderBoardSlicedInventory() {
  const container = document.getElementById('boardSlicedList');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  Object.values(BOARD_PRODUCE_ITEMS).forEach(cfg => {
    const count = getSafeQty(state.ingredientStock, cfg.produceKey);
    const glow = getSafeQty(state.glowingStock, cfg.produceKey);
    const row = document.createElement('div');
    row.className = 'station-stock-row';
    row.innerHTML = `
      <img src="${cfg.cutImage}" alt="${cfg.name}">
      <span class="station-stock-name">${cfg.name}${glow > 0 ? ` ✨${glow}` : ''}</span>
      <span class="station-stock-count">${isInfinite ? '∞' : count}</span>
    `;
    container.appendChild(row);
  });
}

export function renderSinkUnwashedMenu() {
  const container = document.getElementById('sinkUnwashedList');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  Object.values(SINK_WASHABLE_ITEMS).forEach(cfg => {
    const dirtyCount = getSafeQty(state.dirtyStock, cfg.unwashedId);
    const stockCount = getSafeQty(state.ingredientStock, cfg.unwashedId);
    const canWash = isInfinite || (dirtyCount > 0 && stockCount > 0);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'station-source-btn';
    btn.disabled = !canWash;
    btn.innerHTML = `
      <img src="${cfg.rawImage}" alt="${cfg.name}" class="unwashed-filter">
      <div class="station-source-info">
        <span class="station-source-name">${cfg.name}</span>
        <span class="station-source-stock">Dirty: ${isInfinite ? '∞' : dirtyCount}</span>
      </div>
    `;
    btn.onclick = () => putItemInSink(cfg.unwashedId);
    container.appendChild(btn);
  });
}

export function renderSinkWashedInventory() {
  const container = document.getElementById('sinkWashedList');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  Object.values(SINK_WASHABLE_ITEMS).forEach(cfg => {
    const count = getSafeQty(state.ingredientStock, cfg.washedId);
    const glow = getSafeQty(state.glowingStock, cfg.washedId);
    const row = document.createElement('div');
    row.className = 'station-stock-row';
    row.innerHTML = `
      <img src="${cfg.washedImage}" alt="${cfg.name}">
      <span class="station-stock-name">${cfg.name}${glow > 0 ? ` ✨${glow}` : ''}</span>
      <span class="station-stock-count">${isInfinite ? '∞' : count}</span>
    `;
    container.appendChild(row);
  });
}

export function renderSauces() {
  const container = document.getElementById('saucesBar') || document.getElementById('saucesContainer');
  if (!container) return;
  container.innerHTML = '';
  const isInfinite = state.currentGameMode === 'sandbox';

  SAUCES_LIST.forEach(sauce => {
    const count = getSafeQty(state.ingredientStock, sauce.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sauce-btn';
    btn.disabled = !isInfinite && count <= 0;
    btn.innerHTML = `
      <img src="${ITEM_IMAGES[sauce.id] || ''}" alt="${sauce.name}">
      <span>${sauce.name}</span>
      <small>${isInfinite ? '∞' : count}</small>
    `;
    btn.onclick = () => addIngredient(sauce.id, false, null, false);
    container.appendChild(btn);
  });
}

export function renderLayersList() {
  const listEl = document.getElementById('burgerLayersList');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (!state.currentBurger.length) {
    listEl.innerHTML = '<div class="empty-layers-hint">No layers yet</div>';
    return;
  }

  state.currentBurger.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'burger-layer-item';
    const label = item.name || DISPLAY_NAMES[item.id] || item.id;
    row.innerHTML = `
      <div class="layer-item-left">
        <img src="${item.src || ITEM_IMAGES[item.id] || ''}" alt="${label}">
        <span class="layer-item-name">${label}${item.hasGlow ? ' ✨' : ''}</span>
      </div>
      <button type="button" class="layer-remove-btn" title="Remove layer">✕</button>
    `;
    row.querySelector('.layer-remove-btn')?.addEventListener('click', () => removeIngredient(idx));
    listEl.appendChild(row);
  });
}

export function updateBurgerDisplay(animateLast = false) {
  const stackEl = document.getElementById('burgerStack');
  if (!stackEl) return;
  stackEl.innerHTML = '';

  let cumulativeOffset = 0;
  state.currentBurger.forEach((item, index) => {
    const layer = document.createElement('img');
    layer.className = 'burger-layer';
    layer.src = item.src || ITEM_IMAGES[item.id] || '';
    layer.alt = item.name || item.id;
    layer.style.zIndex = String(index + 1);
    layer.style.bottom = `${cumulativeOffset}px`;
    if (item.isDirty) layer.classList.add('unwashed-filter');
    if (item.hasGlow) layer.classList.add('minigame-glow');
    if (animateLast && index === state.currentBurger.length - 1) {
      layer.classList.add('layer-pop');
    }
    stackEl.appendChild(layer);
    cumulativeOffset += INGREDIENT_HEIGHTS[item.id] || 16;
  });

  renderLayersList();
}

export function switchScreen(screenName, silent = false) {
  const validScreens = ['assembly', 'grill', 'board', 'sink'];
  const target = validScreens.includes(screenName) ? screenName : 'assembly';

  if (state.currentScreen !== target) {
    stopAllStationAudio();
  }

  state.currentScreen = target;
  localStorage.setItem('burger_current_screen', target);
  document.body.dataset.screen = target;

  document.querySelectorAll('.station-screen').forEach(sec => {
    sec.classList.toggle('active', sec.dataset.screen === target);
  });

  if (target === 'assembly') {
    renderIngredientsMenu();
    renderSauces();
    updateBurgerDisplay(false);
    updateActionButtonsVisibility();
  } else if (target === 'grill') {
    initGrillStructure();
    renderGrillIngredientsMenu();
    renderGrillCookedInventory();
    renderGrill();
  } else if (target === 'board') {
    initBoardStructure();
    renderBoardUncutMenu();
    renderBoardSlicedInventory();
    renderBoard();
  } else if (target === 'sink') {
    initSinkStructure();
    renderSinkUnwashedMenu();
    renderSinkWashedInventory();
    renderSink();
  }

  if (!silent) playSound(SOUNDS.buttons);
}

function initAssemblyControls() {
  document.getElementById('switchToGrillBtn')?.addEventListener('click', () => switchScreen('grill'));
  document.getElementById('switchToBoardBtn')?.addEventListener('click', () => switchScreen('board'));
  document.getElementById('switchToSinkBtn')?.addEventListener('click', () => switchScreen('sink'));
  document.querySelectorAll('[data-back-to-assembly]').forEach(btn => {
    btn.addEventListener('click', () => switchScreen('assembly'));
  });

  document.getElementById('clearBurgerBtn')?.addEventListener('click', () => clearBurger(true));

  document.getElementById('eatBurgerBtn')?.addEventListener('click', () => {
    if (state.isEating || state.isSqueezed) return;
    if (state.currentBurger.length === 0) {
      showToast('Nothing to eat!', 'Build a burger first.', 'warning');
      return;
    }
    state.isEating = true;
    const stackEl = document.getElementById('burgerStack');
    stackEl?.classList.add('eating');
    playSound(SOUNDS.eat);
    setTimeout(() => {
      stackEl?.classList.remove('eating');
      state.currentBurger = [];
      saveBurgerStack();
      state.isEating = false;
      updateBurgerDisplay(false);
      callHook('trackQuestProgress', 'eat_burgers', 1);
      showToast('Yum!', 'Burger eaten!', 'success');
    }, 650);
  });

  document.getElementById('squeezeBurgerBtn')?.addEventListener('click', () => {
    if (state.isEating || state.isSqueezed) return;
    if (state.currentBurger.length === 0) {
      showToast('Nothing to squeeze!', 'Build a burger first.', 'warning');
      return;
    }
    state.isSqueezed = true;
    const stackEl = document.getElementById('burgerStack');
    stackEl?.classList.add('squeezed');
    playSound(SOUNDS.squeeze);
    setTimeout(() => {
      stackEl?.classList.remove('squeezed');
      state.isSqueezed = false;
    }, 500);
  });

  window.addEventListener('resize', () => {
    positionServeButtonOnMobile();
  });
}

initAssemblyControls();

registerHook('renderIngredientsMenu', renderIngredientsMenu);
registerHook('renderGrillIngredientsMenu', renderGrillIngredientsMenu);
registerHook('renderGrillCookedInventory', renderGrillCookedInventory);
registerHook('renderBoardUncutMenu', renderBoardUncutMenu);
registerHook('renderBoardSlicedInventory', renderBoardSlicedInventory);
registerHook('renderSinkUnwashedMenu', renderSinkUnwashedMenu);
registerHook('renderSinkWashedInventory', renderSinkWashedInventory);
registerHook('updateBurgerDisplay', updateBurgerDisplay);
registerHook('updateActionButtonsVisibility', updateActionButtonsVisibility);
