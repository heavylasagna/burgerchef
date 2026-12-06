import {
  UPGRADES_CONFIG,
  ASSEMBLY_RAW_FALLBACK,
  RAW_TO_COOKED_RECIPE_ITEM,
  RAW_ITEM_IMAGES
} from './config.js';

export const ALL_GAME_MODES = ['casual', 'turbo', 'sandbox'];

function createEmptyStatsObject() {
  return {
    ordersSubmitted: 0,
    ordersCorrect: 0,
    ordersPartial: 0,
    ordersWrong: 0,
    ordersSkipped: 0,
    moneyEarned: 0,
    moneySpent: 0,
    penaltiesCount: 0,
    penaltiesTotal: 0,
    bonusesCount: 0,
    bonusesTotal: 0,
    burgersAssembled: 0,
    burgersEaten: 0,
    burgersSqueezed: 0,
    burgersReset: 0,
    itemsCooked: 0,
    itemsCut: 0,
    itemsWashed: 0,
    purchasedItems: {},
    purchasedUpgrades: {},
    usedItems: {}
  };
}

function sanitizeStatsObject(raw) {
  const base = createEmptyStatsObject();
  if (!raw || typeof raw !== 'object') return base;

  const numKeys = [
    'ordersSubmitted', 'ordersCorrect', 'ordersPartial', 'ordersWrong', 'ordersSkipped',
    'moneyEarned', 'moneySpent', 'penaltiesCount', 'penaltiesTotal', 'bonusesCount', 'bonusesTotal',
    'burgersAssembled', 'burgersEaten', 'burgersSqueezed', 'burgersReset',
    'itemsCooked', 'itemsCut', 'itemsWashed'
  ];
  numKeys.forEach(k => {
    const val = Number(raw[k]);
    base[k] = Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : 0;
  });

  ['purchasedItems', 'purchasedUpgrades', 'usedItems'].forEach(mapKey => {
    const src = raw[mapKey];
    if (src && typeof src === 'object') {
      Object.entries(src).forEach(([itemId, count]) => {
        const n = Number(count);
        if (itemId && Number.isFinite(n) && n > 0) {
          base[mapKey][itemId] = Math.round(n);
        }
      });
    }
  });

  return base;
}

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
  orderLogs: [],
  activityLogs: [],
  modeStats: createEmptyStatsObject(),
  isEating: false,
  isSqueezed: false,
  isAddingInProgress: false,
  isPutAwayMode: false,
  isGamePaused: false,
  pausedAtTimestamp: null,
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

const MAX_LOG_ENTRIES = 500;

export function formatCurrentLogTime(ts = Date.now()) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function saveLogsState() {
  try {
    localStorage.setItem(getModeKey('burger_order_logs'), JSON.stringify((state.orderLogs || []).slice(0, MAX_LOG_ENTRIES)));
    localStorage.setItem(getModeKey('burger_activity_logs'), JSON.stringify((state.activityLogs || []).slice(0, MAX_LOG_ENTRIES)));
  } catch (e) {}
}

export function saveStatsState() {
  try {
    localStorage.setItem(getModeKey('burger_mode_stats'), JSON.stringify(sanitizeStatsObject(state.modeStats)));
  } catch (e) {}
}

export function getStatsForMode(mode = state.currentGameMode) {
  if (mode === state.currentGameMode) {
    return sanitizeStatsObject(state.modeStats);
  }
  try {
    const raw = JSON.parse(localStorage.getItem(`burger_mode_stats_${mode}`));
    return sanitizeStatsObject(raw);
  } catch (e) {
    return createEmptyStatsObject();
  }
}

export function getAggregatedAllModesStats() {
  const total = createEmptyStatsObject();
  ALL_GAME_MODES.forEach(mode => {
    const s = getStatsForMode(mode);
    const numKeys = [
      'ordersSubmitted', 'ordersCorrect', 'ordersPartial', 'ordersWrong', 'ordersSkipped',
      'moneyEarned', 'moneySpent', 'penaltiesCount', 'penaltiesTotal', 'bonusesCount', 'bonusesTotal',
      'burgersAssembled', 'burgersEaten', 'burgersSqueezed', 'burgersReset',
      'itemsCooked', 'itemsCut', 'itemsWashed'
    ];
    numKeys.forEach(k => {
      total[k] = Math.round((total[k] + (s[k] || 0)) * 100) / 100;
    });
    ['purchasedItems', 'purchasedUpgrades', 'usedItems'].forEach(mapKey => {
      Object.entries(s[mapKey] || {}).forEach(([itemId, count]) => {
        total[mapKey][itemId] = (total[mapKey][itemId] || 0) + (Number(count) || 0);
      });
    });
  });
  return total;
}

export function recordStatEvent(type, payload = {}) {
  if (!state.modeStats) state.modeStats = createEmptyStatsObject();
  const s = state.modeStats;

  switch (type) {
    case 'order_result': {
      s.ordersSubmitted = (s.ordersSubmitted || 0) + 1;
      if (payload.outcome === 'correct') s.ordersCorrect = (s.ordersCorrect || 0) + 1;
      else if (payload.outcome === 'partial') s.ordersPartial = (s.ordersPartial || 0) + 1;
      else if (payload.outcome === 'wrong') s.ordersWrong = (s.ordersWrong || 0) + 1;
      break;
    }
    case 'order_skipped': {
      s.ordersSkipped = (s.ordersSkipped || 0) + 1;
      break;
    }
    case 'money_earned': {
      const amt = Math.max(0, Number(payload.amount) || 0);
      s.moneyEarned = Math.round(((s.moneyEarned || 0) + amt) * 100) / 100;
      break;
    }
    case 'money_spent': {
      const amt = Math.max(0, Number(payload.amount) || 0);
      s.moneySpent = Math.round(((s.moneySpent || 0) + amt) * 100) / 100;
      break;
    }
    case 'penalty': {
      const amt = Math.max(0, Number(payload.amount) || 0);
      s.penaltiesCount = (s.penaltiesCount || 0) + 1;
      s.penaltiesTotal = Math.round(((s.penaltiesTotal || 0) + amt) * 100) / 100;
      break;
    }
    case 'bonus': {
      const amt = Math.max(0, Number(payload.amount) || 0);
      if (amt > 0) {
        s.bonusesCount = (s.bonusesCount || 0) + 1;
        s.bonusesTotal = Math.round(((s.bonusesTotal || 0) + amt) * 100) / 100;
      }
      break;
    }
    case 'item_purchased': {
      const id = payload.itemId;
      const qty = Math.max(1, parseInt(payload.qty, 10) || 1);
      if (id) {
        s.purchasedItems[id] = (s.purchasedItems[id] || 0) + qty;
      }
      break;
    }
    case 'upgrade_purchased': {
      const id = payload.upgradeId;
      const qty = Math.max(1, parseInt(payload.qty, 10) || 1);
      if (id) {
        s.purchasedUpgrades[id] = (s.purchasedUpgrades[id] || 0) + qty;
      }
      break;
    }
    case 'item_used': {
      const id = payload.itemId;
      const qty = Math.max(1, parseInt(payload.qty, 10) || 1);
      if (id) {
        s.usedItems[id] = (s.usedItems[id] || 0) + qty;
      }
      break;
    }
    case 'burger_assembled': {
      s.burgersAssembled = (s.burgersAssembled || 0) + 1;
      break;
    }
    case 'burger_eaten': {
      s.burgersEaten = (s.burgersEaten || 0) + 1;
      break;
    }
    case 'burger_squeezed': {
      s.burgersSqueezed = (s.burgersSqueezed || 0) + 1;
      break;
    }
    case 'burger_reset': {
      s.burgersReset = (s.burgersReset || 0) + 1;
      break;
    }
    case 'station_cooked': {
      s.itemsCooked = (s.itemsCooked || 0) + 1;
      break;
    }
    case 'station_cut': {
      s.itemsCut = (s.itemsCut || 0) + 1;
      break;
    }
    case 'station_washed': {
      s.itemsWashed = (s.itemsWashed || 0) + 1;
      break;
    }
    default:
      break;
  }

  saveStatsState();
  callHook('onStatsUpdated');
}

export function clearModeStats(mode = state.currentGameMode) {
  const empty = createEmptyStatsObject();
  if (mode === state.currentGameMode) {
    state.modeStats = empty;
  }
  localStorage.setItem(`burger_mode_stats_${mode}`, JSON.stringify(empty));
  callHook('onStatsUpdated');
}

export function clearAllModesStats() {
  ALL_GAME_MODES.forEach(mode => {
    clearModeStats(mode);
  });
}

function createOrderLogEntry(payload = {}) {
  const now = Date.now();
  return {
    id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: now,
    time: formatCurrentLogTime(now),
    status: payload.status || 'info',
    recipeName: String(payload.recipeName || 'Unknown Order'),
    clientTrait: String(payload.clientTrait || 'None'),
    servedText: String(payload.servedText || ''),
    servedItems: Array.isArray(payload.servedItems) ? payload.servedItems : [],
    rewardText: String(payload.rewardText || 'Skipped')
  };
}

function createActivityLogEntry(payload = {}) {
  const now = Date.now();
  return {
    id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: now,
    time: formatCurrentLogTime(now),
    text: String(payload.text || payload.title || '')
  };
}

export function appendOrderLog(payload = {}) {
  const entry = createOrderLogEntry(payload);
  state.orderLogs = [entry, ...(Array.isArray(state.orderLogs) ? state.orderLogs : [])].slice(0, MAX_LOG_ENTRIES);
  saveLogsState();
  callHook('onLogsUpdated', 'orders');
  return entry;
}

export function appendActivityLog(payload = {}) {
  const text = typeof payload === 'string'
    ? payload
    : String(payload.text || (payload.details ? `${payload.title}: ${payload.details}` : payload.title) || '');
  if (!text.trim()) return null;
  const entry = createActivityLogEntry({ text });
  state.activityLogs = [entry, ...(Array.isArray(state.activityLogs) ? state.activityLogs : [])].slice(0, MAX_LOG_ENTRIES);
  saveLogsState();
  callHook('onLogsUpdated', 'activity');
  return entry;
}

export function removeLogEntry(tab, entryId) {
  if (!entryId) return;
  if (tab === 'orders') {
    state.orderLogs = (state.orderLogs || []).filter(item => item.id !== entryId);
  } else if (tab === 'activity') {
    state.activityLogs = (state.activityLogs || []).filter(item => item.id !== entryId);
  }
  saveLogsState();
  callHook('onLogsUpdated', tab);
}

export function clearLogTab(tab) {
  if (tab === 'orders') {
    state.orderLogs = [];
  } else if (tab === 'activity') {
    state.activityLogs = [];
  } else if (tab === 'current_stats') {
    clearModeStats(state.currentGameMode);
    return;
  } else if (tab === 'all_stats') {
    clearAllModesStats();
    return;
  }
  saveLogsState();
  callHook('onLogsUpdated', tab);
}

export function registerHook(name, fn) {
  state.hooks[name] = fn;
}

export function callHook(name, ...args) {
  return typeof state.hooks[name] === 'function' ? state.hooks[name](...args) : undefined;
}

export function isPausedForSettings() {
  const settingsModal = document.getElementById('settingsModal');
  const bankruptcyModal = document.getElementById('turboBankruptcyModal');
  return Boolean(
    state.isGamePaused ||
    (settingsModal && settingsModal.classList.contains('open')) ||
    (bankruptcyModal && bankruptcyModal.classList.contains('open'))
  );
}

export function isGamePaused() {
  return isPausedForSettings();
}

export function shiftAllStationTimersBy(deltaMs) {
  const delta = Math.max(0, Number(deltaMs) || 0);
  if (delta <= 0) return;

  let grillChanged = false;
  state.grillSlots.forEach(slot => {
    if (!slot) return;
    if (typeof slot.startTime === 'number') slot.startTime += delta;
    if (typeof slot.flipStartTime === 'number') slot.flipStartTime += delta;
    if (typeof slot.burnStartTime === 'number') slot.burnStartTime += delta;
    grillChanged = true;
  });
  if (grillChanged) saveGrillState();

  let boardChanged = false;
  state.boardSlots.forEach(slot => {
    if (!slot) return;
    if (typeof slot.startTime === 'number') slot.startTime += delta;
    boardChanged = true;
  });
  if (boardChanged) saveBoardState();

  let sinkChanged = false;
  state.sinkSlots.forEach(slot => {
    if (!slot) return;
    if (typeof slot.startTime === 'number') slot.startTime += delta;
    sinkChanged = true;
  });
  if (sinkChanged) saveSinkState();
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
  state.lastOrderName = localStorage.getItem(getModeKey('burger_last_order_name')) || state.currentActiveOrder?.name || null;

  state.timeUntilNextOrder = parseInt(localStorage.getItem(getModeKey('time_until_next_order')), 10);
  if (isNaN(state.timeUntilNextOrder)) state.timeUntilNextOrder = 120;

  state.dailyQuestsData = JSON.parse(localStorage.getItem(getModeKey('burger_daily_quests'))) || null;
  state.upgradesLevels = sanitizeUpgradesLevels(JSON.parse(localStorage.getItem(getModeKey('burger_upgrades'))));

  try {
    state.orderLogs = JSON.parse(localStorage.getItem(getModeKey('burger_order_logs'))) || [];
    if (!Array.isArray(state.orderLogs)) state.orderLogs = [];
  } catch (e) {
    state.orderLogs = [];
  }

  try {
    state.activityLogs = JSON.parse(localStorage.getItem(getModeKey('burger_activity_logs'))) || [];
    if (!Array.isArray(state.activityLogs)) state.activityLogs = [];
  } catch (e) {
    state.activityLogs = [];
  }

  try {
    state.modeStats = sanitizeStatsObject(JSON.parse(localStorage.getItem(getModeKey('burger_mode_stats'))));
  } catch (e) {
    state.modeStats = createEmptyStatsObject();
  }

  syncStationSlotArraysToTargetCount();
  callHook('onLogsUpdated', 'all');
  callHook('onStatsUpdated');
}

export function saveLastOrderName(orderName) {
  if (!orderName) return;
  state.lastOrderName = orderName;
  localStorage.setItem(getModeKey('burger_last_order_name'), orderName);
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
    if (itemConfig.dirtyUncutId) {
      const dirtyGlow = state.glowingStock[itemConfig.dirtyUncutId] ?? 0;
      if (dirtyGlow > 0) {
        state.glowingStock[itemConfig.dirtyUncutId] = dirtyGlow - 1;
        saveGlowingStock();
        return { isDirty: true, isGlowing: true, consumedStockId: itemConfig.dirtyUncutId };
      }
      const dirtyStockAvail = state.dirtyStock[itemConfig.dirtyUncutId] ?? 0;
      if (dirtyStockAvail > 0) {
        state.dirtyStock[itemConfig.dirtyUncutId] = dirtyStockAvail - 1;
        saveDirtyStock();
        return { isDirty: true, isGlowing: false, consumedStockId: itemConfig.dirtyUncutId };
      }
    }
    return { isDirty: false, isGlowing: false, consumedStockId: itemConfig.cleanUncutId };
  }

  const cleanTotal = state.ingredientStock[itemConfig.cleanUncutId] ?? 0;
  const dirtyTotal = itemConfig.dirtyUncutId ? (state.ingredientStock[itemConfig.dirtyUncutId] ?? 0) : 0;
  if (cleanTotal + dirtyTotal <= 0) return null;

  const cleanGlow = Math.min(cleanTotal, state.glowingStock[itemConfig.cleanUncutId] ?? 0);
  const cleanDirty = Math.min(cleanTotal, state.dirtyStock[itemConfig.cleanUncutId] ?? 0);
  const cleanPureCount = Math.max(0, cleanTotal - cleanDirty);

  const dirtyGlow = itemConfig.dirtyUncutId ? Math.min(dirtyTotal, state.glowingStock[itemConfig.dirtyUncutId] ?? 0) : 0;
  const dirtyFlagCount = itemConfig.dirtyUncutId ? Math.min(dirtyTotal, state.dirtyStock[itemConfig.dirtyUncutId] ?? 0) : 0;

  if (cleanGlow > 0 && cleanTotal > 0) {
    state.ingredientStock[itemConfig.cleanUncutId] = cleanTotal - 1;
    state.glowingStock[itemConfig.cleanUncutId] = cleanGlow - 1;
    saveStock(); saveGlowingStock();
    const isDirty = cleanDirty > (cleanTotal - cleanGlow);
    if (isDirty) {
      state.dirtyStock[itemConfig.cleanUncutId] = Math.max(0, cleanDirty - 1);
      saveDirtyStock();
    }
    return { isDirty, isGlowing: true, consumedStockId: itemConfig.cleanUncutId };
  }

  if (dirtyGlow > 0 && dirtyTotal > 0 && itemConfig.dirtyUncutId) {
    state.ingredientStock[itemConfig.dirtyUncutId] = dirtyTotal - 1;
    state.glowingStock[itemConfig.dirtyUncutId] = dirtyGlow - 1;
    saveStock(); saveGlowingStock();
    if (dirtyFlagCount > (dirtyTotal - dirtyGlow)) {
      state.dirtyStock[itemConfig.dirtyUncutId] = Math.max(0, dirtyFlagCount - 1);
      saveDirtyStock();
    }
    return { isDirty: true, isGlowing: true, consumedStockId: itemConfig.dirtyUncutId };
  }

  if (cleanPureCount > 0) {
    state.ingredientStock[itemConfig.cleanUncutId] = cleanTotal - 1;
    saveStock();
    return { isDirty: false, isGlowing: false, consumedStockId: itemConfig.cleanUncutId };
  }

  if (cleanDirty > 0) {
    state.ingredientStock[itemConfig.cleanUncutId] = cleanTotal - 1;
    state.dirtyStock[itemConfig.cleanUncutId] = Math.max(0, cleanDirty - 1);
    saveStock(); saveDirtyStock();
    return { isDirty: true, isGlowing: false, consumedStockId: itemConfig.cleanUncutId };
  }

  if (dirtyTotal > 0 && itemConfig.dirtyUncutId) {
    state.ingredientStock[itemConfig.dirtyUncutId] = dirtyTotal - 1;
    if (dirtyFlagCount > 0) {
      state.dirtyStock[itemConfig.dirtyUncutId] = Math.max(0, dirtyFlagCount - 1);
    }
    saveStock(); saveDirtyStock();
    return { isDirty: true, isGlowing: false, consumedStockId: itemConfig.dirtyUncutId };
  }

  return null;
}

export function addProducedItemToStock(stockId, { isDirty = false, isGlowing = false } = {}) {
  if (!stockId) return;
  if (state.currentGameMode === 'sandbox') {
    if (isGlowing) {
      state.glowingStock[stockId] = (state.glowingStock[stockId] ?? 0) + 1;
      saveGlowingStock();
    }
    if (isDirty) {
      state.dirtyStock[stockId] = (state.dirtyStock[stockId] ?? 0) + 1;
      saveDirtyStock();
    }
    return;
  }

  state.ingredientStock[stockId] = (state.ingredientStock[stockId] ?? 0) + 1;
  if (isDirty) {
    state.dirtyStock[stockId] = (state.dirtyStock[stockId] ?? 0) + 1;
    saveDirtyStock();
  }
  if (isGlowing) {
    state.glowingStock[stockId] = (state.glowingStock[stockId] ?? 0) + 1;
    saveGlowingStock();
  }
  saveStock();
}

export function consumeAssemblyIngredient(itemId) {
  const cookedCount = state.ingredientStock[itemId] ?? 0;
  const rawId = ASSEMBLY_RAW_FALLBACK[itemId];
  const rawCount = rawId ? (state.ingredientStock[rawId] ?? 0) : 0;

  if (state.currentGameMode === 'sandbox') {
    const cookedGlow = state.glowingStock[itemId] ?? 0;
    if (cookedGlow > 0) {
      const c = consumeStockUnitWithPriority(itemId);
      recordStatEvent('item_used', { itemId, qty: 1 });
      return { isRaw: false, rawId: rawId || null, isDirty: c.isDirty, isGlowing: c.isGlowing, stockKey: itemId };
    }
    if (rawId && (state.glowingStock[rawId] ?? 0) > 0) {
      const c = consumeStockUnitWithPriority(rawId);
      recordStatEvent('item_used', { itemId: rawId, qty: 1 });
      return { isRaw: true, rawId, isDirty: c.isDirty, isGlowing: c.isGlowing, stockKey: rawId };
    }
    if ((state.dirtyStock[itemId] ?? 0) > 0) {
      const c = consumeStockUnitWithPriority(itemId);
      recordStatEvent('item_used', { itemId, qty: 1 });
      return { isRaw: false, rawId: rawId || null, isDirty: c.isDirty, isGlowing: c.isGlowing, stockKey: itemId };
    }
    if (rawId && (state.dirtyStock[rawId] ?? 0) > 0) {
      const c = consumeStockUnitWithPriority(rawId);
      recordStatEvent('item_used', { itemId: rawId, qty: 1 });
      return { isRaw: true, rawId, isDirty: c.isDirty, isGlowing: c.isGlowing, stockKey: rawId };
    }
    recordStatEvent('item_used', { itemId, qty: 1 });
    return { isRaw: false, rawId: rawId || null, isDirty: false, isGlowing: false, stockKey: itemId };
  }

  if (cookedCount > 0) {
    const c = consumeStockUnitWithPriority(itemId);
    recordStatEvent('item_used', { itemId, qty: 1 });
    return { isRaw: false, rawId: rawId || null, isDirty: c.isDirty, isGlowing: c.isGlowing, stockKey: itemId };
  }
  if (rawId && rawCount > 0) {
    const c = consumeStockUnitWithPriority(rawId);
    recordStatEvent('item_used', { itemId: rawId, qty: 1 });
    return { isRaw: true, rawId, isDirty: c.isDirty, isGlowing: c.isGlowing, stockKey: rawId };
  }
  return null;
}

export function returnBurgerLayerToStock(layer) {
  if (!layer) return;
  const key = layer.stockKey || (layer.isRaw && layer.rawId ? layer.rawId : layer.id);
  addProducedItemToStock(key, { isDirty: Boolean(layer.isDirty), isGlowing: Boolean(layer.isGlowing) });
}

export function consumePreparedItemPreferClean(stockId) {
  const res = consumeStockUnitWithPriority(stockId);
  if (res) recordStatEvent('item_used', { itemId: stockId, qty: 1 });
  return res;
}

export function enforceActiveToastLimit(container) {
  if (!container) return;
  const toasts = Array.from(container.children);
  if (toasts.length >= 3) {
    for (let i = 0; i <= toasts.length - 3; i++) toasts[i].remove();
  }
}

export function showToast(title, message, type = 'info', logActivity = true) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  enforceActiveToastLimit(container);
  const toast = document.createElement('div');
  toast.className = `toast-message ${type}`;
  toast.innerHTML = `<div class="toast-title">${title}</div>${message ? `<div class="toast-body">${message}</div>` : ''}`;
  toast.onclick = () => {
    toast.classList.add('hiding');
    setTimeout(() => toast.remove(), 300);
  };
  container.appendChild(toast);
  setTimeout(() => {
    if (toast.parentElement) {
      toast.classList.add('hiding');
      setTimeout(() => { if (toast.parentElement) toast.remove(); }, 300);
    }
  }, 3500);

  if (logActivity && (title || message)) {
    appendActivityLog(message ? `${title}: ${message}` : title);
  }
}

export function updateMoneyDisplay(amount = null, isPlus = true) {
  localStorage.setItem(getModeKey('burger_money'), state.playerMoney.toFixed(2));
  const walletBadge = document.getElementById('walletBadge');
  const walletWidget = document.getElementById('walletWidget');
  if (state.currentGameMode === 'sandbox') {
    if (walletWidget) walletWidget.classList.add('hidden');
    return;
  } else if (walletWidget) {
    walletWidget.classList.remove('hidden');
  }

  if (walletBadge) {
    walletBadge.innerText = `$${state.playerMoney.toFixed(2)}`;
    walletBadge.className = '';
    if (state.playerMoney > 0) walletBadge.classList.add('positive');
    else if (state.playerMoney === 0) walletBadge.classList.add('zero');
    else walletBadge.classList.add('negative');
  }

  if (amount !== null && amount > 0) {
    const popupContainer = document.getElementById('moneyPopupContainer');
    if (popupContainer) {
      const popup = document.createElement('div');
      popup.className = `money-popup ${isPlus ? 'plus' : 'minus'}`;
      popup.innerText = `${isPlus ? '+' : '-'}$${amount.toFixed(2)}`;
      popup.onclick = () => {
        popup.classList.add('hiding');
        setTimeout(() => popup.remove(), 300);
      };
      popupContainer.appendChild(popup);
      setTimeout(() => {
        if (popup.parentElement) {
          popup.classList.add('hiding');
          setTimeout(() => { if (popup.parentElement) popup.remove(); }, 300);
        }
      }, 2500);
    }
    if (isPlus) callHook('trackQuestProgress', 'earn_money', amount);
  }
  callHook('updateShopBalanceHeader');
  if (amount !== null && !isPlus) {
    callHook('checkTurboBankruptcyIfNeeded');
  }
}

export function updateMoneyPopupPosition() {
  const popupContainer = document.getElementById('moneyPopupContainer');
  const pinnedWidget = document.getElementById('pinnedRecipeWidget');
  if (!popupContainer) return;
  if (window.innerWidth <= 900) {
    popupContainer.style.top = (pinnedWidget && pinnedWidget.classList.contains('active')) ? `${pinnedWidget.offsetTop + pinnedWidget.offsetHeight + 8}px` : '52px';
    popupContainer.style.left = '10px';
  } else {
    popupContainer.style.top = (pinnedWidget && pinnedWidget.classList.contains('active')) ? `${pinnedWidget.offsetTop + pinnedWidget.offsetHeight + 8}px` : '52px';
    popupContainer.style.left = '240px';
  }
}
