import {
  MAX_INGREDIENTS,
  INGREDIENTS,
  SAUCES,
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS,
  RAW_ITEM_POISON_CHANCE,
  ASSEMBLY_RAW_FALLBACK
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  getCurrentSpeed,
  getAssemblyAvailableStock,
  getStockPriorityState,
  getStockStatusCounts,
  consumeAssemblyIngredient,
  consumeStockUnitWithPriority,
  returnBurgerLayerToStock,
  resolveLayerDisplayImage,
  saveBurgerState,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  recordActivityLog,
  showToast
} from './state.js';
import { SOUNDS, playSound, positionMusicToast } from './audio.js';
import {
  manageCuttingAudio,
  manageWashingAudio,
  manageSizzlingAudio,
  initGrillStructure,
  renderGrill,
  addToGrill,
  initBoardStructure,
  renderBoard,
  addToBoard,
  initSinkStructure,
  renderSink,
  addToSink
} from './stations.js';

let assemblyActiveCategory = 'all';
let grillRawActiveCategory = 'all';
let grillCookedActiveCategory = 'all';
let boardUncutActiveCategory = 'all';
let boardSlicedActiveCategory = 'all';
let sinkUnwashedActiveCategory = 'all';
let sinkWashedActiveCategory = 'all';
let resetClickCount = 0;
let resetClickTimeout = null;

export function setupWheelScrollForContainer(tabsEl) {
  if (!tabsEl) return;
  tabsEl.addEventListener('wheel', (e) => {
    if (e.deltaY !== 0) {
      e.preventDefault();
      tabsEl.scrollLeft += e.deltaY;
    }
  }, { passive: false });
}

export function updatePutAwayButtonState() {
  const putAwayBtn = document.getElementById('putAwayFloatingBtn');
  if (!putAwayBtn) return;
  putAwayBtn.classList.toggle('active', Boolean(state.isPutAwayMode));
}

export function setPutAwayMode(enabled, silent = false) {
  const next = Boolean(enabled);
  if (state.isPutAwayMode === next) {
    updatePutAwayButtonState();
    return;
  }
  state.isPutAwayMode = next;
  if (next && state.isBinSelectMode) {
    exitBinSelectMode(true);
  }
  if (!silent) playSound(SOUNDS.buttons);
  updatePutAwayButtonState();
  if (state.currentScreen === 'grill') renderGrill();
  else if (state.currentScreen === 'board') renderBoard();
  else if (state.currentScreen === 'sink') renderSink();
}

export function togglePutAwayMode() {
  if (!['grill', 'board', 'sink'].includes(state.currentScreen)) return;
  setPutAwayMode(!state.isPutAwayMode, false);
}

export function positionServeButtonOnMobile() {
  const serveFloatingBtn = document.getElementById('serveFloatingBtn');
  const putAwayFloatingBtn = document.getElementById('putAwayFloatingBtn');
  const rightPanel = document.getElementById('rightPanel');

  if (serveFloatingBtn) {
    if (window.innerWidth > 900) {
      serveFloatingBtn.style.top = '';
      serveFloatingBtn.classList.remove('hidden-serve-btn');
    } else {
      const hasOrderOrMode = state.currentActiveOrder !== null || getCurrentSpeed() !== 'no-orders';
      const shouldShow = state.currentScreen === 'assembly' && hasOrderOrMode && !document.body.classList.contains('ui-hidden');

      if (!shouldShow || !rightPanel) {
        serveFloatingBtn.classList.add('hidden-serve-btn');
      } else {
        serveFloatingBtn.classList.remove('hidden-serve-btn');
        const panelRect = rightPanel.getBoundingClientRect();
        const btnHeight = serveFloatingBtn.offsetHeight || 32;
        serveFloatingBtn.style.top = `${Math.max(8, panelRect.top - btnHeight - 6)}px`;
      }
    }
  }

  if (putAwayFloatingBtn) {
    const isStation = ['grill', 'board', 'sink'].includes(state.currentScreen);
    const shouldShowStationBtn = isStation && !document.body.classList.contains('ui-hidden');
    if (!shouldShowStationBtn) {
      putAwayFloatingBtn.classList.add('hidden-serve-btn');
    } else {
      putAwayFloatingBtn.classList.remove('hidden-serve-btn');
      if (window.innerWidth <= 900 && rightPanel) {
        const panelRect = rightPanel.getBoundingClientRect();
        const btnHeight = putAwayFloatingBtn.offsetHeight || 32;
        putAwayFloatingBtn.style.top = `${Math.max(8, panelRect.top - btnHeight - 6)}px`;
      } else {
        putAwayFloatingBtn.style.top = '';
      }
    }
  }
}

export function updateActionButtonsVisibility() {
  const isMobile = window.innerWidth <= 900;
  const isSpecialScreen = ['grill', 'board', 'sink'].includes(state.currentScreen);
  const squeezeBtn = document.getElementById('squeezeBtn');
  const eatBtn = document.getElementById('eatBtn');
  const serveFloatingBtn = document.getElementById('serveFloatingBtn');
  const putAwayFloatingBtn = document.getElementById('putAwayFloatingBtn');
  const submitOrderBtn = document.getElementById('submitOrderBtn');
  const forceOrderBtn = document.getElementById('forceOrderBtn');
  const skipOrderBtn = document.getElementById('skipOrderBtn');
  const knifeBtn = document.getElementById('knifeBtn');

  if (squeezeBtn) squeezeBtn.style.display = isSpecialScreen ? 'none' : 'flex';

  const currentSpeed = getCurrentSpeed();
  const isSandboxOrCasual = state.currentGameMode === 'sandbox' || state.currentGameMode === 'casual';

  if (eatBtn) {
    if (isSpecialScreen || state.currentGameMode === 'turbo') eatBtn.style.display = 'none';
    else if (isSandboxOrCasual) eatBtn.style.display = currentSpeed === 'no-orders' ? 'flex' : 'none';
    else eatBtn.style.display = 'flex';
  }

  const hasOrderOrMode = state.currentActiveOrder !== null || currentSpeed !== 'no-orders';

  if (serveFloatingBtn) {
    if (isSpecialScreen) {
      serveFloatingBtn.style.display = 'none';
      serveFloatingBtn.classList.add('hidden-serve-btn');
    } else if (isMobile) {
      serveFloatingBtn.style.display = '';
      positionServeButtonOnMobile();
    } else {
      serveFloatingBtn.classList.remove('hidden-serve-btn');
      serveFloatingBtn.style.display = (state.currentScreen !== 'assembly' || !hasOrderOrMode) ? 'none' : 'flex';
    }
  }

  if (putAwayFloatingBtn) {
    if (!isSpecialScreen) {
      putAwayFloatingBtn.style.display = 'none';
      putAwayFloatingBtn.classList.add('hidden-serve-btn');
    } else if (isMobile) {
      putAwayFloatingBtn.style.display = '';
      positionServeButtonOnMobile();
    } else {
      putAwayFloatingBtn.classList.remove('hidden-serve-btn');
      putAwayFloatingBtn.style.display = 'flex';
    }
    updatePutAwayButtonState();
  }

  if (submitOrderBtn) submitOrderBtn.style.display = (!isMobile || isSpecialScreen || state.currentScreen !== 'assembly' || !hasOrderOrMode) ? 'none' : 'flex';
  if (forceOrderBtn) forceOrderBtn.style.display = (isSpecialScreen || state.currentGameMode === 'turbo') ? 'none' : 'flex';
  if (skipOrderBtn) skipOrderBtn.style.display = isSpecialScreen ? 'none' : 'flex';
  if (knifeBtn) knifeBtn.style.display = state.currentScreen === 'board' ? 'flex' : 'none';
  positionMusicToast();
}

function updateDotOnButton(btnElement, show) {
  if (!btnElement) return;
  let wrapper = btnElement.closest('.screen-btn-wrapper');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'screen-btn-wrapper';
    btnElement.parentNode.insertBefore(wrapper, btnElement);
    wrapper.appendChild(btnElement);
  }
  let dot = wrapper.querySelector('.screen-notification-dot');
  if (show) {
    if (!dot) {
      dot = document.createElement('div');
      dot.className = 'screen-notification-dot';
      wrapper.appendChild(dot);
    }
  } else if (dot) {
    dot.remove();
  }
}

export function updateStationNotificationDots() {
  updateDotOnButton(document.getElementById('switchToGrillBtn'), state.grillSlots.some(s => s && (s.state === 'ready' || s.state === 'needsFlip')));
  updateDotOnButton(document.getElementById('switchToBoardBtn'), state.boardSlots.some(s => s && s.state === 'ready'));
  updateDotOnButton(document.getElementById('switchToSinkBtn'), state.sinkSlots.some(s => s && s.state === 'ready'));
}

export function enterBinSelectMode() {
  if (state.isPutAwayMode) setPutAwayMode(false, true);
  state.isBinSelectMode = true;
  state.selectedGrillIndicesForBin = [];
  state.selectedBoardIndicesForBin = [];
  state.selectedSinkIndicesForBin = [];
  showToast('Select items to bin', '', 'warning');
  showBinConfirmBar();
  if (state.currentScreen === 'grill') renderGrill();
  if (state.currentScreen === 'board') renderBoard();
  if (state.currentScreen === 'sink') renderSink();
}

export function exitBinSelectMode(silentRender = false) {
  state.isBinSelectMode = false;
  state.selectedGrillIndicesForBin = [];
  state.selectedBoardIndicesForBin = [];
  state.selectedSinkIndicesForBin = [];
  const bar = document.getElementById('binConfirmBar');
  if (bar) bar.remove();
  if (!silentRender) {
    if (state.currentScreen === 'grill') renderGrill();
    if (state.currentScreen === 'board') renderBoard();
    if (state.currentScreen === 'sink') renderSink();
  }
}

function showBinConfirmBar() {
  let bar = document.getElementById('binConfirmBar');
  if (bar) bar.remove();
  bar = document.createElement('div');
  bar.id = 'binConfirmBar';
  bar.className = 'bin-confirm-bar';
  bar.innerHTML = `
    <button class="btn-action btn-confirm" title="Confirm" onclick="window.confirmBinActiveItems()">✔</button>
    <button class="btn-action btn-cancel" title="Cancel" onclick="window.exitBinSelectMode()">✕</button>
  `;
  document.body.appendChild(bar);
}

window.confirmBinActiveItems = function () {
  playSound(SOUNDS.bin);
  let count = 0;
  if (state.currentScreen === 'grill') {
    count = state.selectedGrillIndicesForBin.length;
    state.selectedGrillIndicesForBin.forEach(idx => { state.grillSlots[idx] = null; });
    saveGrillState();
  } else if (state.currentScreen === 'board') {
    count = state.selectedBoardIndicesForBin.length;
    state.selectedBoardIndicesForBin.forEach(idx => { state.boardSlots[idx] = null; });
    saveBoardState();
  } else if (state.currentScreen === 'sink') {
    count = state.selectedSinkIndicesForBin.length;
    state.selectedSinkIndicesForBin.forEach(idx => { state.sinkSlots[idx] = null; });
    saveSinkState();
  }
  recordActivityLog('Discarded station slots', `${count} item(s) on ${state.currentScreen}`, 'station');
  exitBinSelectMode();
  showToast('Items discarded', '', 'success');
};
window.exitBinSelectMode = exitBinSelectMode;

export function switchScreen(screen, silent = false) {
  if (!silent) playSound(SOUNDS.buttons);
  if (state.isPutAwayMode) {
    state.isPutAwayMode = false;
    updatePutAwayButtonState();
  }
  state.currentScreen = screen;
  localStorage.setItem('burger_current_screen', screen);

  if (screen !== 'board') manageCuttingAudio(false);
  if (screen !== 'sink') manageWashingAudio(false);
  if (screen !== 'grill') manageSizzlingAudio(false);
  if (state.isBinSelectMode) exitBinSelectMode(true);

  ['assembly', 'grill', 'board', 'sink'].forEach(sc => {
    const btn = document.getElementById(`switchTo${sc[0].toUpperCase() + sc.slice(1)}Btn`);
    const stage = document.getElementById(`${sc === 'assembly' ? 'center' : sc}Stage`);
    if (btn) btn.classList.toggle('active', screen === sc);
    if (stage) stage.style.display = screen === sc ? 'flex' : 'none';
  });

  const rightPanel = document.getElementById('rightPanel');
  const leftPanel = document.getElementById('leftPanel');
  const desktopSaucesGroup = document.getElementById('desktopSaucesGroup');
  const mobileSaucesGroup = document.getElementById('mobileSaucesGroup');

  if (rightPanel) rightPanel.style.display = 'flex';
  if (leftPanel) leftPanel.style.display = 'flex';
  if (desktopSaucesGroup) desktopSaucesGroup.classList.toggle('hidden-on-grill', screen !== 'assembly');
  if (mobileSaucesGroup) mobileSaucesGroup.classList.toggle('hidden-on-grill', screen !== 'assembly');

  if (screen === 'assembly') { renderIngredientsMenu(); updateBurgerDisplay(false); }
  else if (screen === 'grill') { renderGrillIngredientsMenu(); renderGrillCookedInventory(); initGrillStructure(); renderGrill(); }
  else if (screen === 'board') { renderBoardUncutMenu(); renderBoardSlicedInventory(); initBoardStructure(); renderBoard(); }
  else if (screen === 'sink') { renderSinkUnwashedMenu(); renderSinkWashedInventory(); initSinkStructure(); renderSink(); }

  updateActionButtonsVisibility();
  updateStationNotificationDots();
  positionServeButtonOnMobile();
  requestAnimationFrame(() => positionMusicToast());
}

function renderCategoryTabs(activeCat, cbName, catsList) {
  const tabsId = `cat-tabs-${cbName}`;
  let tabsHtml = `<div class="panel-category-tabs" id="${tabsId}">`;
  catsList.forEach(c => {
    tabsHtml += `<button class="panel-tab-btn ${activeCat === c.id ? 'active' : ''}" onclick="window.handleTabClick('${cbName}', '${c.id}')">${c.label}</button>`;
  });
  tabsHtml += '</div>';
  setTimeout(() => {
    const el = document.getElementById(tabsId);
    if (el) setupWheelScrollForContainer(el);
  }, 0);
  return tabsHtml;
}

const STANDARD_CATS = [
  { id: 'all', label: 'All' }, { id: 'bread', label: 'Bread' },
  { id: 'patty', label: 'Patty' }, { id: 'protein', label: 'Protein' }, { id: 'vegetables', label: 'Veg' }
];
const BOARD_CATS = [
  { id: 'all', label: 'All' }, { id: 'protein', label: 'Protein' }, { id: 'vegetables', label: 'Veg' }, { id: 'fruit', label: 'Fruit' }
];
const SINK_CATS = [
  { id: 'all', label: 'All' }, { id: 'vegetables', label: 'Veg' }, { id: 'fruit', label: 'Fruit' }
];

window.setAssemblyCategory = (cat, s = null) => { assemblyActiveCategory = cat; renderIngredientsMenu(s); };
window.setGrillRawCategory = (cat, s = null) => { grillRawActiveCategory = cat; renderGrillIngredientsMenu(s); };
window.setGrillCookedCategory = (cat, s = null) => { grillCookedActiveCategory = cat; renderGrillCookedInventory(s); };
window.setBoardUncutCategory = (cat, s = null) => { boardUncutActiveCategory = cat; renderBoardUncutMenu(s); };
window.setBoardSlicedCategory = (cat, s = null) => { boardSlicedActiveCategory = cat; renderBoardSlicedInventory(s); };
window.setSinkUnwashedCategory = (cat, s = null) => { sinkUnwashedActiveCategory = cat; renderSinkUnwashedMenu(s); };
window.setSinkWashedCategory = (cat, s = null) => { sinkWashedActiveCategory = cat; renderSinkWashedInventory(s); };

function renderPanelWithTabs({ panel, container, title, tabsHtml, cardsHtml, tabId, savedScroll }) {
  const rightPanel = document.getElementById('rightPanel');
  if (!panel || !container || !rightPanel) return;
  const titleEl = panel.querySelector('.panel-title');
  if (titleEl) titleEl.innerText = title;

  const inner = container.querySelector('.scrollable-items-list');
  const listScrollTop = inner ? inner.scrollTop : container.scrollTop;
  const tabsEl = document.getElementById(tabId);
  const actualScroll = savedScroll !== null ? savedScroll : (tabsEl ? tabsEl.scrollLeft : 0);

  container.innerHTML = `${tabsHtml}<div class="scrollable-items-list" style="display:flex; flex-direction:column; gap:8px; overflow-y:auto; flex:1; min-height:0;">${cardsHtml}</div>`;

  const newInner = container.querySelector('.scrollable-items-list');
  if (newInner) newInner.scrollTop = listScrollTop;
  requestAnimationFrame(() => {
    if (newInner) newInner.scrollTop = listScrollTop;
    const nextTabs = document.getElementById(tabId);
    if (nextTabs) {
      nextTabs.style.scrollBehavior = 'auto';
      nextTabs.scrollLeft = actualScroll;
      requestAnimationFrame(() => { nextTabs.scrollLeft = actualScroll; nextTabs.style.scrollBehavior = ''; });
    }
    positionServeButtonOnMobile();
    positionMusicToast();
  });
}

function getStatusFilterClass(priorityState) {
  if (!priorityState) return '';
  const classes = [];
  if (priorityState.isGlowing) classes.push('orange-glow-item');
  if (priorityState.isDirty) classes.push('unwashed-filter');
  return classes.join(' ');
}

function renderStatusCountsSubline(stockId) {
  if (state.currentGameMode === 'sandbox') return '';
  const { shiny, clean, dirty } = getStockStatusCounts(stockId);
  const parts = [];
  if (shiny > 0) parts.push(`Shiny: ${shiny}`);
  if (clean > 0) parts.push(`Clean: ${clean}`);
  if (dirty > 0) parts.push(`Dirty: ${dirty}`);
  if (!parts.length) return '';
  return `<div class="stock-status-subline">${parts.join(', ')}</div>`;
}

function resolveAssemblyNextPreview(item) {
  const cookedTotal = state.ingredientStock[item.id] ?? 0;
  const cookedGlow = state.glowingStock[item.id] ?? 0;
  const rawId = ASSEMBLY_RAW_FALLBACK[item.id];
  const rawTotal = rawId ? (state.ingredientStock[rawId] ?? 0) : 0;
  const rawGlow = rawId ? (state.glowingStock[rawId] ?? 0) : 0;

  if (state.currentGameMode !== 'sandbox' && cookedGlow <= 0 && rawGlow > 0 && rawTotal > 0) {
    const rawPrio = getStockPriorityState(rawId);
    const rawImg = resolveLayerDisplayImage(rawId, item.image, true, rawId);
    return { img: rawImg, filterClass: getStatusFilterClass(rawPrio), countKey: rawId };
  }

  if (cookedTotal > 0 || state.currentGameMode === 'sandbox') {
    const p = getStockPriorityState(item.id);
    return { img: item.image, filterClass: getStatusFilterClass(p), countKey: item.id };
  }

  if (rawId && rawTotal > 0) {
    const rawPrio = getStockPriorityState(rawId);
    const rawImg = resolveLayerDisplayImage(rawId, item.image, true, rawId);
    return { img: rawImg, filterClass: getStatusFilterClass(rawPrio), countKey: rawId };
  }

  return { img: item.image, filterClass: '', countKey: item.id };
}

export function renderIngredientsMenu(savedScroll = null) {
  if (state.currentScreen !== 'assembly') return;
  const rightPanel = document.getElementById('rightPanel');
  const ingredientsMenu = document.getElementById('ingredientsMenu');
  const filtered = assemblyActiveCategory === 'all' ? INGREDIENTS : INGREDIENTS.filter(i => i.category === assemblyActiveCategory);
  const cardsHtml = filtered.map(item => {
    const availableStock = getAssemblyAvailableStock(item.id);
    const isOut = state.currentGameMode !== 'sandbox' && availableStock <= 0;
    const countText = state.currentGameMode === 'sandbox' ? '∞' : `x${availableStock}`;
    const preview = resolveAssemblyNextPreview(item);
    const sublineHtml = renderStatusCountsSubline(preview.countKey);
    return `<div class="ingredient-card ${state.currentBurger.length >= MAX_INGREDIENTS || state.isEating || isOut ? 'disabled' : ''}" onclick="window.handleAssemblyClick('${item.id}')"><div class="ingredient-card-top"><img src="${preview.img}" alt="${item.name}" class="${preview.filterClass}"><div class="ingredient-info-row"><span class="ingredient-name">${item.name}</span><span class="ingredient-stock-count">${countText}</span></div></div>${sublineHtml}</div>`;
  }).join('');

  renderPanelWithTabs({
    panel: rightPanel, container: ingredientsMenu, title: 'Ingredients',
    tabsHtml: renderCategoryTabs(assemblyActiveCategory, 'setAssemblyCategory', STANDARD_CATS),
    cardsHtml, tabId: 'cat-tabs-setAssemblyCategory', savedScroll
  });
}

window.handleAssemblyClick = function (id) {
  if (state.isEating || state.isAddingInProgress) return;
  const item = INGREDIENTS.find(i => i.id === id);
  if (!item) return;
  if (state.currentGameMode !== 'sandbox' && getAssemblyAvailableStock(item.id) <= 0) {
    showToast('Out of stock!', `Buy more ${item.name} in shop.`, 'warning');
    return;
  }
  addIngredient(item);
};

export function renderGrillIngredientsMenu(savedScroll = null) {
  if (state.currentScreen !== 'grill') return;
  const rightPanel = document.getElementById('rightPanel');
  const menuEl = rightPanel?.querySelector('.ingredients-menu');
  const cats = STANDARD_CATS.filter(c => c.id !== 'bread');
  const filtered = grillRawActiveCategory === 'all' ? Object.values(GRILLABLE_ITEMS) : Object.values(GRILLABLE_ITEMS).filter(i => i.category === grillRawActiveCategory);
  const cardsHtml = filtered.map(item => {
    const rawId = Object.keys(GRILLABLE_ITEMS).find(k => GRILLABLE_ITEMS[k] === item);
    const stock = state.ingredientStock[rawId] ?? 0;
    const isOut = state.currentGameMode !== 'sandbox' && stock <= 0;
    const prio = getStockPriorityState(rawId);
    const filterClass = getStatusFilterClass(prio);
    const sublineHtml = renderStatusCountsSubline(rawId);
    return `<div class="ingredient-card ${isOut ? 'disabled' : ''}" onclick="window.handleGrillAddClick('${rawId}')"><div class="ingredient-card-top"><div class="ingredient-info-row"><img src="${item.menuImage || item.rawImage}" alt="${item.name}" class="${filterClass}"><span class="ingredient-name">${item.name}</span></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + stock}</span></div>${sublineHtml}</div>`;
  }).join('');

  renderPanelWithTabs({
    panel: rightPanel, container: menuEl, title: 'Raw Grill Items',
    tabsHtml: renderCategoryTabs(grillRawActiveCategory, 'setGrillRawCategory', cats),
    cardsHtml, tabId: 'cat-tabs-setGrillRawCategory', savedScroll
  });
}

window.handleGrillAddClick = function (rawId) {
  if (state.isPutAwayMode) setPutAwayMode(false, true);
  if (state.currentGameMode !== 'sandbox' && (state.ingredientStock[rawId] ?? 0) <= 0) {
    showToast('Out of stock!', 'Buy more in shop.', 'warning');
    return;
  }
  addToGrill(rawId);
};

export function renderGrillCookedInventory(savedScroll = null) {
  if (state.currentScreen !== 'grill') return;
  const leftPanel = document.getElementById('leftPanel');
  const listEl = leftPanel?.querySelector('.layers-list');
  if (!leftPanel || !listEl) return;
  listEl.classList.remove('assembly-mode');
  const cats = STANDARD_CATS.filter(c => c.id !== 'bread');
  const rawArr = Object.values(GRILLABLE_ITEMS).map(i => ({ id: i.cookedId, name: i.name, category: i.category, image: i.cookedImage }));
  const unique = Array.from(new Set(rawArr.map(a => a.id))).map(id => rawArr.find(a => a.id === id));
  const filtered = grillCookedActiveCategory === 'all' ? unique : unique.filter(i => i.category === grillCookedActiveCategory);
  const cardsHtml = filtered.map(item => {
    const prio = getStockPriorityState(item.id);
    const filterClass = getStatusFilterClass(prio);
    const sublineHtml = renderStatusCountsSubline(item.id);
    return `<div class="layer-item" style="justify-content: space-between; padding: 6px 10px;"><div style="display: flex; align-items: center; gap: 8px;"><img src="${item.image}" class="layer-preview ${filterClass}"><div><span style="font-size: 0.75rem; color: var(--text-color);">${item.name}</span>${sublineHtml}</div></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + (state.ingredientStock[item.id] ?? 0)}</span></div>`;
  }).join('');

  renderPanelWithTabs({
    panel: leftPanel, container: listEl, title: 'Cooked Inventory',
    tabsHtml: renderCategoryTabs(grillCookedActiveCategory, 'setGrillCookedCategory', cats),
    cardsHtml, tabId: 'cat-tabs-setGrillCookedCategory', savedScroll
  });
}

function resolveBoardNextPreview(item) {
  const cleanGlow = state.glowingStock[item.cleanUncutId] ?? 0;
  const cleanTotal = state.ingredientStock[item.cleanUncutId] ?? 0;
  const dirtyGlow = item.dirtyUncutId ? (state.glowingStock[item.dirtyUncutId] ?? 0) : 0;
  const dirtyTotal = item.dirtyUncutId ? (state.ingredientStock[item.dirtyUncutId] ?? 0) : 0;

  if (state.currentGameMode !== 'sandbox') {
    if (cleanGlow > 0 && cleanTotal > 0) {
      return { filterClass: getStatusFilterClass(getStockPriorityState(item.cleanUncutId)), countKey: item.cleanUncutId };
    }
    if (item.dirtyUncutId && dirtyGlow > 0 && dirtyTotal > 0) {
      return { filterClass: getStatusFilterClass(getStockPriorityState(item.dirtyUncutId)), countKey: item.dirtyUncutId };
    }
    if (cleanTotal > 0) {
      return { filterClass: getStatusFilterClass(getStockPriorityState(item.cleanUncutId)), countKey: item.cleanUncutId };
    }
    if (item.dirtyUncutId && dirtyTotal > 0) {
      return { filterClass: 'unwashed-filter', countKey: item.dirtyUncutId };
    }
  }
  return { filterClass: getStatusFilterClass(getStockPriorityState(item.cleanUncutId)), countKey: item.cleanUncutId };
}

export function renderBoardUncutMenu(savedScroll = null) {
  if (state.currentScreen !== 'board') return;
  const rightPanel = document.getElementById('rightPanel');
  const menuEl = rightPanel?.querySelector('.ingredients-menu');
  const filtered = boardUncutActiveCategory === 'all' ? Object.values(BOARD_PRODUCE_ITEMS) : Object.values(BOARD_PRODUCE_ITEMS).filter(i => i.category === boardUncutActiveCategory);
  const cardsHtml = filtered.map(item => {
    const cleanStock = state.ingredientStock[item.cleanUncutId] ?? 0;
    const dirtyStockCount = item.dirtyUncutId ? (state.ingredientStock[item.dirtyUncutId] ?? 0) : 0;
    const total = cleanStock + dirtyStockCount;
    const isOut = state.currentGameMode !== 'sandbox' && total <= 0;
    const preview = resolveBoardNextPreview(item);
    const sublineHtml = renderStatusCountsSubline(preview.countKey);
    return `<div class="ingredient-card ${isOut ? 'disabled' : ''}" onclick="window.handleBoardAddClick('${item.key}')"><div class="ingredient-card-top"><div class="ingredient-info-row"><img src="${item.rawImage}" alt="${item.name}" class="${preview.filterClass}"><span class="ingredient-name">${item.name}</span></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + total}</span></div>${sublineHtml}</div>`;
  }).join('');

  renderPanelWithTabs({
    panel: rightPanel, container: menuEl, title: 'Uncut Produce',
    tabsHtml: renderCategoryTabs(boardUncutActiveCategory, 'setBoardUncutCategory', BOARD_CATS),
    cardsHtml, tabId: 'cat-tabs-setBoardUncutCategory', savedScroll
  });
}

window.handleBoardAddClick = function (produceKey) {
  if (state.isPutAwayMode) setPutAwayMode(false, true);
  const cfg = BOARD_PRODUCE_ITEMS[produceKey];
  if (!cfg) return;
  const total = (state.ingredientStock[cfg.cleanUncutId] ?? 0) + (cfg.dirtyUncutId ? (state.ingredientStock[cfg.dirtyUncutId] ?? 0) : 0);
  if (state.currentGameMode !== 'sandbox' && total <= 0) { showToast('Out of stock!', 'Buy more in shop.', 'warning'); return; }
  addToBoard(produceKey);
};

export function renderBoardSlicedInventory(savedScroll = null) {
  if (state.currentScreen !== 'board') return;
  const leftPanel = document.getElementById('leftPanel');
  const listEl = leftPanel?.querySelector('.layers-list');
  if (!leftPanel || !listEl) return;
  listEl.classList.remove('assembly-mode');
  const rawArr = Object.values(BOARD_PRODUCE_ITEMS).map(i => ({ id: i.slicedId, name: i.name, category: i.category, image: i.slicedImage }));
  const unique = Array.from(new Set(rawArr.map(a => a.id))).map(id => rawArr.find(a => a.id === id));
  const filtered = boardSlicedActiveCategory === 'all' ? unique : unique.filter(i => i.category === boardSlicedActiveCategory);
  const cardsHtml = filtered.map(item => {
    const prio = getStockPriorityState(item.id);
    const filterClass = getStatusFilterClass(prio);
    const sublineHtml = renderStatusCountsSubline(item.id);
    return `<div class="layer-item" style="justify-content: space-between; padding: 6px 10px;"><div style="display: flex; align-items: center; gap: 8px;"><img src="${item.image}" class="layer-preview ${filterClass}"><div><span style="font-size: 0.75rem; color: var(--text-color);">${item.name}</span>${sublineHtml}</div></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + (state.ingredientStock[item.id] ?? 0)}</span></div>`;
  }).join('');

  renderPanelWithTabs({
    panel: leftPanel, container: listEl, title: 'Sliced Inventory',
    tabsHtml: renderCategoryTabs(boardSlicedActiveCategory, 'setBoardSlicedCategory', BOARD_CATS),
    cardsHtml, tabId: 'cat-tabs-setBoardSlicedCategory', savedScroll
  });
}

export function renderSinkUnwashedMenu(savedScroll = null) {
  if (state.currentScreen !== 'sink') return;
  const rightPanel = document.getElementById('rightPanel');
  const menuEl = rightPanel?.querySelector('.ingredients-menu');
  const filtered = sinkUnwashedActiveCategory === 'all' ? Object.values(SINK_WASHABLE_ITEMS) : Object.values(SINK_WASHABLE_ITEMS).filter(i => i.category === sinkUnwashedActiveCategory);
  const cardsHtml = filtered.map(item => {
    const unwashedId = Object.keys(SINK_WASHABLE_ITEMS).find(k => SINK_WASHABLE_ITEMS[k] === item);
    const stock = state.ingredientStock[unwashedId] ?? 0;
    const isOut = state.currentGameMode !== 'sandbox' && stock <= 0;
    const prio = getStockPriorityState(unwashedId);
    const filterClass = getStatusFilterClass(prio);
    const sublineHtml = renderStatusCountsSubline(unwashedId);
    return `<div class="ingredient-card ${isOut ? 'disabled' : ''}" onclick="window.handleSinkAddClick('${unwashedId}')"><div class="ingredient-card-top"><div class="ingredient-info-row"><img src="${item.rawImage}" alt="${item.name}" class="${filterClass}"><span class="ingredient-name">${item.name}</span></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + stock}</span></div>${sublineHtml}</div>`;
  }).join('');

  renderPanelWithTabs({
    panel: rightPanel, container: menuEl, title: 'Dirty Produce',
    tabsHtml: renderCategoryTabs(sinkUnwashedActiveCategory, 'setSinkUnwashedCategory', SINK_CATS),
    cardsHtml, tabId: 'cat-tabs-setSinkUnwashedCategory', savedScroll
  });
}

window.handleSinkAddClick = function (id) {
  if (state.isPutAwayMode) setPutAwayMode(false, true);
  if (state.currentGameMode !== 'sandbox' && (state.ingredientStock[id] ?? 0) <= 0) {
    showToast('Out of stock!', 'Buy more in shop.', 'warning');
    return;
  }
  addToSink(id);
};

export function renderSinkWashedInventory(savedScroll = null) {
  if (state.currentScreen !== 'sink') return;
  const leftPanel = document.getElementById('leftPanel');
  const listEl = leftPanel?.querySelector('.layers-list');
  if (!leftPanel || !listEl) return;
  listEl.classList.remove('assembly-mode');
  const rawArr = Object.values(SINK_WASHABLE_ITEMS).map(i => ({ id: i.washedId, name: i.name, category: i.category, image: i.washedImage }));
  const unique = Array.from(new Set(rawArr.map(a => a.id))).map(id => rawArr.find(a => a.id === id));
  const filtered = sinkWashedActiveCategory === 'all' ? unique : unique.filter(i => i.category === sinkWashedActiveCategory);
  const cardsHtml = filtered.map(item => {
    const prio = getStockPriorityState(item.id);
    const filterClass = getStatusFilterClass(prio);
    const sublineHtml = renderStatusCountsSubline(item.id);
    return `<div class="layer-item" style="justify-content: space-between; padding: 6px 10px;"><div style="display: flex; align-items: center; gap: 8px;"><img src="${item.image}" class="layer-preview ${filterClass}"><div><span style="font-size: 0.75rem; color: var(--text-color);">${item.name}</span>${sublineHtml}</div></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + (state.ingredientStock[item.id] ?? 0)}</span></div>`;
  }).join('');

  renderPanelWithTabs({
    panel: leftPanel, container: listEl, title: 'Washed Produce',
    tabsHtml: renderCategoryTabs(sinkWashedActiveCategory, 'setSinkWashedCategory', SINK_CATS),
    cardsHtml, tabId: 'cat-tabs-setSinkWashedCategory', savedScroll
  });
}

export function renderSauces() {
  ['desktopSaucesGroup', 'mobileSaucesGroup'].forEach(id => {
    const container = document.getElementById(id);
    if (!container) return;
    container.innerHTML = '';
    SAUCES.forEach(sauce => {
      const chip = document.createElement('div');
      const stock = state.ingredientStock[sauce.id] ?? 0;
      const isOut = state.currentGameMode !== 'sandbox' && stock <= 0;
      const prio = getStockPriorityState(sauce.id);
      const glowClass = prio.isGlowing ? 'shiny-sauce' : '';
      chip.className = `sauce-chip ${isOut ? 'disabled' : ''} ${glowClass}`;
      chip.innerText = sauce.name;
      chip.onclick = () => {
        if (state.isEating || state.isAddingInProgress) return;
        if (isOut) { showToast('Out of stock!', `Buy more ${sauce.name} in shop.`, 'warning'); return; }
        addSauce(sauce);
      };
      container.appendChild(chip);
    });
  });
}

export function updateBurgerDisplay(isNewAdded = false) {
  if (state.currentScreen !== 'assembly') return;
  saveBurgerState();

  const leftPanel = document.getElementById('leftPanel');
  const layersList = document.getElementById('layersList');
  const burgerStack = document.getElementById('burgerStack');

  if (leftPanel) {
    const titleEl = leftPanel.querySelector('.panel-title');
    if (titleEl) titleEl.innerText = `Layers (${state.currentBurger.length}/${MAX_INGREDIENTS})`;
  }

  if (layersList) {
    const prevScroll = layersList.scrollTop;
    layersList.classList.add('assembly-mode');
    layersList.innerHTML = '';
    state.currentBurger.forEach((item, index) => {
      const layerImg = resolveLayerDisplayImage(item.id, item.image, item.isRaw, item.rawId);
      const listItem = document.createElement('div');
      listItem.className = 'layer-item';
      const glowClass = item.isGlowing ? 'orange-glow-item' : '';
      listItem.innerHTML = `
        <div class="layer-info">${layerImg ? `<img src="${layerImg}" class="layer-preview ${item.isDirty ? 'unwashed-filter' : ''} ${glowClass}">` : ''}</div>
        <div class="layer-controls">
          <button class="btn-control" onclick="window.moveLayer(${index}, 1)" ${index === state.currentBurger.length - 1 || state.isEating ? 'disabled' : ''}>▲</button>
          <button class="btn-control" onclick="window.moveLayer(${index}, -1)" ${index === 0 || state.isEating ? 'disabled' : ''}>▼</button>
          <button class="btn-control delete" onclick="window.removeLayer(${index})" ${state.isEating ? 'disabled' : ''}>✕</button>
        </div>
      `;
      layersList.appendChild(listItem);
    });
    layersList.scrollTop = prevScroll;
  }

  if (burgerStack) {
    burgerStack.innerHTML = '';
    state.currentBurger.forEach((item, index) => {
      const layerImg = resolveLayerDisplayImage(item.id, item.image, item.isRaw, item.rawId);
      const prevItem = index > 0 ? state.currentBurger[index - 1] : null;
      const img = document.createElement('img');
      img.src = layerImg;
      const glowClass = item.isGlowing ? 'orange-glow-item' : '';
      img.className = `burger-layer-img ${item.isDirty ? 'unwashed-filter' : ''} ${glowClass} ${item.id === 'raw-cheese' ? 'raw-cheese-layer' : ''}`;
      if (isNewAdded && index === state.currentBurger.length - 1) {
        img.classList.add('new-layer', 'layer-spring-in');
        setTimeout(() => img.classList.remove('new-layer', 'layer-spring-in'), 420);
      }

      let mb = -38;
      if (index === 0) mb = -10;
      else if (['mayo', 'ketchup', 'mustard', 'spicy', 'bbq'].includes(item.id)) mb = -50;
      else if (item.id === 'top-bun') mb = -38;
      else if (item.id === 'raw-cheese') {
        if (!prevItem) mb = -10;
        else if (prevItem.id === 'bottom-bun') mb = -46;
        else if (['mayo', 'ketchup', 'mustard', 'spicy', 'bbq'].includes(prevItem.id)) mb = -32;
        else mb = -46;
      } else if (item.id === 'cheese') mb = -60;
      else if (item.id === 'hashbrown' || item.id === 'raw-hashbrown') mb = -38;
      else if (item.id === 'fried-egg' || item.id === 'raw-egg') mb = -52;
      else if (item.id === 'fried-bacon' || item.id === 'raw-bacon') mb = -48;
      else if (item.id === 'lettuce') mb = -65;

      img.style.marginBottom = `${mb}px`;
      img.style.zIndex = index + 1;
      if (state.isSqueezed && index > 0) {
        img.style.setProperty('--sq-offset', `${index * 6}px`);
        img.classList.add('squeezed');
      }
      burgerStack.appendChild(img);
    });
  }

  renderIngredientsMenu();
  renderSauces();
}

function addIngredient(item) {
  if (state.isEating || state.isAddingInProgress) return;
  const limitWarning = document.getElementById('limitWarning');
  if (state.currentBurger.length >= MAX_INGREDIENTS) {
    if (limitWarning) { limitWarning.classList.add('show'); setTimeout(() => limitWarning.classList.remove('show'), 2000); }
    return;
  }
  const consumed = consumeAssemblyIngredient(item.id);
  if (!consumed) return;

  const isRawCheeseFallback = consumed.isRaw && consumed.rawId === 'raw-cheese';
  const effectiveId = isRawCheeseFallback ? 'raw-cheese' : item.id;
  const effectiveIsRaw = Boolean(item.isRaw || consumed.isRaw);
  const effectiveRawId = item.rawId || consumed.rawId || (RAW_ITEM_POISON_CHANCE[effectiveId] ? effectiveId : null);
  const resolvedImg = resolveLayerDisplayImage(effectiveId, item.image, effectiveIsRaw, effectiveRawId);

  state.isAddingInProgress = true;
  playSound(SOUNDS.ingridients);
  state.currentBurger.push({
    ...item,
    id: effectiveId,
    image: resolvedImg || item.image,
    isDirty: Boolean(consumed.isDirty),
    isGlowing: Boolean(consumed.isGlowing),
    isRaw: effectiveIsRaw,
    rawId: effectiveRawId,
    stockKey: consumed.stockKey || effectiveId
  });
  callHook('checkSpecialCombos');
  updateBurgerDisplay(true);
  setTimeout(() => { state.isAddingInProgress = false; }, 150);
}

function addSauce(sauce) {
  if (state.isEating || state.isAddingInProgress || state.currentBurger.length >= MAX_INGREDIENTS) return;
  const consumed = consumeStockUnitWithPriority(sauce.id);
  if (!consumed && state.currentGameMode !== 'sandbox') return;
  state.isAddingInProgress = true;
  playSound(SOUNDS.sauce);
  state.currentBurger.push({
    ...sauce,
    isDirty: false,
    isGlowing: Boolean(consumed?.isGlowing),
    isRaw: false,
    rawId: null,
    stockKey: sauce.id
  });
  callHook('checkSpecialCombos');
  updateBurgerDisplay(true);
  setTimeout(() => { state.isAddingInProgress = false; }, 150);
}

window.removeLayer = function (index) {
  if (state.isEating) return;
  returnBurgerLayerToStock(state.currentBurger[index]);
  playSound(SOUNDS.buttons);
  state.currentBurger.splice(index, 1);
  callHook('checkSpecialCombos');
  updateBurgerDisplay(false);
};

window.moveLayer = function (index, direction) {
  if (state.isEating) return;
  const targetIndex = index + direction;
  if (targetIndex >= 0 && targetIndex < state.currentBurger.length) {
    playSound(SOUNDS.buttons);
    [state.currentBurger[index], state.currentBurger[targetIndex]] = [state.currentBurger[targetIndex], state.currentBurger[index]];
    callHook('checkSpecialCombos');
    updateBurgerDisplay(false);
  }
};

export function handleSqueezeClick() {
  if (state.currentBurger.length === 0) { showToast('First you need to create a burger', '', 'warning'); return; }
  if (state.currentBurger.length <= 1 || state.isEating) return;
  playSound(SOUNDS.squeeze);
  state.isSqueezed = !state.isSqueezed;
  updateBurgerDisplay(false);
}

export function handleResetClick() {
  playSound(SOUNDS.buttons);
  if (['grill', 'board', 'sink'].includes(state.currentScreen)) {
    if (state.isPutAwayMode) setPutAwayMode(false, true);
    if (state.isBinSelectMode) exitBinSelectMode();
    else enterBinSelectMode();
    return;
  }
  if (state.currentBurger.length === 0) { showToast('First you need to create a burger', '', 'warning'); return; }
  if (resetClickCount === 0) {
    resetClickCount = 1;
    showToast('To bin the burger click the button again', '', 'warning');
    clearTimeout(resetClickTimeout);
    resetClickTimeout = setTimeout(() => { resetClickCount = 0; }, 5000);
  } else {
    resetClickCount = 0;
    clearTimeout(resetClickTimeout);
    playSound(SOUNDS.bin);
    state.isEating = false;
    state.isSqueezed = false;
    const burgerStack = document.getElementById('burgerStack');
    if (burgerStack) burgerStack.classList.remove('eating');
    state.currentBurger.forEach(layer => returnBurgerLayerToStock(layer));
    state.currentBurger = [];
    recordActivityLog('Discarded burger', 'Returned layers to stock', 'assembly');
    updateBurgerDisplay(false);
    showToast('The burger is binned', '', 'success');
  }
}

export function handleEatClick() {
  if (state.currentBurger.length === 0) { showToast('First you need to create a burger', '', 'warning'); return; }
  if (state.isEating) return;
  playSound(SOUNDS.eating);
  state.isEating = true;
  state.isSqueezed = false;
  callHook('trackQuestProgress', 'make_burgers', 1);
  recordActivityLog('Ate burger', `${state.currentBurger.length} layer(s)`, 'assembly');
  const burgerStack = document.getElementById('burgerStack');
  if (burgerStack) burgerStack.classList.add('eating');
  setTimeout(() => {
    state.currentBurger = [];
    if (burgerStack) burgerStack.classList.remove('eating');
    state.isEating = false;
    updateBurgerDisplay(false);
  }, 2000);
}

export function resetAssemblyUiState() {
  assemblyActiveCategory = 'all';
  grillRawActiveCategory = 'all';
  grillCookedActiveCategory = 'all';
  boardUncutActiveCategory = 'all';
  boardSlicedActiveCategory = 'all';
  sinkUnwashedActiveCategory = 'all';
  sinkWashedActiveCategory = 'all';
}

registerHook('setPutAwayMode', setPutAwayMode);
registerHook('renderIngredientsMenu', renderIngredientsMenu);
registerHook('renderGrillIngredientsMenu', renderGrillIngredientsMenu);
registerHook('renderGrillCookedInventory', renderGrillCookedInventory);
registerHook('renderBoardUncutMenu', renderBoardUncutMenu);
registerHook('renderBoardSlicedInventory', renderBoardSlicedInventory);
registerHook('renderSinkUnwashedMenu', renderSinkUnwashedMenu);
registerHook('renderSinkWashedInventory', renderSinkWashedInventory);
registerHook('updateStationNotificationDots', updateStationNotificationDots);
registerHook('updatePutAwayButtonState', updatePutAwayButtonState);
