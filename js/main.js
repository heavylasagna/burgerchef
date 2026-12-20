import {
  state,
  isGamePaused,
  registerHook,
  enforceActiveToastLimit,
  loadModeData,
  updateMoneyDisplay,
  showToast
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
  initActivityLogFeature,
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
  initActivityLogFeature();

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
    enforceActiveToastLimit(document.getElementById('toastContainer'));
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
