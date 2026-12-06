import {
  MAX_INGREDIENTS,
  INGREDIENTS,
  SAUCES,
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS,
  ASSEMBLY_RAW_FALLBACK,
  RAW_ITEM_IMAGES,
  RAW_ITEM_POISON_CHANCE
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  getCurrentSpeed,
  getAssemblyAvailableStock,
  consumeAssemblyIngredient,
  consumeStockUnitWithPriority,
  returnBurgerLayerToStock,
  resolveLayerDisplayImage,
  saveBurgerState,
  saveGrillState,
  saveBoardState,
  saveSinkState,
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

function canHaveDirtyProperty(category, isSinkDirtyMenu = false) {
  if (isSinkDirtyMenu) return true;
  return category === 'vegetables' || category === 'fruit';
}

function getBoardConfigForIngredientId(ingredientId) {
  return Object.values(BOARD_PRODUCE_ITEMS).find(
    cfg => cfg.slicedId === ingredientId || cfg.cleanUncutId === ingredientId || cfg.dirtyUncutId === ingredientId
  ) || null;
}

function getSingleStockCounts(
  stockId,
  { allowDirty = false, allowClean = true, cleanLabel = 'clean', allowShiny = true } = {}
) {
  if (!stockId || state.currentGameMode === 'sandbox') {
    return { shiny: 0, clean: 0, cleanLabel, dirty: 0 };
  }
  const total = Math.max(0, Number(state.ingredientStock[stockId]) || 0);
  const shiny = allowShiny ? Math.min(total, Math.max(0, Number(state.glowingStock[stockId]) || 0)) : 0;
  const dirty = allowDirty ? Math.min(total, Math.max(0, Number(state.dirtyStock[stockId]) || 0)) : 0;
  const clean = allowClean ? Math.max(0, total - dirty) : 0;
  return { shiny, clean, cleanLabel, dirty };
}

function sumCounts(a, b) {
  const cleanLabel = a.cleanLabel || b.cleanLabel || 'clean';
  if (state.currentGameMode === 'sandbox') {
    return { shiny: 0, clean: 0, cleanLabel, dirty: 0 };
  }
  return {
    shiny: (Number(a.shiny) || 0) + (Number(b.shiny) || 0),
    clean: (Number(a.clean) || 0) + (Number(b.clean) || 0),
    cleanLabel,
    dirty: (Number(a.dirty) || 0) + (Number(b.dirty) || 0)
  };
}

function formatSubcountsText(counts, extraParts = []) {
  if (state.currentGameMode === 'sandbox') return '';

  const parts = [];
  const extraLabels = new Set(extraParts.map(p => p.label));

  if ((Number(counts.shiny) || 0) > 0) {
    parts.push(`shiny: ${Number(counts.shiny)}`);
  }

  const primaryLabel = counts.cleanLabel || 'clean';
  if (!extraLabels.has(primaryLabel) && (Number(counts.clean) || 0) > 0) {
    parts.push(`${primaryLabel}: ${Number(counts.clean)}`);
  }

  if ((Number(counts.dirty) || 0) > 0) {
    parts.push(`dirty: ${Number(counts.dirty)}`);
  }

  extraParts.forEach(({ label, value }) => {
    if ((Number(value) || 0) > 0) {
      parts.push(`${label}: ${Number(value)}`);
    }
  });

  return parts.join(', ');
}

function getNextPreviewForSingleStock(stockId, fallbackImage) {
  if (state.currentGameMode === 'sandbox') {
    const hasGlow = (Number(state.glowingStock[stockId]) || 0) > 0;
    const hasDirty = !hasGlow && (Number(state.dirtyStock[stockId]) || 0) > 0;
    return {
      image: fallbackImage,
      isDirty: hasDirty,
      isGlowing: hasGlow
    };
  }

  const total = Math.max(0, Number(state.ingredientStock[stockId]) || 0);
  if (total <= 0) {
    return { image: fallbackImage, isDirty: false, isGlowing: false };
  }

  const glowCount = Math.min(total, Math.max(0, Number(state.glowingStock[stockId]) || 0));
  const dirtyCount = Math.min(total, Math.max(0, Number(state.dirtyStock[stockId]) || 0));
  const cleanCount = Math.max(0, total - dirtyCount);

  if (glowCount > 0) {
    const isDirty = dirtyCount > (total - glowCount);
    return { image: fallbackImage, isDirty, isGlowing: true };
  }
  if (cleanCount > 0) {
    return { image: fallbackImage, isDirty: false, isGlowing: false };
  }
  return { image: fallbackImage, isDirty: true, isGlowing: false };
}

function getNextAssemblyItemPreview(item) {
  const rawId = ASSEMBLY_RAW_FALLBACK[item.id];
  const rawImg = rawId ? (RAW_ITEM_IMAGES[rawId] || item.image) : item.image;

  if (state.currentGameMode === 'sandbox') {
    if ((Number(state.glowingStock[item.id]) || 0) > 0) {
      return { image: item.image, isDirty: false, isGlowing: true };
    }
    if ((Number(state.dirtyStock[item.id]) || 0) > 0) {
      return { image: item.image, isDirty: true, isGlowing: false };
    }
    if (rawId && (Number(state.glowingStock[rawId]) || 0) > 0) {
      return { image: rawImg, isDirty: false, isGlowing: true };
    }
    if (rawId && (Number(state.dirtyStock[rawId]) || 0) > 0) {
      return { image: rawImg, isDirty: true, isGlowing: false };
    }
    return { image: item.image, isDirty: false, isGlowing: false };
  }

  const cookedTotal = Math.max(0, Number(state.ingredientStock[item.id]) || 0);
  const cookedGlow = Math.min(cookedTotal, Math.max(0, Number(state.glowingStock[item.id]) || 0));
  const rawTotal = rawId ? Math.max(0, Number(state.ingredientStock[rawId]) || 0) : 0;
  const rawGlow = rawId ? Math.min(rawTotal, Math.max(0, Number(state.glowingStock[rawId]) || 0)) : 0;

  if (cookedGlow <= 0 && rawGlow > 0 && rawTotal > 0) {
    return getNextPreviewForSingleStock(rawId, rawImg);
  }
  if (cookedTotal > 0) {
    return getNextPreviewForSingleStock(item.id, item.image);
  }
  if (rawId && rawTotal > 0) {
    return getNextPreviewForSingleStock(rawId, rawImg);
  }
  return { image: item.image, isDirty: false, isGlowing: false };
}

function getNextBoardItemPreview(item) {
  const cleanId = item.cleanUncutId;
  const dirtyId = item.dirtyUncutId;

  if (state.currentGameMode === 'sandbox') {
    if ((Number(state.glowingStock[cleanId]) || 0) > 0) {
      return { image: item.rawImage, isDirty: false, isGlowing: true };
    }
    if ((Number(state.dirtyStock[cleanId]) || 0) > 0) {
      return { image: item.rawImage, isDirty: true, isGlowing: false };
    }
    if (dirtyId && (Number(state.glowingStock[dirtyId]) || 0) > 0) {
      return { image: item.rawImage, isDirty: true, isGlowing: true };
    }
    if (dirtyId && ((Number(state.ingredientStock[dirtyId]) || 0) > 0 || (Number(state.dirtyStock[dirtyId]) || 0) > 0)) {
      return { image: item.rawImage, isDirty: true, isGlowing: false };
    }
    return { image: item.rawImage, isDirty: false, isGlowing: false };
  }

  const cleanTotal = Math.max(0, Number(state.ingredientStock[cleanId]) || 0);
  const cleanGlow = Math.min(cleanTotal, Math.max(0, Number(state.glowingStock[cleanId]) || 0));
  const cleanDirty = Math.min(cleanTotal, Math.max(0, Number(state.dirtyStock[cleanId]) || 0));
  const cleanOnly = Math.max(0, cleanTotal - cleanDirty);

  const dirtyTotal = dirtyId ? Math.max(0, Number(state.ingredientStock[dirtyId]) || 0) : 0;
  const dirtyGlow = dirtyId ? Math.min(dirtyTotal, Math.max(0, Number(state.glowingStock[dirtyId]) || 0)) : 0;
  const dirtyDirty = dirtyId ? Math.min(dirtyTotal, Math.max(0, Number(state.dirtyStock[dirtyId]) || 0)) : 0;

  if (cleanGlow > 0 && cleanTotal > 0) {
    return { image: item.rawImage, isDirty: cleanDirty > (cleanTotal - cleanGlow), isGlowing: true };
  }
  if (dirtyId && dirtyGlow > 0 && dirtyTotal > 0) {
    return { image: item.rawImage, isDirty: true, isGlowing: true };
  }
  if (cleanOnly > 0) {
    return { image: item.rawImage, isDirty: false, isGlowing: false };
  }
  if (cleanDirty > 0) {
    return { image: item.rawImage, isDirty: true, isGlowing: false };
  }
  if (dirtyId && dirtyTotal > 0) {
    return { image: item.rawImage, isDirty: dirtyDirty > 0 || true, isGlowing: false };
  }
  return { image: item.rawImage, isDirty: false, isGlowing: false };
}

function getBoardItemCounts(item) {
  const cleanId = item.cleanUncutId;
  const dirtyId = item.dirtyUncutId;
  const allowDirty = canHaveDirtyProperty(item.category, false);

  if (state.currentGameMode === 'sandbox') {
    return { shiny: 0, clean: 0, cleanLabel: 'clean', dirty: 0 };
  }

  const cleanTotal = Math.max(0, Number(state.ingredientStock[cleanId]) || 0);
  const cleanShiny = Math.min(cleanTotal, Math.max(0, Number(state.glowingStock[cleanId]) || 0));
  const cleanDirtyFlag = allowDirty ? Math.min(cleanTotal, Math.max(0, Number(state.dirtyStock[cleanId]) || 0)) : 0;
  const cleanCount = allowDirty ? Math.max(0, cleanTotal - cleanDirtyFlag) : 0;

  const dirtyTotal = dirtyId ? Math.max(0, Number(state.ingredientStock[dirtyId]) || 0) : 0;
  const dirtyShiny = dirtyId ? Math.min(dirtyTotal, Math.max(0, Number(state.glowingStock[dirtyId]) || 0)) : 0;
  const dirtyExtraFlag = (allowDirty && dirtyId) ? Math.max(0, Number(state.dirtyStock[dirtyId]) || 0) : 0;
  const dirtyCount = allowDirty ? (dirtyTotal + cleanDirtyFlag + dirtyExtraFlag) : 0;

  return {
    shiny: cleanShiny + dirtyShiny,
    clean: cleanCount,
    cleanLabel: 'clean',
    dirty: dirtyCount
  };
}

function buildProductCardHtml({ onclickAttr, disabledClass, imgSrc, imgClasses, altText, name, stockText, subcountsText }) {
  const subcountsHtml = subcountsText
    ? `<div class="ingredient-subcounts">${subcountsText}</div>`
    : '';

  return `
    <div class="ingredient-card ${disabledClass}" ${onclickAttr}>
      <div class="ingredient-card-top">
        <div class="ingredient-info-row">
          <img src="${imgSrc}" alt="${altText}" class="${imgClasses}">
          <span class="ingredient-name">${name}</span>
        </div>
        <span class="ingredient-stock-count">${stockText}</span>
      </div>
      ${subcountsHtml}
    </div>
  `;
}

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
  if (state.currentScreen === 'grill') { state.selectedGrillIndicesForBin.forEach(idx => { state.grillSlots[idx] = null; }); saveGrillState(); }
  else if (state.currentScreen === 'board') { state.selectedBoardIndicesForBin.forEach(idx => { state.boardSlots[idx] = null; }); saveBoardState(); }
  else if (state.currentScreen === 'sink') { state.selectedSinkIndicesForBin.forEach(idx => { state.sinkSlots[idx] = null; }); saveSinkState(); }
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
      requestAnimationFrame(() => { nextTabs.scrollLeft = actualScroll; nextTabs.scrollBehavior = ''; });
    }
    positionServeButtonOnMobile();
    positionMusicToast();
  });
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
    const preview = getNextAssemblyItemPreview(item);
    const imgClasses = `${preview.isDirty ? 'unwashed-filter' : ''} ${preview.isGlowing ? 'orange-glow-item' : ''}`.trim();

    const isBread = item.category === 'bread';
    const allowDirty = canHaveDirtyProperty(item.category, false);
    const rawId = ASSEMBLY_RAW_FALLBACK[item.id];
    const isGrillable = Boolean(rawId && GRILLABLE_ITEMS[rawId]);
    const boardCfg = getBoardConfigForIngredientId(item.id);
    const isCuttable = Boolean(boardCfg);
    const cleanLabel = allowDirty ? 'clean' : 'cooked';

    const mainCounts = getSingleStockCounts(item.id, {
      allowDirty,
      allowClean: !isBread,
      cleanLabel,
      allowShiny: !isBread
    });
    const rawCounts = rawId
      ? getSingleStockCounts(rawId, {
          allowDirty,
          allowClean: !isBread,
          cleanLabel,
          allowShiny: !isBread
        })
      : { shiny: 0, clean: 0, cleanLabel, dirty: 0 };

    const totalCounts = isBread
      ? { shiny: 0, clean: 0, cleanLabel, dirty: 0 }
      : sumCounts(mainCounts, rawCounts);

    const extraParts = [];
    if (isGrillable) {
      extraParts.push({ label: 'cooked', value: Number(state.ingredientStock[item.id]) || 0 });
      extraParts.push({ label: 'raw', value: Number(state.ingredientStock[rawId]) || 0 });
    }
    if (isCuttable) {
      const uncutCount =
        (Number(state.ingredientStock[boardCfg.cleanUncutId]) || 0) +
        (boardCfg.dirtyUncutId ? (Number(state.ingredientStock[boardCfg.dirtyUncutId]) || 0) : 0);
      const cutCount = Number(state.ingredientStock[boardCfg.slicedId]) || 0;
      extraParts.push({ label: 'uncut', value: uncutCount });
      extraParts.push({ label: 'cut', value: cutCount });
    }

    const subcountsText = (isBread || state.currentGameMode === 'sandbox')
      ? ''
      : formatSubcountsText(totalCounts, extraParts);

    return buildProductCardHtml({
      onclickAttr: `onclick="window.handleAssemblyClick('${item.id}')"`,
      disabledClass: state.currentBurger.length >= MAX_INGREDIENTS || state.isEating || isOut ? 'disabled' : '',
      imgSrc: preview.image,
      imgClasses,
      altText: item.name,
      name: item.name,
      stockText: countText,
      subcountsText
    });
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
    const baseImg = item.menuImage || item.rawImage;
    const preview = getNextPreviewForSingleStock(rawId, baseImg);
    const imgClasses = `${preview.isDirty ? 'unwashed-filter' : ''} ${preview.isGlowing ? 'orange-glow-item' : ''}`.trim();

    const allowDirty = canHaveDirtyProperty(item.category, false);
    const cleanLabel = allowDirty ? 'clean' : 'cooked';
    const rawCounts = getSingleStockCounts(rawId, {
      allowDirty,
      allowClean: true,
      cleanLabel,
      allowShiny: true
    });

    const subcountsText = state.currentGameMode === 'sandbox'
      ? ''
      : formatSubcountsText(rawCounts, [
          { label: 'cooked', value: Number(state.ingredientStock[item.cookedId]) || 0 },
          { label: 'raw', value: Number(state.ingredientStock[rawId]) || 0 }
        ]);

    return buildProductCardHtml({
      onclickAttr: `onclick="window.handleGrillAddClick('${rawId}')"`,
      disabledClass: isOut ? 'disabled' : '',
      imgSrc: preview.image,
      imgClasses,
      altText: item.name,
      name: item.name,
      stockText: state.currentGameMode === 'sandbox' ? '∞' : 'x' + stock,
      subcountsText
    });
  }).join('');

  renderPanelWithTabs({
    panel: rightPanel, container: menuEl, title: 'Raw Produce',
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
    const hasGlow = (state.glowingStock[item.id] ?? 0) > 0;
    return `<div class="layer-item" style="justify-content: space-between; padding: 6px 10px;"><div style="display: flex; align-items: center; gap: 8px;"><img src="${item.image}" class="layer-preview ${hasGlow ? 'orange-glow-item' : ''}"><span style="font-size: 0.75rem; color: var(--text-color);">${item.name}</span></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + (state.ingredientStock[item.id] ?? 0)}</span></div>`;
  }).join('');

  renderPanelWithTabs({
    panel: leftPanel, container: listEl, title: 'Cooked Produce',
    tabsHtml: renderCategoryTabs(grillCookedActiveCategory, 'setGrillCookedCategory', cats),
    cardsHtml, tabId: 'cat-tabs-setGrillCookedCategory', savedScroll
  });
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
    const preview = getNextBoardItemPreview(item);
    const imgClasses = `${preview.isDirty ? 'unwashed-filter' : ''} ${preview.isGlowing ? 'orange-glow-item' : ''}`.trim();

    const cutCount = Number(state.ingredientStock[item.slicedId]) || 0;
    const subcountsText = state.currentGameMode === 'sandbox'
      ? ''
      : formatSubcountsText(getBoardItemCounts(item), [
          { label: 'uncut', value: total },
          { label: 'cut', value: cutCount }
        ]);

    return buildProductCardHtml({
      onclickAttr: `onclick="window.handleBoardAddClick('${item.key}')"`,
      disabledClass: isOut ? 'disabled' : '',
      imgSrc: preview.image,
      imgClasses,
      altText: item.name,
      name: item.name,
      stockText: state.currentGameMode === 'sandbox' ? '∞' : 'x' + total,
      subcountsText
    });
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
    const hasGlow = (state.glowingStock[item.id] ?? 0) > 0;
    return `<div class="layer-item" style="justify-content: space-between; padding: 6px 10px;"><div style="display: flex; align-items: center; gap: 8px;"><img src="${item.image}" class="layer-preview ${hasGlow ? 'orange-glow-item' : ''}"><span style="font-size: 0.75rem; color: var(--text-color);">${item.name}</span></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + (state.ingredientStock[item.id] ?? 0)}</span></div>`;
  }).join('');

  renderPanelWithTabs({
    panel: leftPanel, container: listEl, title: 'Sliced Produce',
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
    const hasGlow = (Number(state.glowingStock[unwashedId]) || 0) > 0 && (state.currentGameMode === 'sandbox' || stock > 0);
    const imgClasses = `unwashed-filter ${hasGlow ? 'orange-glow-item' : ''}`.trim();

    return buildProductCardHtml({
      onclickAttr: `onclick="window.handleSinkAddClick('${unwashedId}')"`,
      disabledClass: isOut ? 'disabled' : '',
      imgSrc: item.rawImage,
      imgClasses,
      altText: item.name,
      name: item.name,
      stockText: state.currentGameMode === 'sandbox' ? '∞' : 'x' + stock,
      subcountsText: ''
    });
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
    const hasGlow = (state.glowingStock[item.id] ?? 0) > 0;
    return `<div class="layer-item" style="justify-content: space-between; padding: 6px 10px;"><div style="display: flex; align-items: center; gap: 8px;"><img src="${item.image}" class="layer-preview ${hasGlow ? 'orange-glow-item' : ''}"><span style="font-size: 0.75rem; color: var(--text-color);">${item.name}</span></div><span class="ingredient-stock-count">${state.currentGameMode === 'sandbox' ? '∞' : 'x' + (state.ingredientStock[item.id] ?? 0)}</span></div>`;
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
      chip.className = `sauce-chip ${isOut ? 'disabled' : ''}`;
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
        img.classList.add('new-layer');
        setTimeout(() => img.classList.remove('new-layer'), 350);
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
registerHook('renderGrillIngredientsMenu', renderGrillIngredientsMenu);
registerHook('renderGrillCookedInventory', renderGrillCookedInventory);
registerHook('renderBoardUncutMenu', renderBoardUncutMenu);
registerHook('renderBoardSlicedInventory', renderBoardSlicedInventory);
registerHook('renderSinkUnwashedMenu', renderSinkUnwashedMenu);
registerHook('renderSinkWashedInventory', renderSinkWashedInventory);
registerHook('updateStationNotificationDots', updateStationNotificationDots);
registerHook('updatePutAwayButtonState', updatePutAwayButtonState);
