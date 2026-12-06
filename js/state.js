import {
  UPGRADES_CONFIG,
  ASSEMBLY_RAW_FALLBACK,
  RAW_TO_COOKED_RECIPE_ITEM,
  RAW_ITEM_IMAGES
} from './config.js';

export const state = {
  currentGameMode: localStorage.getItem('burger_game_mode') || 'casual',
  minigamesEnabled: localStorage.getItem('burger_minigames_enabled') !== 'false',
  currentBurger: [],
  ingredientStock: {},
  dirtyStock: {},
  glowingStock: {},
  grillSlots: [],
  boardSlots: [],
  sinkSlots: [],
  playerMoney: 100.00,
  currentActiveOrder: null,
  timeUntilNextOrder: 120,
  currentTurboTimeLeft: 180,
  dailyQuestsData: null,
  upgradesLevels: { extra_slots: 0, speed_up: 0, slow_burn: 0, charm: 0 },
  isEating: false,
  isSqueezed: false,
  isAddingInProgress: false,
  isPutAwayMode: false,
  isGamePaused: false,
  currentScreen: localStorage.getItem('burger_current_screen') || 'assembly',
  isBinSelectMode: false,
  selectedGrillIndicesForBin: [],
  selectedBoardIndicesForBin: [],
  selectedSinkIndicesForBin: [],
  modeSpeeds: JSON.parse(localStorage.getItem('burger_mode_speeds')) || {
    sandbox: 'no-orders',
    casual: 'no-orders'
  },
  unlockedAchievements: JSON.parse(localStorage.getItem('unlocked_achievements')) || {},
  pinnedBurger: JSON.parse(localStorage.getItem('pinned_burger')) || null,
  lastOrderReducedReward: false,
  criticModifierState: { remainingOrders: 0, effect: null },
  criticCooldownOrdersLeft: 0,
  hooks: {}
};

export function isGamePaused() {
  const settingsOpen = Boolean(document.getElementById('settingsModal')?.classList.contains('open'));
  const tutorialActive = Boolean(document.getElementById('tutorialOverlay')?.classList.contains('active'));
  return Boolean(state.isGamePaused || settingsOpen || tutorialActive);
}

export function registerHook(name, fn) {
  state.hooks[name] = fn;
}

export function callHook(name, ...args) {
  return typeof state.hooks[name] === 'function' ? state.hooks[name](...args) : undefined;
}

export function getModeKey(baseKey) {
  return `${baseKey}_${state.currentGameMode}`;
}

export function getDefaultUpgradesLevels() {
  return { extra_slots: 0, speed_up: 0, slow_burn: 0, charm: 0 };
}

export function sanitizeUpgradesLevels(raw) {
  const base = getDefaultUpgradesLevels();
  if (!raw || typeof raw !== 'object') return base;
  Object.keys(base).forEach(key => {
    const val = parseInt(raw[key], 10);
    const maxLv = UPGRADES_CONFIG[key] ? UPGRADES_CONFIG[key].maxLevel : 3;
    base[key] = isNaN(val) ? 0 : Math.max(0, Math.min(maxLv, val));
  });
  return base;
}

export function saveUpgradesState() {
  localStorage.setItem(getModeKey('burger_upgrades'), JSON.stringify(state.upgradesLevels));
}

export function getUpgradeLevel(key) {
  return state.upgradesLevels[key] ?? 0;
}

export function getTargetSlotCount() {
  return 3 + getUpgradeLevel('extra_slots');
}

export function syncStationSlotArraysToTargetCount() {
  const targetCount = getTargetSlotCount();
  const syncArr = (arr) => {
    if (!Array.isArray(arr)) return Array(targetCount).fill(null);
    if (arr.length < targetCount) return arr.concat(Array(targetCount - arr.length).fill(null));
    if (arr.length > targetCount) return arr.slice(0, targetCount);
    return arr;
  };
  state.grillSlots = syncArr(state.grillSlots);
  state.boardSlots = syncArr(state.boardSlots);
  state.sinkSlots = syncArr(state.sinkSlots);
}

export function getSpeedUpLevel() { return getUpgradeLevel('speed_up'); }
export function getActionDurationSeconds(baseSeconds) {
  const lv = getSpeedUpLevel();
  if (lv >= 3) return 0;
  if (lv === 2) return Math.max(0.2, baseSeconds * 0.6);
  if (lv === 1) return Math.max(0.2, baseSeconds * 0.8);
  return baseSeconds;
}
export function isInstantFinishActive() { return getSpeedUpLevel() >= 3; }

export function getBurnDurationSeconds(baseBurnSeconds) {
  const lv = getUpgradeLevel('slow_burn');
  if (lv >= 3) return Infinity;
  if (lv === 2) return baseBurnSeconds * 2.0;
  if (lv === 1) return baseBurnSeconds * 1.5;
  return baseBurnSeconds;
}
export function isNoBurnActive() { return getUpgradeLevel('slow_burn') >= 3; }

export function getCharmLevel() { return getUpgradeLevel('charm'); }
export function getCharmPenaltyDiscount() {
  const lv = getCharmLevel();
  if (lv >= 3) return 0.50;
  if (lv === 2) return 0.30;
  if (lv === 1) return 0.15;
  return 0;
}
export function getTurboBaseDurationSeconds() {
  const charmBonus = [0, 15, 30, 45][getCharmLevel()] || 0;
  return 150 + charmBonus;
}

export function loadModeData() {
  state.currentBurger = JSON.parse(localStorage.getItem(getModeKey('saved_burger_stack'))) || [];
  const defaultMoney = state.currentGameMode === 'sandbox' ? 999999 : 100.00;
  state.playerMoney = parseFloat(localStorage.getItem(getModeKey('burger_money')));
  if (isNaN(state.playerMoney)) state.playerMoney = defaultMoney;

  state.ingredientStock = JSON.parse(localStorage.getItem(getModeKey('burger_ingredient_stock'))) || {
    'top-bun': 10, 'bottom-bun': 10,
    'beef-patty': 0, 'chicken-patty': 0, 'fish-patty': 0, 'fried-bacon': 0, 'fried-egg': 0,
    'cheese': 0, 'raw-cheese': 0, 'uncut-cheese': 5,
    'hashbrown': 0,
    'champignons': 0, 'raw-champignons': 0, 'uncut-champignons': 0, 'unwashed-uncut-champignons': 5,
    'lettuce': 0, 'uncut-lettuce': 0, 'unwashed-uncut-lettuce': 5,
    'tomato': 0, 'uncut-tomato': 0, 'unwashed-uncut-tomato': 5,
    'pickles': 0, 'uncut-pickles': 0, 'unwashed-uncut-pickles': 5,
    'red-onion': 0, 'uncut-red-onion': 0, 'unwashed-uncut-red-onion': 5,
    'white-onion': 0, 'uncut-white-onion': 0, 'unwashed-uncut-white-onion': 5,
    'mayo': 20, 'ketchup': 20, 'mustard': 20, 'spicy': 20, 'bbq': 20,
    'raw-beef-patty': 5, 'raw-chicken-patty': 5, 'raw-fish-patty': 5, 'raw-hashbrown': 5,
    'raw-bacon': 5, 'raw-egg': 5
  };

  state.dirtyStock = JSON.parse(localStorage.getItem(getModeKey('burger_dirty_stock'))) || {};
  state.glowingStock = JSON.parse(localStorage.getItem(getModeKey('burger_glowing_stock'))) || {};
  state.grillSlots = JSON.parse(localStorage.getItem(getModeKey('burger_grill_slots'))) || Array(3).fill(null);
  state.boardSlots = JSON.parse(localStorage.getItem(getModeKey('burger_board_slots'))) || Array(3).fill(null);
  state.sinkSlots = JSON.parse(localStorage.getItem(getModeKey('burger_sink_slots'))) || Array(3).fill(null);
  state.currentActiveOrder = JSON.parse(localStorage.getItem(getModeKey('current_active_order'))) || null;

  state.timeUntilNextOrder = parseInt(localStorage.getItem(getModeKey('time_until_next_order')), 10);
  if (isNaN(state.timeUntilNextOrder)) state.timeUntilNextOrder = 120;

  state.dailyQuestsData = JSON.parse(localStorage.getItem(getModeKey('burger_daily_quests'))) || null;
  state.upgradesLevels = sanitizeUpgradesLevels(JSON.parse(localStorage.getItem(getModeKey('burger_upgrades'))));
  syncStationSlotArraysToTargetCount();
}

export function saveStock() { localStorage.setItem(getModeKey('burger_ingredient_stock'), JSON.stringify(state.ingredientStock)); }
export function saveDirtyStock() { localStorage.setItem(getModeKey('burger_dirty_stock'), JSON.stringify(state.dirtyStock)); }
export function saveGlowingStock() { localStorage.setItem(getModeKey('burger_glowing_stock'), JSON.stringify(state.glowingStock)); }
export function saveBurgerState() { localStorage.setItem(getModeKey('saved_burger_stack'), JSON.stringify(state.currentBurger)); }
export function saveGrillState() {
  localStorage.setItem(getModeKey('burger_grill_slots'), JSON.stringify(state.grillSlots));
  callHook('updateStationNotificationDots');
}
export function saveBoardState() {
  localStorage.setItem(getModeKey('burger_board_slots'), JSON.stringify(state.boardSlots));
  callHook('updateStationNotificationDots');
}
export function saveSinkState() {
  localStorage.setItem(getModeKey('burger_sink_slots'), JSON.stringify(state.sinkSlots));
  callHook('updateStationNotificationDots');
}

export function getCurrentSpeed() {
  if (state.currentGameMode === 'turbo') return 'turbo';
  return state.modeSpeeds[state.currentGameMode] || 'no-orders';
}

export function getOrderMultiplier() {
  if (state.currentGameMode === 'turbo') return 1.1;
  switch (getCurrentSpeed()) {
    case 'turbo': return 1.1;
    case 'super-fast': return 1.15;
    case 'fast': return 1.25;
    case 'medium': return 1.50;
    case 'slow': return 1.75;
    case 'super-slow': return 2.0;
    default: return 1.0;
  }
}

export function getPoisonPenaltyMultiplier() {
  if (state.currentGameMode === 'turbo') return 2.0;
  return Math.round(1.5 * (0.75 + 0.25 * getOrderMultiplier()) * 100) / 100;
}

export function getQuestRewardMultiplier() {
  if (state.currentGameMode === 'sandbox') return 1.0;
  if (state.currentGameMode === 'turbo') return 1.25;
  return getOrderMultiplier();
}

export function getPartialMatchRewardFactor() {
  if (state.currentGameMode === 'sandbox') return 0.85;
  const speedMult = getOrderMultiplier();
  if (state.currentGameMode === 'turbo') return 0.78;
  return Math.min(0.92, Math.max(0.70, 0.72 + (speedMult - 1.0) * 0.15));
}

export function resolveLayerDisplayImage(layerId, fallbackImage, isRaw = false, rawId = null) {
  if (RAW_ITEM_IMAGES[layerId]) return RAW_ITEM_IMAGES[layerId];
  if (isRaw && rawId && RAW_ITEM_IMAGES[rawId]) return RAW_ITEM_IMAGES[rawId];
  const mappedRaw = ASSEMBLY_RAW_FALLBACK[layerId];
  if (isRaw && mappedRaw && RAW_ITEM_IMAGES[mappedRaw]) return RAW_ITEM_IMAGES[mappedRaw];
  return fallbackImage;
}

export function normalizeIngredientIdForOrder(id) {
  return RAW_TO_COOKED_RECIPE_ITEM[id] || id;
}

export function getAssemblyAvailableStock(itemId) {
  const cookedCount = state.ingredientStock[itemId] ?? 0;
  const rawId = ASSEMBLY_RAW_FALLBACK[itemId];
  const rawCount = rawId ? (state.ingredientStock[rawId] ?? 0) : 0;
  return cookedCount + rawCount;
}

export function consumeStockUnitWithPriority(stockId) {
  if (state.currentGameMode === 'sandbox') {
    const glowAvail = state.glowingStock[stockId] ?? 0;
    if (glowAvail > 0) {
      state.glowingStock[stockId] = glowAvail - 1;
      saveGlowingStock();
      return { isDirty: false, isGlowing: true, consumedStockId: stockId };
    }
    const dirtyAvail = state.dirtyStock[stockId] ?? 0;
    if (dirtyAvail > 0) {
      state.dirtyStock[stockId] = dirtyAvail - 1;
      saveDirtyStock();
      return { isDirty: true, isGlowing: false, consumedStockId: stockId };
    }
    return { isDirty: false, isGlowing: false, consumedStockId: stockId };
  }

  const total = state.ingredientStock[stockId] ?? 0;
  if (total <= 0) return null;

  const glowCount = Math.min(total, state.glowingStock[stockId] ?? 0);
  const dirtyCount = Math.min(total, state.dirtyStock[stockId] ?? 0);
  const cleanCount = Math.max(0, total - dirtyCount);

  state.ingredientStock[stockId] = total - 1;
  saveStock();

  if (glowCount > 0) {
    state.glowingStock[stockId] = glowCount - 1;
    saveGlowingStock();

    const nonGlowCount = total - glowCount;
    if (dirtyCount > nonGlowCount) {
      state.dirtyStock[stockId] = Math.max(0, dirtyCount - 1);
      saveDirtyStock();
      return { isDirty: true, isGlowing: true, consumedStockId: stockId };
    }
    return { isDirty: false, isGlowing: true, consumedStockId: stockId };
  }

  if (cleanCount > 0) {
    return { isDirty: false, isGlowing: false, consumedStockId: stockId };
  }

  state.dirtyStock[stockId] = Math.max(0, dirtyCount - 1);
  saveDirtyStock();
  return { isDirty: true, isGlowing: false, consumedStockId: stockId };
}

export function consumeBoardProducePreferClean(itemConfig) {
  if (state.currentGameMode === 'sandbox') {
    const cleanGlow = state.glowingStock[itemConfig.cleanUncutId] ?? 0;
    if (cleanGlow > 0) {
      state.glowingStock[itemConfig.cleanUncutId] = cleanGlow - 1;
      saveGlowingStock();
      return { isDirty: false, isGlowing: true, consumedStockId: itemConfig.cleanUncutId };
    }
    const cleanDirty = state.dirtyStock[itemConfig.cleanUncutId] ?? 0;
    if (cleanDirty > 0) {
      state.dirtyStock[itemConfig.cleanUncutId] = cleanDirty - 1;
      saveDirtyStock();
      return { isDirty: true, isGlowing: false, consumedStockId: itemConfig.cleanUncutId };
    }
    return { isDirty: false, isGlowing: false, consumedStockId: itemConfig.cleanUncutId };
  }

  const cleanGlow = state.glowingStock[itemConfig.cleanUncutId] ?? 0;
  if (cleanGlow > 0 && (state.ingredientStock[itemConfig.cleanUncutId] ?? 0) > 0) {
    return consumeStockUnitWithPriority(itemConfig.cleanUncutId);
  }
  if (itemConfig.dirtyUncutId) {
    const dirtyGlow = state.glowingStock[itemConfig.dirtyUncutId] ?? 0;
    if (dirtyGlow > 0 && (state.ingredientStock[itemConfig.dirtyUncutId] ?? 0) > 0) {
      const res = consumeStockUnitWithPriority(itemConfig.dirtyUncutId);
      if (res) return { ...res, isDirty: true };
    }
  }

  const cleanCount = state.ingredientStock[itemConfig.cleanUncutId] ?? 0;
  if (cleanCount > 0) {
    const res = consumeStockUnitWithPriority(itemConfig.cleanUncutId);
    if (res) return res;
  }

  if (itemConfig.dirtyUncutId) {
    const dirtyCount = state.ingredientStock[itemConfig.dirtyUncutId] ?? 0;
    if (dirtyCount > 0) {
      state.ingredientStock[itemConfig.dirtyUncutId] = dirtyCount - 1;
      saveStock();
      return { isDirty: true, isGlowing: false, consumedStockId: itemConfig.dirtyUncutId };
    }
  }
  return null;
}

export function consumePreparedItemPreferClean(itemId) {
  return consumeStockUnitWithPriority(itemId);
}

export function consumeAssemblyIngredient(itemId) {
  if (state.currentGameMode === 'sandbox') {
    const cookedGlow = state.glowingStock[itemId] ?? 0;
    if (cookedGlow > 0) {
      state.glowingStock[itemId] = cookedGlow - 1;
      saveGlowingStock();
      return { isDirty: false, isGlowing: true, isRaw: false, rawId: null, stockKey: itemId, displayImage: null };
    }
    const cookedDirty = state.dirtyStock[itemId] ?? 0;
    if (cookedDirty > 0) {
      state.dirtyStock[itemId] = cookedDirty - 1;
      saveDirtyStock();
      return { isDirty: true, isGlowing: false, isRaw: false, rawId: null, stockKey: itemId, displayImage: null };
    }
    const rawId = ASSEMBLY_RAW_FALLBACK[itemId];
    const rawGlow = rawId ? (state.glowingStock[rawId] ?? 0) : 0;
    if (rawId && rawGlow > 0) {
      state.glowingStock[rawId] = rawGlow - 1;
      saveGlowingStock();
      return { isDirty: false, isGlowing: true, isRaw: true, rawId, stockKey: rawId, displayImage: RAW_ITEM_IMAGES[rawId] || null };
    }
    return { isDirty: false, isGlowing: false, isRaw: false, rawId: null, stockKey: itemId, displayImage: null };
  }

  const cookedTotal = state.ingredientStock[itemId] ?? 0;
  const cookedGlow = state.glowingStock[itemId] ?? 0;
  const rawId = ASSEMBLY_RAW_FALLBACK[itemId];
  const rawTotal = rawId ? (state.ingredientStock[rawId] ?? 0) : 0;
  const rawGlow = rawId ? (state.glowingStock[rawId] ?? 0) : 0;

  if (cookedGlow <= 0 && rawGlow > 0 && rawTotal > 0) {
    const rawRes = consumeStockUnitWithPriority(rawId);
    if (rawRes) {
      return {
        isDirty: rawRes.isDirty,
        isGlowing: rawRes.isGlowing,
        isRaw: true,
        rawId,
        stockKey: rawId,
        displayImage: RAW_ITEM_IMAGES[rawId] || null
      };
    }
  }

  if (cookedTotal > 0) {
    const consumed = consumePreparedItemPreferClean(itemId);
    if (!consumed) return null;
    return {
      isDirty: consumed.isDirty,
      isGlowing: consumed.isGlowing,
      isRaw: false,
      rawId: null,
      stockKey: itemId,
      displayImage: null
    };
  }

  if (!rawId || rawTotal <= 0) return null;
  const rawConsumed = consumeStockUnitWithPriority(rawId);
  if (!rawConsumed) return null;
  return {
    isDirty: rawConsumed.isDirty,
    isGlowing: rawConsumed.isGlowing,
    isRaw: true,
    rawId,
    stockKey: rawId,
    displayImage: RAW_ITEM_IMAGES[rawId] || null
  };
}

export function returnBurgerLayerToStock(removed) {
  if (!removed) return;
  const stockKey = removed.stockKey || (removed.isRaw && removed.rawId ? removed.rawId : removed.id);
  if (state.currentGameMode === 'sandbox') {
    if (removed.isGlowing) {
      state.glowingStock[stockKey] = (state.glowingStock[stockKey] ?? 0) + 1;
      saveGlowingStock();
    }
    if (removed.isDirty) {
      state.dirtyStock[stockKey] = (state.dirtyStock[stockKey] ?? 0) + 1;
      saveDirtyStock();
    }
    return;
  }
  state.ingredientStock[stockKey] = (state.ingredientStock[stockKey] ?? 0) + 1;
  saveStock();
  if (removed.isDirty) {
    state.dirtyStock[stockKey] = (state.dirtyStock[stockKey] ?? 0) + 1;
    saveDirtyStock();
  }
  if (removed.isGlowing) {
    state.glowingStock[stockKey] = (state.glowingStock[stockKey] ?? 0) + 1;
    saveGlowingStock();
  }
}

export function updateMoneyPopupPosition() {
  const container = document.getElementById('moneyPopupContainer');
  const pinnedWidget = document.getElementById('pinnedRecipeWidget');
  const walletWidget = document.getElementById('walletWidget');
  const rightPanelEl = document.getElementById('rightPanel');
  if (!container || !walletWidget) return;

  const isMobile = window.innerWidth <= 900;
  const isPinned = pinnedWidget && pinnedWidget.classList.contains('active');

  const updateContainerLeft = (targetEl) => {
    const targetRect = targetEl.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const newLeft = (targetRect.left + targetRect.width / 2) - containerRect.width / 2;
    container.style.left = `${Math.max(8, newLeft)}px`;
  };

  if (isMobile) {
    if (isPinned && rightPanelEl) {
      const rightRect = rightPanelEl.getBoundingClientRect();
      container.style.top = 'unset';
      container.style.bottom = `${window.innerHeight - rightRect.top + 6}px`;
    } else {
      container.style.bottom = 'unset';
      const walletRect = walletWidget.getBoundingClientRect();
      container.style.top = `${walletRect.bottom + 6}px`;
    }
    updateContainerLeft(walletWidget);
  } else {
    container.style.bottom = 'unset';
    container.style.top = isPinned ? `${pinnedWidget.getBoundingClientRect().bottom + 6}px` : '52px';
    updateContainerLeft(walletWidget);
  }
}

export function showMoneyPopup(amount, isPlus) {
  let container = document.getElementById('moneyPopupContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'moneyPopupContainer';
    container.className = 'money-popup-container';
    document.body.appendChild(container);
  }
  const popup = document.createElement('div');
  popup.className = `money-popup ${isPlus ? 'plus' : 'minus'}`;
  popup.innerText = `${isPlus ? '+' : '-'}$${Math.abs(amount).toFixed(2)}`;

  let removed = false;
  const removePopup = () => {
    if (removed) return;
    removed = true;
    popup.classList.add('hiding');
    setTimeout(() => popup.remove(), 300);
  };
  popup.onclick = removePopup;
  container.appendChild(popup);
  updateMoneyPopupPosition();
  setTimeout(removePopup, 2500);
}

export function updateMoneyDisplay(changeAmount = null, isPlus = true) {
  const badge = document.getElementById('walletBadge');
  if (!badge) return;

  if (state.currentGameMode === 'sandbox') {
    badge.innerText = '$∞';
    badge.className = 'positive';
  } else {
    if (isNaN(state.playerMoney)) state.playerMoney = 100.00;
    badge.innerText = `$${state.playerMoney.toFixed(2)}`;
    badge.className = '';
    if (state.playerMoney > 0) badge.classList.add('positive');
    else if (state.playerMoney === 0) badge.classList.add('zero');
    else badge.classList.add('negative');

    if (changeAmount !== null && changeAmount !== 0) {
      showMoneyPopup(changeAmount, isPlus);
    }
  }
  localStorage.setItem(getModeKey('burger_money'), state.playerMoney);
  callHook('updateShopBalanceHeader');
}

const activeToasts = [];
function getMaxActiveToasts() { return window.innerWidth <= 900 ? 1 : 3; }

export function enforceActiveToastLimit() {
  const maxAllowed = getMaxActiveToasts();
  while (activeToasts.length >= maxAllowed) {
    const oldest = activeToasts.shift();
    if (oldest && typeof oldest.forceClose === 'function') oldest.forceClose();
  }
}

export function showToast(title, desc = '', type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  enforceActiveToastLimit();

  const toast = document.createElement('div');
  toast.className = `toast-message ${type}`;
  toast.innerHTML = `
    <h4 style="font-size:0.85rem; margin:0; font-weight:700;">${title}</h4>
    ${desc ? `<p style="font-size:0.75rem; opacity:0.85; margin:0;">${desc}</p>` : ''}
  `;

  let isRemoved = false;
  let hideTimeoutId = null;
  let fadeTimeoutId = null;

  const controller = {
    el: toast,
    forceClose: () => {
      if (isRemoved) return;
      isRemoved = true;
      clearTimeout(hideTimeoutId);
      clearTimeout(fadeTimeoutId);
      const idx = activeToasts.indexOf(controller);
      if (idx !== -1) activeToasts.splice(idx, 1);
      if (toast.parentNode) toast.remove();
    },
    dismissAnimated: () => {
      if (isRemoved) return;
      isRemoved = true;
      clearTimeout(hideTimeoutId);
      clearTimeout(fadeTimeoutId);
      const idx = activeToasts.indexOf(controller);
      if (idx !== -1) activeToasts.splice(idx, 1);
      toast.classList.add('hiding');
      fadeTimeoutId = setTimeout(() => { if (toast.parentNode) toast.remove(); }, 300);
    }
  };

  toast.onclick = () => controller.dismissAnimated();
  activeToasts.push(controller);
  container.appendChild(toast);
  hideTimeoutId = setTimeout(() => controller.dismissAnimated(), 3500);
}

main
 JS 

audio
 JS 

modals
import {
  ITEM_PRICES,
  SHOP_ITEMS,
  UPGRADES_CONFIG,
  REGULAR_RECIPES,
  SECRET_ACHIEVEMENTS,
  SIMPLE_QUESTS_POOL,
  ITEM_IMAGES
} from './config.js';
import {
  state,
  registerHook,
  getModeKey,
  getUpgradeLevel,
  saveUpgradesState,
  syncStationSlotArraysToTargetCount,
  getTurboBaseDurationSeconds,
  getQuestRewardMultiplier,
  getCurrentSpeed,
  loadModeData,
  saveStock,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  updateMoneyDisplay,
  updateMoneyPopupPosition,
  showToast
} from './state.js';
import {
  SOUNDS,
  playSound,
  pauseAllActiveSfx,
  resumePausedSfx,
  loadMusicTrack,
  stopMusicPlayback,
  toggleMusicPlayback,
  prevMusicTrack,
  nextMusicTrack,
  getPlayPauseBtnEl,
  setSfxVolumeLevel,
  setMusicVolumeLevel,
  setCurrentTrackIndex,
  setSavedMusicPosition,
  setPendingSeekTime,
  musicToastEl,
  positionMusicToast
} from './audio.js';
import {
  stopAllStationAudio,
  initGrillStructure,
  renderGrill,
  initBoardStructure,
  renderBoard,
  initSinkStructure,
  renderSink
} from './stations.js';
import {
  switchScreen,
  setPutAwayMode,
  setupWheelScrollForContainer,
  renderIngredientsMenu,
  renderGrillIngredientsMenu,
  renderGrillCookedInventory,
  renderBoardUncutMenu,
  renderBoardSlicedInventory,
  renderSinkUnwashedMenu,
  renderSinkWashedInventory,
  renderSauces,
  updateBurgerDisplay,
  updateActionButtonsVisibility,
  positionServeButtonOnMobile,
  resetAssemblyUiState
} from './assembly.js';
import {
  getRandomTimeForSpeed,
  triggerRandomOrder,
  loadCriticModifierState,
  updateCriticModifierBadge,
  updateOrderWidgetsText,
  startIndecisiveDiceLoop,
  stopIndecisiveDiceLoop,
  formatTime
} from './orders.js';
import { abortMinigameOnReset } from './minigames.js';

let activeInventoryTab = 'all';
let activeShopTab = 'all';
let activeRecipeCategory = 'all';
let pinnedFadeTimer = null;
let currentTutorialStep = 0;
let mobileTutorialInitialScreen = null;

function disablePutAwayIfActive() {
  if (state.isPutAwayMode) {
    setPutAwayMode(false, true);
  }
}

function resetSearchInput(inputId, renderFn = null) {
  const input = document.getElementById(inputId);
  if (input) {
    input.value = '';
    if (typeof renderFn === 'function') renderFn();
  }
}

function openSettingsModal() {
  const settingsModal = document.getElementById('settingsModal');
  if (!settingsModal || settingsModal.classList.contains('open')) return;
  disablePutAwayIfActive();
  state.isGamePaused = true;
  pauseAllActiveSfx();
  updateMinigamesToggleUI();
  settingsModal.classList.add('open');
  document.body.classList.add('modal-open');
  musicToastEl?.classList.remove('visible');
}

function closeSettingsModal() {
  const settingsModal = document.getElementById('settingsModal');
  if (!settingsModal) return;
  settingsModal.classList.remove('open');
  document.body.classList.remove('modal-open');
  state.isGamePaused = false;
  positionMusicToast();
  resumePausedSfx();
}

function normalizeSingleUpgradesTabInContainer(containerSelector, switchFnName, activeTabRef) {
  const tabsContainer = document.querySelector(containerSelector);
  if (!tabsContainer) return;
  const allTabs = Array.from(tabsContainer.querySelectorAll('.recipe-tab'));
  const upgradeTabs = allTabs.filter(t => ['upgrades', 'upgrade'].includes((t.dataset.tab || t.textContent || '').trim().toLowerCase()));

  if (upgradeTabs.length === 0) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'recipe-tab';
    btn.dataset.tab = 'upgrades';
    btn.textContent = 'Upgrades';
    btn.onclick = () => window[switchFnName]('upgrades');
    tabsContainer.appendChild(btn);
  } else {
    upgradeTabs.forEach((btn, idx) => {
      if (idx > 0) { btn.remove(); return; }
      btn.setAttribute('type', 'button');
      btn.dataset.tab = 'upgrades';
      btn.textContent = 'Upgrades';
      btn.onclick = () => window[switchFnName]('upgrades');
    });
  }

  const currentActive = typeof activeTabRef === 'function' ? activeTabRef() : activeTabRef;
  tabsContainer.querySelectorAll('.recipe-tab').forEach(t => {
    if (!t.dataset.tab) t.dataset.tab = (t.textContent || '').trim().toLowerCase();
    t.classList.toggle('active', t.dataset.tab === currentActive);
  });
}

function formatUpgradeSubline(upg, lv) {
  const isMax = lv >= upg.maxLevel;
  const desc = upg.descriptions[lv] || upg.descriptions[upg.maxLevel] || '';
  const priceText = isMax ? 'MAX' : `$${(upg.prices[lv + 1] ?? 0).toFixed(2)}`;
  return `<p class="upgrade-desc-text"><span style="color:#ffd54f; font-weight:600;">${priceText}</span> <span style="color:#8e8e8e;">|</span> <span style="color:#a6a6a6;">${desc}</span></p>`;
}

function syncSlotsAfterUpgradeChange(upgradeId) {
  if (upgradeId === 'extra_slots') {
    syncStationSlotArraysToTargetCount();
    saveGrillState(); saveBoardState(); saveSinkState();
    if (state.currentScreen === 'grill') { initGrillStructure(); renderGrill(); }
    else if (state.currentScreen === 'board') { initBoardStructure(); renderBoard(); }
    else if (state.currentScreen === 'sink') { initSinkStructure(); renderSink(); }
  }
}

function renderAchievementsList() {
  const list = document.getElementById('achievementsList');
  if (!list) return;
  list.innerHTML = '';
  SECRET_ACHIEVEMENTS.forEach(ach => {
    const unlocked = Boolean(state.unlockedAchievements[ach.id]);
    const row = document.createElement('div');
    row.className = 'achievement-item';
    row.style.opacity = unlocked ? '1' : '0.5';
    row.innerHTML = `<div class="recipe-info" style="flex:1;"><h4>${ach.title}</h4><p>${unlocked ? ach.desc : 'Secret locked'}</p></div>`;
    list.appendChild(row);
  });
}

window.switchInventoryTab = (tab) => {
  activeInventoryTab = tab;
  normalizeSingleUpgradesTabInContainer('#inventoryTabs', 'switchInventoryTab', () => activeInventoryTab);
  renderInventoryModal();
};

window.downgradeUpgradeFromBackpack = (upgradeId) => {
  if (state.currentGameMode !== 'sandbox') return;
  const cfg = UPGRADES_CONFIG[upgradeId];
  const lv = getUpgradeLevel(upgradeId);
  if (!cfg || lv <= 0) return;
  state.upgradesLevels[upgradeId] = lv - 1;
  saveUpgradesState();
  syncSlotsAfterUpgradeChange(upgradeId);
  playSound(SOUNDS.buttons);
  showToast('Upgrade Lowered', `${cfg.name} (${lv - 1}/${cfg.maxLevel})`, 'warning');
  renderInventoryModal();
};

export function renderInventoryModal() {
  const body = document.getElementById('inventoryModalBody');
  if (!body) return;
  normalizeSingleUpgradesTabInContainer('#inventoryTabs', 'switchInventoryTab', () => activeInventoryTab);

  let searchInput = document.getElementById('inventorySearchInput');
  const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
  if (!searchInput) {
    const tabsContainer = document.getElementById('inventoryTabs');
    if (tabsContainer) {
      searchInput = document.createElement('input');
      searchInput.id = 'inventorySearchInput';
      searchInput.className = 'modal-search-input';
      searchInput.placeholder = 'Search inventory...';
      searchInput.oninput = () => renderInventoryModal();
      tabsContainer.parentNode.insertBefore(searchInput, tabsContainer.nextSibling);
    }
  }

  let cardsHtml = '';
  if (activeInventoryTab === 'upgrades') {
    Object.values(UPGRADES_CONFIG).filter(u => u.name.toLowerCase().includes(searchTerm)).forEach(upg => {
      const lv = getUpgradeLevel(upg.id);
      const minusBtn = (state.currentGameMode === 'sandbox' && lv > 0)
        ? `<button class="btn-downgrade-sandbox" title="Lower level (Sandbox)" onclick="window.downgradeUpgradeFromBackpack('${upg.id}')">−</button>` : '';
      cardsHtml += `<div class="inventory-item-card"><div class="inventory-item-info"><div class="upgrade-emoji-icon">${upg.icon}</div><div class="inventory-item-details"><h4>${upg.name}</h4>${formatUpgradeSubline(upg, lv)}</div></div><div class="inventory-right-group">${minusBtn}<button class="btn-buy-more" onclick="window.openShopForCategory('upgrades')">Shop</button><div class="upgrade-level-badge">${lv}/${upg.maxLevel}</div></div></div>`;
    });
  } else {
    SHOP_ITEMS.filter(item => (activeInventoryTab === 'all' || item.category === activeInventoryTab) && item.name.toLowerCase().includes(searchTerm)).forEach(item => {
      const stockVal = state.currentGameMode === 'sandbox' ? '∞' : (state.ingredientStock[item.id] ?? 0);
      cardsHtml += `<div class="inventory-item-card"><div class="inventory-item-info"><img src="${item.image}" alt="${item.name}"><div class="inventory-item-details"><h4>${item.name}</h4></div></div><div class="inventory-right-group"><button class="btn-buy-more" onclick="window.openShopForCategory('${item.category}')">Buy more</button><div class="inventory-count-badge">${stockVal}</div></div></div>`;
    });
  }

  let listContainer = body.querySelector('.inventory-list-container');
  if (!listContainer) {
    listContainer = document.createElement('div');
    listContainer.className = 'inventory-list-container';
    listContainer.style.cssText = 'display:flex; flex-direction:column; gap:8px; min-height: 280px;';
    body.appendChild(listContainer);
  }
  listContainer.innerHTML = cardsHtml;
}

window.openShopForCategory = (category) => {
  disablePutAwayIfActive();
  playSound(SOUNDS.buttons);
  const inventoryModal = document.getElementById('inventoryModal');
  const shopModal = document.getElementById('shopModal');
  resetSearchInput('inventorySearchInput', renderInventoryModal);
  inventoryModal?.classList.remove('open');
  updateShopBalanceHeader();
  window.switchShopTab(category);
  shopModal?.classList.add('open');
  document.body.classList.add('modal-open');
};

window.switchShopTab = (tab) => {
  activeShopTab = tab;
  normalizeSingleUpgradesTabInContainer('#shopTabs', 'switchShopTab', () => activeShopTab);
  renderShopModal();
};

window.buyUpgrade = (upgradeId) => {
  const cfg = UPGRADES_CONFIG[upgradeId];
  const lv = getUpgradeLevel(upgradeId);
  if (!cfg || lv >= cfg.maxLevel) return;
  const price = cfg.prices[lv + 1] ?? 0;
  if (state.currentGameMode !== 'sandbox') {
    if (isNaN(state.playerMoney)) state.playerMoney = 100.00;
    if (state.playerMoney < price) { showToast('Not enough money!', `Need $${price.toFixed(2)} for ${cfg.name}`, 'error'); return; }
    state.playerMoney -= price;
    updateMoneyDisplay(price, false);
  }
  state.upgradesLevels[upgradeId] = lv + 1;
  saveUpgradesState();
  syncSlotsAfterUpgradeChange(upgradeId);
  playSound(SOUNDS.buy);
  showToast('Upgrade Purchased!', `${cfg.name} (${lv + 1}/${cfg.maxLevel})`, 'success');
  renderShopModal();
};

window.downgradeUpgradeSandbox = (upgradeId) => {
  if (state.currentGameMode !== 'sandbox') return;
  const cfg = UPGRADES_CONFIG[upgradeId];
  const lv = getUpgradeLevel(upgradeId);
  if (!cfg || lv <= 0) return;
  state.upgradesLevels[upgradeId] = lv - 1;
  saveUpgradesState();
  syncSlotsAfterUpgradeChange(upgradeId);
  playSound(SOUNDS.buttons);
  showToast('Upgrade Lowered', `${cfg.name} (${lv - 1}/${cfg.maxLevel})`, 'warning');
  renderShopModal();
};

export function renderShopModal() {
  const body = document.getElementById('shopModalBody');
  if (!body) return;
  normalizeSingleUpgradesTabInContainer('#shopTabs', 'switchShopTab', () => activeShopTab);

  let searchInput = document.getElementById('shopSearchInput');
  const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
  if (!searchInput) {
    const tabsContainer = document.getElementById('shopTabs');
    if (tabsContainer) {
      searchInput = document.createElement('input');
      searchInput.id = 'shopSearchInput';
      searchInput.className = 'modal-search-input';
      searchInput.placeholder = 'Search shop items...';
      searchInput.oninput = () => renderShopModal();
      tabsContainer.parentNode.insertBefore(searchInput, tabsContainer.nextSibling);
    }
  }

  let cardsHtml = '';
  if (activeShopTab === 'upgrades') {
    Object.values(UPGRADES_CONFIG).filter(u => u.name.toLowerCase().includes(searchTerm)).forEach(upg => {
      const lv = getUpgradeLevel(upg.id);
      const isMax = lv >= upg.maxLevel;
      const minusBtn = (state.currentGameMode === 'sandbox' && lv > 0)
        ? `<button class="btn-downgrade-sandbox" title="Lower level (Sandbox)" onclick="window.downgradeUpgradeSandbox('${upg.id}')">−</button>` : '';
      const actionBtn = isMax ? `<span class="upgrade-max-box">MAX</span>` : `<button class="upgrade-action-btn" onclick="window.buyUpgrade('${upg.id}')">Buy</button>`;
      cardsHtml += `<div class="shop-item-card"><div class="shop-item-info"><div class="upgrade-emoji-icon">${upg.icon}</div><div class="shop-item-details"><h4>${upg.name}</h4>${formatUpgradeSubline(upg, lv)}</div></div><div class="shop-buy-group" style="gap: 6px;">${minusBtn}${actionBtn}<div class="upgrade-level-badge">${lv}/${upg.maxLevel}</div></div></div>`;
    });
  } else {
    SHOP_ITEMS.filter(item => (activeShopTab === 'all' || item.category === activeShopTab) && item.name.toLowerCase().includes(searchTerm)).forEach(item => {
      const unitPrice = ITEM_PRICES[item.id] || 1;
      const stockDisplay = state.currentGameMode === 'sandbox' ? '∞' : (state.ingredientStock[item.id] ?? 0);
      const existingQty = document.getElementById(`qty-${item.id}`)?.value || '0';
      cardsHtml += `<div class="shop-item-card"><div class="shop-item-info"><img src="${item.image}" alt="${item.name}"><div class="shop-item-details"><h4>${item.name}</h4><p>$${unitPrice.toFixed(2)} each | Stock: ${stockDisplay}</p></div></div><div class="shop-buy-group"><div class="shop-total-price" id="total-${item.id}">$0.00</div><button class="shop-qty-btn" onclick="window.changeQty('${item.id}', -1)">-</button><input type="number" inputmode="numeric" min="0" max="100" value="${existingQty}" id="qty-${item.id}" class="shop-qty-input" data-id="${item.id}" oninput="window.updateItemTotal('${item.id}'); window.updateShopBuyAllTotal();"><button class="shop-qty-btn" onclick="window.changeQty('${item.id}', 1)">+</button></div></div>`;
    });
  }

  let listContainer = body.querySelector('.shop-list-container');
  if (!listContainer) {
    listContainer = document.createElement('div');
    listContainer.className = 'shop-list-container';
    listContainer.style.cssText = 'display:flex; flex-direction:column; gap:8px; min-height: 280px;';
    body.appendChild(listContainer);
  }
  listContainer.innerHTML = cardsHtml;

  if (activeShopTab !== 'upgrades') {
    SHOP_ITEMS.forEach(item => { if (document.getElementById(`total-${item.id}`)) window.updateItemTotal(item.id); });
  }
  window.updateShopBuyAllTotal();
}

window.updateItemTotal = (id) => {
  const input = document.getElementById(`qty-${id}`);
  const totalDiv = document.getElementById(`total-${id}`);
  if (!input || !totalDiv) return;
  const val = Math.max(0, Math.min(100, parseInt(input.value, 10) || 0));
  totalDiv.innerText = `$${((ITEM_PRICES[id] || 1) * val).toFixed(2)}`;
};

window.changeQty = (id, delta) => {
  const input = document.getElementById(`qty-${id}`);
  if (!input) return;
  input.value = Math.max(0, Math.min(100, (parseInt(input.value, 10) || 0) + delta));
  window.updateItemTotal(id);
  window.updateShopBuyAllTotal();
};

window.updateShopBuyAllTotal = () => {
  const buyAllBtn = document.getElementById('shopBuyAllBtn');
  if (activeShopTab === 'upgrades') {
    if (buyAllBtn) { buyAllBtn.innerText = 'Buy All ($0.00)'; buyAllBtn.disabled = true; }
    return;
  }
  let grandTotal = 0;
  document.querySelectorAll('.shop-qty-input').forEach(input => {
    grandTotal += (ITEM_PRICES[input.getAttribute('data-id')] || 1) * (parseInt(input.value, 10) || 0);
  });
  if (buyAllBtn) { buyAllBtn.innerText = `Buy All ($${grandTotal.toFixed(2)})`; buyAllBtn.disabled = grandTotal <= 0; }
};

window.buyAllSelectedShopItems = () => {
  if (activeShopTab === 'upgrades') return;
  let grandTotal = 0;
  const itemsToBuy = [];
  document.querySelectorAll('.shop-qty-input').forEach(input => {
    const id = input.getAttribute('data-id');
    const qty = parseInt(input.value, 10) || 0;
    if (qty > 0 && id) {
      const cost = (ITEM_PRICES[id] || 1) * qty;
      itemsToBuy.push({ id, qty, cost });
      grandTotal += cost;
    }
  });
  if (!itemsToBuy.length) { showToast('Select items first', '', 'warning'); return; }
  if (state.currentGameMode !== 'sandbox') {
    if (isNaN(state.playerMoney)) state.playerMoney = 100.00;
    if (state.playerMoney < grandTotal) { showToast('Not enough money!', '', 'error'); return; }
    state.playerMoney -= grandTotal;
    updateMoneyDisplay(grandTotal, false);
  }
  let totalQty = 0;
  itemsToBuy.forEach(item => {
    state.ingredientStock[item.id] = (parseInt(state.ingredientStock[item.id], 10) || 0) + item.qty;
    totalQty += item.qty;
    const el = document.getElementById(`qty-${item.id}`);
    if (el) { el.value = 0; window.updateItemTotal(item.id); }
  });
  saveStock();
  trackQuestProgress('buy_items', totalQty);
  renderIngredientsMenu(); renderSauces(); renderShopModal();
  if (state.currentScreen === 'grill') { renderGrillIngredientsMenu(); renderGrillCookedInventory(); }
  else if (state.currentScreen === 'board') { renderBoardUncutMenu(); renderBoardSlicedInventory(); }
  else if (state.currentScreen === 'sink') { renderSinkUnwashedMenu(); renderSinkWashedInventory(); }
  playSound(SOUNDS.buy);
  showToast('Purchase Successful!', `Bought items for $${grandTotal.toFixed(2)}`, 'success');
};

export function updateShopBalanceHeader() {
  let badge = document.getElementById('shopBalanceBadge');
  if (!badge) {
    const h3 = document.querySelector('#shopModal .modal-header h3');
    if (h3) {
      badge = document.createElement('span');
      badge.id = 'shopBalanceBadge';
      badge.className = 'shop-balance-badge';
      h3.appendChild(badge);
    }
  }
  if (!badge) return;
  if (state.currentGameMode === 'sandbox') { badge.innerText = '($∞)'; badge.className = 'shop-balance-badge positive'; }
  else {
    badge.innerText = `($${state.playerMoney.toFixed(2)})`;
    badge.className = 'shop-balance-badge ' + (state.playerMoney > 0 ? 'positive' : state.playerMoney === 0 ? 'zero' : 'negative');
  }
}

export function unlockAchievement(ach) {
  if (!state.unlockedAchievements[ach.id]) {
    state.unlockedAchievements[ach.id] = true;
    localStorage.setItem('unlocked_achievements', JSON.stringify(state.unlockedAchievements));
    showToast(ach.title, 'Secret achievement unlocked!', 'success');
    playSound(SOUNDS[ach.sound] || SOUNDS.achievement);
    localStorage.setItem('seen_achievements_badge', 'false');
    updateAchievementsBadge();
  }
}

export function checkSpecialCombos() {
  if (!state.currentBurger.length) return;
  const achIds = state.currentBurger.map(i => (i.isRaw && i.rawId ? i.rawId : i.id));
  SECRET_ACHIEVEMENTS.forEach(ach => {
    if (ach.ids.length > 0 && achIds.length === ach.ids.length && achIds.every((v, idx) => v === ach.ids[idx])) {
      unlockAchievement(ach);
    }
  });
}

function itemMatchesRecipeCategory(item, cat) {
  if (cat === 'all') return true;
  const ids = item.ids;
  const hasBeef = ids.includes('beef-patty');
  const hasChicken = ids.includes('chicken-patty');
  const hasFish = ids.includes('fish-patty');
  const hasHashbrown = ids.includes('hashbrown');
  const hasEgg = ids.includes('fried-egg');
  const hasBacon = ids.includes('fried-bacon');
  if (cat === 'beef') return (item.category === 'beef' || hasBeef) && !hasChicken && !hasFish;
  if (cat === 'chicken') return item.category === 'chicken' || hasChicken;
  if (cat === 'fish') return item.category === 'fish' || hasFish;
  if (cat === 'hashbrown') return hasHashbrown && !hasBeef && !hasChicken && !hasFish && !hasEgg;
  if (cat === 'egg') return hasEgg && !hasBeef && !hasChicken && !hasFish && !hasHashbrown;
  if (cat === 'vegetarian') return !hasBeef && !hasChicken && !hasFish && !hasBacon;
  if (cat === 'vegan') return !ids.some(id => ['beef-patty', 'chicken-patty', 'fish-patty', 'fried-egg', 'fried-bacon', 'cheese', 'mayo', 'spicy'].includes(id));
  if (cat === 'secret') return SECRET_ACHIEVEMENTS.some(ach => (ach.title === item.name || ach.title === item.title) && state.unlockedAchievements[ach.id]);
  return item.category === cat;
}

window.switchRecipeCategory = (cat, savedScroll = null) => { activeRecipeCategory = cat; renderRecipesModal(savedScroll); };

export function renderRecipesModal(savedScroll = null) {
  const body = document.getElementById('recipesModalBody');
  if (!body) return;
  if (body.dataset.initialized !== 'true') {
    body.dataset.initialized = 'true';
    body.innerHTML = `<div class="recipe-tabs" id="recipe-cats-container"></div><input type="text" id="recipesSearchInput" class="modal-search-input" placeholder="Search recipes..."><div class="recipe-list-container" style="display:flex; flex-direction:column; gap:8px; min-height: 280px;"></div>`;
    document.getElementById('recipesSearchInput')?.addEventListener('input', () => renderRecipesModal());
  }

  const tabsEl = document.getElementById('recipe-cats-container');
  const actualScroll = savedScroll !== null ? savedScroll : (tabsEl ? tabsEl.scrollLeft : 0);
  const cats = [
    { id: 'all', label: 'All' }, { id: 'beef', label: 'Beef' }, { id: 'chicken', label: 'Chicken' },
    { id: 'fish', label: 'Fish' }, { id: 'hashbrown', label: 'Hashbrown' }, { id: 'egg', label: 'Egg' },
    { id: 'vegetarian', label: 'Vegetarian' }, { id: 'vegan', label: 'Vegan' }, { id: 'secret', label: 'Secret' }
  ];
  if (tabsEl) {
    tabsEl.innerHTML = cats.map(c => `<button class="recipe-tab ${activeRecipeCategory === c.id ? 'active' : ''}" onclick="window.handleTabClick('switchRecipeCategory', '${c.id}')">${c.label}</button>`).join('');
    setupWheelScrollForContainer(tabsEl);
    tabsEl.scrollLeft = actualScroll;
  }

  const searchTerm = (document.getElementById('recipesSearchInput')?.value || '').toLowerCase().trim();
  const combined = [...REGULAR_RECIPES.map(r => ({ ...r, isSecret: false })), ...SECRET_ACHIEVEMENTS.map(a => ({ ...a, name: a.title, isSecret: true }))];
  const itemsHtml = combined
    .filter(item => (!item.isSecret || state.unlockedAchievements[item.id]) && itemMatchesRecipeCategory(item, activeRecipeCategory) && item.name.toLowerCase().includes(searchTerm))
    .map(item => {
      const icons = (item.ids || []).map(id => ITEM_IMAGES[id] ? `<img src="${ITEM_IMAGES[id]}">` : '').join('');
      const pinBtn = item.ids?.length ? `<button class="btn-pin ${state.pinnedBurger?.name === item.name ? 'pinned' : ''}" onclick="window.pinRecipe('${item.name}')">📌</button>` : '';
      return `<div class="recipe-card"><div class="recipe-info"><h4>${item.name}</h4><div class="recipe-visual">${icons}</div></div>${pinBtn}</div>`;
    }).join('');

  const listContainer = body.querySelector('.recipe-list-container');
  if (listContainer) listContainer.innerHTML = itemsHtml;
}

window.pinRecipe = (name) => {
  const found = REGULAR_RECIPES.find(r => r.name === name) || SECRET_ACHIEVEMENTS.find(a => a.title === name);
  if (!found?.ids) return;
  state.pinnedBurger = state.pinnedBurger?.name === name ? null : { name: found.name || found.title, ids: found.ids };
  if (state.pinnedBurger) localStorage.setItem('pinned_burger', JSON.stringify(state.pinnedBurger));
  else localStorage.removeItem('pinned_burger');
  renderRecipesModal();
  updatePinnedWidget();
};

export function updatePinnedWidget() {
  const widget = document.getElementById('pinnedRecipeWidget');
  const container = document.getElementById('pinnedIngredientsContainer');
  if (!widget || !container) return;
  if (state.pinnedBurger) {
    container.innerHTML = '';
    let labelEl = widget.querySelector('.pinned-recipe-title');
    if (!labelEl) { labelEl = document.createElement('div'); labelEl.className = 'pinned-recipe-title'; widget.appendChild(labelEl); }
    labelEl.innerText = state.pinnedBurger.name;
    widget.onclick = (e) => {
      if (e.target.id === 'unpinBtn' || e.target.closest('#unpinBtn')) return;
      if (labelEl.classList.contains('show-title')) { labelEl.classList.remove('show-title'); clearTimeout(pinnedFadeTimer); return; }
      labelEl.classList.add('show-title');
      clearTimeout(pinnedFadeTimer);
      pinnedFadeTimer = setTimeout(() => labelEl.classList.remove('show-title'), 2000);
    };
    state.pinnedBurger.ids.forEach(id => { if (ITEM_IMAGES[id]) { const img = document.createElement('img'); img.src = ITEM_IMAGES[id]; container.appendChild(img); } });
    widget.classList.add('active');
    const unpinBtn = document.getElementById('unpinBtn');
    if (unpinBtn) {
      unpinBtn.onclick = (e) => {
        e.stopPropagation();
        state.pinnedBurger = null;
        localStorage.removeItem('pinned_burger');
        updatePinnedWidget();
        renderRecipesModal();
      };
    }
  } else {
    widget.classList.remove('active');
  }
  updateMoneyPopupPosition();
}

export function updateAchievementsBadge() {
  const badge = document.getElementById('achievementsBadge');
  if (!badge) return;
  const isSeen = localStorage.getItem('seen_achievements_badge') === 'true';
  badge.style.display = (Object.keys(state.unlockedAchievements).length > 0 && !isSeen) ? 'block' : 'none';
}

function getKazakhstanDateKey() {
  const now = new Date();
  const kzTime = new Date(now.getTime() + (now.getTimezoneOffset() * 60000) + (5 * 3600000));
  return `${kzTime.getFullYear()}-${String(kzTime.getMonth() + 1).padStart(2, '0')}-${String(kzTime.getDate()).padStart(2, '0')}`;
}

export function initDailyQuests() {
  const todayKey = getKazakhstanDateKey();
  if (!state.dailyQuestsData || state.dailyQuestsData.date !== todayKey) {
    const shuffled = [...SIMPLE_QUESTS_POOL].sort(() => 0.5 - Math.random());
    state.dailyQuestsData = {
      date: todayKey,
      quests: [
        ...shuffled.slice(0, 3).map(q => ({ ...q, current: 0, completed: false, claimed: false })),
        { id: 'hard_quest_soon', title: 'Hard Quest (Coming Soon)', target: 1, reward: 50.00, type: 'hard', current: 0, completed: false, claimed: true, isPlaceholder: true }
      ]
    };
    saveQuestsState();
  }
}

function saveQuestsState() {
  localStorage.setItem(getModeKey('burger_daily_quests'), JSON.stringify(state.dailyQuestsData));
  updateQuestsBadge();
}

export function trackQuestProgress(type, amount = 1) {
  initDailyQuests();
  let updated = false;
  state.dailyQuestsData.quests.forEach(q => {
    if (q.type === type && !q.completed) {
      q.current = Math.min(q.target, q.current + amount);
      if (q.current >= q.target) { q.completed = true; playSound(SOUNDS.complete); showToast('Quest Completed!', `"${q.title}" is ready to claim!`, 'success'); }
      updated = true;
    }
  });
  if (updated) { saveQuestsState(); renderQuestsModal(); }
}

export function updateQuestsBadge() {
  initDailyQuests();
  const badge = document.getElementById('questsBadge');
  if (badge) badge.style.display = state.dailyQuestsData.quests.some(q => q.completed && !q.claimed) ? 'block' : 'none';
}

export function updateQuestsResetTimer() {
  const timerEl = document.getElementById('questsResetTimer');
  if (!timerEl) return;
  const now = new Date();
  const kzNow = new Date(now.getTime() + (now.getTimezoneOffset() * 60000) + (5 * 3600000));
  const kzMidnight = new Date(kzNow);
  kzMidnight.setHours(24, 0, 0, 0);
  const diffSec = Math.floor((kzMidnight - kzNow) / 1000);
  if (diffSec <= 0) { initDailyQuests(); renderQuestsModal(); return; }
  timerEl.innerText = `${String(Math.floor(diffSec / 3600)).padStart(2, '0')}:${String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0')}:${String(diffSec % 60).padStart(2, '0')}`;
}

export function renderQuestsModal() {
  initDailyQuests();
  const body = document.getElementById('questsListBody');
  if (!body) return;
  body.innerHTML = '';
  const mult = getQuestRewardMultiplier();
  state.dailyQuestsData.quests.forEach((q, index) => {
    const scaledReward = q.isPlaceholder ? q.reward : Math.round(q.reward * mult * 100) / 100;
    if (q.isPlaceholder) {
      body.innerHTML += `<div class="quest-card" style="opacity:0.6;"><div class="quest-header"><span class="quest-title">🔒 Hard Daily Quest</span><span class="quest-reward">$${scaledReward.toFixed(2)}</span></div><p style="font-size:0.75rem;">Coming soon.</p></div>`;
      return;
    }
    const card = document.createElement('div');
    card.className = `quest-card ${q.completed ? 'completed' : ''}`;
    card.innerHTML = `<div class="quest-header"><span class="quest-title">${q.title}</span><span class="quest-reward">+$${scaledReward.toFixed(2)}</span></div><div class="quest-progress-info"><span>Progress</span><span>${q.current} / ${q.target}</span></div><div class="quest-progress-track"><div class="quest-progress-fill" style="width: ${Math.min(100, (q.current / q.target) * 100)}%"></div></div><button class="btn-claim-reward" ${q.claimed || !q.completed ? 'disabled' : ''} onclick="window.claimQuestReward(${index})">${q.claimed ? 'Claimed ✔' : 'Claim Reward'}</button>`;
    body.appendChild(card);
  });
}

window.claimQuestReward = (index) => {
  const q = state.dailyQuestsData?.quests?.[index];
  if (q && q.completed && !q.claimed) {
    q.claimed = true;
    saveQuestsState();
    const payout = Math.round(q.reward * getQuestRewardMultiplier() * 100) / 100;
    if (state.currentGameMode !== 'sandbox') { state.playerMoney += payout; updateMoneyDisplay(payout, true); }
    playSound(SOUNDS.buy);
    showToast('Reward Claimed!', `+$${payout.toFixed(2)}`, 'success');
    renderQuestsModal();
    updateQuestsBadge();
  }
};

export function updateSpeedButtonsUI(speed) {
  document.querySelectorAll('.speed-btn').forEach(btn => btn.classList.toggle('active', btn.getAttribute('data-speed') === speed));
}

export function updateMinigamesToggleUI() {
  const onBtn = document.getElementById('minigamesOnBtn');
  const offBtn = document.getElementById('minigamesOffBtn');
  onBtn?.classList.toggle('active', Boolean(state.minigamesEnabled));
  offBtn?.classList.toggle('active', !state.minigamesEnabled);
}

export function applyGameMode(mode) {
  const previousMode = state.currentGameMode;
  state.currentGameMode = mode;
  localStorage.setItem('burger_game_mode', mode);
  loadModeData();

  document.getElementById('modeSandboxBtn')?.classList.toggle('active', mode === 'sandbox');
  document.getElementById('modeCasualBtn')?.classList.toggle('active', mode === 'casual');
  document.getElementById('modeTurboBtn')?.classList.toggle('active', mode === 'turbo');

  const topWidget = document.getElementById('topOrderWidget');
  const speedButtonsGrid = document.getElementById('speedButtonsGrid');
  const speed = getCurrentSpeed();

  if (previousMode !== mode && speed !== 'no-orders' && !state.currentActiveOrder) {
    if (speed === 'turbo') triggerRandomOrder();
    else { state.timeUntilNextOrder = getRandomTimeForSpeed(speed); localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder); }
  }

  if (mode === 'sandbox' || mode === 'casual') {
    speedButtonsGrid?.classList.remove('disabled');
    updateSpeedButtonsUI(speed);
    topWidget?.classList.toggle('hidden', speed === 'no-orders');
  } else if (mode === 'turbo') {
    speedButtonsGrid?.classList.add('disabled');
    topWidget?.classList.remove('hidden');
    state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
    if (!state.currentActiveOrder) triggerRandomOrder();
  }

  updateActionButtonsVisibility();
  updateMoneyDisplay();
  renderIngredientsMenu();
  updateBurgerDisplay(false);
  renderSauces();
  updateQuestsBadge();

  if (state.currentScreen === 'grill') { renderGrillIngredientsMenu(); renderGrillCookedInventory(); initGrillStructure(); renderGrill(); }
  else if (state.currentScreen === 'board') { renderBoardUncutMenu(); renderBoardSlicedInventory(); initBoardStructure(); renderBoard(); }
  else if (state.currentScreen === 'sink') { renderSinkUnwashedMenu(); renderSinkWashedInventory(); initSinkStructure(); renderSink(); }

  loadCriticModifierState();
  updateCriticModifierBadge();
  if (state.currentActiveOrder) {
    if (state.currentGameMode === 'turbo') updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
    else updateOrderWidgetsText(state.currentActiveOrder.name);
    startIndecisiveDiceLoop();
  } else {
    stopIndecisiveDiceLoop();
  }
}

const tutorialSteps = [
  { title: 'Assembly Screen', text: 'This is your main workplace where you assemble orders or create your own burgers.', screen: 'assembly', getElement: () => document.getElementById('centerStage') },
  { title: 'Ingredients Menu', text: 'Here you can select which ingredients you want to put in your burger.', screen: 'assembly', getElement: () => document.getElementById('rightPanel') },
  { title: 'Layers Panel', text: 'Here you can see all current layers of your burger, reorder them, or remove individual items.', screen: 'assembly', getElement: () => document.getElementById('leftPanel') },
  { title: 'Wallet', text: 'It shows your current balance. Serve orders and try not to get fined!', screen: 'assembly', getElement: () => document.getElementById('walletWidget') },
  { title: 'Bottom Actions Menu', text: 'On the lower menu, you have buttons for recipes, shop, inventory, achievements, order controls, eat, serve, squeeze, bin, PNG export and settings.', screen: 'assembly', getElement: () => document.getElementById('bottomPanel') },
  { title: 'Switch to Grill', text: 'Click this button to switch to the Grill screen and cook raw ingredients.', screen: 'assembly', getElement: () => document.getElementById('switchToGrillBtn') },
  { title: 'Grill Screen', text: "Here you can cook your ingredients. Don't burn them!", screen: 'grill', getElement: () => document.getElementById('grillStage') },
  { title: 'Raw Ingredients Menu', text: 'On the right panel, select raw items from your stock to place them onto the grill.', screen: 'grill', getElement: () => document.getElementById('rightPanel') },
  { title: 'Cooked Inventory', text: 'On the left panel, you can view your inventory of cooked goods.', screen: 'grill', getElement: () => document.getElementById('leftPanel') },
  { title: 'Switch to Cutting Board', text: 'Click this button to switch to the Cutting Board screen.', screen: 'assembly', getElement: () => document.getElementById('switchToBoardBtn') },
  { title: 'Cutting Board Screen', text: 'Here you can cut your ingredients before using them.', screen: 'board', getElement: () => document.getElementById('boardStage') },
  { title: 'Uncut Ingredients', text: 'Select items to put them on the board and cut them.', screen: 'board', getElement: () => document.getElementById('rightPanel') },
  { title: 'Sliced Inventory', text: 'The left panel displays your stock of cut produce.', screen: 'board', getElement: () => document.getElementById('leftPanel') },
  {
    title: 'Settings & Game Modes',
    text: 'Sandbox: infinite money and ingredients. Casual: career mode. Turbo: nonstop orders with a patience timer.',
    screen: 'assembly',
    action: () => { if (window.innerWidth > 900) { const m = document.getElementById('settingsModal'); m?.classList.add('open'); document.body.classList.add('modal-open'); } },
    getElement: () => window.innerWidth <= 900 ? document.getElementById('openSettingsBtn') : (document.querySelector('#settingsModal .modal-content') || document.body)
  },
  {
    title: 'Reset & Tutorial',
    text: 'In the danger zone you can reset achievements or all game progress.',
    screen: 'assembly',
    action: () => {
      if (window.innerWidth > 900) {
        const m = document.getElementById('settingsModal');
        if (m && !m.classList.contains('open')) { m.classList.add('open'); document.body.classList.add('modal-open'); }
        document.getElementById('tutorialFinalSection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    },
    getElement: () => window.innerWidth <= 900 ? document.getElementById('openSettingsBtn') : (document.getElementById('tutorialFinalSection') || document.body)
  }
];

export function positionTutorialElements(targetEl) {
  const tutorialSpotlight = document.getElementById('tutorialSpotlight');
  const tutorialTooltip = document.getElementById('tutorialTooltip');
  if (!tutorialSpotlight || !tutorialTooltip) return;
  if (window.innerWidth <= 900) {
    tutorialSpotlight.style.display = 'none';
    tutorialTooltip.style.top = tutorialTooltip.style.left = tutorialTooltip.style.right = tutorialTooltip.style.bottom = tutorialTooltip.style.transform = '';
    return;
  }
  tutorialSpotlight.style.display = 'block';
  tutorialTooltip.style.transform = '';
  const rect = targetEl?.getBoundingClientRect ? targetEl.getBoundingClientRect() : { left: window.innerWidth / 2 - 150, top: window.innerHeight / 2 - 100, width: 300, height: 200, right: window.innerWidth / 2 + 150, bottom: window.innerHeight / 2 + 100 };
  const pad = 6;
  const spotLeft = Math.max(4, rect.left - pad);
  const spotTop = Math.max(4, rect.top - pad);
  tutorialSpotlight.style.left = `${spotLeft}px`;
  tutorialSpotlight.style.top = `${spotTop}px`;
  tutorialSpotlight.style.width = `${Math.min(window.innerWidth - spotLeft - 4, rect.width + pad * 2)}px`;
  tutorialSpotlight.style.height = `${Math.min(window.innerHeight - spotTop - 4, rect.height + pad * 2)}px`;

  const tw = tutorialTooltip.offsetWidth || 310;
  const th = tutorialTooltip.offsetHeight || 160;
  const margin = 14;
  let top = rect.top + rect.height / 2 - th / 2;
  let left;
  if (rect.right + margin + tw <= window.innerWidth - 12) left = rect.right + margin;
  else if (rect.left - margin - tw >= 12) left = rect.left - margin - tw;
  else if (rect.bottom + margin + th <= window.innerHeight - 12) { left = rect.left + rect.width / 2 - tw / 2; top = rect.bottom + margin; }
  else { left = rect.left + rect.width / 2 - tw / 2; top = rect.top - margin - th; }
  tutorialTooltip.style.left = `${Math.max(12, Math.min(window.innerWidth - tw - 12, left))}px`;
  tutorialTooltip.style.top = `${Math.max(12, Math.min(window.innerHeight - th - 12, top))}px`;
}

export function startTutorial() {
  disablePutAwayIfActive();
  currentTutorialStep = 0;
  mobileTutorialInitialScreen = window.innerWidth <= 900 ? state.currentScreen : null;
  document.body.classList.add('tutorial-active');
  document.getElementById('tutorialOverlay')?.classList.add('active');
  showTutorialStep(currentTutorialStep);
}

export function showTutorialStep(stepIndex) {
  const step = tutorialSteps[stepIndex];
  if (!step) { endTutorial(); return; }
  if (window.innerWidth <= 900) {
    if (mobileTutorialInitialScreen && state.currentScreen !== mobileTutorialInitialScreen) switchScreen(mobileTutorialInitialScreen, true);
  } else if (step.screen && state.currentScreen !== step.screen) {
    switchScreen(step.screen, true);
  }
  if (typeof step.action === 'function') step.action();

  const titleEl = document.getElementById('tutorialTitle');
  const textEl = document.getElementById('tutorialText');
  const indicatorEl = document.getElementById('tutorialStepIndicator');
  const prevBtn = document.getElementById('tutorialPrevBtn');
  const nextBtn = document.getElementById('tutorialNextBtn');
  if (titleEl) titleEl.innerText = step.title;
  if (textEl) textEl.innerText = step.text;
  if (indicatorEl) indicatorEl.innerText = `${stepIndex + 1} / ${tutorialSteps.length}`;
  if (prevBtn) prevBtn.disabled = stepIndex === 0;
  if (nextBtn) nextBtn.innerText = stepIndex === tutorialSteps.length - 1 ? 'Finish' : 'Next';

  const targetEl = typeof step.getElement === 'function' ? step.getElement() : null;
  requestAnimationFrame(() => {
    positionTutorialElements(targetEl);
    setTimeout(() => positionTutorialElements(targetEl), 120);
  });
}

export function endTutorial() {
  const restoreMobileScreen = window.innerWidth <= 900 ? mobileTutorialInitialScreen : null;
  mobileTutorialInitialScreen = null;
  document.body.classList.remove('tutorial-active');
  document.getElementById('tutorialOverlay')?.classList.remove('active');
  document.getElementById('settingsModal')?.classList.remove('open');
  document.body.classList.remove('modal-open');
  state.isGamePaused = false;
  if (restoreMobileScreen) {
    if (state.currentScreen !== restoreMobileScreen) switchScreen(restoreMobileScreen, true);
  } else if (state.currentScreen !== 'assembly') {
    switchScreen('assembly', true);
  }
  positionMusicToast();
  resumePausedSfx();
}

export function showWelcomeModalIfNeeded() {
  if (!localStorage.getItem('has_seen_welcome') && !localStorage.getItem('burgerMakerTutorialCompleted')) {
    const modal = document.getElementById('welcomeModal');
    if (modal) { modal.classList.add('open'); document.body.classList.add('modal-open'); }
  }
}

export function initModalsAndSettings() {
  const inventoryModal = document.getElementById('inventoryModal');
  const shopModal = document.getElementById('shopModal');
  const recipesModal = document.getElementById('recipesModal');
  const achievementsModal = document.getElementById('achievementsModal');
  const settingsModal = document.getElementById('settingsModal');
  const questsModal = document.getElementById('questsModal');
  const welcomeModal = document.getElementById('welcomeModal');

  const closeSpecificModal = (modal) => {
    if (!modal || !modal.classList.contains('open')) return;
    if (modal === settingsModal) {
      closeSettingsModal();
      return;
    }
    if (modal === inventoryModal) resetSearchInput('inventorySearchInput', renderInventoryModal);
    else if (modal === shopModal) resetSearchInput('shopSearchInput', renderShopModal);
    else if (modal === recipesModal) resetSearchInput('recipesSearchInput', renderRecipesModal);
    modal.classList.remove('open');
    document.body.classList.remove('modal-open');
    positionMusicToast();
  };

  const allModals = [recipesModal, shopModal, inventoryModal, achievementsModal, settingsModal, questsModal];
  allModals.forEach(m => {
    if (!m) return;
    let startedOutsideContent = false;
    const isOutsideContent = (target) => {
      const content = m.querySelector('.modal-content');
      return target === m || (content && !content.contains(target));
    };
    m.addEventListener('pointerdown', (e) => {
      startedOutsideContent = isOutsideContent(e.target);
    });
    m.addEventListener('click', (e) => {
      if (startedOutsideContent && isOutsideContent(e.target)) {
        playSound(SOUNDS.buttons, true);
        closeSpecificModal(m);
      }
      startedOutsideContent = false;
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const tutorialOverlay = document.getElementById('tutorialOverlay');
      if (tutorialOverlay?.classList.contains('active')) {
        playSound(SOUNDS.buttons, true);
        endTutorial();
        return;
      }

      const openModals = allModals.filter(m => m?.classList.contains('open'));
      if (openModals.length > 0) {
        playSound(SOUNDS.buttons, true);
        openModals.forEach(m => closeSpecificModal(m));
        return;
      }

      if (!welcomeModal?.classList.contains('open')) {
        playSound(SOUNDS.buttons, true);
        openSettingsModal();
      }
    }
  });

  document.getElementById('openInventoryBtn')?.addEventListener('click', () => {
    disablePutAwayIfActive();
    playSound(SOUNDS.buttons);
    renderInventoryModal();
    inventoryModal?.classList.add('open');
    document.body.classList.add('modal-open');
  });
  document.getElementById('closeInventoryModal')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    closeSpecificModal(inventoryModal);
  });

  document.getElementById('openShopBtn')?.addEventListener('click', () => {
    disablePutAwayIfActive();
    playSound(SOUNDS.buttons);
    updateShopBalanceHeader();
    renderShopModal();
    shopModal?.classList.add('open');
    document.body.classList.add('modal-open');
  });
  document.getElementById('closeShopModal')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    closeSpecificModal(shopModal);
  });

  document.getElementById('openRecipesBtn')?.addEventListener('click', () => {
    disablePutAwayIfActive();
    playSound(SOUNDS.buttons);
    renderRecipesModal();
    recipesModal?.classList.add('open');
    document.body.classList.add('modal-open');
  });
  document.getElementById('closeRecipesModal')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    closeSpecificModal(recipesModal);
  });

  document.getElementById('openAchievementsBtn')?.addEventListener('click', () => {
    disablePutAwayIfActive();
    playSound(SOUNDS.buttons);
    localStorage.setItem('seen_achievements_badge', 'true');
    updateAchievementsBadge();
    renderAchievementsList();
    achievementsModal?.classList.add('open');
    document.body.classList.add('modal-open');
  });
  document.getElementById('closeAchievementsModal')?.addEventListener('click', () => {
    closeSpecificModal(achievementsModal);
  });

  document.getElementById('openQuestsBtn')?.addEventListener('click', () => {
    disablePutAwayIfActive();
    playSound(SOUNDS.buttons);
    renderQuestsModal();
    questsModal?.classList.add('open');
    document.body.classList.add('modal-open');
  });
  document.getElementById('closeQuestsModal')?.addEventListener('click', () => {
    closeSpecificModal(questsModal);
  });

  document.getElementById('openSettingsBtn')?.addEventListener('click', () => {
    openSettingsModal();
  });
  document.getElementById('closeSettingsModal')?.addEventListener('click', () => {
    closeSettingsModal();
  });

  document.getElementById('minigamesOnBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons, true);
    state.minigamesEnabled = true;
    localStorage.setItem('burger_minigames_enabled', 'true');
    updateMinigamesToggleUI();
  });
  document.getElementById('minigamesOffBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons, true);
    state.minigamesEnabled = false;
    localStorage.setItem('burger_minigames_enabled', 'false');
    updateMinigamesToggleUI();
  });
  updateMinigamesToggleUI();

  document.getElementById('modeSandboxBtn')?.addEventListener('click', () => applyGameMode('sandbox'));
  document.getElementById('modeCasualBtn')?.addEventListener('click', () => applyGameMode('casual'));
  document.getElementById('modeTurboBtn')?.addEventListener('click', () => applyGameMode('turbo'));

  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.onclick = () => {
      if (state.currentGameMode === 'turbo') return;
      const newSpeed = btn.getAttribute('data-speed');
      state.modeSpeeds[state.currentGameMode] = newSpeed;
      localStorage.setItem('burger_mode_speeds', JSON.stringify(state.modeSpeeds));
      updateSpeedButtonsUI(newSpeed);
      state.currentActiveOrder = null;
      localStorage.removeItem(getModeKey('current_active_order'));
      const topWidget = document.getElementById('topOrderWidget');
      if (newSpeed === 'no-orders') topWidget?.classList.add('hidden');
      else if (newSpeed === 'turbo') { topWidget?.classList.remove('hidden'); triggerRandomOrder(); }
      else {
        topWidget?.classList.remove('hidden');
        state.timeUntilNextOrder = getRandomTimeForSpeed(newSpeed);
        localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
      }
      updateActionButtonsVisibility();
      if (questsModal?.classList.contains('open')) renderQuestsModal();
    };
  });

  const sfxRange = document.getElementById('sfxVolumeRange') || document.getElementById('volumeRange');
  const sfxVal = document.getElementById('sfxVolumeVal') || document.getElementById('volumeVal');
  if (sfxRange) {
    sfxRange.oninput = () => {
      const val = Math.max(0, Math.min(100, parseInt(sfxRange.value, 10) || 0));
      setSfxVolumeLevel(val / 100);
      if (sfxVal) sfxVal.innerText = `${val}%`;
      localStorage.setItem('burger_sfx_volume', String(val / 100));
      localStorage.setItem('burger_volume', String(val / 100));
    };
  }

  const musicRange = document.getElementById('musicVolumeRange');
  const musicVal = document.getElementById('musicVolumeVal');
  if (musicRange) {
    musicRange.oninput = () => {
      const val = Math.max(0, Math.min(100, parseInt(musicRange.value, 10) || 0));
      setMusicVolumeLevel(val / 100);
      if (musicVal) musicVal.innerText = `${val}%`;
      localStorage.setItem('burger_music_volume', String(val / 100));
    };
  }

  document.getElementById('musicPrevBtn')?.addEventListener('click', prevMusicTrack);
  getPlayPauseBtnEl()?.addEventListener('click', () => { playSound(SOUNDS.buttons, true); toggleMusicPlayback(true); });
  document.getElementById('musicNextBtn')?.addEventListener('click', nextMusicTrack);

  window.setTheme = (theme) => {
    const darkBtn = document.getElementById('themeDarkBtn');
    const lightBtn = document.getElementById('themeLightBtn');
    if (theme === 'light') {
      document.body.classList.add('light-theme');
      darkBtn?.classList.remove('active'); lightBtn?.classList.add('active');
      localStorage.setItem('burger_theme', 'light');
    } else {
      document.body.classList.remove('light-theme');
      lightBtn?.classList.remove('active'); darkBtn?.classList.add('active');
      localStorage.setItem('burger_theme', 'dark');
    }
  };
  window.setTheme(localStorage.getItem('burger_theme') || 'dark');

  document.getElementById('hardResetBtn')?.addEventListener('click', () => {
    if (!confirm('⚠️ WARNING: Reset all data, settings, screen and show welcome screen?')) return;
    abortMinigameOnReset();
    stopAllStationAudio();
    stopMusicPlayback();

    const modes = ['sandbox', 'casual', 'turbo'];
    const modeKeys = [
      'saved_burger_stack', 'burger_money', 'burger_ingredient_stock',
      'burger_dirty_stock', 'burger_glowing_stock',
      'burger_grill_slots', 'burger_board_slots', 'burger_sink_slots',
      'current_active_order', 'time_until_next_order', 'burger_daily_quests',
      'burger_upgrades', 'burger_critic_modifier', 'burger_critic_cooldown',
      'burger_active_minigame'
    ];
    modes.forEach(m => modeKeys.forEach(k => localStorage.removeItem(`${k}_${m}`)));
    ['burger_game_mode', 'burger_mode_speeds', 'burger_current_screen', 'burger_minigames_enabled', 'has_seen_welcome', 'burgerMakerTutorialCompleted', 'pinned_burger', 'burger_sfx_volume', 'burger_music_volume', 'burger_music_track_index', 'burger_music_playing', 'burger_music_position', 'unlocked_achievements', 'seen_achievements_badge'].forEach(k => localStorage.removeItem(k));

    state.unlockedAchievements = {};
    state.pinnedBurger = null;
    state.currentActiveOrder = null;
    state.minigamesEnabled = true;
    state.isEating = false;
    state.isSqueezed = false;
    state.isPutAwayMode = false;
    state.isGamePaused = false;
    state.modeSpeeds = { sandbox: 'no-orders', casual: 'no-orders' };
    state.currentGameMode = 'casual';
    state.currentScreen = 'assembly';
    setSfxVolumeLevel(0.5);
    setMusicVolumeLevel(0.05);
    setCurrentTrackIndex(0);
    setSavedMusicPosition(0);
    setPendingSeekTime(null);
    activeInventoryTab = activeShopTab = activeRecipeCategory = 'all';
    resetAssemblyUiState();
    updateMinigamesToggleUI();

    ['inventorySearchInput', 'shopSearchInput', 'recipesSearchInput'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    renderInventoryModal(); renderShopModal(); renderRecipesModal(0);
    updateAchievementsBadge();
    renderAchievementsList();
    if (sfxRange) sfxRange.value = 50; if (sfxVal) sfxVal.innerText = '50%';
    if (musicRange) musicRange.value = 5; if (musicVal) musicVal.innerText = '5%';

    settingsModal?.classList.remove('open');
    document.body.classList.remove('modal-open');
    applyGameMode('casual');
    switchScreen('assembly', true);
    stopAllStationAudio();
    updatePinnedWidget();
    loadMusicTrack(0, true, true, 0);
    showWelcomeModalIfNeeded();
  });

  document.getElementById('resetAchievementsBtn')?.addEventListener('click', () => {
    if (confirm('⚠️ Reset achievements?')) {
      localStorage.removeItem('unlocked_achievements');
      localStorage.removeItem('seen_achievements_badge');
      state.unlockedAchievements = {};
      updateAchievementsBadge();
      renderAchievementsList();
      showToast('Achievements reset', '', 'success');
    }
  });

  document.getElementById('toggleUiBtn')?.addEventListener('click', () => {
    document.body.classList.toggle('ui-hidden');
    const btn = document.getElementById('toggleUiBtn');
    if (btn) btn.innerText = document.body.classList.contains('ui-hidden') ? '👁️‍🗨️' : '👁️';
    positionServeButtonOnMobile();
    positionMusicToast();
  });

  document.getElementById('downloadPngBtn')?.addEventListener('click', () => {
    if (state.currentBurger.length === 0) { showToast('First you need to create a burger', '', 'warning'); return; }
    playSound(SOUNDS.buttons);
    const target = document.getElementById('burgerStack');
    if (!target || typeof html2canvas !== 'function') return;
    const clone = target.cloneNode(true);
    clone.classList.add('capturing-png');
    clone.style.cssText = 'position:fixed; left:-9999px; top:-9999px; z-index:-1000;';
    document.body.appendChild(clone);
    html2canvas(clone, { backgroundColor: null, scale: 2 }).then(canvas => {
      clone.remove();
      const link = document.createElement('a');
      link.download = 'my-burger.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    }).catch(() => clone.remove());
  });

  document.getElementById('welcomeNoBtn')?.addEventListener('click', () => {
    localStorage.setItem('has_seen_welcome', 'true');
    localStorage.setItem('burgerMakerTutorialCompleted', 'true');
    welcomeModal?.classList.remove('open');
    document.body.classList.remove('modal-open');
  });
  document.getElementById('welcomeYesBtn')?.addEventListener('click', () => {
    localStorage.setItem('has_seen_welcome', 'true');
    localStorage.setItem('burgerMakerTutorialCompleted', 'true');
    welcomeModal?.classList.remove('open');
    document.body.classList.remove('modal-open');
    startTutorial();
  });

  document.getElementById('openTutorialFromSettingsBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons, true);
    settingsModal?.classList.remove('open');
    document.body.classList.remove('modal-open');
    state.isGamePaused = false;
    startTutorial();
    resumePausedSfx();
  });
  document.getElementById('tutorialSkipBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons, true); endTutorial(); });
  document.getElementById('tutorialNextBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons, true); if (++currentTutorialStep < tutorialSteps.length) showTutorialStep(currentTutorialStep); else endTutorial(); });
  document.getElementById('tutorialPrevBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons, true); if (currentTutorialStep > 0) showTutorialStep(--currentTutorialStep); });
}

export function getActiveTutorialTarget() {
  const overlay = document.getElementById('tutorialOverlay');
  if (!overlay?.classList.contains('active')) return null;
  const step = tutorialSteps[currentTutorialStep];
  return typeof step?.getElement === 'function' ? step.getElement() : null;
}

registerHook('updateShopBalanceHeader', updateShopBalanceHeader);
registerHook('trackQuestProgress', trackQuestProgress);
registerHook('checkSpecialCombos', checkSpecialCombos);
