import {
  ITEM_IMAGES,
  DISPLAY_NAMES,
  REGULAR_RECIPES,
  CUSTOMER_TYPES,
  CRITIC_MODIFIERS
} from './config.js';
import {
  state,
  callHook,
  getModeKey,
  getOrderMultiplier,
  getTurboBaseDurationSeconds,
  getCurrentSpeed,
  saveStock,
  saveBurgerStack,
  updateMoneyDisplay,
  showToast
} from './state.js';
import { SOUNDS, playSound } from './audio.js';
import { isMinigamePausingTimers } from './minigames.js';

export let indecisiveDiceTimer = null;
export let activeCriticModifier = null;
export let criticCooldownRemaining = 0;

export function formatTime(seconds) {
  const sec = Math.max(0, Math.ceil(Number(seconds) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function getRandomTimeForSpeed(speed) {
  if (speed === 'slow') return 22 + Math.random() * 14;
  if (speed === 'medium') return 12 + Math.random() * 10;
  if (speed === 'fast') return 6 + Math.random() * 6;
  return 15;
}

export function loadCriticModifierState() {
  try {
    const rawMod = localStorage.getItem(getModeKey('burger_critic_modifier'));
    activeCriticModifier = rawMod ? JSON.parse(rawMod) : null;
  } catch (e) {
    activeCriticModifier = null;
  }
  const cdRaw = parseInt(localStorage.getItem(getModeKey('burger_critic_cooldown')) || '0', 10);
  criticCooldownRemaining = Number.isFinite(cdRaw) && cdRaw > 0 ? cdRaw : 0;
}

export function saveCriticModifierState() {
  if (activeCriticModifier) {
    localStorage.setItem(getModeKey('burger_critic_modifier'), JSON.stringify(activeCriticModifier));
  } else {
    localStorage.removeItem(getModeKey('burger_critic_modifier'));
  }
  localStorage.setItem(getModeKey('burger_critic_cooldown'), String(Math.max(0, criticCooldownRemaining)));
}

export function updateCriticModifierBadge() {
  const badge = document.getElementById('criticModifierBadge');
  if (!badge) return;
  if (state.currentActiveOrder?.customerType === 'critic' && activeCriticModifier) {
    badge.style.display = 'inline-flex';
    badge.innerText = `🧐 ${activeCriticModifier.name}`;
    badge.title = activeCriticModifier.desc || '';
  } else {
    badge.style.display = 'none';
    badge.innerText = '';
  }
}

export function updateOrderWidgetsText(orderName, timerText = null) {
  const topName = document.getElementById('topOrderName');
  const topTimer = document.getElementById('topOrderTimer');
  const miniName = document.getElementById('miniOrderName');
  const miniTimer = document.getElementById('miniOrderTimer');
  if (topName) topName.innerText = orderName || 'No active order';
  if (miniName) miniName.innerText = orderName || 'No active order';
  if (timerText !== null) {
    if (topTimer) topTimer.innerText = timerText;
    if (miniTimer) miniTimer.innerText = timerText;
  }
}

function rollCustomerType(speed) {
  if (speed === 'turbo') {
    const pool = ['impatient', 'indecisive', 'vip', 'capricious', 'critic'];
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const keys = Object.keys(CUSTOMER_TYPES);
  return keys[Math.floor(Math.random() * keys.length)];
}

export function triggerRandomOrder() {
  if (!Array.isArray(REGULAR_RECIPES) || REGULAR_RECIPES.length === 0) return;
  const recipe = REGULAR_RECIPES[Math.floor(Math.random() * REGULAR_RECIPES.length)];
  const speed = getCurrentSpeed();
  const customerKey = rollCustomerType(speed);
  const customerCfg = CUSTOMER_TYPES[customerKey] || CUSTOMER_TYPES.patient;

  loadCriticModifierState();
  if (customerKey === 'critic') {
    if (!activeCriticModifier && Array.isArray(CRITIC_MODIFIERS) && CRITIC_MODIFIERS.length > 0) {
      activeCriticModifier = CRITIC_MODIFIERS[Math.floor(Math.random() * CRITIC_MODIFIERS.length)];
    }
    criticCooldownRemaining = 2;
  } else if (criticCooldownRemaining > 0) {
    criticCooldownRemaining = Math.max(0, criticCooldownRemaining - 1);
    if (criticCooldownRemaining === 0) activeCriticModifier = null;
  }
  saveCriticModifierState();

  const baseReward = Math.max(12, (recipe.ids?.length || 4) * 3.5);
  const modRewardMult = customerKey === 'critic' && activeCriticModifier ? (activeCriticModifier.rewardMult || 1) : 1;
  const reward = Math.round(baseReward * (customerCfg.rewardMult || 1) * modRewardMult * 100) / 100;
  const penalty = Math.round(baseReward * 0.5 * (customerKey === 'critic' && activeCriticModifier ? (activeCriticModifier.fineMult || 1) : 1) * 100) / 100;

  state.currentActiveOrder = {
    name: recipe.name,
    category: recipe.category,
    requiredIds: Array.isArray(recipe.ids) ? [...recipe.ids] : [],
    customerType: customerKey,
    reward,
    penalty,
    createdAt: Date.now()
  };
  localStorage.setItem(getModeKey('current_active_order'), JSON.stringify(state.currentActiveOrder));

  if (state.currentGameMode === 'turbo') {
    state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
    updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
  } else {
    updateOrderWidgetsText(state.currentActiveOrder.name, '--:--');
  }

  updateCriticModifierBadge();
  startIndecisiveDiceLoop();
  callHook('updateActionButtonsVisibility');
  playSound(SOUNDS.newOrder);
  showToast('New Order!', `${customerCfg.badge} ${customerCfg.name}: ${recipe.name}`, 'info');
}

export function startIndecisiveDiceLoop() {
  stopIndecisiveDiceLoop();
  if (!state.currentActiveOrder || state.currentActiveOrder.customerType !== 'indecisive') return;
  indecisiveDiceTimer = setInterval(() => {
    if (isMinigamePausingTimers()) return;
    if (!state.currentActiveOrder || state.currentActiveOrder.customerType !== 'indecisive') {
      stopIndecisiveDiceLoop();
      return;
    }
    if (!Array.isArray(REGULAR_RECIPES) || REGULAR_RECIPES.length === 0) return;
    const nextRecipe = REGULAR_RECIPES[Math.floor(Math.random() * REGULAR_RECIPES.length)];
    state.currentActiveOrder.name = nextRecipe.name;
    state.currentActiveOrder.category = nextRecipe.category;
    state.currentActiveOrder.requiredIds = [...nextRecipe.ids];
    localStorage.setItem(getModeKey('current_active_order'), JSON.stringify(state.currentActiveOrder));
    updateOrderWidgetsText(state.currentActiveOrder.name);
    showToast('Indecisive Customer!', `Changed order to: ${nextRecipe.name}`, 'warning');
  }, 14000);
}

export function stopIndecisiveDiceLoop() {
  if (indecisiveDiceTimer !== null) {
    clearInterval(indecisiveDiceTimer);
    indecisiveDiceTimer = null;
  }
}

function getOrderMatchScore(currentBurger, requiredIds) {
  if (!Array.isArray(requiredIds) || requiredIds.length === 0) return 0;
  const builtIds = currentBurger.map(item => (item.isRaw && item.rawId ? item.rawId : item.id));
  if (builtIds.length === requiredIds.length && builtIds.every((id, i) => id === requiredIds[i])) {
    return 1;
  }
  const reqCounts = {};
  requiredIds.forEach(id => { reqCounts[id] = (reqCounts[id] || 0) + 1; });
  const builtCounts = {};
  builtIds.forEach(id => { builtCounts[id] = (builtCounts[id] || 0) + 1; });

  let matched = 0;
  Object.keys(reqCounts).forEach(id => {
    matched += Math.min(reqCounts[id], builtCounts[id] || 0);
  });
  const extraPenalty = Math.max(0, builtIds.length - requiredIds.length) * 0.5;
  return Math.max(0, (matched - extraPenalty) / requiredIds.length);
}

export function serveCurrentOrder() {
  if (!state.currentActiveOrder) {
    showToast('No active order!', 'Wait for a customer order first.', 'warning');
    return;
  }
  if (state.currentBurger.length === 0) {
    showToast('Empty burger!', 'Add ingredients before serving.', 'warning');
    return;
  }

  const order = state.currentActiveOrder;
  const customerCfg = CUSTOMER_TYPES[order.customerType] || CUSTOMER_TYPES.patient;
  const matchScore = getOrderMatchScore(state.currentBurger, order.requiredIds);
  const strictMode = order.customerType === 'critic' && activeCriticModifier?.id === 'strict_quality';
  const hasRawOrDirty = state.currentBurger.some(i => i.isRaw || i.isDirty);

  const glowBonusTotal = state.currentBurger.reduce((sum, item) => sum + (Number(item.glowBonus) || 0), 0);
  const tip = customerCfg.minTip + Math.random() * Math.max(0, (customerCfg.maxTip || 0) - (customerCfg.minTip || 0));

  const isSuccess = strictMode
    ? (matchScore >= 0.999 && !hasRawOrDirty)
    : (matchScore >= 0.7 && !hasRawOrDirty);

  state.currentBurger = [];
  saveBurgerStack();
  callHook('updateBurgerDisplay', false);

  state.currentActiveOrder = null;
  localStorage.removeItem(getModeKey('current_active_order'));
  stopIndecisiveDiceLoop();
  updateCriticModifierBadge();
  updateOrderWidgetsText('No active order', '--:--');

  const speed = getCurrentSpeed();
  if (state.currentGameMode === 'turbo') {
    state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
    triggerRandomOrder();
  } else if (speed !== 'no-orders') {
    state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
    localStorage.setItem(getModeKey('time_until_next_order'), String(state.timeUntilNextOrder));
  }

  if (isSuccess) {
    const mult = getOrderMultiplier();
    const payout = Math.round(((order.reward + tip) * mult + glowBonusTotal) * 100) / 100;
    if (state.currentGameMode !== 'sandbox') {
      state.playerMoney += payout;
      updateMoneyDisplay(payout, true);
    }
    callHook('trackQuestProgress', 'serve_orders', 1);
    playSound(SOUNDS.serve);
    showToast('Order Served!', `Earned $${payout.toFixed(2)} for ${order.name}!`, 'success');
  } else {
    const fine = Math.round((order.penalty || 10) * 100) / 100;
    if (state.currentGameMode !== 'sandbox') {
      state.playerMoney -= fine;
      updateMoneyDisplay(fine, false);
    }
    playSound(SOUNDS.wrongOrder);
    showToast('Order Rejected!', `Fined -$${fine.toFixed(2)} (${hasRawOrDirty ? 'raw/dirty ingredient' : 'wrong recipe'}).`, 'error');
  }

  callHook('updateActionButtonsVisibility');
}

export function updateOrdersTimer(dtSeconds) {
  if (isMinigamePausingTimers()) return;
  const dt = Math.max(0, Number(dtSeconds) || 0);
  if (dt <= 0) return;

  if (state.currentGameMode === 'turbo') {
    if (!state.currentActiveOrder) {
      triggerRandomOrder();
      return;
    }
    const customerCfg = CUSTOMER_TYPES[state.currentActiveOrder.customerType] || CUSTOMER_TYPES.patient;
    const speedDrainMult = (state.currentActiveOrder.customerType === 'critic' && activeCriticModifier?.id === 'speed_run') ? 1.35 : 1.0;
    const patienceMult = customerCfg.patienceMult || 1.0;
    state.currentTurboTimeLeft = Math.max(0, state.currentTurboTimeLeft - (dt * speedDrainMult) / Math.max(0.4, patienceMult));
    updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));

    if (state.currentTurboTimeLeft <= 0) {
      const fine = Math.round((state.currentActiveOrder.penalty || 12) * 100) / 100;
      if (state.currentGameMode !== 'sandbox') {
        state.playerMoney -= fine;
        updateMoneyDisplay(fine, false);
      }
      playSound(SOUNDS.wrongOrder);
      showToast('Time Out!', `Customer left! Fined -$${fine.toFixed(2)}.`, 'error');
      state.currentActiveOrder = null;
      localStorage.removeItem(getModeKey('current_active_order'));
      stopIndecisiveDiceLoop();
      updateCriticModifierBadge();
      state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
      triggerRandomOrder();
    }
    return;
  }

  const speed = getCurrentSpeed();
  if (speed === 'no-orders') return;

  if (!state.currentActiveOrder) {
    if (state.timeUntilNextOrder <= 0) {
      state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
    }
    state.timeUntilNextOrder = Math.max(0, state.timeUntilNextOrder - dt);
    localStorage.setItem(getModeKey('time_until_next_order'), String(state.timeUntilNextOrder));
    updateOrderWidgetsText('Waiting for order...', formatTime(state.timeUntilNextOrder));
    if (state.timeUntilNextOrder <= 0) {
      triggerRandomOrder();
    }
  }
}

export function getRecipeIngredientIcon(id) {
  return ITEM_IMAGES[id] || '';
}

export function getRecipeIngredientLabel(id) {
  return DISPLAY_NAMES[id] || id;
}
