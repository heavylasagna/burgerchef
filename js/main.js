import {
  state,
  isGamePaused,
  registerHook,
  enforceActiveToastLimit,
  loadModeData,
  updateMoneyDisplay,
  showToast,
  appendActivityLog,
  removeLogEntry,
  clearLogTab
} from './state.js';
import {
  SOUNDS,
  playSound,
  loadMusicTrack,
  currentTrackIndex,
  isMusicPlaying,
  savedMusicPosition,
  ensureMusicToastEl,
  positionMusicToast,
  handleBeforeUnloadMusic,
  handleVisibilityMusic
} from './audio.js';
import {
  updateSinkLogic,
  renderSink,
  updateBoardLogic,
  renderBoard,
  startCuttingSlot,
  updateGrillLogic,
  renderGrill
} from './stations.js';
import {
  switchScreen,
  renderSauces,
  renderIngredientsMenu,
  updateBurgerDisplay,
  updateActionButtonsVisibility,
  updateStationNotificationDots,
  positionServeButtonOnMobile,
  togglePutAwayMode,
  handleSqueezeClick,
  handleResetClick,
  handleEatClick
} from './assembly.js';
import {
  checkOrderSubmission,
  handleForceOrderClick,
  handleSkipOrderClick,
  tickOrdersTimer,
  initOrdersFeature,
  updateCriticModifierBadge
} from './orders.js';
import {
  applyGameMode,
  initModalsAndSettings,
  updatePinnedWidget,
  updateQuestsBadge,
  updateAchievementsBadge,
  updateQuestsResetTimer,
  showWelcomeModalIfNeeded,
  positionTutorialElements,
  getActiveTutorialTarget
} from './modals.js';
import { restoreActiveMinigameIfNeeded } from './minigames.js';

registerHook('showToast', showToast);

let activeActivityLogTab = 'orders';
let isLoggingEveryAction = false;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function describeClickedElement(target) {
  if (!target || !(target instanceof Element)) return null;
  if (target.closest('#activityLogModal')) return null;

  const el = target.closest(
    'button, .recipe-tab, .panel-tab-btn, .ingredient-card, .sauce-chip, .grill-slot, .layer-item, .shop-item-card, .inventory-item-card, .quest-card, .recipe-card, .top-order-widget, .wallet-widget, .modal-overlay, input, [role="button"]'
  ) || target;

  const id = el.id ? `#${el.id}` : '';
  const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const title = el.getAttribute('title') || el.getAttribute('aria-label') || '';
  const label = text || title || id || el.tagName.toLowerCase();

  if (el.classList.contains('grill-slot')) {
    const idx = Number(el.dataset.index) + 1;
    return `Clicked ${state.currentScreen} slot #${idx}`;
  }
  if (el.classList.contains('ingredient-card')) {
    const name = el.querySelector('.ingredient-name')?.textContent?.trim() || label;
    return `Clicked ingredient card: ${name}`;
  }
  if (el.classList.contains('sauce-chip')) {
    return `Clicked sauce: ${label}`;
  }
  if (el.classList.contains('recipe-tab') || el.classList.contains('panel-tab-btn')) {
    return `Switched tab to "${label}"`;
  }
  if (el.classList.contains('modal-overlay')) {
    return `Clicked outside modal (${id || 'overlay'})`;
  }
  return `Clicked "${label}"${id ? ` (${id})` : ''}`;
}

function initEveryActionLogger() {
  document.addEventListener('click', (e) => {
    if (isLoggingEveryAction) return;
    const desc = describeClickedElement(e.target);
    if (!desc) return;
    isLoggingEveryAction = true;
    try {
      appendActivityLog(desc);
    } finally {
      isLoggingEveryAction = false;
    }
  }, true);
}

function formatServedHtmlForLog(entry) {
  if (Array.isArray(entry.servedItems) && entry.servedItems.length > 0) {
    return entry.servedItems
      .map(item => item.isWrong
        ? `<span class="log-wrong-item">${escapeHtml(item.label)}</span>`
        : escapeHtml(item.label))
      .join(', ');
  }
  return escapeHtml(entry.servedText || 'Nothing');
}

function renderActivityLogModal() {
  const body = document.getElementById('activityLogBody');
  const clearBtn = document.getElementById('clearActivityLogBtn');
  const tabOrders = document.getElementById('logTabOrders');
  const tabActivity = document.getElementById('logTabActivity');

  tabOrders?.classList.toggle('active', activeActivityLogTab === 'orders');
  tabActivity?.classList.toggle('active', activeActivityLogTab === 'activity');

  if (!body) return;

  if (activeActivityLogTab === 'orders') {
    const entries = Array.isArray(state.orderLogs) ? state.orderLogs : [];
    if (clearBtn) clearBtn.disabled = entries.length === 0;

    if (entries.length === 0) {
      body.innerHTML = `<div class="log-empty-state">No order logs yet</div>`;
      return;
    }

    body.innerHTML = entries.map(entry => {
      const statusClass = ['success', 'warning', 'error', 'info'].includes(entry.status) ? entry.status : 'info';
      const servedHtml = formatServedHtmlForLog(entry);
      return `
        <div class="log-entry-card ${statusClass}" data-log-id="${escapeHtml(entry.id)}">
          <div class="log-entry-main">
            <div class="log-entry-title">${escapeHtml(entry.recipeName || 'Order')}</div>
            <div class="log-entry-line"><strong>Client trait:</strong> ${escapeHtml(entry.clientTrait || 'None')}</div>
            <div class="log-entry-line"><strong>Served:</strong> ${servedHtml}</div>
            <div class="log-entry-line"><strong>Reward:</strong> ${escapeHtml(entry.rewardText || 'Skipped')}</div>
          </div>
          <div class="log-entry-side">
            <span class="log-entry-time">${escapeHtml(entry.time || '')}</span>
            <button type="button" class="log-entry-remove-btn" title="Remove entry" data-remove-log-id="${escapeHtml(entry.id)}" data-remove-log-tab="orders">✕</button>
          </div>
        </div>
      `;
    }).join('');
  } else {
    const entries = Array.isArray(state.activityLogs) ? state.activityLogs : [];
    if (clearBtn) clearBtn.disabled = entries.length === 0;

    if (entries.length === 0) {
      body.innerHTML = `<div class="log-empty-state">No actions recorded yet</div>`;
      return;
    }

    body.innerHTML = entries.map(entry => `
      <div class="log-plain-row" data-log-id="${escapeHtml(entry.id)}">
        <span class="log-plain-text">${escapeHtml(entry.text || '')}</span>
        <div class="log-entry-side">
          <span class="log-entry-time">${escapeHtml(entry.time || '')}</span>
          <button type="button" class="log-entry-remove-btn" title="Remove entry" data-remove-log-id="${escapeHtml(entry.id)}" data-remove-log-tab="activity">✕</button>
        </div>
      </div>
    `).join('');
  }
}

function initActivityLogModalFeature() {
  const modal = document.getElementById('activityLogModal');
  const openBtn = document.getElementById('openActivityLogBtn');
  const closeBtn = document.getElementById('closeActivityLogModal');
  const clearBtn = document.getElementById('clearActivityLogBtn');
  const tabOrders = document.getElementById('logTabOrders');
  const tabActivity = document.getElementById('logTabActivity');
  const body = document.getElementById('activityLogBody');

  openBtn?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    renderActivityLogModal();
    modal?.classList.add('open');
    document.body.classList.add('modal-open');
  });

  closeBtn?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    modal?.classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) {
      document.body.classList.remove('modal-open');
    }
    positionMusicToast();
  });

  tabOrders?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    activeActivityLogTab = 'orders';
    renderActivityLogModal();
  });

  tabActivity?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    activeActivityLogTab = 'activity';
    renderActivityLogModal();
  });

  clearBtn?.addEventListener('click', () => {
    const tabName = activeActivityLogTab === 'orders' ? 'Orders' : 'Other actions';
    if (!confirm(`⚠️ Clear all logs in "${tabName}"?`)) return;
    playSound(SOUNDS.buttons);
    clearLogTab(activeActivityLogTab);
    renderActivityLogModal();
  });

  body?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-log-id]');
    if (!btn) return;
    e.stopPropagation();
    const entryId = btn.getAttribute('data-remove-log-id');
    const tab = btn.getAttribute('data-remove-log-tab') || activeActivityLogTab;
    playSound(SOUNDS.buttons);
    removeLogEntry(tab, entryId);
    renderActivityLogModal();
  });

  registerHook('onLogsUpdated', () => {
    if (modal?.classList.contains('open')) {
      renderActivityLogModal();
    }
  });
}

function initOpacityToggle() {
  const bottomPanel = document.getElementById('bottomPanel');
  document.querySelectorAll('.panel:not(.bottom-panel) .panel-title').forEach(title => {
    title.style.cursor = 'pointer';
    title.addEventListener('click', () => {
      if (window.innerWidth <= 900) return;
      title.closest('.panel')?.classList.toggle('dimmed');
    });
  });

  if (bottomPanel) {
    bottomPanel.addEventListener('click', (e) => {
      if (window.innerWidth <= 900) return;
      if (e.target.closest('button, .sauce-chip, input')) return;
      bottomPanel.classList.toggle('dimmed');
    });
  }

  ['topOrderWidget', 'walletWidget'].forEach(id => {
    const el = document.getElementById(id);
    el?.addEventListener('click', () => el.classList.toggle('dimmed'));
  });
}

window.handleTabClick = function (cbName, catId) {
  const scrollPos = document.querySelector(`#cat-tabs-${cbName}`)?.scrollLeft ?? 0;
  const map = {
    setAssemblyCategory: window.setAssemblyCategory,
    setGrillRawCategory: window.setGrillRawCategory,
    setGrillCookedCategory: window.setGrillCookedCategory,
    setBoardUncutCategory: window.setBoardUncutCategory,
    setBoardSlicedCategory: window.setBoardSlicedCategory,
    setSinkUnwashedCategory: window.setSinkUnwashedCategory,
    setSinkWashedCategory: window.setSinkWashedCategory,
    switchRecipeCategory: window.switchRecipeCategory
  };
  map[cbName]?.(catId, scrollPos);
};

document.addEventListener('DOMContentLoaded', () => {
  loadModeData();
  initOpacityToggle();
  initModalsAndSettings();
  initActivityLogModalFeature();
  initEveryActionLogger();

  document.getElementById('switchToAssemblyBtn')?.addEventListener('click', () => switchScreen('assembly'));
  document.getElementById('switchToGrillBtn')?.addEventListener('click', () => switchScreen('grill'));
  document.getElementById('switchToBoardBtn')?.addEventListener('click', () => switchScreen('board'));
  document.getElementById('switchToSinkBtn')?.addEventListener('click', () => switchScreen('sink'));

  const submitHandler = () => {
    if (state.currentActiveOrder && state.currentBurger.length > 0) checkOrderSubmission();
    else showToast('No active order or burger is empty!', '', 'warning');
  };
  document.getElementById('submitOrderBtn')?.addEventListener('click', submitHandler);
  const serveBtn = document.getElementById('serveFloatingBtn');
  if (serveBtn) {
    serveBtn.classList.add('serve-btn-above-ingredients');
    serveBtn.addEventListener('click', submitHandler);
  }

  const putAwayBtn = document.getElementById('putAwayFloatingBtn');
  if (putAwayBtn) {
    putAwayBtn.classList.add('serve-btn-above-ingredients');
    putAwayBtn.addEventListener('click', togglePutAwayMode);
  }

  document.getElementById('knifeBtn')?.addEventListener('click', () => {
    playSound(SOUNDS.buttons);
    state.boardSlots.forEach((slot, idx) => { if (slot && slot.state === 'uncut') startCuttingSlot(idx); });
  });

  document.getElementById('squeezeBtn')?.addEventListener('click', handleSqueezeClick);
  document.getElementById('resetBtn')?.addEventListener('click', handleResetClick);
  document.getElementById('eatBtn')?.addEventListener('click', handleEatClick);
  document.getElementById('forceOrderBtn')?.addEventListener('click', handleForceOrderClick);
  document.getElementById('skipOrderBtn')?.addEventListener('click', handleSkipOrderClick);

  document.getElementById('criticModifierBadge')?.addEventListener('click', (e) => {
    e.stopPropagation();
    e.currentTarget.classList.toggle('semi-transparent');
  });

  const isSettingsOpen = () => Boolean(document.getElementById('settingsModal')?.classList.contains('open'));
  loadMusicTrack(currentTrackIndex, isMusicPlaying, isMusicPlaying && !isSettingsOpen(), savedMusicPosition);
  window.addEventListener('beforeunload', handleBeforeUnloadMusic);
  document.addEventListener('visibilitychange', handleVisibilityMusic);

  applyGameMode(state.currentGameMode);
  switchScreen(state.currentScreen, true);
  renderSauces();
  renderIngredientsMenu();
  updateBurgerDisplay(false);
  updatePinnedWidget();
  updateMoneyDisplay();
  updateActionButtonsVisibility();
  updateStationNotificationDots();
  positionServeButtonOnMobile();
  ensureMusicToastEl();
  initOrdersFeature();
  showWelcomeModalIfNeeded();
  updateQuestsBadge();
  updateAchievementsBadge();
  restoreActiveMinigameIfNeeded();

  const syncStationTimestampsOnPause = (slots) => {
    if (!Array.isArray(slots)) return;
    const now = Date.now();
    slots.forEach(slot => {
      if (!slot) return;
      if (typeof slot.lastTickTime === 'number') slot.lastTickTime = now;
      if (typeof slot.lastUpdateTime === 'number') slot.lastUpdateTime = now;
    });
  };

  setInterval(() => {
    if (isGamePaused()) {
      syncStationTimestampsOnPause(state.sinkSlots);
      return;
    }
    updateSinkLogic();
    if (state.currentScreen === 'sink') renderSink();
    else updateStationNotificationDots();
  }, 50);

  setInterval(() => {
    if (isGamePaused()) {
      syncStationTimestampsOnPause(state.boardSlots);
      return;
    }
    updateBoardLogic();
    if (state.currentScreen === 'board') renderBoard();
    else updateStationNotificationDots();
  }, 50);

  setInterval(() => {
    if (isGamePaused()) {
      syncStationTimestampsOnPause(state.grillSlots);
      return;
    }
    updateGrillLogic();
    if (state.currentScreen === 'grill') renderGrill();
    else updateStationNotificationDots();
  }, 50);

  setInterval(() => {
    if (isGamePaused()) return;
    tickOrdersTimer();
    updateQuestsResetTimer();
  }, 1000);

  window.addEventListener('resize', () => {
    enforceActiveToastLimit();
    updateActionButtonsVisibility();
    positionServeButtonOnMobile();
    positionMusicToast();
    updateCriticModifierBadge();
    const target = getActiveTutorialTarget();
    if (target) positionTutorialElements(target);
  });

  window.addEventListener('scroll', () => {
    positionServeButtonOnMobile();
    positionMusicToast();
  }, { passive: true });
});
