import {
  ITEM_PRICES,
  ASSEMBLY_RAW_FALLBACK,
  RAW_TO_COOKED_RECIPE_ITEM,
  RAW_ITEM_POISON_CHANCE,
  REGULAR_RECIPES,
  SECRET_ACHIEVEMENTS,
  CUSTOMER_TRAITS
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  isPausedForSettings,
  getModeKey,
  getCurrentSpeed,
  getOrderMultiplier,
  getPoisonPenaltyMultiplier,
  getPartialMatchRewardFactor,
  normalizeIngredientIdForOrder,
  getCharmLevel,
  getCharmPenaltyDiscount,
  getTurboBaseDurationSeconds,
  saveLastOrderName,
  updateMoneyDisplay,
  showToast,
  appendOrderLog,
  appendActivityLog,
  recordStatEvent
} from './state.js';
import { SOUNDS, playSound, positionMusicToast } from './audio.js';
import { updateBurgerDisplay, updateActionButtonsVisibility, setPutAwayMode } from './assembly.js';

let indecisiveDiceInterval = null;
let skipOrderClickCount = 0;
let skipOrderTimeout = null;

export function formatTime(seconds) {
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export function getRandomTimeForSpeed(speed) {
  switch (speed) {
    case 'turbo': return 0;
    case 'super-fast': return Math.floor(Math.random() * 20) + 10;
    case 'fast': return Math.floor(Math.random() * 30) + 30;
    case 'medium': return Math.floor(Math.random() * 180) + 120;
    case 'slow': return Math.floor(Math.random() * 300) + 300;
    case 'super-slow': return Math.floor(Math.random() * 900) + 900;
    default: return 300;
  }
}

export function saveCriticModifierState() {
  localStorage.setItem(getModeKey('burger_critic_modifier'), JSON.stringify(state.criticModifierState));
}

export function loadCriticModifierState() {
  const raw = localStorage.getItem(getModeKey('burger_critic_modifier'));
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      state.criticModifierState = {
        remainingOrders: Math.max(0, parseInt(parsed.remainingOrders, 10) || 0),
        effect: (parsed.effect === 'penalty' || parsed.effect === 'bonus') ? parsed.effect : null
      };
    } catch (e) {
      state.criticModifierState = { remainingOrders: 0, effect: null };
    }
  } else {
    state.criticModifierState = { remainingOrders: 0, effect: null };
  }
  if (state.criticModifierState.remainingOrders <= 0) {
    state.criticModifierState.remainingOrders = 0;
    state.criticModifierState.effect = null;
  }
  const rawCd = parseInt(localStorage.getItem(getModeKey('burger_critic_cooldown')), 10);
  state.criticCooldownOrdersLeft = isNaN(rawCd) ? 0 : Math.max(0, rawCd);
}

export function saveCriticCooldownState() {
  localStorage.setItem(getModeKey('burger_critic_cooldown'), String(Math.max(0, state.criticCooldownOrdersLeft)));
}

function getCriticCooldownRangeForCurrentMode() {
  if (state.currentGameMode === 'turbo') return [25, 45];
  const ranges = {
    turbo: [25, 45], 'super-fast': [35, 50], fast: [25, 40],
    medium: [18, 32], slow: [12, 22], 'super-slow': [10, 16], 'no-orders': [10, 16]
  };
  return ranges[getCurrentSpeed()] ?? [15, 30];
}

export function rollCriticCooldownOrders() {
  const [minVal, maxVal] = getCriticCooldownRangeForCurrentMode();
  const cMin = Math.max(10, Math.min(50, minVal));
  const cMax = Math.max(cMin, Math.min(50, maxVal));
  return Math.floor(Math.random() * (cMax - cMin + 1)) + cMin;
}

function armCriticCooldownAfterBuffEnds() {
  if (state.currentGameMode === 'sandbox' || (state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders')) return;
  state.criticCooldownOrdersLeft = Math.max(state.criticCooldownOrdersLeft, rollCriticCooldownOrders());
  saveCriticCooldownState();
}

function tickCriticCooldownOnOrderStep() {
  if (state.currentGameMode === 'sandbox' || (state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders')) return;
  if (state.criticModifierState.remainingOrders > 0) return;
  if (state.criticCooldownOrdersLeft > 0) {
    state.criticCooldownOrdersLeft = Math.max(0, state.criticCooldownOrdersLeft - 1);
    saveCriticCooldownState();
  }
}

function canSpawnCriticNow() {
  if (state.currentGameMode === 'sandbox' || (state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders')) return false;
  if (state.criticModifierState.remainingOrders > 0 && state.criticModifierState.effect) return false;
  return state.criticCooldownOrdersLeft <= 0;
}

function getCriticAffectedOrdersCount() {
  if (state.currentGameMode === 'turbo') return 4;
  const map = { 'super-slow': 2, slow: 2, medium: 3, fast: 4, 'super-fast': 5, turbo: 4 };
  return getCurrentSpeed() === 'no-orders' ? 0 : (map[getCurrentSpeed()] ?? 3);
}

function getCriticBonusOrFineAmount(burgerCost) {
  const base = Math.max(8, burgerCost * 0.75);
  return Math.round(base * (state.currentGameMode === 'turbo' ? 1.35 : getOrderMultiplier()) * 100) / 100;
}

function getCriticRewardMultiplier() {
  if (state.currentGameMode === 'sandbox' || (state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders')) return 1.0;
  if (state.criticModifierState.remainingOrders > 0) {
    if (state.criticModifierState.effect === 'penalty') return 0.5;
    if (state.criticModifierState.effect === 'bonus') return 1.5;
  }
  return 1.0;
}

function consumeCriticModifierAfterOrder() {
  if (state.currentGameMode === 'sandbox' || (state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders')) return;
  if (state.criticModifierState.remainingOrders > 0) {
    state.criticModifierState.remainingOrders -= 1;
    if (state.criticModifierState.remainingOrders <= 0) {
      state.criticModifierState.remainingOrders = 0;
      state.criticModifierState.effect = null;
      saveCriticModifierState();
      armCriticCooldownAfterBuffEnds();
    } else {
      saveCriticModifierState();
    }
    updateCriticModifierBadge();
  } else {
    tickCriticCooldownOnOrderStep();
  }
}

function applyCriticSkippedPenalty(activeOrderCost) {
  const penaltyFactor = Math.max(0.25, 1 - getCharmPenaltyDiscount());
  const affectedCount = getCriticAffectedOrdersCount();
  let penalty = 0;
  if (state.currentGameMode !== 'sandbox') {
    penalty = Math.round((getCriticBonusOrFineAmount(activeOrderCost) + activeOrderCost * 0.5) * penaltyFactor * 100) / 100;
    state.playerMoney -= penalty;
    updateMoneyDisplay(penalty, false);
    recordStatEvent('penalty', { amount: penalty });
    recordStatEvent('money_spent', { amount: penalty });
    if (affectedCount > 0) {
      state.criticModifierState = { remainingOrders: affectedCount, effect: 'penalty' };
      saveCriticModifierState();
      state.criticCooldownOrdersLeft = 0;
      saveCriticCooldownState();
    }
  }
  updateCriticModifierBadge();
  showToast('Critic Order Skipped!', `Fine -$${penalty.toFixed(2)} & 50% off next ${affectedCount} orders.`, 'error');
  return penalty;
}

export function updateCriticModifierBadge() {
  const badge = document.getElementById('criticModifierBadge');
  const topWidget = document.getElementById('topOrderWidget');
  if (!badge) return;
  const noOrdersActive = state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders';
  if (state.currentGameMode === 'sandbox' || noOrdersActive || state.criticModifierState.remainingOrders <= 0 || !state.criticModifierState.effect) {
    badge.className = 'critic-modifier-badge hidden';
    badge.innerText = '';
    return;
  }
  const isSemi = badge.classList.contains('semi-transparent');
  const isPenalty = state.criticModifierState.effect === 'penalty';
  badge.className = `critic-modifier-badge ${isPenalty ? 'penalty' : 'bonus'}${isSemi ? ' semi-transparent' : ''}`;
  badge.innerText = isPenalty ? '50% OFF' : '+50% BOOST';

  requestAnimationFrame(() => {
    if (window.innerWidth <= 900) {
      badge.style.top = '52px'; badge.style.left = '112px'; badge.style.right = 'auto'; badge.style.transform = 'none';
    } else if (topWidget) {
      const wRect = topWidget.getBoundingClientRect();
      const bRect = badge.getBoundingClientRect();
      badge.style.top = `${Math.max(10, wRect.top + (wRect.height - bRect.height) / 2)}px`;
      badge.style.left = `${Math.max(8, wRect.left - bRect.width - 10)}px`;
      badge.style.right = 'auto'; badge.style.transform = 'none';
    }
  });
}

function getOrderCandidateName(recipe) {
  return recipe ? (recipe.name || recipe.title || '') : '';
}

function pickRandomRecipeForCustomer(requireComplex = false, excludedName = null) {
  const unlockedSecret = SECRET_ACHIEVEMENTS.filter(a => state.unlockedAchievements[a.id] && a.ids && a.ids.length > 0);
  const pool = [...REGULAR_RECIPES, ...unlockedSecret];
  const filteredPool = excludedName && pool.length > 1
    ? pool.filter(item => getOrderCandidateName(item) !== excludedName)
    : pool;
  const activePool = filteredPool.length > 0 ? filteredPool : pool;

  if (requireComplex && activePool.length > 0) {
    const sorted = [...activePool].sort((a, b) => b.ids.length - a.ids.length);
    const topCount = Math.max(1, Math.min(3, Math.ceil(sorted.length * 0.35)));
    const topPool = sorted.slice(0, topCount);
    return topPool[Math.floor(Math.random() * topPool.length)];
  }
  return activePool[Math.floor(Math.random() * activePool.length)];
}

function generateCustomerTraitsForOrder() {
  if (state.currentGameMode === 'sandbox') return [];
  const criticAllowed = canSpawnCriticNow();
  if (state.currentGameMode === 'casual') {
    if (Math.random() > 0.55) return [];
    const casualPool = ['indecisive', 'vip', 'modest', 'capricious'];
    if (criticAllowed) casualPool.push('critic');
    return [casualPool[Math.floor(Math.random() * casualPool.length)]];
  }
  const r = Math.random();
  const count = r < 0.25 ? 0 : (r < 0.65 ? 1 : (r < 0.90 ? 2 : 3));
  if (count === 0) return [];
  if (criticAllowed && Math.random() < 0.14) return ['critic'];

  const turboPool = ['patient', 'impatient', 'indecisive', 'vip', 'modest', 'capricious'];
  const conflicts = { patient: 'impatient', impatient: 'patient', modest: 'capricious', capricious: 'modest' };
  const chosen = [];
  for (const trait of [...turboPool].sort(() => Math.random() - 0.5)) {
    if (chosen.length >= count) break;
    if (!chosen.some(ex => conflicts[ex] === trait || conflicts[trait] === ex)) chosen.push(trait);
  }
  return chosen;
}

function computeCustomerTurboTimer(traits, ingredientCount) {
  let seconds = getTurboBaseDurationSeconds();
  if (traits.includes('patient')) seconds = Math.min(300, seconds + Math.min(120, Math.max(25, ingredientCount * 16)));
  if (traits.includes('impatient')) seconds = Math.max(30, seconds - Math.max(25, 85 - ingredientCount * 7));
  if (traits.includes('critic')) seconds = Math.max(30, seconds - 60);
  return Math.round(seconds);
}

function formatCustomerTraitsLabel(traits) {
  if (!Array.isArray(traits) || traits.length === 0) return 'None';
  return traits
    .map(id => {
      const t = CUSTOMER_TRAITS[id];
      return t ? `${t.icon} ${t.name}` : id;
    })
    .join(', ');
}

function getLayerProcessingState(layer) {
  if (layer.isDirty) return 'dirty';
  if (layer.isRaw || Boolean(RAW_TO_COOKED_RECIPE_ITEM[layer.id])) return 'raw';
  if (layer.isGlowing) return 'shiny';
  if (['beef-patty', 'chicken-patty', 'fish-patty', 'hashbrown', 'fried-bacon', 'fried-egg', 'champignons'].includes(layer.id)) {
    return 'cooked';
  }
  return 'clean';
}

function buildServedLayersForLog(burgerLayers, targetIds = []) {
  if (!Array.isArray(burgerLayers) || burgerLayers.length === 0) {
    return { servedText: 'Nothing', servedItems: [] };
  }

  const normalizedTarget = Array.isArray(targetIds) ? targetIds : [];
  const targetRemainingCounts = {};
  normalizedTarget.forEach(id => {
    targetRemainingCounts[id] = (targetRemainingCounts[id] || 0) + 1;
  });

  const servedItems = burgerLayers.map((layer, idx) => {
    const baseName = layer.name || layer.id || 'Item';
    const proc = getLayerProcessingState(layer);
    const normalizedId = normalizeIngredientIdForOrder(layer.id);

    const isRawOrDirty = Boolean(layer.isDirty) || proc === 'raw';
    const expectedAtPos = normalizedTarget[idx];
    const hasExpectedMatch = (targetRemainingCounts[normalizedId] || 0) > 0;

    let isWrong = false;
    if (normalizedTarget.length > 0) {
      if (isRawOrDirty) {
        isWrong = true;
      } else if (expectedAtPos && expectedAtPos === normalizedId) {
        targetRemainingCounts[normalizedId] -= 1;
      } else if (hasExpectedMatch) {
        targetRemainingCounts[normalizedId] -= 1;
      } else {
        isWrong = true;
      }
    } else if (isRawOrDirty) {
      isWrong = true;
    }

    return {
      label: `${baseName} (${proc})`,
      isWrong
    };
  });

  return {
    servedText: servedItems.map(i => i.label).join(', '),
    servedItems
  };
}

export function stopIndecisiveDiceLoop() {
  if (indecisiveDiceInterval) { clearInterval(indecisiveDiceInterval); indecisiveDiceInterval = null; }
}

export function startIndecisiveDiceLoop() {
  stopIndecisiveDiceLoop();
  if (!state.currentActiveOrder) return;
  const traits = state.currentActiveOrder.traits || [];
  if (!traits.includes('indecisive') || state.currentActiveOrder.hasChangedOrder) return;

  indecisiveDiceInterval = setInterval(() => {
    if (isPausedForSettings() || callHook('isMinigameActive')) return;
    if (!state.currentActiveOrder || !(state.currentActiveOrder.traits || []).includes('indecisive') || state.currentActiveOrder.hasChangedOrder) {
      stopIndecisiveDiceLoop();
      return;
    }
    if (Math.floor(Math.random() * 21) >= 15) {
      state.currentActiveOrder.hasChangedOrder = true;
      stopIndecisiveDiceLoop();
      const oldName = state.currentActiveOrder.name;
      const prevName = state.lastOrderName;
      const candidates = [...REGULAR_RECIPES, ...SECRET_ACHIEVEMENTS.filter(a => state.unlockedAchievements[a.id] && a.ids?.length)]
        .filter(item => {
          const n = getOrderCandidateName(item);
          return n !== oldName && (!prevName || n !== prevName);
        });
      const fallbackCandidates = [...REGULAR_RECIPES, ...SECRET_ACHIEVEMENTS.filter(a => state.unlockedAchievements[a.id] && a.ids?.length)]
        .filter(item => getOrderCandidateName(item) !== oldName);
      const nextRecipe = candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : (fallbackCandidates.length > 0
          ? fallbackCandidates[Math.floor(Math.random() * fallbackCandidates.length)]
          : pickRandomRecipeForCustomer(false, oldName));
      state.currentActiveOrder.name = getOrderCandidateName(nextRecipe);
      state.currentActiveOrder.ids = nextRecipe.ids;
      saveLastOrderName(state.currentActiveOrder.name);

      let extraTimeMsg = '';
      if (state.currentGameMode === 'turbo' && Math.random() < 0.50) {
        state.currentTurboTimeLeft = Math.min(300, state.currentTurboTimeLeft + 30);
        extraTimeMsg = ' (+30s patience!)';
      }
      localStorage.setItem(getModeKey('current_active_order'), JSON.stringify(state.currentActiveOrder));
      playSound(SOUNDS.notification);
      showToast('Order Changed! 🎲', `Customer now wants ${state.currentActiveOrder.name}${extraTimeMsg}`, 'warning', false);
      appendActivityLog(`Indecisive customer changed order: ${oldName} → ${state.currentActiveOrder.name}${extraTimeMsg}`);
      if (state.currentGameMode === 'turbo') updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
      else updateOrderWidgetsText(state.currentActiveOrder.name);
    }
  }, 5000);
}

window.openCustomerTraitsModal = function (e) {
  if (e) e.stopPropagation();
  if (!state.currentActiveOrder?.traits?.length) return;
  if (state.isPutAwayMode) setPutAwayMode(false, true);
  playSound(SOUNDS.buttons);
  const modal = document.getElementById('customerTraitsModal');
  const title = document.getElementById('customerTraitsModalTitle');
  const body = document.getElementById('customerTraitsModalBody');
  if (title) title.innerText = 'Customer traits';
  if (body) {
    body.innerHTML = state.currentActiveOrder.traits.map(traitId => {
      const t = CUSTOMER_TRAITS[traitId];
      return t ? `<div class="customer-trait-card"><div class="customer-trait-icon">${t.icon}</div><div class="customer-trait-info"><h4>${t.name}</h4><p>${t.desc}</p></div></div>` : '';
    }).join('');
  }
  if (modal) { modal.classList.add('open'); document.body.classList.add('modal-open'); }
};

export function updateOrderWidgetsText(orderName, timerText = '') {
  const w1 = document.getElementById('orderStatusText');
  if (!w1) return;
  const hasTraits = Boolean(state.currentActiveOrder?.traits?.length);
  const emojiBtnHtml = hasTraits ? `<button type="button" class="customer-traits-btn" id="customerTraitsBtn" title="Customer traits" onclick="window.openCustomerTraitsModal(event)">🤔</button>` : '';
  const changedTag = state.currentActiveOrder?.hasChangedOrder ? ` <span style="font-size:0.7rem; opacity:0.8;">🎲</span>` : '';
  const titleLine = `<div class="order-status-row">🔔 Order: <span>${orderName}</span>${changedTag}${emojiBtnHtml}</div>`;
  const timerLine = timerText ? `<div class="order-timer-badge">⏱️ ${timerText}</div>` : '';
  w1.innerHTML = `${titleLine}${timerLine}`;
  updateCriticModifierBadge();
}

export function triggerRandomOrder() {
  const excludedOrderName = state.currentActiveOrder?.name || state.lastOrderName || null;
  const traits = generateCustomerTraitsForOrder();
  const chosen = pickRandomRecipeForCustomer(traits.includes('critic'), excludedOrderName);
  const chosenName = getOrderCandidateName(chosen);
  state.currentActiveOrder = {
    name: chosenName,
    ids: chosen.ids,
    traits,
    hasChangedOrder: false,
    startedAt: Date.now()
  };
  saveLastOrderName(chosenName);
  if (state.currentGameMode === 'turbo') state.currentTurboTimeLeft = computeCustomerTurboTimer(traits, chosen.ids.length);
  localStorage.setItem(getModeKey('current_active_order'), JSON.stringify(state.currentActiveOrder));

  const speed = getCurrentSpeed();
  if (speed !== 'no-orders' && speed !== 'turbo' && state.currentGameMode !== 'turbo') {
    state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
    localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
  }
  appendActivityLog(`New order appeared: ${chosenName} (traits: ${formatCustomerTraitsLabel(traits)})`);
  startIndecisiveDiceLoop();
  playSound(SOUNDS.order);
  updateActionButtonsVisibility();
  updateCriticModifierBadge();
}

function calculatePoisonChance(burgerLayers) {
  if (state.currentGameMode === 'sandbox') return 0;
  let dirtyCount = 0;
  let rawRiskSum = 0;
  burgerLayers.forEach(layer => {
    if (layer.isDirty) dirtyCount++;
    const cand = RAW_ITEM_POISON_CHANCE[layer.id] ? layer.id
      : (layer.rawId && RAW_ITEM_POISON_CHANCE[layer.rawId] ? layer.rawId
      : (layer.isRaw && ASSEMBLY_RAW_FALLBACK[layer.id] && RAW_ITEM_POISON_CHANCE[ASSEMBLY_RAW_FALLBACK[layer.id]] ? ASSEMBLY_RAW_FALLBACK[layer.id] : null));
    if (cand) rawRiskSum += RAW_ITEM_POISON_CHANCE[cand];
  });
  const dirtyRisk = dirtyCount > 0 ? Math.min(0.35, 0.20 + (dirtyCount - 1) * 0.10) : 0;
  return Math.min(0.50, dirtyRisk + rawRiskSum);
}

function hasRawCookedMismatch(burgerLayers) {
  return burgerLayers.some(layer => Boolean(RAW_TO_COOKED_RECIPE_ITEM[layer.id]) || Boolean(layer.isRaw && (layer.rawId || ASSEMBLY_RAW_FALLBACK[layer.id])));
}

function getBurgerCost(burgerLayers) {
  return burgerLayers.reduce((sum, layer) => {
    const priceKey = layer.stockKey || (layer.isRaw && layer.rawId ? layer.rawId : layer.id);
    const fallbackKey = normalizeIngredientIdForOrder(priceKey);
    return sum + (ITEM_PRICES[priceKey] ?? ITEM_PRICES[fallbackKey] ?? 1);
  }, 0);
}

function calculateGlowingBonus(burgerLayers) {
  if (state.currentGameMode === 'sandbox') return { amount: 0, count: 0 };
  const mult = state.currentGameMode === 'turbo' ? 1.1 : getOrderMultiplier();
  let bonus = 0;
  let shinyCount = 0;
  burgerLayers.forEach(layer => {
    if (!layer.isGlowing) return;
    shinyCount += 1;
    const priceKey = layer.stockKey || (layer.isRaw && layer.rawId ? layer.rawId : layer.id);
    const fallbackKey = normalizeIngredientIdForOrder(priceKey);
    const itemPrice = ITEM_PRICES[priceKey] ?? ITEM_PRICES[fallbackKey] ?? 3;
    bonus += Math.max(1.5, itemPrice * 0.65) * mult;
  });
  return {
    amount: Math.round(bonus * 100) / 100,
    count: shinyCount
  };
}

function areIngredientsSetEqual(arrA, arrB) {
  if (arrA.length !== arrB.length) return false;
  const a = [...arrA].sort();
  const b = [...arrB].sort();
  return a.every((val, idx) => val === b[idx]);
}

function countRecipeDiscrepancies(burgerLayers, targetIds) {
  let discrepancies = 0;
  burgerLayers.forEach(layer => {
    if (hasRawCookedMismatch([layer])) discrepancies += 1;
  });
  const normalizedActual = burgerLayers.map(i => normalizeIngredientIdForOrder(i.id));
  const maxLen = Math.max(normalizedActual.length, targetIds.length);
  const actualCounts = {};
  const targetCounts = {};
  normalizedActual.forEach(id => { actualCounts[id] = (actualCounts[id] || 0) + 1; });
  targetIds.forEach(id => { targetCounts[id] = (targetCounts[id] || 0) + 1; });
  let ingredientDiff = 0;
  new Set([...Object.keys(actualCounts), ...Object.keys(targetCounts)]).forEach(id => {
    ingredientDiff += Math.abs((actualCounts[id] || 0) - (targetCounts[id] || 0));
  });
  let layerPositionDiff = 0;
  for (let i = 0; i < maxLen; i++) {
    if (normalizedActual[i] !== targetIds[i]) layerPositionDiff += 1;
  }
  if (ingredientDiff > 0) discrepancies += Math.min(3, ingredientDiff);
  else if (layerPositionDiff > 0) discrepancies += Math.min(3, Math.ceil(layerPositionDiff / 2));
  return discrepancies;
}

export function checkOrderSubmission() {
  if (!state.currentActiveOrder) return;
  stopIndecisiveDiceLoop();

  const orderSnapshot = {
    name: state.currentActiveOrder.name,
    ids: Array.isArray(state.currentActiveOrder.ids) ? [...state.currentActiveOrder.ids] : [],
    traits: Array.isArray(state.currentActiveOrder.traits) ? [...state.currentActiveOrder.traits] : []
  };
  const burgerSnapshot = state.currentBurger.map(l => ({ ...l }));
  const { servedText, servedItems } = buildServedLayersForLog(burgerSnapshot, orderSnapshot.ids);
  const traitsLabel = formatCustomerTraitsLabel(orderSnapshot.traits);

  const normalizedIds = burgerSnapshot.map(i => normalizeIngredientIdForOrder(i.id));
  const traits = orderSnapshot.traits;
  const isCritic = traits.includes('critic');
  const isModest = traits.includes('modest');
  const isCapricious = traits.includes('capricious');
  const isVip = traits.includes('vip');

  const targetIds = orderSnapshot.ids;
  const hasAnyDirty = burgerSnapshot.some(l => Boolean(l.isDirty));
  const hasAnyRawMismatch = hasRawCookedMismatch(burgerSnapshot);
  const isExactSequenceMatch = normalizedIds.length === targetIds.length && normalizedIds.every((v, i) => v === targetIds[i]);
  const isMixedOrderMatch = !isExactSequenceMatch && getCharmLevel() >= 1 && areIngredientsSetEqual(normalizedIds, targetIds);
  const discrepancies = countRecipeDiscrepancies(burgerSnapshot, targetIds);
  const exceedsMaxDiscrepancies = discrepancies > 3;

  const isCorrect = isCritic
    ? (isExactSequenceMatch && !hasAnyDirty && !hasAnyRawMismatch && discrepancies === 0)
    : (!exceedsMaxDiscrepancies && (isExactSequenceMatch || isMixedOrderMatch || discrepancies > 0));

  const charmLv = getCharmLevel();
  const rawPoisonChance = calculatePoisonChance(burgerSnapshot);
  const charmPoisonReduction = charmLv >= 3 ? 0.5 : (charmLv >= 2 ? 0.25 : 0);
  let effectivePoisonChance = Math.max(0, rawPoisonChance * (1 - charmPoisonReduction));
  if (isModest) effectivePoisonChance *= 0.45;
  if (isCapricious) effectivePoisonChance = Math.min(0.85, effectivePoisonChance * 1.65 + (hasAnyDirty || hasAnyRawMismatch ? 0.15 : 0));

  const isPoisoned = state.currentGameMode !== 'sandbox' && effectivePoisonChance > 0 && Math.random() < effectivePoisonChance;
  const modestForgivesFlaw = isModest && isCorrect && !isPoisoned && (hasAnyDirty || hasAnyRawMismatch || isMixedOrderMatch || discrepancies > 0) && Math.random() < 0.65;
  const capriciousComplains = isCapricious && isCorrect && !isPoisoned && (hasAnyDirty || hasAnyRawMismatch || isMixedOrderMatch || discrepancies > 0) && Math.random() < 0.60;

  const cost = getBurgerCost(burgerSnapshot);
  const { amount: glowBonus, count: shinyCount } = calculateGlowingBonus(burgerSnapshot);
  const penaltyFactor = Math.max(0.25, 1 - getCharmPenaltyDiscount());

  const advanceToNextOrder = () => {
    if (state.currentGameMode === 'turbo') {
      triggerRandomOrder();
    } else {
      state.currentActiveOrder = null;
      localStorage.removeItem(getModeKey('current_active_order'));
      const speed = getCurrentSpeed();
      if (speed !== 'no-orders' && speed !== 'turbo') {
        state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
        localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
      }
    }
  };

  const finishBurgerAnimation = () => {
    updateActionButtonsVisibility();
    updateCriticModifierBadge();
    state.isEating = true;
    state.isSqueezed = false;
    const burgerStack = document.getElementById('burgerStack');
    if (burgerStack) burgerStack.classList.add('eating');
    setTimeout(() => {
      state.currentBurger = [];
      if (burgerStack) burgerStack.classList.remove('eating');
      state.isEating = false;
      updateBurgerDisplay(false);
    }, 2000);
  };

  if (isCorrect && !capriciousComplains && !isPoisoned) {
    playSound(SOUNDS.complete);
    callHook('trackQuestProgress', 'make_burgers', 1);
    const partialMatch = !modestForgivesFlaw && discrepancies > 0;
    recordStatEvent('order_result', { outcome: partialMatch ? 'partial' : 'correct' });

    let totalPayout = 0;
    let baseReward = 0;
    let criticBonusAmount = 0;
    let vipBonusAmount = 0;

    if (state.currentGameMode !== 'sandbox') {
      let reward = Math.round(cost * getOrderMultiplier() * 100) / 100;
      if (state.lastOrderReducedReward) { reward = Math.round(reward * (2 / 3) * 100) / 100; state.lastOrderReducedReward = false; }
      if (partialMatch) {
        const stepFactor = Math.max(0.35, 1 - discrepancies * 0.14);
        reward = Math.round(reward * Math.min(stepFactor, getPartialMatchRewardFactor()) * 100) / 100;
      }
      if (isMixedOrderMatch && !modestForgivesFlaw) {
        reward = Math.round(reward * (charmLv >= 3 ? 0.95 : (charmLv === 2 ? 0.85 : 0.75)) * 100) / 100;
      }
      reward = Math.round(reward * getCriticRewardMultiplier() * 100) / 100;
      baseReward = reward;
      consumeCriticModifierAfterOrder();
      if (isCritic) {
        criticBonusAmount = getCriticBonusOrFineAmount(cost);
        reward += criticBonusAmount;
      }
      if (isVip) {
        if (state.currentGameMode === 'turbo') {
          const totalAllowed = Math.max(1, computeCustomerTurboTimer(traits, targetIds.length));
          const speedRatio = Math.max(0, Math.min(1, state.currentTurboTimeLeft / totalAllowed));
          vipBonusAmount = 3.0 + Math.round(speedRatio * 7.0 * 100) / 100;
        } else {
          vipBonusAmount = Math.round(2.5 * getOrderMultiplier() * 100) / 100;
        }
        reward += vipBonusAmount;
      }
      reward += glowBonus;
      totalPayout = Math.round(reward * 100) / 100;
      state.playerMoney += totalPayout;
      updateMoneyDisplay(totalPayout, true);
      callHook('trackQuestProgress', 'earn_money', totalPayout);

      recordStatEvent('money_earned', { amount: totalPayout });
      const totalBonusOnly = Math.round((glowBonus + criticBonusAmount + vipBonusAmount) * 100) / 100;
      if (totalBonusOnly > 0) {
        recordStatEvent('bonus', { amount: totalBonusOnly });
      }
    }

    const glowSuffix = glowBonus > 0 ? ` (+$${glowBonus.toFixed(2)} glow bonus!)` : '';
    const toastStatus = partialMatch ? 'warning' : 'success';

    if (isCritic && state.currentGameMode !== 'sandbox') {
      const affectedCount = getCriticAffectedOrdersCount();
      if (affectedCount > 0) {
        state.criticModifierState = { remainingOrders: affectedCount, effect: 'bonus' };
        saveCriticModifierState();
        state.criticCooldownOrdersLeft = 0;
        saveCriticCooldownState();
      }
      showToast('Critic Impressed! 🧐✨', `Perfection! Bonus awarded & +50% boost on next ${affectedCount} orders.${glowSuffix}`, 'success', false);
    } else if (isVip) showToast('VIP Served! 👑', `${orderSnapshot.name} complete with tip!${glowSuffix}`, toastStatus, false);
    else if (modestForgivesFlaw) showToast('Modest Customer 😇', `${orderSnapshot.name} accepted!${glowSuffix}`, toastStatus, false);
    else if (isMixedOrderMatch) showToast('Charm Saved You! ✨', `Mixed layer order accepted with Charm!${glowSuffix}`, toastStatus, false);
    else if (partialMatch) showToast('Order Complete!', `Reduced reward due to mismatched recipe.${glowSuffix}`, 'warning', false);
    else showToast('Order Complete!', `${orderSnapshot.name} served successfully!${glowSuffix}`, 'success', false);

    let rewardBreakdown = state.currentGameMode === 'sandbox' ? '$0 (Sandbox)' : `$${baseReward.toFixed(2)}`;
    if (state.currentGameMode !== 'sandbox') {
      if (glowBonus > 0) rewardBreakdown += ` + $${glowBonus.toFixed(2)} (shiny ingredients x${shinyCount})`;
      if (criticBonusAmount > 0) rewardBreakdown += ` + $${criticBonusAmount.toFixed(2)} (Critic's bonus)`;
      if (vipBonusAmount > 0) rewardBreakdown += ` + $${vipBonusAmount.toFixed(2)} (VIP tip)`;
    }

    appendOrderLog({
      status: partialMatch ? 'warning' : 'success',
      recipeName: orderSnapshot.name,
      clientTrait: traitsLabel,
      servedText,
      servedItems,
      rewardText: rewardBreakdown
    });

    if (state.currentGameMode === 'turbo') triggerRandomOrder();
    else { state.currentActiveOrder = null; localStorage.removeItem(getModeKey('current_active_order')); }
    finishBurgerAnimation();
  } else {
    playSound(SOUNDS.wrongOrder);
    recordStatEvent('order_result', { outcome: 'wrong' });

    let penalty = 0;
    const criticBaseFine = isCritic ? Math.round((getCriticBonusOrFineAmount(cost) + cost * 0.5) * penaltyFactor * 100) / 100 : 0;
    const poisonFine = isPoisoned ? Math.round(cost * getPoisonPenaltyMultiplier() * penaltyFactor * 100) / 100 : 0;

    if (state.currentGameMode !== 'sandbox') {
      if (isCritic && isPoisoned) penalty = Math.round((criticBaseFine + poisonFine) * 100) / 100;
      else if (isPoisoned) penalty = poisonFine;
      else if (isCritic) penalty = criticBaseFine;
      else penalty = Math.round((cost / 2) * penaltyFactor * 100) / 100;

      if (isCritic) {
        const affectedCount = getCriticAffectedOrdersCount();
        if (affectedCount > 0) {
          state.criticModifierState = { remainingOrders: affectedCount, effect: 'penalty' };
          saveCriticModifierState();
          state.criticCooldownOrdersLeft = 0;
          saveCriticCooldownState();
        }
      }
      state.playerMoney -= penalty;
      updateMoneyDisplay(penalty, false);
      recordStatEvent('penalty', { amount: penalty });
      recordStatEvent('money_spent', { amount: penalty });
    }

    if (isCritic && isPoisoned) showToast('Critic Poisoned! 🤢🧐', `Fail + poisoning fine -$${penalty.toFixed(2)} & 50% off next ${getCriticAffectedOrdersCount()} orders.`, 'error', false);
    else if (isPoisoned) showToast('Food Poisoning! 🤢', `Client got sick! Penalty: -$${penalty.toFixed(2)}`, 'error', false);
    else if (isCritic) showToast('Critic Disappointed! 🧐', `Fine -$${penalty.toFixed(2)} & 50% off next ${getCriticAffectedOrdersCount()} orders.`, 'error', false);
    else if (capriciousComplains) showToast('Capricious Complaint! 😤', `Customer complained! -$${penalty.toFixed(2)} penalty`, 'error', false);
    else if (exceedsMaxDiscrepancies) showToast('Order Rejected!', `Too many discrepancies (${discrepancies} > 3). -$${penalty.toFixed(2)} penalty`, 'error', false);
    else showToast('Wrong order!', `-$${penalty.toFixed(2)} penalty`, 'error', false);

    appendOrderLog({
      status: 'error',
      recipeName: orderSnapshot.name,
      clientTrait: traitsLabel,
      servedText,
      servedItems,
      rewardText: 'Skipped'
    });

    consumeCriticModifierAfterOrder();
    advanceToNextOrder();
    finishBurgerAnimation();
  }
}

export function handleForceOrderClick() {
  playSound(SOUNDS.buttons);
  if (state.currentGameMode === 'turbo' || getCurrentSpeed() === 'no-orders') { showToast('No active order timer', '', 'warning'); return; }
  if (state.currentActiveOrder !== null) { showToast("Active order isn't completed", '', 'warning'); return; }
  state.lastOrderReducedReward = true;
  triggerRandomOrder();
  showToast('Order Summoned!', 'Reward reduced', 'warning');
}

export function handleSkipOrderClick() {
  playSound(SOUNDS.buttons);
  if (getCurrentSpeed() === 'no-orders' && !state.currentActiveOrder) { showToast('No active order', '', 'warning'); return; }
  const activeOrderSnapshot = state.currentActiveOrder
    ? {
        name: state.currentActiveOrder.name,
        traits: Array.isArray(state.currentActiveOrder.traits) ? [...state.currentActiveOrder.traits] : []
      }
    : null;
  const activeOrderCost = state.currentActiveOrder?.ids ? state.currentActiveOrder.ids.reduce((s, id) => s + (ITEM_PRICES[id] || 1), 0) : 10;
  const isSkippingCritic = Boolean(state.currentActiveOrder?.traits?.includes('critic'));

  if (skipOrderClickCount === 0) {
    skipOrderClickCount = 1;
    if (state.currentGameMode === 'sandbox') {
      showToast('Click again to confirm', '', 'warning');
    } else {
      showToast("You won't get reward. Click again to proceed", '', 'warning');
    }
    clearTimeout(skipOrderTimeout);
    skipOrderTimeout = setTimeout(() => { skipOrderClickCount = 0; }, 5000);
  } else {
    skipOrderClickCount = 0;
    clearTimeout(skipOrderTimeout);
    stopIndecisiveDiceLoop();
    recordStatEvent('order_skipped');

    if (isSkippingCritic) {
      playSound(SOUNDS.wrongOrder);
      applyCriticSkippedPenalty(activeOrderCost);
      if (activeOrderSnapshot) {
        appendOrderLog({
          status: 'error',
          recipeName: activeOrderSnapshot.name,
          clientTrait: formatCustomerTraitsLabel(activeOrderSnapshot.traits),
          servedText: 'Nothing',
          servedItems: [],
          rewardText: 'Skipped'
        });
      }
      state.currentActiveOrder = null;
      localStorage.removeItem(getModeKey('current_active_order'));
      if (state.currentGameMode === 'turbo') { state.currentTurboTimeLeft = getTurboBaseDurationSeconds(); triggerRandomOrder(); }
      else {
        const speed = getCurrentSpeed();
        if (speed === 'turbo') triggerRandomOrder();
        else if (speed !== 'no-orders') { state.timeUntilNextOrder = getRandomTimeForSpeed(speed); localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder); }
      }
      updateActionButtonsVisibility();
    } else if (state.currentGameMode === 'turbo') {
      playSound(SOUNDS.wrongOrder);
      const penalty = Math.round(activeOrderCost * Math.max(0.25, 1 - getCharmPenaltyDiscount()) * 100) / 100;
      if (state.currentGameMode !== 'sandbox') {
        state.playerMoney -= penalty;
        updateMoneyDisplay(penalty, false);
        recordStatEvent('penalty', { amount: penalty });
        recordStatEvent('money_spent', { amount: penalty });
      }
      showToast(`Fined! -$${penalty.toFixed(2)}`, '', 'error', false);
      if (activeOrderSnapshot) {
        appendOrderLog({
          status: 'error',
          recipeName: activeOrderSnapshot.name,
          clientTrait: formatCustomerTraitsLabel(activeOrderSnapshot.traits),
          servedText: 'Nothing',
          servedItems: [],
          rewardText: 'Skipped'
        });
      }
      consumeCriticModifierAfterOrder();
      state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
      triggerRandomOrder();
    } else {
      showToast('Order Skipped', '', 'warning', false);
      if (activeOrderSnapshot) {
        appendOrderLog({
          status: 'warning',
          recipeName: activeOrderSnapshot.name,
          clientTrait: formatCustomerTraitsLabel(activeOrderSnapshot.traits),
          servedText: 'Nothing',
          servedItems: [],
          rewardText: 'Skipped'
        });
      }
      consumeCriticModifierAfterOrder();
      state.currentActiveOrder = null;
      localStorage.removeItem(getModeKey('current_active_order'));
      const speed = getCurrentSpeed();
      if (speed === 'turbo') triggerRandomOrder();
      else { state.timeUntilNextOrder = getRandomTimeForSpeed(speed); localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder); }
      updateActionButtonsVisibility();
    }
  }
}

export function tickOrdersTimer() {
  if (isPausedForSettings() || callHook('isMinigameActive')) return;

  const currentSpeed = getCurrentSpeed();
  if (currentSpeed === 'no-orders') return;

  if (state.currentGameMode === 'turbo') {
    if (!state.currentActiveOrder) triggerRandomOrder();
    else if (state.currentTurboTimeLeft > 0) {
      state.currentTurboTimeLeft--;
      updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
    } else {
      const timedOutOrder = {
        name: state.currentActiveOrder.name,
        traits: Array.isArray(state.currentActiveOrder.traits) ? [...state.currentActiveOrder.traits] : []
      };
      state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
      playSound(SOUNDS.wrongOrder);
      recordStatEvent('order_skipped');
      const activeOrderCost = state.currentActiveOrder?.ids ? state.currentActiveOrder.ids.reduce((s, id) => s + (ITEM_PRICES[id] || 1), 0) : 10;
      const penalty = Math.round(activeOrderCost * Math.max(0.25, 1 - getCharmPenaltyDiscount()) * 100) / 100;
      if (state.currentGameMode !== 'sandbox') {
        state.playerMoney -= penalty;
        updateMoneyDisplay(penalty, false);
        recordStatEvent('penalty', { amount: penalty });
        recordStatEvent('money_spent', { amount: penalty });
      }
      showToast('You ran out of time!', `-$${penalty.toFixed(2)} penalty`, 'error', false);
      appendOrderLog({
        status: 'error',
        recipeName: timedOutOrder.name,
        clientTrait: formatCustomerTraitsLabel(timedOutOrder.traits),
        servedText: 'Nothing',
        servedItems: [],
        rewardText: 'Skipped'
      });
      state.currentActiveOrder = null;
      localStorage.removeItem(getModeKey('current_active_order'));
      triggerRandomOrder();
    }
    return;
  }

  if (currentSpeed === 'turbo') {
    if (!state.currentActiveOrder) triggerRandomOrder();
    else updateOrderWidgetsText(state.currentActiveOrder.name);
    return;
  }

  if (!state.currentActiveOrder) {
    if (state.timeUntilNextOrder > 0) {
      state.timeUntilNextOrder--;
      localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
      const w1 = document.getElementById('orderStatusText');
      if (w1) w1.innerHTML = `Next order in: <span>${formatTime(state.timeUntilNextOrder)}</span>`;
    } else {
      triggerRandomOrder();
    }
  } else {
    updateOrderWidgetsText(state.currentActiveOrder.name);
  }
}

export function initOrdersFeature() {
  loadCriticModifierState();
  if (
    state.currentGameMode !== 'sandbox' &&
    !(state.currentGameMode !== 'turbo' && getCurrentSpeed() === 'no-orders') &&
    state.criticModifierState.remainingOrders <= 0 &&
    state.criticCooldownOrdersLeft <= 0 &&
    localStorage.getItem(getModeKey('burger_critic_cooldown')) === null
  ) {
    state.criticCooldownOrdersLeft = rollCriticCooldownOrders();
    saveCriticCooldownState();
  }
  if (state.currentActiveOrder && getCurrentSpeed() !== 'no-orders') {
    if (state.currentGameMode === 'turbo') updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
    else updateOrderWidgetsText(state.currentActiveOrder.name);
    startIndecisiveDiceLoop();
  }
  updateCriticModifierBadge();
}

const closeCustomerTraitsModal = document.getElementById('closeCustomerTraitsModal');
if (closeCustomerTraitsModal) {
  closeCustomerTraitsModal.onclick = () => {
    playSound(SOUNDS.buttons);
    const modal = document.getElementById('customerTraitsModal');
    if (modal) { modal.classList.remove('open'); document.body.classList.remove('modal-open'); }
    positionMusicToast();
  };
}
