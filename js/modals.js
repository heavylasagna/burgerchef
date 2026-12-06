import {
  ITEM_IMAGES,
  ITEM_PRICES,
  INGREDIENTS,
  SAUCES,
  SHOP_ITEMS,
  UPGRADES_CONFIG,
  REGULAR_RECIPES,
  SECRET_ACHIEVEMENTS,
  SIMPLE_QUESTS_POOL
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  getModeKey,
  saveUpgradesState,
  getUpgradeLevel,
  syncStationSlotArraysToTargetCount,
  getTurboBaseDurationSeconds,
  loadModeData,
  getCurrentSpeed,
  getQuestRewardMultiplier,
  saveStock,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  updateMoneyDisplay,
  updateMoneyPopupPosition,
  showToast,
  recordStatEvent,
  clearAllModesStats
} from './state.js';
import { SOUNDS, playSound, positionMusicToast } from './audio.js';
import {
  renderSauces,
  renderIngredientsMenu,
  updateBurgerDisplay,
  updateActionButtonsVisibility,
  setPutAwayMode
} from './assembly.js';
import {
  formatTime,
  getRandomTimeForSpeed,
  triggerRandomOrder,
  startIndecisiveDiceLoop,
  stopIndecisiveDiceLoop,
  loadCriticModifierState,
  updateCriticModifierBadge
} from './orders.js';

const ITEM_NAMES = {};
INGREDIENTS.forEach(i => { ITEM_NAMES[i.id] = i.name; });
SAUCES.forEach(s => { ITEM_NAMES[s.id] = s.name; });
SHOP_ITEMS.forEach(s => { if (!ITEM_NAMES[s.id]) ITEM_NAMES[s.id] = s.name; });

const SHOP_CATEGORIES = [
  { id: 'all', name: 'All', items: SHOP_ITEMS.map(i => i.id) },
  { id: 'bread', name: 'Bread', items: SHOP_ITEMS.filter(i => i.category === 'bread').map(i => i.id) },
  { id: 'patty', name: 'Patty', items: SHOP_ITEMS.filter(i => i.category === 'patty').map(i => i.id) },
  { id: 'vegetables', name: 'Vegetables', items: SHOP_ITEMS.filter(i => i.category === 'vegetables').map(i => i.id) },
  { id: 'protein', name: 'Protein', items: SHOP_ITEMS.filter(i => i.category === 'protein').map(i => i.id) },
  { id: 'sauce', name: 'Sauce', items: SHOP_ITEMS.filter(i => i.category === 'sauce').map(i => i.id) }
];

const ALL_ACHIEVEMENTS = SECRET_ACHIEVEMENTS.map(a => ({
  ...a,
  name: a.title || a.name || a.id
}));

const DAILY_QUEST_TEMPLATES = SIMPLE_QUESTS_POOL.map(q => ({
  ...q,
  baseReward: q.reward
}));

let selectedShopTab = 'all';
let selectedInventoryTab = 'all';
let shopQuantities = {};
let shopSearchQuery = '';
let inventorySearchQuery = '';
let selectedRecipeCategory = 'all';
let recipeSearchQuery = '';
let tutorialStep = 0;

export function getTutorialSteps() {
  const isMobile = window.innerWidth <= 900;
  return [
    { title: "Welcome! 🍔", text: "This is Burger Maker. Here you can create burgers, prepare ingredients, and serve customers.", targetSelector: "#centerStage", position: "right" },
    { title: "Burger Layers 📚", text: "Here you see the layers of your burger. You can change their order or remove them.", targetSelector: "#leftPanel", position: "right" },
    { title: "Ingredients 🥬", text: "Click an ingredient to add it to your burger. The number shows how many you have left.", targetSelector: "#rightPanel", position: "left" },
    { title: "Sauces 🫙", text: "Add sauces for extra flavor! Some recipes require them.", targetSelector: isMobile ? "#mobileSaucesGroup" : "#desktopSaucesGroup", position: "top" },
    { title: "Stations 🔥🔪🚿", text: "Switch between Assembly, Grill, Cutting Board, and Sink to cook, slice, and wash ingredients.", targetSelector: "#screenSwitcher", position: "bottom" },
    { title: "Burger Recipes 📋", text: "Check recipes to see what ingredients each burger needs.", targetSelector: "#openRecipesBtn", position: "top" },
    { title: "Shop 🏬", text: "Buy ingredients and upgrades when you run low or want better equipment.", targetSelector: "#openShopBtn", position: "top" },
    { title: "Backpack 🎒", text: "View your current stock of ingredients and upgrades.", targetSelector: "#openInventoryBtn", position: "top" },
    { title: "Achievements 🏆", text: "Earn achievements and rewards by completing special milestones.", targetSelector: "#openAchievementsBtn", position: "top" },
    { title: "Daily Quests 🎯", text: "Complete daily quests for bonus money!", targetSelector: "#openQuestsBtn", position: "top" },
    { title: "Squeeze ✊", text: "Press Squeeze to compact tall burgers.", targetSelector: "#squeezeBtn", position: "top" },
    { title: "Eat 🍔", text: "Eat your burger if you just want to enjoy it!", targetSelector: "#eatBtn", position: "top" },
    { title: "Reset 🗑️", text: "Clear the burger and return its ingredients to your stock.", targetSelector: "#resetBtn", position: "top" },
    { title: "Save PNG 💾", text: "Save a picture of your burger to your device.", targetSelector: "#downloadPngBtn", position: "top" },
    { title: "Settings ⚙️", text: "Change sound, theme, game mode, order speed, or replay this tutorial.", targetSelector: "#openSettingsBtn", position: "top" }
  ];
}

export function getActiveTutorialTarget() {
  const overlay = document.getElementById('tutorialOverlay');
  if (!overlay || !overlay.classList.contains('active')) return null;
  const steps = getTutorialSteps();
  const step = steps[tutorialStep];
  if (!step) return null;
  return document.querySelector(step.targetSelector);
}

export function positionTutorialElements(target) {
  const spotlight = document.getElementById('tutorialSpotlight');
  const tooltip = document.getElementById('tutorialTooltip');
  if (!target || !spotlight || !tooltip) return;

  if (window.innerWidth <= 900) {
    spotlight.style.display = 'none';
    tooltip.style.position = 'relative';
    tooltip.style.top = 'auto';
    tooltip.style.left = 'auto';
    tooltip.style.width = '90%';
    tooltip.style.maxWidth = '380px';
    return;
  }

  spotlight.style.display = 'block';
  tooltip.style.position = 'fixed';
  const rect = target.getBoundingClientRect();
  const pad = 6;
  spotlight.style.top = `${Math.max(4, rect.top - pad)}px`;
  spotlight.style.left = `${Math.max(4, rect.left - pad)}px`;
  spotlight.style.width = `${rect.width + pad * 2}px`;
  spotlight.style.height = `${rect.height + pad * 2}px`;

  const step = getTutorialSteps()[tutorialStep];
  const pref = step?.position || 'top';
  const tRect = tooltip.getBoundingClientRect();
  let top = rect.top - tRect.height - 14;
  let left = rect.left + rect.width / 2 - tRect.width / 2;

  if (pref === 'right') {
    top = rect.top + rect.height / 2 - tRect.height / 2;
    left = rect.right + 16;
  } else if (pref === 'left') {
    top = rect.top + rect.height / 2 - tRect.height / 2;
    left = rect.left - tRect.width - 16;
  } else if (pref === 'bottom') {
    top = rect.bottom + 14;
  }

  top = Math.max(12, Math.min(window.innerHeight - tRect.height - 12, top));
  left = Math.max(12, Math.min(window.innerWidth - tRect.width - 12, left));
  tooltip.style.top = `${top}px`;
  tooltip.style.left = `${left}px`;
}

export function startTutorial() {
  const overlay = document.getElementById('tutorialOverlay');
  if (!overlay) return;
  tutorialStep = 0;
  overlay.classList.add('active');
  document.body.classList.add('tutorial-active');
  renderTutorialStep();
}

export function endTutorial() {
  const overlay = document.getElementById('tutorialOverlay');
  if (overlay) overlay.classList.remove('active');
  document.body.classList.remove('tutorial-active');
  localStorage.setItem('burger_tutorial_completed', 'true');
  positionMusicToast();
}

function renderTutorialStep() {
  const steps = getTutorialSteps();
  const step = steps[tutorialStep];
  if (!step) return;

  const titleEl = document.getElementById('tutorialTitle');
  const textEl = document.getElementById('tutorialText');
  const indEl = document.getElementById('tutorialStepIndicator');
  const prevBtn = document.getElementById('tutorialPrevBtn');
  const nextBtn = document.getElementById('tutorialNextBtn');

  if (titleEl) titleEl.innerText = step.title;
  if (textEl) textEl.innerText = step.text;
  if (indEl) indEl.innerText = `${tutorialStep + 1} / ${steps.length}`;
  if (prevBtn) prevBtn.disabled = tutorialStep === 0;
  if (nextBtn) nextBtn.innerText = tutorialStep === steps.length - 1 ? 'Finish' : 'Next';

  const target = document.querySelector(step.targetSelector);
  if (target) {
    positionTutorialElements(target);
  }
}

export function showWelcomeModalIfNeeded() {
  if (localStorage.getItem('burger_tutorial_completed')) return;
  const welcomeModal = document.getElementById('welcomeModal');
  if (!welcomeModal) return;
  welcomeModal.classList.add('open');
  document.body.classList.add('modal-open');

  document.getElementById('welcomeNoBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    localStorage.setItem('burger_tutorial_completed', 'true');
    welcomeModal.classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) document.body.classList.remove('modal-open');
    positionMusicToast();
  });

  document.getElementById('welcomeYesBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    welcomeModal.classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) document.body.classList.remove('modal-open');
    startTutorial();
  });
}

function getTodayGmt5Key() {
  const nowGmt5 = new Date(Date.now() + 5 * 3600 * 1000);
  return `${nowGmt5.getUTCFullYear()}-${String(nowGmt5.getUTCMonth() + 1).padStart(2, '0')}-${String(nowGmt5.getUTCDate()).padStart(2, '0')}`;
}

export function updateQuestsResetTimer() {
  const el = document.getElementById('questsResetTimer');
  if (!el) return;
  const now = new Date();
  const nowGmt5 = new Date(Date.now() + 5 * 3600 * 1000);
  const nextMidnightGmt5 = new Date(Date.UTC(nowGmt5.getUTCFullYear(), nowGmt5.getUTCMonth(), nowGmt5.getUTCDate() + 1, 0, 0, 0));
  const nextMidnightLocalMs = nextMidnightGmt5.getTime() - 5 * 3600 * 1000;
  const diffSec = Math.max(0, Math.floor((nextMidnightLocalMs - now.getTime()) / 1000));
  const h = Math.floor(diffSec / 3600).toString().padStart(2, '0');
  const m = Math.floor((diffSec % 3600) / 60).toString().padStart(2, '0');
  const s = (diffSec % 60).toString().padStart(2, '0');
  el.innerText = `${h}:${m}:${s}`;
}

function generateDailyQuestsForToday() {
  const todayKey = getTodayGmt5Key();
  const mult = getQuestRewardMultiplier();
  const shuffled = [...DAILY_QUEST_TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 3);
  return {
    dateKey: todayKey,
    quests: shuffled.map((tpl, idx) => ({
      id: `${tpl.id}_${todayKey}_${idx}`,
      type: tpl.type,
      title: tpl.title,
      target: tpl.target,
      progress: 0,
      reward: Math.max(10, Math.round((tpl.baseReward ?? 5) * mult)),
      completed: false,
      claimed: false
    }))
  };
}

function ensureDailyQuestsInitialized() {
  const todayKey = getTodayGmt5Key();
  if (!state.dailyQuestsData || state.dailyQuestsData.dateKey !== todayKey || !Array.isArray(state.dailyQuestsData.quests)) {
    state.dailyQuestsData = generateDailyQuestsForToday();
    localStorage.setItem(getModeKey('burger_daily_quests'), JSON.stringify(state.dailyQuestsData));
  }
}

export function updateQuestsBadge() {
  ensureDailyQuestsInitialized();
  const badge = document.getElementById('questsBadge');
  if (!badge) return;
  const hasUnclaimed = state.dailyQuestsData.quests.some(q => q.completed && !q.claimed);
  badge.style.display = hasUnclaimed ? 'block' : 'none';
}
registerHook('updateQuestsBadge', updateQuestsBadge);

export function trackQuestProgress(type, amount = 1) {
  if (state.currentGameMode === 'sandbox') return;
  ensureDailyQuestsInitialized();
  let changed = false;
  state.dailyQuestsData.quests.forEach(q => {
    if (q.type === type && !q.claimed) {
      q.progress = Math.min(q.target, (q.progress || 0) + amount);
      if (q.progress >= q.target) q.completed = true;
      changed = true;
    }
  });
  if (changed) {
    localStorage.setItem(getModeKey('burger_daily_quests'), JSON.stringify(state.dailyQuestsData));
    updateQuestsBadge();
    if (document.getElementById('questsModal')?.classList.contains('open')) renderQuestsModal();
  }
}
registerHook('trackQuestProgress', trackQuestProgress);

window.claimQuestReward = function (questId) {
  if (state.currentGameMode === 'sandbox') return;
  ensureDailyQuestsInitialized();
  const quest = state.dailyQuestsData.quests.find(q => q.id === questId);
  if (!quest || !quest.completed || quest.claimed) return;
  quest.claimed = true;
  state.playerMoney += quest.reward;
  recordStatEvent('money_earned', { amount: quest.reward });
  recordStatEvent('bonus', { amount: quest.reward });
  updateMoneyDisplay(quest.reward, true);
  localStorage.setItem(getModeKey('burger_daily_quests'), JSON.stringify(state.dailyQuestsData));
  playSound(SOUNDS.complete);
  showToast('Quest Reward Claimed!', `+$${quest.reward.toFixed(2)}`, 'success');
  updateQuestsBadge();
  renderQuestsModal();
};

export function renderQuestsModal() {
  ensureDailyQuestsInitialized();
  updateQuestsResetTimer();
  const body = document.getElementById('questsListBody');
  if (!body) return;
  body.innerHTML = '';

  if (state.currentGameMode === 'sandbox') {
    body.innerHTML = `<div style="text-align:center; padding:30px; opacity:0.7;">Daily quests are disabled in Sandbox mode.</div>`;
    return;
  }

  state.dailyQuestsData.quests.forEach(q => {
    const pct = Math.min(100, Math.round(((q.progress || 0) / q.target) * 100));
    const progText = q.type === 'earn_money'
      ? `$${Math.min(q.target, q.progress || 0).toFixed(0)} / $${q.target}`
      : `${Math.min(q.target, q.progress || 0)} / ${q.target}`;

    const card = document.createElement('div');
    card.className = `quest-card ${q.completed ? 'completed' : ''}`;
    card.innerHTML = `
      <div class="quest-header">
        <span class="quest-title">${q.title}</span>
        <span class="quest-reward">+$${q.reward.toFixed(2)}</span>
      </div>
      <div class="quest-progress-info">
        <span>Progress</span>
        <span>${progText} (${pct}%)</span>
      </div>
      <div class="quest-progress-track">
        <div class="quest-progress-fill" style="width:${pct}%"></div>
      </div>
      <button class="btn-claim-reward" ${(!q.completed || q.claimed) ? 'disabled' : ''} onclick="window.claimQuestReward('${q.id}')">
        ${q.claimed ? 'Claimed ✓' : (q.completed ? 'Claim Reward' : 'In Progress')}
      </button>
    `;
    body.appendChild(card);
  });
}

export function updateAchievementsBadge() {
  const badge = document.getElementById('achievementsBadge');
  if (!badge) return;
  const hasNew = Object.keys(state.unlockedAchievements).some(id => state.unlockedAchievements[id] === 'new');
  badge.style.display = hasNew ? 'block' : 'none';
}

export function renderAchievementsModal() {
  const list = document.getElementById('achievementsList');
  if (!list) return;
  list.innerHTML = '';

  ALL_ACHIEVEMENTS.forEach(ach => {
    const unlocked = Boolean(state.unlockedAchievements[ach.id]);
    const item = document.createElement('div');
    item.className = `achievement-item ${unlocked ? '' : 'locked'}`;
    item.style.opacity = unlocked ? '1' : '0.45';
    item.innerHTML = `
      <div>
        <h4 style="font-size:0.85rem; color:var(--accent-color);">${unlocked ? '🏆 ' : '🔒 '}${ach.name}</h4>
        <p style="font-size:0.75rem; opacity:0.8;">${unlocked ? ach.desc : 'Secret recipe achievement'}</p>
      </div>
    `;
    list.appendChild(item);
  });
}

export function updatePinnedWidget() {
  const widget = document.getElementById('pinnedRecipeWidget');
  const titleEl = document.getElementById('pinnedRecipeTitleText');
  const container = document.getElementById('pinnedIngredientsContainer');
  if (!widget || !container) return;

  if (!state.pinnedBurger) {
    widget.classList.remove('active');
    container.innerHTML = '';
    updateMoneyPopupPosition();
    return;
  }

  widget.classList.add('active');
  if (titleEl) titleEl.innerText = state.pinnedBurger.name;
  container.innerHTML = '';
  (state.pinnedBurger.ids || []).forEach(id => {
    const img = document.createElement('img');
    img.src = ITEM_IMAGES[id] || '';
    img.alt = ITEM_NAMES[id] || id;
    container.appendChild(img);
  });
  updateMoneyPopupPosition();
}

window.togglePinRecipe = function (recipeName) {
  playSound(SOUNDS.buttons);
  if (state.pinnedBurger && state.pinnedBurger.name === recipeName) {
    state.pinnedBurger = null;
    localStorage.removeItem('pinned_burger');
  } else {
    const allRecs = [...REGULAR_RECIPES, ...ALL_ACHIEVEMENTS.filter(a => a.ids && a.ids.length > 0)];
    const found = allRecs.find(r => r.name === recipeName);
    if (found) {
      state.pinnedBurger = { name: found.name, ids: found.ids };
      localStorage.setItem('pinned_burger', JSON.stringify(state.pinnedBurger));
    }
  }
  updatePinnedWidget();
  renderRecipesModal();
};

window.switchRecipeCategory = function (catId, scrollPos = 0) {
  selectedRecipeCategory = catId;
  renderRecipesModal();
  const tabsEl = document.querySelector('#cat-tabs-switchRecipeCategory');
  if (tabsEl) tabsEl.scrollLeft = scrollPos;
};

export function renderRecipesModal() {
  const body = document.getElementById('recipesModalBody');
  if (!body) return;

  const existingTabs = body.parentElement.querySelector('.recipe-tabs');
  if (existingTabs) existingTabs.remove();

  const tabsDiv = document.createElement('div');
  tabsDiv.className = 'recipe-tabs';
  tabsDiv.id = 'cat-tabs-switchRecipeCategory';
  const cats = [
    { id: 'all', name: 'All' },
    { id: 'regular', name: 'Regular' },
    { id: 'secret', name: 'Secret' }
  ];
  cats.forEach(c => {
    const tab = document.createElement('div');
    tab.className = `recipe-tab ${selectedRecipeCategory === c.id ? 'active' : ''}`;
    tab.innerText = c.name;
    tab.onclick = () => window.switchRecipeCategory(c.id, tabsDiv.scrollLeft);
    tabsDiv.appendChild(tab);
  });
  body.parentElement.insertBefore(tabsDiv, body);

  let searchInput = body.parentElement.querySelector('#recipeSearchInput');
  if (!searchInput) {
    searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.id = 'recipeSearchInput';
    searchInput.className = 'modal-search-input';
    searchInput.placeholder = 'Search recipes or ingredients...';
    searchInput.value = recipeSearchQuery;
    searchInput.oninput = (e) => {
      recipeSearchQuery = e.target.value.trim().toLowerCase();
      renderRecipesContent(body);
    };
    body.parentElement.insertBefore(searchInput, body);
  } else {
    searchInput.value = recipeSearchQuery;
  }

  renderRecipesContent(body);
}

function renderRecipesContent(body) {
  body.innerHTML = '';
  const secretWithRecipes = ALL_ACHIEVEMENTS.filter(a => a.ids && a.ids.length > 0);
  let items = [];

  if (selectedRecipeCategory === 'all') {
    items = [
      ...REGULAR_RECIPES.map(r => ({ ...r, isSecret: false, unlocked: true })),
      ...secretWithRecipes.map(a => ({ ...a, isSecret: true, unlocked: Boolean(state.unlockedAchievements[a.id]) }))
    ];
  } else if (selectedRecipeCategory === 'regular') {
    items = REGULAR_RECIPES.map(r => ({ ...r, isSecret: false, unlocked: true }));
  } else {
    items = secretWithRecipes.map(a => ({ ...a, isSecret: true, unlocked: Boolean(state.unlockedAchievements[a.id]) }));
  }

  if (recipeSearchQuery) {
    items = items.filter(item => {
      const nameMatch = (item.name || '').toLowerCase().includes(recipeSearchQuery);
      const ingMatch = (item.ids || []).some(id => (ITEM_NAMES[id] || id).toLowerCase().includes(recipeSearchQuery));
      return nameMatch || ingMatch;
    });
  }

  items.forEach(item => {
    const isLocked = item.isSecret && !item.unlocked;
    const isPinned = Boolean(state.pinnedBurger && state.pinnedBurger.name === item.name);
    const card = document.createElement('div');
    card.className = `recipe-card ${isLocked ? 'locked' : ''}`;

    const visualHtml = (item.ids || []).map(id =>
      `<img src="${ITEM_IMAGES[id] || ''}" alt="${ITEM_NAMES[id] || id}" title="${ITEM_NAMES[id] || id}">`
    ).join('');

    card.innerHTML = `
      <div class="recipe-info">
        <h4>${item.name} ${item.isSecret ? '✨' : ''}</h4>
        <div class="recipe-visual">${visualHtml}</div>
      </div>
      <button class="btn-pin ${isPinned ? 'pinned' : ''}" onclick="window.togglePinRecipe('${item.name.replace(/'/g, "\\'")}')">
        ${isPinned ? '📌' : '📍'}
      </button>
    `;
    body.appendChild(card);
  });
}

function getUpgradeCost(upgradeKey, currentLevel) {
  const cfg = UPGRADES_CONFIG[upgradeKey];
  if (!cfg || currentLevel >= cfg.maxLevel) return null;
  if (cfg.prices && cfg.prices[currentLevel + 1] !== undefined) {
    return cfg.prices[currentLevel + 1];
  }
  const base = cfg.baseCost ?? 100;
  return Math.round(base * Math.pow(1.8, currentLevel));
}

function getUpgradeDescription(cfg, level) {
  if (cfg.descriptions && cfg.descriptions[level]) return cfg.descriptions[level];
  return cfg.desc || '';
}

function renderUpgradeDots(level, maxLevel) {
  let html = '<span class="upgrade-dots">';
  for (let i = 0; i < maxLevel; i++) {
    html += `<span class="upgrade-dot ${i < level ? 'filled' : ''}"></span>`;
  }
  html += '</span>';
  return html;
}

window.buyUpgrade = function (upgradeKey) {
  const cfg = UPGRADES_CONFIG[upgradeKey];
  if (!cfg) return;
  const currentLv = getUpgradeLevel(upgradeKey);
  if (currentLv >= cfg.maxLevel) return;

  const cost = getUpgradeCost(upgradeKey, currentLv);
  if (state.currentGameMode !== 'sandbox' && state.playerMoney < cost) {
    playSound(SOUNDS.wrongOrder);
    showToast('Not enough money!', '', 'error');
    return;
  }

  if (state.currentGameMode !== 'sandbox') {
    state.playerMoney -= cost;
    updateMoneyDisplay(cost, false);
    recordStatEvent('money_spent', { amount: cost });
  }
  state.upgradesLevels[upgradeKey] = currentLv + 1;
  recordStatEvent('upgrade_purchased', { upgradeId: upgradeKey, qty: 1 });
  saveUpgradesState();
  syncStationSlotArraysToTargetCount();
  saveGrillState();
  saveBoardState();
  saveSinkState();

  playSound(SOUNDS.buy);
  showToast('Upgrade Purchased!', `${cfg.name} Lv.${currentLv + 1}`, 'success');
  renderShopModal();
};

window.downgradeUpgradeSandbox = function (upgradeKey) {
  if (state.currentGameMode !== 'sandbox') return;
  const currentLv = getUpgradeLevel(upgradeKey);
  if (currentLv <= 0) return;
  state.upgradesLevels[upgradeKey] = currentLv - 1;
  saveUpgradesState();
  syncStationSlotArraysToTargetCount();
  saveGrillState();
  saveBoardState();
  saveSinkState();
  playSound(SOUNDS.buttons);
  renderShopModal();
};

window.switchShopTab = function (tabName) {
  selectedShopTab = tabName;
  document.querySelectorAll('#shopTabs .recipe-tab').forEach(t => {
    t.classList.toggle('active', t.innerText.toLowerCase() === tabName || (tabName === 'all' && t.innerText === 'All'));
  });
  renderShopModal();
};

function getShopFilteredIds() {
  const allShopIds = Object.keys(ITEM_PRICES).filter(id => ITEM_PRICES[id] > 0);
  if (selectedShopTab === 'all') return allShopIds;
  const cat = SHOP_CATEGORIES.find(c => c.id === selectedShopTab);
  if (!cat || !cat.items) return allShopIds;
  return allShopIds.filter(id => cat.items.includes(id));
}

export function updateShopBalanceHeader() {
  const btn = document.getElementById('shopBuyAllBtn');
  if (!btn) return;
  if (state.currentGameMode === 'sandbox') {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = 'inline-block';

  let total = 0;
  Object.entries(shopQuantities).forEach(([id, qty]) => {
    const q = parseInt(qty, 10) || 0;
    if (q > 0 && ITEM_PRICES[id]) {
      total += ITEM_PRICES[id] * q;
    }
  });
  btn.innerText = `Buy All ($${total.toFixed(2)})`;
  btn.disabled = total <= 0 || state.playerMoney < total;
}
registerHook('updateShopBalanceHeader', updateShopBalanceHeader);

window.adjustShopQty = function (id, delta) {
  const cur = parseInt(shopQuantities[id], 10) || 0;
  const next = Math.max(0, cur + delta);
  if (next === 0) delete shopQuantities[id];
  else shopQuantities[id] = next;
  renderShopModal();
};

window.onShopQtyInput = function (id, rawVal) {
  const cleaned = parseInt(rawVal, 10);
  if (isNaN(cleaned) || cleaned <= 0) delete shopQuantities[id];
  else shopQuantities[id] = cleaned;
  updateShopBalanceHeader();
};

window.buySingleShopItem = function (id) {
  const price = ITEM_PRICES[id];
  if (!price) return;
  const qty = Math.max(1, parseInt(shopQuantities[id], 10) || 1);
  const totalCost = price * qty;

  if (state.currentGameMode !== 'sandbox' && state.playerMoney < totalCost) {
    playSound(SOUNDS.wrongOrder);
    showToast('Not enough money!', '', 'error');
    return;
  }

  if (state.currentGameMode !== 'sandbox') {
    state.playerMoney -= totalCost;
    updateMoneyDisplay(totalCost, false);
    recordStatEvent('money_spent', { amount: totalCost });
  }
  state.ingredientStock[id] = (state.ingredientStock[id] ?? 0) + qty;
  recordStatEvent('item_purchased', { itemId: id, qty });
  saveStock();
  delete shopQuantities[id];

  playSound(SOUNDS.buy);
  showToast('Purchased!', `${ITEM_NAMES[id] || id} x${qty}`, 'success');
  renderIngredientsMenu();
  renderShopModal();
};

window.buyAllSelectedShopItems = function () {
  let totalCost = 0;
  const purchases = [];
  Object.entries(shopQuantities).forEach(([id, qty]) => {
    const q = parseInt(qty, 10) || 0;
    const price = ITEM_PRICES[id];
    if (q > 0 && price) {
      totalCost += q * price;
      purchases.push({ id, qty: q, cost: q * price });
    }
  });
  if (purchases.length === 0) return;

  if (state.currentGameMode !== 'sandbox' && state.playerMoney < totalCost) {
    playSound(SOUNDS.wrongOrder);
    showToast('Not enough money!', '', 'error');
    return;
  }

  if (state.currentGameMode !== 'sandbox') {
    state.playerMoney -= totalCost;
    updateMoneyDisplay(totalCost, false);
    recordStatEvent('money_spent', { amount: totalCost });
  }
  purchases.forEach(p => {
    state.ingredientStock[p.id] = (state.ingredientStock[p.id] ?? 0) + p.qty;
    recordStatEvent('item_purchased', { itemId: p.id, qty: p.qty });
  });
  saveStock();
  shopQuantities = {};

  playSound(SOUNDS.buy);
  showToast('All Items Purchased!', `Total: $${totalCost.toFixed(2)}`, 'success');
  renderIngredientsMenu();
  renderShopModal();
};

export function renderShopModal() {
  const body = document.getElementById('shopModalBody');
  if (!body) return;

  let searchInput = body.parentElement.querySelector('#shopSearchInput');
  if (!searchInput) {
    searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.id = 'shopSearchInput';
    searchInput.className = 'modal-search-input';
    searchInput.placeholder = 'Search shop...';
    searchInput.value = shopSearchQuery;
    searchInput.oninput = (e) => {
      shopSearchQuery = e.target.value.trim().toLowerCase();
      renderShopContent(body);
    };
    body.parentElement.insertBefore(searchInput, body);
  } else {
    searchInput.value = shopSearchQuery;
  }

  renderShopContent(body);
  updateShopBalanceHeader();
}

function renderShopContent(body) {
  body.innerHTML = '';

  if (selectedShopTab === 'upgrades') {
    Object.entries(UPGRADES_CONFIG).forEach(([key, cfg]) => {
      const descText = getUpgradeDescription(cfg, getUpgradeLevel(key));
      if (shopSearchQuery && !cfg.name.toLowerCase().includes(shopSearchQuery) && !descText.toLowerCase().includes(shopSearchQuery)) return;
      const lv = getUpgradeLevel(key);
      const isMax = lv >= cfg.maxLevel;
      const cost = getUpgradeCost(key, lv);
      const card = document.createElement('div');
      card.className = 'shop-item-card';
      card.innerHTML = `
        <div class="shop-item-info">
          <div class="upgrade-emoji-icon">${cfg.icon || '⚡'}</div>
          <div class="shop-item-details">
            <h4>${cfg.name} ${renderUpgradeDots(lv, cfg.maxLevel)}</h4>
            <p class="upgrade-desc-text">${descText}</p>
          </div>
        </div>
        <div class="shop-buy-group">
          ${state.currentGameMode === 'sandbox' && lv > 0 ? `<button class="btn-downgrade-sandbox" onclick="window.downgradeUpgradeSandbox('${key}')">−</button>` : ''}
          ${isMax
            ? `<span class="upgrade-max-box maxed">MAX</span>`
            : `<button class="upgrade-action-btn" onclick="window.buyUpgrade('${key}')">$${cost}</button>`}
        </div>
      `;
      body.appendChild(card);
    });
    return;
  }

  const ids = getShopFilteredIds().filter(id => {
    if (!shopSearchQuery) return true;
    return (ITEM_NAMES[id] || id).toLowerCase().includes(shopSearchQuery);
  });

  ids.forEach(id => {
    const price = ITEM_PRICES[id];
    const qty = parseInt(shopQuantities[id], 10) || 0;
    const lineTotal = price * (qty > 0 ? qty : 1);
    const card = document.createElement('div');
    card.className = 'shop-item-card';
    card.innerHTML = `
      <div class="shop-item-info">
        <img src="${ITEM_IMAGES[id] || ''}" alt="${ITEM_NAMES[id] || id}">
        <div class="shop-item-details">
          <h4>${ITEM_NAMES[id] || id}</h4>
          <p>$${price.toFixed(2)} each</p>
        </div>
      </div>
      <div class="shop-buy-group">
        <button class="shop-qty-btn" onclick="window.adjustShopQty('${id}', -1)">−</button>
        <input type="number" class="shop-qty-input" min="0" value="${qty}" oninput="window.onShopQtyInput('${id}', this.value)">
        <button class="shop-qty-btn" onclick="window.adjustShopQty('${id}', 1)">+</button>
        <span class="shop-total-price">$${lineTotal.toFixed(2)}</span>
        <button class="btn-buy" onclick="window.buySingleShopItem('${id}')">Buy</button>
      </div>
    `;
    body.appendChild(card);
  });
}

window.switchInventoryTab = function (tabName) {
  selectedInventoryTab = tabName;
  document.querySelectorAll('#inventoryTabs .recipe-tab').forEach(t => {
    t.classList.toggle('active', t.innerText.toLowerCase() === tabName || (tabName === 'all' && t.innerText === 'All'));
  });
  renderInventoryModal();
};

export function renderInventoryModal() {
  const body = document.getElementById('inventoryModalBody');
  if (!body) return;

  let searchInput = body.parentElement.querySelector('#inventorySearchInput');
  if (!searchInput) {
    searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.id = 'inventorySearchInput';
    searchInput.className = 'modal-search-input';
    searchInput.placeholder = 'Search backpack...';
    searchInput.value = inventorySearchQuery;
    searchInput.oninput = (e) => {
      inventorySearchQuery = e.target.value.trim().toLowerCase();
      renderInventoryContent(body);
    };
    body.parentElement.insertBefore(searchInput, body);
  } else {
    searchInput.value = inventorySearchQuery;
  }

  renderInventoryContent(body);
}

function renderInventoryContent(body) {
  body.innerHTML = '';

  if (selectedInventoryTab === 'upgrades') {
    Object.entries(UPGRADES_CONFIG).forEach(([key, cfg]) => {
      const descText = getUpgradeDescription(cfg, getUpgradeLevel(key));
      if (inventorySearchQuery && !cfg.name.toLowerCase().includes(inventorySearchQuery)) return;
      const lv = getUpgradeLevel(key);
      const card = document.createElement('div');
      card.className = 'inventory-item-card';
      card.innerHTML = `
        <div class="inventory-item-info">
          <div class="upgrade-emoji-icon">${cfg.icon || '⚡'}</div>
          <div class="inventory-item-details">
            <h4>${cfg.name}</h4>
            <p class="upgrade-desc-text">${descText}</p>
          </div>
        </div>
        <div class="inventory-right-group">
          <span class="upgrade-level-badge">Lv. ${lv}/${cfg.maxLevel}</span>
        </div>
      `;
      body.appendChild(card);
    });
    return;
  }

  const catObj = SHOP_CATEGORIES.find(c => c.id === selectedInventoryTab);
  const allIds = Object.keys(ITEM_NAMES);
  const filtered = allIds.filter(id => {
    if (selectedInventoryTab !== 'all' && catObj && Array.isArray(catObj.items) && !catObj.items.includes(id)) return false;
    if (inventorySearchQuery && !(ITEM_NAMES[id] || id).toLowerCase().includes(inventorySearchQuery)) return false;
    return true;
  });

  filtered.forEach(id => {
    const count = state.ingredientStock[id] ?? 0;
    const isDirty = (state.dirtyStock[id] ?? 0) >= count && count > 0;
    const isGlowing = (state.glowingStock[id] ?? 0) > 0;
    const card = document.createElement('div');
    card.className = 'inventory-item-card';
    card.innerHTML = `
      <div class="inventory-item-info">
        <img src="${ITEM_IMAGES[id] || ''}" alt="${ITEM_NAMES[id] || id}" class="${isDirty ? 'unwashed-filter' : ''} ${isGlowing ? 'orange-glow-item' : ''}">
        <div class="inventory-item-details">
          <h4>${ITEM_NAMES[id] || id}</h4>
        </div>
      </div>
      <div class="inventory-right-group">
        <span class="inventory-count-badge">${state.currentGameMode === 'sandbox' ? '∞' : `x${count}`}</span>
      </div>
    `;
    body.appendChild(card);
  });
}

export function applyGameMode(mode) {
  const prevMode = state.currentGameMode;
  state.currentGameMode = mode;
  localStorage.setItem('burger_game_mode', mode);
  document.body.classList.toggle('turbo-mode', mode === 'turbo');

  loadModeData();
  loadCriticModifierState();
  if (prevMode !== mode) {
    shopQuantities = {};
  }

  document.querySelectorAll('#gameModeButtonsRow button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const speedGrid = document.getElementById('speedButtonsGrid');
  if (speedGrid) {
    speedGrid.classList.toggle('disabled', mode === 'turbo' || mode === 'sandbox');
    const activeSpeed = getCurrentSpeed();
    speedGrid.querySelectorAll('.speed-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.speed === activeSpeed);
    });
  }

  if (mode === 'turbo' && !state.currentActiveOrder) {
    state.currentTurboTimeLeft = getTurboBaseDurationSeconds();
    triggerRandomOrder();
  } else if (state.currentActiveOrder && getCurrentSpeed() !== 'no-orders') {
    if (mode === 'turbo') {
      updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
    } else {
      updateOrderWidgetsText(state.currentActiveOrder.name);
    }
    startIndecisiveDiceLoop();
  } else {
    stopIndecisiveDiceLoop();
  }

  ensureDailyQuestsInitialized();
  updateQuestsBadge();
  updateMoneyDisplay();
  renderSauces();
  renderIngredientsMenu();
  updateBurgerDisplay(false);
  updateActionButtonsVisibility();
  updateCriticModifierBadge();
  callHook('checkTurboBankruptcyIfNeeded');
}

function updateOrderWidgetsText(orderName, timerText = '') {
  callHook('updateOrderWidgetsText', orderName, timerText);
}

function hardResetGameData() {
  if (!confirm('⚠️ Reset ALL game data across all modes?')) return;
  playSound(SOUNDS.trash);

  const keysToKeep = ['burger_theme', 'burger_volume', 'burger_music_volume', 'burger_minigames_enabled', 'burger_tutorial_completed'];
  const preserved = {};
  keysToKeep.forEach(k => {
    const val = localStorage.getItem(k);
    if (val !== null) preserved[k] = val;
  });

  localStorage.clear();
  Object.entries(preserved).forEach(([k, v]) => localStorage.setItem(k, v));
  clearAllModesStats();

  state.unlockedAchievements = {};
  state.pinnedBurger = null;
  state.currentGameMode = 'casual';
  state.modeSpeeds = { sandbox: 'no-orders', casual: 'no-orders' };
  applyGameMode('casual');
  updateAchievementsBadge();
  updatePinnedWidget();
  showToast('All Data Reset', '', 'warning');
}

function resetCurrentModeData() {
  if (!confirm(`⚠️ Reset data for "${state.currentGameMode}" mode?`)) return;
  playSound(SOUNDS.trash);

  ['saved_burger_stack', 'burger_money', 'burger_ingredient_stock', 'burger_dirty_stock', 'burger_glowing_stock',
   'burger_grill_slots', 'burger_board_slots', 'burger_sink_slots', 'current_active_order', 'burger_last_order_name',
   'time_until_next_order', 'burger_daily_quests', 'burger_upgrades', 'burger_order_logs', 'burger_activity_logs',
   'burger_mode_stats', 'burger_critic_modifier', 'burger_critic_cooldown'].forEach(k => {
    localStorage.removeItem(getModeKey(k));
  });

  applyGameMode(state.currentGameMode);
  showToast('Mode Reset', '', 'warning');
}

function resetAchievementsOnly() {
  if (!confirm('⚠️ Reset all unlocked achievements?')) return;
  playSound(SOUNDS.trash);
  state.unlockedAchievements = {};
  localStorage.removeItem('unlocked_achievements');
  updateAchievementsBadge();
  if (document.getElementById('achievementsModal')?.classList.contains('open')) renderAchievementsModal();
  showToast('Achievements Reset', '', 'warning');
}

export function initModalsAndSettings() {
  const openModal = (modalId, renderFn) => {
    if (state.isPutAwayMode) setPutAwayMode(false, true);
    playSound(SOUNDS.buttons);
    if (typeof renderFn === 'function') renderFn();
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('open');
      document.body.classList.add('modal-open');
    }
  };

  const closeModal = (modalId) => {
    playSound(SOUNDS.buttons);
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('open');
      if (!document.querySelector('.modal-overlay.open')) {
        document.body.classList.remove('modal-open');
      }
    }
    positionMusicToast();
  };

  document.getElementById('openRecipesBtn')?.addEventListener('click', () => openModal('recipesModal', renderRecipesModal));
  document.getElementById('closeRecipesModal')?.addEventListener('click', () => closeModal('recipesModal'));

  document.getElementById('openShopBtn')?.addEventListener('click', () => openModal('shopModal', renderShopModal));
  document.getElementById('closeShopModal')?.addEventListener('click', () => closeModal('shopModal'));

  document.getElementById('openInventoryBtn')?.addEventListener('click', () => openModal('inventoryModal', renderInventoryModal));
  document.getElementById('closeInventoryModal')?.addEventListener('click', () => closeModal('inventoryModal'));

  document.getElementById('openAchievementsBtn')?.addEventListener('click', () => {
    Object.keys(state.unlockedAchievements).forEach(id => {
      if (state.unlockedAchievements[id] === 'new') state.unlockedAchievements[id] = true;
    });
    localStorage.setItem('unlocked_achievements', JSON.stringify(state.unlockedAchievements));
    updateAchievementsBadge();
    openModal('achievementsModal', renderAchievementsModal);
  });
  document.getElementById('closeAchievementsModal')?.addEventListener('click', () => closeModal('achievementsModal'));

  document.getElementById('openQuestsBtn')?.addEventListener('click', () => openModal('questsModal', renderQuestsModal));
  document.getElementById('closeQuestsModal')?.addEventListener('click', () => closeModal('questsModal'));

  document.getElementById('openSettingsBtn')?.addEventListener('click', () => openModal('settingsModal'));
  document.getElementById('closeSettingsModal')?.addEventListener('click', () => closeModal('settingsModal'));

  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    if (overlay.id === 'welcomeModal') return;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  document.querySelectorAll('#gameModeButtonsRow button').forEach(btn => {
    btn.addEventListener('click', () => {
      playSound(SOUNDS.buttons);
      applyGameMode(btn.dataset.mode);
    });
  });

  document.querySelectorAll('#speedButtonsGrid .speed-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.currentGameMode === 'turbo' || state.currentGameMode === 'sandbox') return;
      playSound(SOUNDS.buttons);
      const speed = btn.dataset.speed;
      state.modeSpeeds[state.currentGameMode] = speed;
      localStorage.setItem('burger_mode_speeds', JSON.stringify(state.modeSpeeds));

      document.querySelectorAll('#speedButtonsGrid .speed-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.speed === speed);
      });

      if (speed === 'no-orders') {
        state.currentActiveOrder = null;
        localStorage.removeItem(getModeKey('current_active_order'));
        stopIndecisiveDiceLoop();
      } else if (speed === 'turbo') {
        triggerRandomOrder();
      } else if (!state.currentActiveOrder) {
        state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
        localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
      }
      updateActionButtonsVisibility();
      updateCriticModifierBadge();
    });
  });

  window.setTheme = function (themeName) {
    playSound(SOUNDS.buttons);
    localStorage.setItem('burger_theme', themeName);
    document.body.classList.toggle('light-theme', themeName === 'light');
    document.getElementById('themeDarkBtn')?.classList.toggle('active', themeName === 'dark');
    document.getElementById('themeLightBtn')?.classList.toggle('active', themeName === 'light');
  };
  const savedTheme = localStorage.getItem('burger_theme');
  if (savedTheme === 'light') {
    document.body.classList.add('light-theme');
    document.getElementById('themeDarkBtn')?.classList.remove('active');
    document.getElementById('themeLightBtn')?.classList.add('active');
  }

  document.getElementById('minigamesOnBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    state.minigamesEnabled = true;
    localStorage.setItem('burger_minigames_enabled', 'true');
    document.getElementById('minigamesOnBtn')?.classList.add('active');
    document.getElementById('minigamesOffBtn')?.classList.remove('active');
  });
  document.getElementById('minigamesOffBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    state.minigamesEnabled = false;
    localStorage.setItem('burger_minigames_enabled', 'false');
    document.getElementById('minigamesOffBtn')?.classList.add('active');
    document.getElementById('minigamesOnBtn')?.classList.remove('active');
  });
  if (!state.minigamesEnabled) {
    document.getElementById('minigamesOffBtn')?.classList.add('active');
    document.getElementById('minigamesOnBtn')?.classList.remove('active');
  }

  document.getElementById('openTutorialFromSettingsBtn')?.addEventListener('click', () => {
    closeModal('settingsModal');
    startTutorial();
  });
  document.getElementById('tutorialPrevBtn')?.addEventListener('click', () => {
    if (tutorialStep > 0) { tutorialStep--; renderTutorialStep(); }
  });
  document.getElementById('tutorialNextBtn')?.addEventListener('click', () => {
    const steps = getTutorialSteps();
    if (tutorialStep < steps.length - 1) { tutorialStep++; renderTutorialStep(); }
    else endTutorial();
  });
  document.getElementById('tutorialSkipBtn')?.addEventListener('click', endTutorial);

  document.getElementById('resetAchievementsBtn')?.addEventListener('click', resetAchievementsOnly);
  document.getElementById('resetCurrentModeBtn')?.addEventListener('click', resetCurrentModeData);
  document.getElementById('hardResetBtn')?.addEventListener('click', hardResetGameData);

  document.getElementById('unpinBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    state.pinnedBurger = null;
    localStorage.removeItem('pinned_burger');
    updatePinnedWidget();
  });

  document.getElementById('pinnedRecipeWidget')?.addEventListener('click', (e) => {
    if (e.target.closest('.unpin-btn')) return;
    const titleEl = document.getElementById('pinnedRecipeTitleText');
    if (titleEl) titleEl.classList.toggle('show-title');
  });
}
