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
  lastOrderName: null,
  timeUntilNextOrder: 120,
  currentTurboTimeLeft: 180,
  dailyQuestsData: null,
  upgradesLevels: { extra_slots: 0, speed_up: 0, slow_burn: 0, charm: 0 },
  isEating: false,
  isSqueezed: false,
  isAddingInProgress: false,
  isPutAwayMode: false,
  isSettingsPaused: false,
  settingsPausedAt: null,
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
  orderHistoryByMode: { sandbox: [], casual: [], turbo: [] },
  activityLogByMode: { sandbox: [], casual: [], turbo: [] },
  hooks: {}
};

export function registerHook(name, fn) {
  state.hooks[name] = fn;
}

export function callHook(name, ...args) {
  return typeof state.hooks[name] === 'function' ? state.hooks[name](...args) : undefined;
}

export function getModeKey(baseKey, mode = state.currentGameMode) {
  return `${baseKey}_${mode}`;
}

export function isSettingsModalOpen() {
  const sm = document.getElementById('settingsModal');
  return Boolean(state.isSettingsPaused || (sm && sm.classList.contains('open')));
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
  recordActivityLog('Upgrade updated', Object.entries(state.upgradesLevels).map(([k, v]) => `${k}: ${v}`).join(', '));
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

export function loadLogsForCurrentMode() {
  const mode = state.currentGameMode;
  try {
    state.orderHistoryByMode[mode] = JSON.parse(localStorage.getItem(getModeKey('burger_order_history', mode))) || [];
  } catch (e) {
    state.orderHistoryByMode[mode] = [];
  }
  try {
    state.activityLogByMode[mode] = JSON.parse(localStorage.getItem(getModeKey('burger_activity_log', mode))) || [];
  } catch (e) {
    state.activityLogByMode[mode] = [];
  }
}

function saveOrderHistory(mode = state.currentGameMode) {
  const list = state.orderHistoryByMode[mode] || [];
  localStorage.setItem(getModeKey('burger_order_history', mode), JSON.stringify(list.slice(-150)));
}

function saveActivityLog(mode = state.currentGameMode) {
  const list = state.activityLogByMode[mode] || [];
  localStorage.setItem(getModeKey('burger_activity_log', mode), JSON.stringify(list.slice(-250)));
}

function formatLogTime() {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function recordOrderHistory(entry, mode = state.currentGameMode) {
  if (!state.orderHistoryByMode[mode]) state.orderHistoryByMode[mode] = [];
  const item = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    time: entry.time || formatLogTime(),
    mode,
    traits: Array.isArray(entry.traits) ? entry.traits : [],
    orderedBurger: entry.orderedBurger || '',
    assembledBurger: entry.assembledBurger || '',
    outcome: entry.outcome || '',
    details: entry.details || '',
    moneyDelta: typeof entry.moneyDelta === 'number' ? entry.moneyDelta : 0
  };
  state.orderHistoryByMode[mode].unshift(item);
  saveOrderHistory(mode);
  callHook('onOrderHistoryUpdated', mode);
}

export function recordActivityLog(title, details = '', category = 'action', mode = state.currentGameMode) {
  if (!state.activityLogByMode[mode]) state.activityLogByMode[mode] = [];
  const item = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    time: formatLogTime(),
    mode,
    category,
    title: String(title || ''),
    details: String(details || '')
  };
  state.activityLogByMode[mode].unshift(item);
  saveActivityLog(mode);
  callHook('onActivityLogUpdated', mode);
}

export function deleteOrderHistoryEntry(id, mode = state.currentGameMode) {
  state.orderHistoryByMode[mode] = (state.orderHistoryByMode[mode] || []).filter(x => x.id !== id);
  saveOrderHistory(mode);
  callHook('onOrderHistoryUpdated', mode);
}

export function clearOrderHistory(mode = state.currentGameMode) {
  state.orderHistoryByMode[mode] = [];
  saveOrderHistory(mode);
  callHook('onOrderHistoryUpdated', mode);
}

export function deleteActivityLogEntry(id, mode = state.currentGameMode) {
  state.activityLogByMode[mode] = (state.activityLogByMode[mode] || []).filter(x => x.id !== id);
  saveActivityLog(mode);
  callHook('onActivityLogUpdated', mode);
}

export function clearActivityLog(mode = state.currentGameMode) {
  state.activityLogByMode[mode] = [];
  saveActivityLog(mode);
  callHook('onActivityLogUpdated', mode);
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
  state.lastOrderName = localStorage.getItem(getModeKey('last_order_name')) || null;

  state.timeUntilNextOrder = parseInt(localStorage.getItem(getModeKey('time_until_next_order')), 10);
  if (isNaN(state.timeUntilNextOrder)) state.timeUntilNextOrder = 120;

  state.dailyQuestsData = JSON.parse(localStorage.getItem(getModeKey('burger_daily_quests'))) || null;
  state.upgradesLevels = sanitizeUpgradesLevels(JSON.parse(localStorage.getItem(getModeKey('burger_upgrades'))));
  syncStationSlotArraysToTargetCount();
  loadLogsForCurrentMode();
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

export function getStockPriorityState(stockId) {
  if (!stockId) return { status: 'clean', isDirty: false, isGlowing: false };
  if (state.currentGameMode === 'sandbox') {
    if ((state.glowingStock[stockId] ?? 0) > 0) return { status: 'shiny', isDirty: false, isGlowing: true };
    if ((state.dirtyStock[stockId] ?? 0) > 0) return { status: 'dirty', isDirty: true, isGlowing: false };
    return { status: 'clean', isDirty: false, isGlowing: false };
  }
  const total = Math.max(0, parseInt(state.ingredientStock[stockId], 10) || 0);
  if (total <= 0) return { status: 'clean', isDirty: false, isGlowing: false };
  const glowCount = Math.min(total, Math.max(0, parseInt(state.glowingStock[stockId], 10) || 0));
  const dirtyCount = Math.min(total, Math.max(0, parseInt(state.dirtyStock[stockId], 10) || 0));
  const cleanCount = Math.max(0, total - dirtyCount);

  if (glowCount > 0) {
    const nonGlowCount = total - glowCount;
    const isDirty = dirtyCount > nonGlowCount;
    return { status: 'shiny', isDirty, isGlowing: true };
  }
  if (cleanCount > 0) {
    return { status: 'clean', isDirty: false, isGlowing: false };
  }
  return { status: 'dirty', isDirty: true, isGlowing: false };
}

export function getStockStatusCounts(stockId) {
  if (!stockId) return { shiny: 0, clean: 0, dirty: 0 };
  const total = Math.max(0, parseInt(state.ingredientStock[stockId], 10) || 0);
  const shiny = Math.min(total, Math.max(0, parseInt(state.glowingStock[stockId], 10) || 0));
  const dirty = Math.min(total, Math.max(0, parseInt(state.dirtyStock[stockId], 10) || 0));
  const clean = Math.max(0, total - dirty);
  return { shiny, clean, dirty };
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

  recordActivityLog(title, desc, `toast-${type}`);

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
