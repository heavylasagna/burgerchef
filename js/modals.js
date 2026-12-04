import {
  ITEM_PRICES,
  SHOP_ITEMS,
  UPGRADES_CONFIG,
  REGULAR_RECIPES,
  SECRET_ACHIEVEMENTS,
  SIMPLE_QUESTS_POOL,
  ITEM_IMAGES,
  CUSTOMER_TRAITS
} from './config.js';
import {
  state,
  registerHook,
  callHook,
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
  deleteOrderHistoryEntry,
  clearOrderHistory,
  deleteActivityLogEntry,
  clearActivityLog,
  recordActivityLog,
  showToast
} from './state.js';
import {
  SOUNDS,
  playSound,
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
  pauseStationsForSettings,
  resumeStationsAfterSettings,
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
import {
  abortMinigameOnReset,
  clearSavedMinigameState,
  pauseMinigameForSettings,
  resumeMinigameAfterSettings
} from './minigames.js';

let activeInventoryTab = 'all';
let activeShopTab = 'all';
let activeRecipeCategory = 'all';
let activeLogTab = 'orders';
let pinnedFadeTimer = null;
let currentTutorialStep = 0;
let mobileTutorialInitialScreen = null;
let settingsPausedAtMs = null;

function disablePutAwayIfActive() {
  if (state.isPutAwayMode) {
    setPutAwayMode(false, true);
  }
}

function enterSettingsPause() {
  if (state.isSettingsPaused) return;
  state.isSettingsPaused = true;
  settingsPausedAtMs = Date.now();
  state.settingsPausedAt = settingsPausedAtMs;
  stopIndecisiveDiceLoop();
  pauseStationsForSettings();
  pauseMinigameForSettings();
  positionMusicToast();
}

function exitSettingsPause() {
  const pausedAt = settingsPausedAtMs ?? state.settingsPausedAt;
  const nowMs = Date.now();
  const deltaMs = typeof pausedAt === 'number' ? Math.max(0, nowMs - pausedAt) : 0;

  state.isSettingsPaused = false;
  settingsPausedAtMs = null;
  state.settingsPausedAt = null;

  resumeStationsAfterSettings(deltaMs);
  resumeMinigameAfterSettings(deltaMs);

  if (state.currentActiveOrder && (state.currentActiveOrder.traits || []).includes('indecisive') && !state.currentActiveOrder.hasChangedOrder) {
    startIndecisiveDiceLoop();
  }

  positionMusicToast();
  if (state.currentScreen === 'grill') renderGrill();
  else if (state.currentScreen === 'board') renderBoard();
  else if (state.currentScreen === 'sink') renderSink();
}

function resetSearchInput(inputId, rerenderFn) {
  const input = document.getElementById(inputId);
  if (!input) return false;
  if (input.value !== '') {
    input.value = '';
    if (typeof rerenderFn === 'function') rerenderFn();
    return true;
  }
  return false;
}

function onModalClosed(modalEl) {
  if (!modalEl) return;
  if (modalEl.id === 'shopModal') {
    resetSearchInput('shopSearchInput', renderShopModal);
  } else if (modalEl.id === 'recipesModal') {
    resetSearchInput('recipesSearchInput', renderRecipesModal);
  } else if (modalEl.id === 'inventoryModal') {
    resetSearchInput('inventorySearchInput', renderInventoryModal);
  } else if (modalEl.id === 'settingsModal') {
    exitSettingsPause();
  }
}

function openModalElement(modalEl) {
  if (!modalEl) return;
  disablePutAwayIfActive();
  if (modalEl.id === 'settingsModal') {
    enterSettingsPause();
  }
  modalEl.classList.add('open');
  document.body.classList.add('modal-open');
}

function closeModalElement(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove('open');
  onModalClosed(modalEl);
  if (document.querySelectorAll('.modal-overlay.open').length === 0) {
    document.body.classList.remove('modal-open');
  }
  positionMusicToast();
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

function ensureLogsModalExists() {
  let modal = document.getElementById('logsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'logsModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-content" style="max-width: 680px; width: 92%;">
        <div class="modal-header">
          <h3 id="logsModalTitle">Activity & Orders Log</h3>
          <button type="button" class="close-modal-btn" id="closeLogsModal" aria-label="Close">✕</button>
        </div>
        <div class="modal-body" id="logsModalBody"></div>
      </div>
    `;
    document.body.appendChild(modal);
    const closeBtn = modal.querySelector('#closeLogsModal');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        playSound(SOUNDS.buttons);
        closeModalElement(modal);
      });
    }
    bindOverlayPointerDismiss(modal, () => {
      playSound(SOUNDS.buttons);
      closeModalElement(modal);
    });
  }
  return modal;
}

function formatTraitsBadgeText(traits) {
  if (!Array.isArray(traits) || traits.length === 0) return 'Regular';
  return traits.map(tId => {
    const cfg = CUSTOMER_TRAITS[tId];
    return cfg ? `${cfg.icon} ${cfg.name}` : tId;
  }).join(', ');
}

export function renderLogsModal() {
  const modal = ensureLogsModalExists();
  const body = document.getElementById('logsModalBody');
  if (!body) return;

  const mode = state.currentGameMode;
  const ordersList = state.orderHistoryByMode[mode] || [];
  const activityList = state.activityLogByMode[mode] || [];

  const clearBtnHtml = activeLogTab === 'orders'
    ? `<button type="button" class="log-clear-btn" onclick="window.handleClearOrderHistory()">Clear Orders History</button>`
    : `<button type="button" class="log-clear-btn" onclick="window.handleClearActivityLog()">Clear Actions Log</button>`;

  let contentHtml = '';
  if (activeLogTab === 'orders') {
    if (!ordersList.length) {
      contentHtml = `<div class="log-empty-state">No orders recorded yet in ${mode.toUpperCase()} mode.</div>`;
    } else {
      contentHtml = ordersList.map(entry => {
        const delta = typeof entry.moneyDelta === 'number' ? entry.moneyDelta : 0;
        const deltaClass = delta > 0 ? 'positive' : (delta < 0 ? 'negative' : 'neutral');
        const deltaText = delta > 0 ? `+$${delta.toFixed(2)}` : (delta < 0 ? `-$${Math.abs(delta).toFixed(2)}` : '$0.00');
        return `
          <div class="log-entry-card">
            <div class="log-entry-main">
              <div class="log-entry-meta">
                <span class="log-time">${entry.time}</span>
                <span class="log-mode-tag">${(entry.mode || mode).toUpperCase()}</span>
                <span class="log-trait-tag">${formatTraitsBadgeText(entry.traits)}</span>
                <span class="log-outcome-tag outcome-${(entry.outcome || '').replace(/\s+/g, '-')}">${entry.outcome}</span>
                <span class="log-money ${deltaClass}">${deltaText}</span>
              </div>
              <div class="log-line"><strong>Ordered:</strong> ${entry.orderedBurger || '-'}</div>
              <div class="log-line"><strong>Assembled:</strong> ${entry.assembledBurger || '-'}</div>
              ${entry.details ? `<div class="log-line log-subdetails"><strong>Details:</strong> ${entry.details}</div>` : ''}
            </div>
            <button type="button" class="log-delete-btn" title="Delete entry" onclick="window.handleDeleteOrderLog('${entry.id}')">✕</button>
          </div>
        `;
      }).join('');
    }
  } else {
    if (!activityList.length) {
      contentHtml = `<div class="log-empty-state">No actions or notifications recorded yet in ${mode.toUpperCase()} mode.</div>`;
    } else {
      contentHtml = activityList.map(entry => `
        <div class="log-entry-card compact">
          <div class="log-entry-main">
            <div class="log-entry-meta">
              <span class="log-time">${entry.time}</span>
              <span class="log-mode-tag">${(entry.mode || mode).toUpperCase()}</span>
              <span class="log-action-title">${entry.title}</span>
            </div>
            ${entry.details ? `<div class="log-line log-subdetails">${entry.details}</div>` : ''}
          </div>
          <button type="button" class="log-delete-btn" title="Delete entry" onclick="window.handleDeleteActivityLog('${entry.id}')">✕</button>
        </div>
      `).join('');
    }
  }

  body.innerHTML = `
    <div class="logs-top-bar">
      <div class="recipe-tabs" id="logsTabsContainer" style="margin:0; flex:1;">
        <button type="button" class="recipe-tab ${activeLogTab === 'orders' ? 'active' : ''}" onclick="window.switchLogTab('orders')">Orders History (${ordersList.length})</button>
        <button type="button" class="recipe-tab ${activeLogTab === 'actions' ? 'active' : ''}" onclick="window.switchLogTab('actions')">Actions & Toasts (${activityList.length})</button>
      </div>
      ${clearBtnHtml}
    </div>
    <div class="logs-list-container" style="display:flex; flex-direction:column; gap:8px; max-height: 420px; overflow-y:auto; margin-top: 10px;">
      ${contentHtml}
    </div>
  `;
}

window.switchLogTab = (tab) => {
  playSound(SOUNDS.buttons);
  activeLogTab = tab;
  renderLogsModal();
};
window.handleDeleteOrderLog = (id) => {
  playSound(SOUNDS.buttons);
  deleteOrderHistoryEntry(id, state.currentGameMode);
};
window.handleClearOrderHistory = () => {
  playSound(SOUNDS.bin);
  clearOrderHistory(state.currentGameMode);
};
window.handleDeleteActivityLog = (id) => {
  playSound(SOUNDS.buttons);
  deleteActivityLogEntry(id, state.currentGameMode);
};
window.handleClearActivityLog = () => {
  playSound(SOUNDS.bin);
  clearActivityLog(state.currentGameMode);
};

registerHook('onOrderHistoryUpdated', (mode) => {
  const modal = document.getElementById('logsModal');
  if (modal?.classList.contains('open') && mode === state.currentGameMode && activeLogTab === 'orders') {
    renderLogsModal();
  }
});
registerHook('onActivityLogUpdated', (mode) => {
  const modal = document.getElementById('logsModal');
  if (modal?.classList.contains('open') && mode === state.currentGameMode && activeLogTab === 'actions') {
    renderLogsModal();
  }
});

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
  if (inventoryModal) {
    inventoryModal.classList.remove('open');
    onModalClosed(inventoryModal);
  }
  updateShopBalanceHeader();
  window.switchShopTab(category);
  if (shopModal) {
    shopModal.classList.add('open');
    document.body.classList.add('modal-open');
  }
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
  recordActivityLog('Bought shop items', `${totalQty} item(s) for $${grandTotal.toFixed(2)}`, 'shop');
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
    recordActivityLog('Achievement unlocked', ach.title, 'achievement');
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
    recordActivityLog('Quest claimed', `${q.title} (+$${payout.toFixed(2)})`, 'quest');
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

  if (previousMode !== mode) {
    recordActivityLog('Mode switched', `${previousMode.toUpperCase()} → ${mode.toUpperCase()}`, 'mode');
  }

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
    action: () => { if (window.innerWidth > 900) { const m = document.getElementById('settingsModal'); openModalElement(m); } },
    getElement: () => window.innerWidth <= 900 ? document.getElementById('openSettingsBtn') : (document.querySelector('#settingsModal .modal-content') || document.body)
  },
  {
    title: 'Reset & Tutorial',
    text: 'In the danger zone you can reset achievements or all game progress.',
    screen: 'assembly',
    action: () => {
      if (window.innerWidth > 900) {
        const m = document.getElementById('settingsModal');
        if (m && !m.classList.contains('open')) openModalElement(m);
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

export function getActiveTutorialTarget() {
  const overlay = document.getElementById('tutorialOverlay');
  if (!overlay?.classList.contains('active')) return null;
  const step = tutorialSteps[currentTutorialStep];
  if (!step) return null;
  if (step.screen && state.currentScreen !== step.screen) switchScreen(step.screen, true);
  return step.getElement ? step.getElement() : document.body;
}

function renderTutorialStep(index) {
  const step = tutorialSteps[index];
  if (!step) return;
  if (step.screen && state.currentScreen !== step.screen) switchScreen(step.screen, true);
  if (step.action) step.action();
  document.getElementById('tutorialStepBadge').innerText = `${index + 1}/${tutorialSteps.length}`;
  document.getElementById('tutorialTitle').innerText = step.title;
  document.getElementById('tutorialText').innerText = step.text;
  document.getElementById('tutorialPrevBtn').style.visibility = index === 0 ? 'hidden' : 'visible';
  document.getElementById('tutorialNextBtn').innerText = index === tutorialSteps.length - 1 ? 'Finish' : 'Next';
  const target = step.getElement ? step.getElement() : document.body;
  if (window.innerWidth > 900 && target?.scrollIntoView && !target.closest('.modal-content')) target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  requestAnimationFrame(() => positionTutorialElements(target));
  setTimeout(() => positionTutorialElements(target), 120);
}

function startTutorial() {
  disablePutAwayIfActive();
  const sm = document.getElementById('settingsModal');
  if (sm?.classList.contains('open')) closeModalElement(sm);
  currentTutorialStep = 0;
  mobileTutorialInitialScreen = window.innerWidth <= 900 ? state.currentScreen : null;
  localStorage.setItem('burger_tutorial_completed', 'true');
  document.getElementById('tutorialOverlay')?.classList.add('active');
  renderTutorialStep(0);
}

function endTutorial() {
  document.getElementById('tutorialOverlay')?.classList.remove('active');
  const sm = document.getElementById('settingsModal');
  if (sm?.classList.contains('open')) closeModalElement(sm);
  if (window.innerWidth <= 900 && mobileTutorialInitialScreen) {
    switchScreen(mobileTutorialInitialScreen, true);
    mobileTutorialInitialScreen = null;
  }
}

export function showWelcomeModalIfNeeded() {
  if (!localStorage.getItem('burger_tutorial_completed') && !localStorage.getItem('burger_welcome_shown')) {
    const wm = document.getElementById('welcomeModal');
    if (wm) { openModalElement(wm); localStorage.setItem('burger_welcome_shown', 'true'); }
  }
}

function bindOverlayPointerDismiss(overlayEl, onDismiss) {
  if (!overlayEl) return;
  let downOnBackdrop = false;
  overlayEl.addEventListener('pointerdown', (e) => {
    downOnBackdrop = e.target === overlayEl;
  });
  overlayEl.addEventListener('pointerup', (e) => {
    const upOnBackdrop = e.target === overlayEl;
    const shouldClose = downOnBackdrop && upOnBackdrop;
    downOnBackdrop = false;
    if (shouldClose) {
      onDismiss(e);
    }
  });
}

function getTopOpenModal() {
  const openModals = Array.from(document.querySelectorAll('.modal-overlay.open'));
  if (!openModals.length) return null;
  return openModals[openModals.length - 1];
}

export function initModalsAndSettings() {
  const settingsModal = document.getElementById('settingsModal');
  const shopModal = document.getElementById('shopModal');
  const inventoryModal = document.getElementById('inventoryModal');
  const recipesModal = document.getElementById('recipesModal');
  const achievementsModal = document.getElementById('achievementsModal');
  const questsModal = document.getElementById('questsModal');
  const welcomeModal = document.getElementById('welcomeModal');

  const openSettingsBtn = document.getElementById('openSettingsBtn');
  const closeSettingsModal = document.getElementById('closeSettingsModal');
  if (openSettingsBtn && settingsModal) {
    openSettingsBtn.onclick = () => {
      playSound(SOUNDS.buttons);
      openModalElement(settingsModal);
      positionMusicToast();
    };
  }
  if (closeSettingsModal && settingsModal) {
    closeSettingsModal.onclick = () => {
      playSound(SOUNDS.buttons);
      closeModalElement(settingsModal);
    };
  }
  if (settingsModal) {
    bindOverlayPointerDismiss(settingsModal, () => {
      playSound(SOUNDS.buttons);
      closeModalElement(settingsModal);
    });
  }

  let hideUiBtn = document.getElementById('hideUiBtn');
  if (!hideUiBtn && settingsModal) {
    const dangerZone = settingsModal.querySelector('.danger-zone') || settingsModal.querySelector('.modal-body');
    if (dangerZone) {
      hideUiBtn = document.createElement('button');
      hideUiBtn.type = 'button';
      hideUiBtn.id = 'hideUiBtn';
      hideUiBtn.className = 'btn-secondary-modal';
      hideUiBtn.style.cssText = 'width:100%; margin-top:10px;';
      hideUiBtn.innerText = '🙈 Hide UI';
      dangerZone.parentNode.insertBefore(hideUiBtn, dangerZone);
    }
  }
  let showUiFloatingBtn = document.getElementById('showUiFloatingBtn');
  if (!showUiFloatingBtn) {
    showUiFloatingBtn = document.createElement('button');
    showUiFloatingBtn.type = 'button';
    showUiFloatingBtn.id = 'showUiFloatingBtn';
    showUiFloatingBtn.className = 'show-ui-floating-btn';
    showUiFloatingBtn.innerText = '👁 Show UI';
    showUiFloatingBtn.style.display = 'none';
    document.body.appendChild(showUiFloatingBtn);
  }
  const setUiHidden = (hidden) => {
    document.body.classList.toggle('ui-hidden', hidden);
    showUiFloatingBtn.style.display = hidden ? 'flex' : 'none';
    if (musicToastEl) musicToastEl.style.display = hidden ? 'none' : '';
    positionServeButtonOnMobile();
    requestAnimationFrame(() => positionMusicToast());
  };
  hideUiBtn?.addEventListener('click', () => { playSound(SOUNDS.buttons); if (settingsModal) closeModalElement(settingsModal); setUiHidden(true); });
  showUiFloatingBtn?.addEventListener('click', () => { playSound(SOUNDS.buttons); setUiHidden(false); });

  let openLogsBtn = document.getElementById('openLogsBtn');
  if (!openLogsBtn && settingsModal) {
    const dangerZone = settingsModal.querySelector('.danger-zone') || settingsModal.querySelector('.modal-body');
    if (dangerZone) {
      openLogsBtn = document.createElement('button');
      openLogsBtn.type = 'button';
      openLogsBtn.id = 'openLogsBtn';
      openLogsBtn.className = 'btn-secondary-modal';
      openLogsBtn.style.cssText = 'width:100%; margin-top:10px;';
      openLogsBtn.innerText = '📜 Orders & Actions Log';
      dangerZone.parentNode.insertBefore(openLogsBtn, dangerZone);
    }
  }
  openLogsBtn?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    const logsModal = ensureLogsModalExists();
    renderLogsModal();
    openModalElement(logsModal);
  });

  document.getElementById('modeSandboxBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); applyGameMode('sandbox'); });
  document.getElementById('modeCasualBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); applyGameMode('casual'); });
  document.getElementById('modeTurboBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); applyGameMode('turbo'); });

  document.getElementById('minigamesOnBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    state.minigamesEnabled = true;
    localStorage.setItem('burger_minigames_enabled', 'true');
    updateMinigamesToggleUI();
    showToast('Mini Games Enabled', '', 'success');
  });
  document.getElementById('minigamesOffBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    state.minigamesEnabled = false;
    localStorage.setItem('burger_minigames_enabled', 'false');
    abortMinigameOnReset();
    updateMinigamesToggleUI();
    showToast('Mini Games Disabled', '', 'warning');
  });
  updateMinigamesToggleUI();

  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.currentGameMode === 'turbo') return;
      playSound(SOUNDS.buttons);
      const speed = btn.getAttribute('data-speed');
      state.modeSpeeds[state.currentGameMode] = speed;
      localStorage.setItem('burger_mode_speeds', JSON.stringify(state.modeSpeeds));
      updateSpeedButtonsUI(speed);
      const topWidget = document.getElementById('topOrderWidget');
      if (speed === 'no-orders') {
        topWidget?.classList.add('hidden');
        stopIndecisiveDiceLoop();
        state.currentActiveOrder = null;
        localStorage.removeItem(getModeKey('current_active_order'));
      } else {
        topWidget?.classList.remove('hidden');
        if (speed === 'turbo') triggerRandomOrder();
        else if (!state.currentActiveOrder) {
          state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
          localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
        }
      }
      updateActionButtonsVisibility();
      updateCriticModifierBadge();
    });
  });

  const sfxSlider = document.getElementById('sfxVolumeSlider') || document.getElementById('volumeSlider');
  const sfxValText = document.getElementById('sfxVolumeValue') || document.getElementById('volumeValue');
  const musicSlider = document.getElementById('musicVolumeSlider');
  const musicValText = document.getElementById('musicVolumeValue');

  const syncAudioSliders = () => {
    const sfxVal = Math.round(parseFloat(localStorage.getItem('burger_sfx_volume') ?? localStorage.getItem('burger_volume') ?? 0.5) * 100);
    const musVal = Math.round(parseFloat(localStorage.getItem('burger_music_volume') ?? 0.05) * 100);
    if (sfxSlider) sfxSlider.value = isNaN(sfxVal) ? 50 : sfxVal;
    if (sfxValText) sfxValText.innerText = `${isNaN(sfxVal) ? 50 : sfxVal}%`;
    if (musicSlider) musicSlider.value = isNaN(musVal) ? 5 : musVal;
    if (musicValText) musicValText.innerText = `${isNaN(musVal) ? 5 : musVal}%`;
  };
  syncAudioSliders();

  sfxSlider?.addEventListener('input', (e) => {
    const v = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
    setSfxVolumeLevel(v / 100);
    localStorage.setItem('burger_sfx_volume', String(v / 100));
    if (sfxValText) sfxValText.innerText = `${v}%`;
  });
  musicSlider?.addEventListener('input', (e) => {
    const v = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
    setMusicVolumeLevel(v / 100);
    localStorage.setItem('burger_music_volume', String(v / 100));
    if (musicValText) musicValText.innerText = `${v}%`;
  });

  document.getElementById('musicPrevBtn')?.addEventListener('click', prevMusicTrack);
  document.getElementById('musicNextBtn')?.addEventListener('click', nextMusicTrack);
  getPlayPauseBtnEl()?.addEventListener('click', () => { playSound(SOUNDS.buttons); toggleMusicPlayback(false); });

  let resetAchClickCount = 0;
  let resetAchTimeout = null;
  document.getElementById('resetAchievementsBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    const btn = document.getElementById('resetAchievementsBtn');
    if (resetAchClickCount === 0) {
      resetAchClickCount = 1;
      if (btn) btn.innerText = 'Click again to confirm';
      showToast('Click again to reset achievements', '', 'warning');
      resetAchTimeout = setTimeout(() => { resetAchClickCount = 0; if (btn) btn.innerText = 'Reset Achievements'; }, 4000);
    } else {
      resetAchClickCount = 0; clearTimeout(resetAchTimeout); if (btn) btn.innerText = 'Reset Achievements';
      state.unlockedAchievements = {};
      localStorage.removeItem('unlocked_achievements');
      localStorage.removeItem('seen_achievements_badge');
      playSound(SOUNDS.bin);
      recordActivityLog('Reset achievements', 'All achievements cleared', 'reset');
      updateAchievementsBadge();
      renderAchievementsList();
      renderRecipesModal();
      showToast('Achievements Reset', '', 'success');
    }
  });

  let resetProgressClickCount = 0;
  let resetProgressTimeout = null;
  document.getElementById('resetProgressBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    const btn = document.getElementById('resetProgressBtn');
    if (resetProgressClickCount === 0) {
      resetProgressClickCount = 1;
      if (btn) btn.innerText = 'Click again to confirm';
      showToast('Click again to reset all progress', '', 'warning');
      resetProgressTimeout = setTimeout(() => { resetProgressClickCount = 0; if (btn) btn.innerText = 'Reset All Progress'; }, 4000);
    } else {
      resetProgressClickCount = 0; clearTimeout(resetProgressTimeout); if (btn) btn.innerText = 'Reset All Progress';
      abortMinigameOnReset();
      stopAllStationAudio();
      stopMusicPlayback();
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('burger_') || k.startsWith('saved_burger_stack_') || k.startsWith('current_active_order_') || k.startsWith('last_order_name_') || k.startsWith('time_until_next_order_') || ['unlocked_achievements', 'seen_achievements_badge', 'pinned_burger', 'burger_tutorial_completed', 'burger_welcome_shown'].includes(k))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
      clearSavedMinigameState();

      state.currentGameMode = 'casual';
      state.minigamesEnabled = true;
      state.currentScreen = 'assembly';
      state.isEating = false;
      state.isSqueezed = false;
      state.isPutAwayMode = false;
      state.isBinSelectMode = false;
      state.lastOrderName = null;
      state.pinnedBurger = null;
      state.unlockedAchievements = {};
      state.modeSpeeds = { sandbox: 'no-orders', casual: 'no-orders' };
      state.criticModifierState = { remainingOrders: 0, effect: null };
      state.criticCooldownOrdersLeft = 0;
      state.orderHistoryByMode = { sandbox: [], casual: [], turbo: [] };
      state.activityLogByMode = { sandbox: [], casual: [], turbo: [] };
      resetAssemblyUiState();
      loadModeData();
      initDailyQuests();
      applyGameMode('casual');
      switchScreen('assembly', true);
      updatePinnedWidget();
      updateAchievementsBadge();
      updateQuestsBadge();
      renderAchievementsList();
      renderQuestsModal();
      syncAudioSliders();
      setCurrentTrackIndex(0);
      setSavedMusicPosition(0);
      setPendingSeekTime(null);
      loadMusicTrack(0, false, false, 0);
      if (settingsModal) closeModalElement(settingsModal);
      showToast('All Progress Reset', '', 'success');
    }
  });

  document.getElementById('openShopBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); updateShopBalanceHeader(); window.switchShopTab(activeShopTab); openModalElement(shopModal); });
  document.getElementById('closeShopModal')?.addEventListener('click', () => { playSound(SOUNDS.buttons); closeModalElement(shopModal); });
  if (shopModal) bindOverlayPointerDismiss(shopModal, () => { playSound(SOUNDS.buttons); closeModalElement(shopModal); });

  document.getElementById('openInventoryBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); window.switchInventoryTab(activeInventoryTab); openModalElement(inventoryModal); });
  document.getElementById('closeInventoryModal')?.addEventListener('click', () => { playSound(SOUNDS.buttons); closeModalElement(inventoryModal); });
  if (inventoryModal) bindOverlayPointerDismiss(inventoryModal, () => { playSound(SOUNDS.buttons); closeModalElement(inventoryModal); });

  document.getElementById('openRecipesBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); renderRecipesModal(); openModalElement(recipesModal); });
  document.getElementById('closeRecipesModal')?.addEventListener('click', () => { playSound(SOUNDS.buttons); closeModalElement(recipesModal); });
  if (recipesModal) bindOverlayPointerDismiss(recipesModal, () => { playSound(SOUNDS.buttons); closeModalElement(recipesModal); });

  document.getElementById('openAchievementsBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    localStorage.setItem('seen_achievements_badge', 'true');
    updateAchievementsBadge();
    renderAchievementsList();
    openModalElement(achievementsModal);
  });
  document.getElementById('closeAchievementsModal')?.addEventListener('click', () => { playSound(SOUNDS.buttons); closeModalElement(achievementsModal); });
  if (achievementsModal) bindOverlayPointerDismiss(achievementsModal, () => { playSound(SOUNDS.buttons); closeModalElement(achievementsModal); });

  document.getElementById('openQuestsBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); renderQuestsModal(); updateQuestsResetTimer(); openModalElement(questsModal); });
  document.getElementById('closeQuestsModal')?.addEventListener('click', () => { playSound(SOUNDS.buttons); closeModalElement(questsModal); });
  if (questsModal) bindOverlayPointerDismiss(questsModal, () => { playSound(SOUNDS.buttons); closeModalElement(questsModal); });

  document.getElementById('welcomeStartTutorialBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); closeModalElement(welcomeModal); startTutorial(); });
  document.getElementById('welcomeSkipBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); localStorage.setItem('burger_tutorial_completed', 'true'); closeModalElement(welcomeModal); });
  if (welcomeModal) bindOverlayPointerDismiss(welcomeModal, () => { closeModalElement(welcomeModal); });

  document.getElementById('startTutorialBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); startTutorial(); });
  document.getElementById('tutorialPrevBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); if (currentTutorialStep > 0) { currentTutorialStep--; renderTutorialStep(currentTutorialStep); } });
  document.getElementById('tutorialNextBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); if (currentTutorialStep < tutorialSteps.length - 1) { currentTutorialStep++; renderTutorialStep(currentTutorialStep); } else endTutorial(); });
  document.getElementById('tutorialSkipBtn')?.addEventListener('click', () => { playSound(SOUNDS.buttons); endTutorial(); });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.body.classList.contains('minigame-open')) return;
    const tutOverlay = document.getElementById('tutorialOverlay');
    if (tutOverlay?.classList.contains('active')) {
      e.preventDefault();
      playSound(SOUNDS.buttons);
      endTutorial();
      return;
    }
    const topModal = getTopOpenModal();
    if (topModal) {
      e.preventDefault();
      playSound(SOUNDS.buttons);
      closeModalElement(topModal);
      return;
    }
    if (settingsModal) {
      e.preventDefault();
      playSound(SOUNDS.buttons);
      openModalElement(settingsModal);
      positionMusicToast();
    }
  });
}
