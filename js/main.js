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
  renderInventoryModal,
  renderShopModal,
  renderRecipesModal,
  renderQuestsModal,
  updateShopBalanceHeader,
  updatePinnedWidget,
  updateAchievementsBadge,
  updateQuestsBadge,
  initDailyQuests,
  trackQuestProgress,
  checkSpecialCombos,
  startTutorial,
  endTutorial,
  showWelcomeModalIfNeeded,
  initModalsAndSettings,
  resetModalsUiState
} from './modals.js';
import {
  isMinigamesDisabled,
  setMinigamesDisabled,
  restoreActiveMinigameIfNeeded,
  clearActiveMinigameState,
  handleMinigameKeyDown
} from './minigames.js';

function syncSlotsAfterUpgradeChange(upgradeId) {
  if (upgradeId === 'extra_slots') {
    syncStationSlotArraysToTargetCount();
    saveGrillState();
    saveBoardState();
    saveSinkState();
    if (state.currentScreen === 'grill') {
      initGrillStructure();
      renderGrill();
    } else if (state.currentScreen === 'board') {
      initBoardStructure();
      renderBoard();
    } else if (state.currentScreen === 'sink') {
      initSinkStructure();
      renderSink();
    }
  }
}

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

window.buyUpgrade = (upgradeId) => {
  const cfg = UPGRADES_CONFIG[upgradeId];
  const lv = getUpgradeLevel(upgradeId);
  if (!cfg || lv >= cfg.maxLevel) return;
  const price = cfg.prices[lv + 1] ?? 0;
  if (state.currentGameMode !== 'sandbox') {
    if (isNaN(state.playerMoney)) state.playerMoney = 100.00;
    if (state.playerMoney < price) {
      showToast('Not enough money!', `Need $${price.toFixed(2)} for ${cfg.name}`, 'error');
      return;
    }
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

window.buyAllSelectedShopItems = () => {
  const buyAllBtn = document.getElementById('shopBuyAllBtn');
  if (buyAllBtn?.dataset.isUpgradesTab === 'true') return;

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
  if (!itemsToBuy.length) {
    showToast('Select items first', '', 'warning');
    return;
  }
  if (state.currentGameMode !== 'sandbox') {
    if (isNaN(state.playerMoney)) state.playerMoney = 100.00;
    if (state.playerMoney < grandTotal) {
      showToast('Not enough money!', '', 'error');
      return;
    }
    state.playerMoney -= grandTotal;
    updateMoneyDisplay(grandTotal, false);
  }
  let totalQty = 0;
  itemsToBuy.forEach(item => {
    state.ingredientStock[item.id] = (parseInt(state.ingredientStock[item.id], 10) || 0) + item.qty;
    totalQty += item.qty;
    const el = document.getElementById(`qty-${item.id}`);
    if (el) {
      el.value = 0;
      window.updateItemTotal(item.id);
    }
  });
  saveStock();
  trackQuestProgress('buy_items', totalQty);
  renderIngredientsMenu();
  renderSauces();
  renderShopModal();
  if (state.currentScreen === 'grill') {
    renderGrillIngredientsMenu();
    renderGrillCookedInventory();
  } else if (state.currentScreen === 'board') {
    renderBoardUncutMenu();
    renderBoardSlicedInventory();
  } else if (state.currentScreen === 'sink') {
    renderSinkUnwashedMenu();
    renderSinkWashedInventory();
  }
  playSound(SOUNDS.buy);
  showToast('Purchase Successful!', `Bought items for $${grandTotal.toFixed(2)}`, 'success');
};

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

window.pinRecipe = (name) => {
  const found = REGULAR_RECIPES.find(r => r.name === name) || SECRET_ACHIEVEMENTS.find(a => a.title === name);
  if (!found?.ids) return;
  state.pinnedBurger = state.pinnedBurger?.name === name ? null : { name: found.name || found.title, ids: found.ids };
  if (state.pinnedBurger) localStorage.setItem('pinned_burger', JSON.stringify(state.pinnedBurger));
  else localStorage.removeItem('pinned_burger');
  renderRecipesModal();
  updatePinnedWidget();
};

function getKazakhstanDateKey() {
  const now = new Date();
  const kzTime = new Date(now.getTime() + (now.getTimezoneOffset() * 60000) + (5 * 3600000));
  return `${kzTime.getFullYear()}-${String(kzTime.getMonth() + 1).padStart(2, '0')}-${String(kzTime.getDate()).padStart(2, '0')}`;
}

export function saveQuestsState() {
  localStorage.setItem(getModeKey('burger_daily_quests'), JSON.stringify(state.dailyQuestsData));
  updateQuestsBadge();
}

export function rebuildDailyQuestsForToday() {
  const todayKey = getKazakhstanDateKey();
  const shuffled = [...SIMPLE_QUESTS_POOL].sort(() => 0.5 - Math.random());
  state.dailyQuestsData = {
    date: todayKey,
    quests: [
      ...shuffled.slice(0, 3).map(q => ({ ...q, current: 0, completed: false, claimed: false })),
      {
        id: 'hard_quest_soon',
        title: 'Hard Quest (Coming Soon)',
        target: 1,
        reward: 50.00,
        type: 'hard',
        current: 0,
        completed: false,
        claimed: true,
        isPlaceholder: true
      }
    ]
  };
  saveQuestsState();
}

export function ensureDailyQuestsCurrent() {
  const todayKey = getKazakhstanDateKey();
  if (!state.dailyQuestsData || state.dailyQuestsData.date !== todayKey) {
    rebuildDailyQuestsForToday();
  }
}

window.claimQuestReward = (index) => {
  const q = state.dailyQuestsData?.quests?.[index];
  if (q && q.completed && !q.claimed) {
    q.claimed = true;
    saveQuestsState();
    const payout = Math.round(q.reward * getQuestRewardMultiplier() * 100) / 100;
    if (state.currentGameMode !== 'sandbox') {
      state.playerMoney += payout;
      updateMoneyDisplay(payout, true);
    }
    playSound(SOUNDS.buy);
    showToast('Reward Claimed!', `+$${payout.toFixed(2)}`, 'success');
    renderQuestsModal();
    updateQuestsBadge();
  }
};

export function updateSpeedButtonsUI(speed) {
  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-speed') === speed);
  });
}

function syncMinigamesToggleUI() {
  const toggleBtn = document.getElementById('toggleMinigamesBtn');
  if (!toggleBtn) return;
  const disabled = isMinigamesDisabled();
  toggleBtn.innerText = disabled ? 'Off (Disabled)' : 'On (Enabled)';
  toggleBtn.classList.toggle('active', !disabled);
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
    if (speed === 'turbo') {
      triggerRandomOrder();
    } else {
      state.timeUntilNextOrder = getRandomTimeForSpeed(speed);
      localStorage.setItem(getModeKey('time_until_next_order'), state.timeUntilNextOrder);
    }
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

  if (state.currentScreen === 'grill') {
    renderGrillIngredientsMenu();
    renderGrillCookedInventory();
    initGrillStructure();
    renderGrill();
  } else if (state.currentScreen === 'board') {
    renderBoardUncutMenu();
    renderBoardSlicedInventory();
    initBoardStructure();
    renderBoard();
  } else if (state.currentScreen === 'sink') {
    renderSinkUnwashedMenu();
    renderSinkWashedInventory();
    initSinkStructure();
    renderSink();
  }

  loadCriticModifierState();
  updateCriticModifierBadge();
  if (state.currentActiveOrder) {
    if (state.currentGameMode === 'turbo') {
      updateOrderWidgetsText(state.currentActiveOrder.name, formatTime(state.currentTurboTimeLeft));
    } else {
      updateOrderWidgetsText(state.currentActiveOrder.name);
    }
    startIndecisiveDiceLoop();
  } else {
    stopIndecisiveDiceLoop();
  }

  restoreActiveMinigameIfNeeded();
}

export function initAppControllers() {
  initModalsAndSettings();
  syncMinigamesToggleUI();
  restoreActiveMinigameIfNeeded();

  document.addEventListener('keydown', (e) => {
    handleMinigameKeyDown(e);
  }, true);

  document.getElementById('openSettingsBtn')?.addEventListener('click', () => {
    syncMinigamesToggleUI();
  });

  document.getElementById('toggleMinigamesBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    const nextDisabled = !isMinigamesDisabled();
    setMinigamesDisabled(nextDisabled);
    syncMinigamesToggleUI();
    showToast('Mini-Games', nextDisabled ? 'Mini-games disabled' : 'Mini-games enabled', 'success');
  });

  document.getElementById('modeSandboxBtn')?.addEventListener('click', () => applyGameMode('sandbox'));
  document.getElementById('modeCasualBtn')?.addEventListener('click', () => applyGameMode('casual'));
  document.getElementById('modeTurboBtn')?.addEventListener('click', () => applyGameMode('turbo'));

  const questsModal = document.getElementById('questsModal');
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
      if (newSpeed === 'no-orders') {
        topWidget?.classList.add('hidden');
      } else if (newSpeed === 'turbo') {
        topWidget?.classList.remove('hidden');
        triggerRandomOrder();
      } else {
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
  getPlayPauseBtnEl()?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    toggleMusicPlayback(true);
  });
  document.getElementById('musicNextBtn')?.addEventListener('click', nextMusicTrack);

  window.setTheme = (theme) => {
    const darkBtn = document.getElementById('themeDarkBtn');
    const lightBtn = document.getElementById('themeLightBtn');
    if (theme === 'light') {
      document.body.classList.add('light-theme');
      darkBtn?.classList.remove('active');
      lightBtn?.classList.add('active');
      localStorage.setItem('burger_theme', 'light');
    } else {
      document.body.classList.remove('light-theme');
      lightBtn?.classList.remove('active');
      darkBtn?.classList.add('active');
      localStorage.setItem('burger_theme', 'dark');
    }
  };
  window.setTheme(localStorage.getItem('burger_theme') || 'dark');

  document.getElementById('hardResetBtn')?.addEventListener('click', () => {
    if (!confirm('⚠️ WARNING: Reset all data, settings, screen and show welcome screen?')) return;
    stopAllStationAudio();
    stopMusicPlayback();

    const modes = ['sandbox', 'casual', 'turbo'];
    const modeKeys = [
      'saved_burger_stack',
      'burger_money',
      'burger_ingredient_stock',
      'burger_dirty_stock',
      'burger_glowing_stock',
      'burger_grill_slots',
      'burger_board_slots',
      'burger_sink_slots',
      'burger_active_minigame',
      'current_active_order',
      'time_until_next_order',
      'burger_daily_quests',
      'burger_upgrades',
      'burger_critic_modifier',
      'burger_critic_cooldown'
    ];
    modes.forEach(m => modeKeys.forEach(k => localStorage.removeItem(`${k}_${m}`)));
    [
      'burger_game_mode',
      'burger_mode_speeds',
      'burger_current_screen',
      'burger_minigames_disabled',
      'has_seen_welcome',
      'burgerMakerTutorialCompleted',
      'pinned_burger',
      'burger_sfx_volume',
      'burger_music_volume',
      'burger_music_track_index',
      'burger_music_playing',
      'burger_music_position',
      'unlocked_achievements',
      'seen_achievements_badge'
    ].forEach(k => localStorage.removeItem(k));

    clearActiveMinigameState();
    setMinigamesDisabled(false);
    syncMinigamesToggleUI();
    state.unlockedAchievements = {};
    state.pinnedBurger = null;
    state.currentActiveOrder = null;
    state.isEating = false;
    state.isSqueezed = false;
    state.modeSpeeds = { sandbox: 'no-orders', casual: 'no-orders' };
    state.currentGameMode = 'casual';
    state.currentScreen = 'assembly';
    setSfxVolumeLevel(0.5);
    setMusicVolumeLevel(0.05);
    setCurrentTrackIndex(0);
    setSavedMusicPosition(0);
    setPendingSeekTime(null);
    resetModalsUiState();
    resetAssemblyUiState();

    ['inventorySearchInput', 'shopSearchInput', 'recipesSearchInput'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    renderInventoryModal();
    renderShopModal();
    renderRecipesModal(0);
    updateAchievementsBadge();
    if (sfxRange) sfxRange.value = 50;
    if (sfxVal) sfxVal.innerText = '50%';
    if (musicRange) musicRange.value = 5;
    if (musicVal) musicVal.innerText = '5%';

    document.getElementById('settingsModal')?.classList.remove('open');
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
    if (state.currentBurger.length === 0) {
      showToast('First you need to create a burger', '', 'warning');
      return;
    }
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
    document.getElementById('welcomeModal')?.classList.remove('open');
    document.body.classList.remove('modal-open');
  });
  document.getElementById('welcomeYesBtn')?.addEventListener('click', () => {
    localStorage.setItem('has_seen_welcome', 'true');
    localStorage.setItem('burgerMakerTutorialCompleted', 'true');
    document.getElementById('welcomeModal')?.classList.remove('open');
    document.body.classList.remove('modal-open');
    startTutorial();
  });

  document.getElementById('openTutorialFromSettingsBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    document.getElementById('settingsModal')?.classList.remove('open');
    document.body.classList.remove('modal-open');
    startTutorial();
  });
  document.getElementById('tutorialSkipBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    endTutorial();
  });
  document.getElementById('tutorialNextBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    endTutorial();
  });
  document.getElementById('tutorialPrevBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    endTutorial();
  });
}

registerHook('initDailyQuests', ensureDailyQuestsCurrent);
registerHook('rebuildDailyQuestsForToday', rebuildDailyQuestsForToday);
registerHook('unlockAchievement', unlockAchievement);
