import {
  GRILLABLE_ITEMS,
  BOARD_PRODUCE_ITEMS,
  SINK_WASHABLE_ITEMS
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  isPausedForSettings,
  getModeKey,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  showToast
} from './state.js';
import { SOUNDS, playSound } from './audio.js';

const MINIGAME_TRIGGER_CHANCE = 0.20;
const GLOBAL_TIMEOUT_MS = 90000;
const RESULT_PAUSE_MS = 1500;

let activeMinigame = null;
let rafId = null;
let timeoutTimerId = null;
let resultTimerId = null;
let keydownHandler = null;
let pointerMoveHandler = null;
let pointerUpHandler = null;

function getMinigameLabel(mg) {
  if (!mg) return 'Mini-game';
  if (mg.type === 'grill') {
    const name = GRILLABLE_ITEMS[mg.rawId]?.name || mg.rawId || 'item';
    return `Grill mini-game (${name})`;
  }
  if (mg.type === 'board') {
    const name = BOARD_PRODUCE_ITEMS[mg.produceKey]?.name || mg.produceKey || 'item';
    return `Board mini-game (${name})`;
  }
  if (mg.type === 'sink') {
    const name = SINK_WASHABLE_ITEMS[mg.unwashedId]?.name || mg.unwashedId || 'item';
    return `Sink mini-game (${name})`;
  }
  return 'Mini-game';
}

function getMinigameStorageKey() {
  return getModeKey('burger_active_minigame');
}

function saveMinigameState() {
  if (!activeMinigame) {
    localStorage.removeItem(getMinigameStorageKey());
    return;
  }
  const {
    type, slotIndex, produceKey, rawId, unwashedId,
    isDirty, isGlowing, startedAt, pausedAt, durationMs, noTimer,
    clicks, targetClicks, cursorPos, cursorDir, cursorSpeed,
    greenStart, greenEnd, grillStep, grillTotalSteps,
    spots, status, isSuccess
  } = activeMinigame;
  localStorage.setItem(getMinigameStorageKey(), JSON.stringify({
    type, slotIndex, produceKey, rawId, unwashedId,
    isDirty, isGlowing, startedAt, pausedAt, durationMs, noTimer,
    clicks, targetClicks, cursorPos, cursorDir, cursorSpeed,
    greenStart, greenEnd, grillStep, grillTotalSteps,
    spots, status, isSuccess
  }));
}

export function clearSavedMinigameState() {
  localStorage.removeItem(getMinigameStorageKey());
}

export function isMinigameActive() {
  return Boolean(activeMinigame);
}

function cleanupLoopAndListeners() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (timeoutTimerId) {
    clearTimeout(timeoutTimerId);
    timeoutTimerId = null;
  }
  if (resultTimerId) {
    clearTimeout(resultTimerId);
    resultTimerId = null;
  }
  if (keydownHandler) {
    window.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
  if (pointerMoveHandler) {
    window.removeEventListener('pointermove', pointerMoveHandler);
    pointerMoveHandler = null;
  }
  if (pointerUpHandler) {
    window.removeEventListener('pointerup', pointerUpHandler);
    pointerUpHandler = null;
  }
}

function shiftStationTimersOnResume(pausedAtMs, resumeAtMs) {
  const resumeNow = resumeAtMs || Date.now();
  const delta = typeof pausedAtMs === 'number' ? Math.max(0, resumeNow - pausedAtMs) : 0;

  let grillChanged = false;
  state.grillSlots.forEach(slot => {
    if (!slot) return;
    if (slot.pendingBurnStartOnResume) {
      slot.burnStartTime = resumeNow;
      delete slot.pendingBurnStartOnResume;
      grillChanged = true;
      return;
    }
    if (delta > 0) {
      if (typeof slot.startTime === 'number') slot.startTime += delta;
      if (typeof slot.flipStartTime === 'number') slot.flipStartTime += delta;
      if (typeof slot.burnStartTime === 'number') slot.burnStartTime += delta;
      grillChanged = true;
    }
  });
  if (grillChanged) saveGrillState();

  if (delta <= 0) return;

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

function closeMinigameOverlay(options = {}) {
  const { timedOut = false } = options;
  const closedMg = activeMinigame;
  const pausedAtMs = closedMg?.pausedAt;
  cleanupLoopAndListeners();
  activeMinigame = null;
  clearSavedMinigameState();

  const overlay = document.getElementById('minigameOverlay');
  if (overlay) {
    overlay.classList.remove('open');
    overlay.innerHTML = '';
  }
  document.body.classList.remove('minigame-open');

  shiftStationTimersOnResume(pausedAtMs, Date.now());

  if (timedOut) {
    if (closedMg) {
      callHook('logAction', 'minigames', `${getMinigameLabel(closedMg)} timed out`);
    }
    showToast('Mini game was open for too long so it was closed', '', 'warning');
  }

  if (state.currentScreen === 'grill') callHook('renderGrill');
  else if (state.currentScreen === 'board') callHook('renderBoard');
  else if (state.currentScreen === 'sink') callHook('renderSink');
}

export function abortMinigameOnReset() {
  cleanupLoopAndListeners();
  activeMinigame = null;
  clearSavedMinigameState();
  const overlay = document.getElementById('minigameOverlay');
  if (overlay) {
    overlay.classList.remove('open');
    overlay.innerHTML = '';
  }
  document.body.classList.remove('minigame-open');
}

function getProduceParticleColors(produceKey) {
  const map = {
    tomato: ['#ff5252', '#ff1744', '#ff8a80', '#d50000'],
    lettuce: ['#81c784', '#4caf50', '#a5d6a7', '#2e7d32'],
    pickles: ['#9ccc65', '#689f38', '#c5e1a5', '#33691e'],
    'red-onion': ['#ce93d8', '#ab47bc', '#f3e5f5', '#7b1fa2'],
    'white-onion': ['#fff9c4', '#f5f5f5', '#e0e0e0', '#fff59d'],
    champignons: ['#d7ccc8', '#a1887f', '#efebe9', '#8d6e63'],
    cheese: ['#ffd54f', '#ffb300', '#ffe082', '#ff8f00']
  };
  return map[produceKey] || ['#ffb300', '#ffe082', '#ffffff'];
}

function spawnBoardParticles(containerEl, produceKey) {
  if (!containerEl) return;
  const colors = getProduceParticleColors(produceKey);
  const count = 12;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'mg-particle';
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const dist = 42 + Math.random() * 58;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
    p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
    p.style.backgroundColor = colors[i % colors.length];
    const size = 6 + Math.floor(Math.random() * 6);
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    containerEl.appendChild(p);
    setTimeout(() => p.remove(), 550);
  }
}

function spawnSinkWaterSplash(containerEl, xPct, yPct) {
  if (!containerEl) return;
  for (let i = 0; i < 4; i++) {
    const drop = document.createElement('div');
    drop.className = 'mg-water-splash';
    const angle = Math.random() * Math.PI * 2;
    const dist = 18 + Math.random() * 28;
    drop.style.left = `${xPct}%`;
    drop.style.top = `${yPct}%`;
    drop.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    drop.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
    containerEl.appendChild(drop);
    setTimeout(() => drop.remove(), 450);
  }
}

function getGrillDifficultyConfig() {
  if (state.currentGameMode === 'sandbox') {
    return {
      widths: [34, 26, 18],
      speeds: [72, 105, 140]
    };
  }
  if (state.currentGameMode === 'turbo') {
    return {
      widths: [16, 11, 7],
      speeds: [145, 195, 245]
    };
  }
  return {
    widths: [24, 17, 11],
    speeds: [92, 128, 165]
  };
}

function getBoardAndSinkDurationMs() {
  if (state.currentGameMode === 'sandbox') {
    return { durationMs: 0, noTimer: true };
  }
  if (state.currentGameMode === 'turbo') {
    return { durationMs: 4000, noTimer: false };
  }
  return { durationMs: 8000, noTimer: false };
}

function getGrillStageParams(stepIndex) {
  const { widths, speeds } = getGrillDifficultyConfig();
  const idx = Math.max(0, Math.min(2, stepIndex));
  const width = widths[idx];
  const minStart = 12;
  const maxStart = Math.max(minStart + 1, 88 - width);
  const start = minStart + Math.floor(Math.random() * (maxStart - minStart + 1));
  return {
    greenStart: start,
    greenEnd: start + width,
    speed: speeds[idx]
  };
}

function resolveFriedEggSprite(cfg, rawId) {
  if (cfg?.cookedImage) return cfg.cookedImage;
  if (rawId === 'raw-egg' || rawId === 'egg') {
    return GRILLABLE_ITEMS['fried-egg']?.rawImage || 'fried-egg.png';
  }
  return null;
}

function applyMinigameOutcome(mg, success) {
  if (!mg || mg.status === 'finished') return;
  mg.status = 'finished';
  mg.isSuccess = Boolean(success);
  saveMinigameState();

  const label = getMinigameLabel(mg);
  if (success) {
    if (mg.type === 'board') {
      callHook('logAction', 'minigames', `${label}: success (x6 yield)`);
    } else {
      callHook('logAction', 'minigames', `${label}: success (bonus reward)`);
    }
  } else {
    if (mg.type === 'grill') {
      callHook('logAction', 'minigames', `${label}: fail (item burned)`);
    } else if (mg.type === 'board') {
      callHook('logAction', 'minigames', `${label}: fail (x1 yield)`);
    } else {
      callHook('logAction', 'minigames', `${label}: fail (dirty result)`);
    }
  }

  const overlay = document.getElementById('minigameOverlay');
  const statusBanner = overlay?.querySelector('.mg-result-banner');
  const imgEl = overlay?.querySelector('.mg-product-img');

  if (mg.type === 'grill') {
    const slot = state.grillSlots[mg.slotIndex];
    if (slot) {
      const cfg = GRILLABLE_ITEMS[slot.rawId];
      const isEgg = slot.rawId === 'raw-egg' || slot.rawId === 'egg';
      const keepIntermediateSprites = !cfg?.needsFlip;
      const cookedSprite = resolveFriedEggSprite(cfg, slot.rawId);

      if (success) {
        slot.state = 'ready';
        slot.isFlipped = true;
        slot.burnStartTime = Date.now();
        slot.pendingBurnStartOnResume = true;
        slot.notified = true;
        slot.isGlowing = true;
        slot.justFlipped = true;
        if (imgEl) {
          if (cookedSprite) imgEl.src = cookedSprite;
          imgEl.classList.remove('unwashed-filter');
          imgEl.classList.add('mg-anim-flip', 'orange-glow-item');
        }
        playSound(SOUNDS.complete);
      } else {
        slot.state = 'charred';
        slot.isGlowing = false;
        slot.justBurned = true;
        delete slot.pendingBurnStartOnResume;
        if (imgEl) {
          if ((isEgg || !keepIntermediateSprites) && cookedSprite) {
            imgEl.src = cookedSprite;
          }
          imgEl.classList.remove('orange-glow-item');
          imgEl.classList.add('mg-anim-shake', 'charred');
        }
        playSound(SOUNDS.burnt);
      }
      saveGrillState();
      callHook('renderGrill');
    }
  } else if (mg.type === 'board') {
    const slot = state.boardSlots[mg.slotIndex];
    if (slot) {
      if (success) {
        slot.state = 'ready';
        slot.notified = true;
        slot.yieldCount = 6;
        slot.isSpoiled = false;
        const cfg = BOARD_PRODUCE_ITEMS[slot.produceKey];
        if (imgEl && cfg) {
          imgEl.src = cfg.slicedImage;
          imgEl.classList.add('mg-anim-pulse');
        }
        playSound(SOUNDS.complete);
      } else {
        slot.state = 'ready';
        slot.notified = true;
        slot.yieldCount = 1;
        slot.isSpoiled = false;
        const cfg = BOARD_PRODUCE_ITEMS[slot.produceKey];
        if (imgEl && cfg) {
          imgEl.src = cfg.slicedImage;
          imgEl.classList.add('mg-anim-shake');
        }
        playSound(SOUNDS.wrongOrder);
      }
      saveBoardState();
      callHook('renderBoard');
    }
  } else if (mg.type === 'sink') {
    const slot = state.sinkSlots[mg.slotIndex];
    if (slot) {
      if (success) {
        slot.state = 'ready';
        slot.notified = true;
        slot.isGlowing = true;
        slot.isDirtyResult = false;
        const cfg = SINK_WASHABLE_ITEMS[slot.unwashedId];
        if (imgEl && cfg) {
          imgEl.src = cfg.washedImage;
          imgEl.classList.remove('unwashed-filter');
          imgEl.classList.add('orange-glow-item');
        }
        playSound(SOUNDS.complete);
      } else {
        slot.state = 'ready';
        slot.notified = true;
        slot.isGlowing = false;
        slot.isDirtyResult = true;
        if (imgEl) {
          imgEl.classList.add('mg-anim-shake', 'unwashed-filter');
        }
        playSound(SOUNDS.wrongOrder);
      }
      saveSinkState();
      callHook('renderSink');
    }
  }

  if (statusBanner) {
    statusBanner.className = `mg-result-banner show ${success ? 'success' : 'fail'}`;
    if (success) {
      if (mg.type === 'grill') statusBanner.innerText = 'Success! Bonus reward for this item.';
      else if (mg.type === 'board') statusBanner.innerText = 'Success! Bonus items granted.';
      else statusBanner.innerText = 'Success! Bonus reward for this item.';
    } else {
      if (mg.type === 'grill') statusBanner.innerText = 'Fail! This item burned.';
      else if (mg.type === 'board') statusBanner.innerText = 'Fail! You lost some items.';
      else statusBanner.innerText = "Fail! Can't be washed again.";
    }
  }

  resultTimerId = setTimeout(() => {
    closeMinigameOverlay({ timedOut: false });
  }, RESULT_PAUSE_MS);
}

function buildGrillMinigameUI(overlay, mg) {
  const cfg = GRILLABLE_ITEMS[mg.rawId];
  const imgSrc = cfg ? cfg.rawImage : '';
  const glowClass = mg.isGlowing ? 'orange-glow-item' : '';
  const dirtyClass = mg.isDirty ? 'unwashed-filter' : '';
  const totalSteps = mg.grillTotalSteps || 3;
  const keepIntermediateSprites = !cfg?.needsFlip;

  overlay.innerHTML = `
    <div class="mg-window mg-theme-grill" role="dialog" aria-modal="true">
      <div class="mg-grill-track-wrapper">
        <div class="mg-grill-track" id="mgGrillTrack">
          <div class="mg-grill-green-zone" id="mgGrillGreenZone" style="left:${mg.greenStart}%; width:${mg.greenEnd - mg.greenStart}%;"></div>
          <div class="mg-grill-cursor" id="mgGrillCursor" style="left:${mg.cursorPos}%;"></div>
        </div>
      </div>
      <div class="mg-stage-box mg-grill-surface" id="mgGrillTapArea">
        <img src="${imgSrc}" alt="${cfg?.name || 'Item'}" class="mg-product-img ${dirtyClass} ${glowClass}" id="mgGrillProductImg">
        <div class="mg-result-banner"></div>
      </div>
      <button type="button" class="mg-action-btn" id="mgGrillActionBtn">Flip</button>
      <div class="mg-footer-note">Click when the white bar lands on green zone</div>
    </div>
  `;

  const productImg = overlay.querySelector('#mgGrillProductImg');
  const greenZoneEl = overlay.querySelector('#mgGrillGreenZone');

  const triggerAttempt = (e) => {
    if (e) {
      e.stopPropagation();
    }
    if (isPausedForSettings() || !activeMinigame || activeMinigame.status !== 'playing') return;

    const hit = activeMinigame.cursorPos >= activeMinigame.greenStart && activeMinigame.cursorPos <= activeMinigame.greenEnd;
    if (!hit) {
      applyMinigameOutcome(activeMinigame, false);
      return;
    }

    activeMinigame.grillStep = (activeMinigame.grillStep || 0) + 1;
    if (productImg) {
      productImg.classList.remove('mg-anim-flip');
      void productImg.offsetWidth;
      productImg.classList.add('mg-anim-flip');
      if (!keepIntermediateSprites && cfg) {
        if (activeMinigame.grillStep === 1 && cfg.flip1Image) productImg.src = cfg.flip1Image;
        else if (activeMinigame.grillStep === 2 && cfg.flip2Image) productImg.src = cfg.flip2Image;
      }
    }

    if (activeMinigame.grillStep >= totalSteps) {
      applyMinigameOutcome(activeMinigame, true);
      return;
    }

    playSound(SOUNDS.buttons);
    const nextStage = getGrillStageParams(activeMinigame.grillStep);
    activeMinigame.greenStart = nextStage.greenStart;
    activeMinigame.greenEnd = nextStage.greenEnd;
    activeMinigame.cursorSpeed = nextStage.speed;

    if (greenZoneEl) {
      greenZoneEl.style.left = `${activeMinigame.greenStart}%`;
      greenZoneEl.style.width = `${activeMinigame.greenEnd - activeMinigame.greenStart}%`;
    }
    saveMinigameState();
  };

  overlay.querySelector('#mgGrillTapArea')?.addEventListener('pointerdown', triggerAttempt);
  overlay.querySelector('#mgGrillActionBtn')?.addEventListener('pointerdown', triggerAttempt);

  keydownHandler = (e) => {
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      triggerAttempt();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  window.addEventListener('keydown', keydownHandler, true);

  let lastTs = performance.now();
  const loop = (nowTs) => {
    if (!activeMinigame || activeMinigame.status !== 'playing') return;
    if (isPausedForSettings()) {
      lastTs = nowTs;
      rafId = requestAnimationFrame(loop);
      return;
    }
    const dt = Math.min(0.1, (nowTs - lastTs) / 1000);
    lastTs = nowTs;

    const speed = activeMinigame.cursorSpeed || 105;
    activeMinigame.cursorPos += activeMinigame.cursorDir * speed * dt;
    if (activeMinigame.cursorPos >= 100) {
      activeMinigame.cursorPos = 100;
      activeMinigame.cursorDir = -1;
    } else if (activeMinigame.cursorPos <= 0) {
      activeMinigame.cursorPos = 0;
      activeMinigame.cursorDir = 1;
    }

    const cursorEl = document.getElementById('mgGrillCursor');
    if (cursorEl) cursorEl.style.left = `${activeMinigame.cursorPos}%`;
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

function buildBoardMinigameUI(overlay, mg) {
  const cfg = BOARD_PRODUCE_ITEMS[mg.produceKey];
  const imgSrc = cfg ? cfg.rawImage : '';
  const glowClass = mg.isGlowing ? 'orange-glow-item' : '';
  const dirtyClass = mg.isDirty ? 'unwashed-filter' : '';
  const hasTimer = !mg.noTimer && Number(mg.durationMs) > 0;
  const initialTimerText = `${((mg.durationMs || 8000) / 1000).toFixed(2)}s`;
  const headerHtml = hasTimer
    ? `<div class="mg-header mg-header-centered"><span class="mg-timer" id="mgBoardTimer">${initialTimerText}</span></div>`
    : '';

  overlay.innerHTML = `
    <div class="mg-window mg-theme-board" role="dialog" aria-modal="true">
      ${headerHtml}
      <div class="mg-progress-row">
        <div class="mg-progress-track">
          <div class="mg-progress-fill" id="mgBoardProgressFill" style="width:${(mg.clicks / mg.targetClicks) * 100}%"></div>
        </div>
      </div>
      <div class="mg-stage-box mg-board-surface" id="mgBoardTapArea">
        <img src="${imgSrc}" alt="${cfg?.name || 'Produce'}" class="mg-product-img ${dirtyClass} ${glowClass}" id="mgBoardProductImg">
        <div class="mg-particles-layer" id="mgBoardParticles"></div>
        <div class="mg-result-banner"></div>
      </div>
      <div class="mg-footer-note">Click the item quickly</div>
    </div>
  `;

  const tapArea = overlay.querySelector('#mgBoardTapArea');
  const productImg = overlay.querySelector('#mgBoardProductImg');
  const particlesLayer = overlay.querySelector('#mgBoardParticles');

  const handleChopTap = (e) => {
    if (e) {
      e.stopPropagation();
    }
    if (isPausedForSettings() || !activeMinigame || activeMinigame.status !== 'playing') return;

    activeMinigame.clicks = Math.min(activeMinigame.targetClicks, activeMinigame.clicks + 1);
    playSound(SOUNDS.chop);

    if (productImg) {
      productImg.classList.remove('mg-anim-pulse');
      void productImg.offsetWidth;
      productImg.classList.add('mg-anim-pulse');
    }
    spawnBoardParticles(particlesLayer, activeMinigame.produceKey);

    const pct = (activeMinigame.clicks / activeMinigame.targetClicks) * 100;
    const fillEl = document.getElementById('mgBoardProgressFill');
    if (fillEl) fillEl.style.width = `${pct}%`;

    saveMinigameState();

    if (activeMinigame.clicks >= activeMinigame.targetClicks) {
      applyMinigameOutcome(activeMinigame, true);
    }
  };

  tapArea?.addEventListener('pointerdown', handleChopTap);

  keydownHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  window.addEventListener('keydown', keydownHandler, true);

  if (!hasTimer) return;

  const loop = () => {
    if (!activeMinigame || activeMinigame.status !== 'playing') return;
    if (isPausedForSettings()) {
      rafId = requestAnimationFrame(loop);
      return;
    }
    const elapsed = Date.now() - activeMinigame.startedAt;
    const remainingMs = Math.max(0, activeMinigame.durationMs - elapsed);
    const timerEl = document.getElementById('mgBoardTimer');
    if (timerEl) {
      timerEl.innerText = `${(remainingMs / 1000).toFixed(2)}s`;
      timerEl.classList.toggle('low-time', remainingMs <= 1500);
    }

    if (remainingMs <= 0) {
      const won = activeMinigame.clicks >= activeMinigame.targetClicks;
      applyMinigameOutcome(activeMinigame, won);
      return;
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

function buildSinkMinigameUI(overlay, mg) {
  const cfg = SINK_WASHABLE_ITEMS[mg.unwashedId];
  const imgSrc = cfg ? cfg.rawImage : '';
  const hasTimer = !mg.noTimer && Number(mg.durationMs) > 0;
  const initialTimerText = `${((mg.durationMs || 8000) / 1000).toFixed(1)}s`;
  const headerHtml = hasTimer
    ? `<div class="mg-header mg-header-centered"><span class="mg-timer" id="mgSinkTimer">${initialTimerText}</span></div>`
    : '';

  const spotsHtml = mg.spots.map((sp, idx) => `
    <div class="mg-dirt-spot" data-spot-idx="${idx}" style="left:${sp.x}%; top:${sp.y}%; width:${sp.radius * 2}px; height:${sp.radius * 2}px; opacity:${sp.hp}; transform: translate(-50%, -50%) scale(${0.35 + sp.hp * 0.65});"></div>
  `).join('');

  overlay.innerHTML = `
    <div class="mg-window mg-theme-sink" role="dialog" aria-modal="true">
      ${headerHtml}
      <div class="mg-progress-row">
        <div class="mg-progress-track">
          <div class="mg-progress-fill sink-fill" id="mgSinkProgressFill" style="width:0%"></div>
        </div>
      </div>
      <div class="mg-stage-box mg-sink-surface" id="mgSinkArea">
        <div class="mg-sink-item-box" id="mgSinkItemBox">
          <img src="${imgSrc}" alt="${cfg?.name || 'Produce'}" class="mg-product-img unwashed-filter" id="mgSinkProductImg">
          <div class="mg-spots-layer" id="mgSinkSpotsLayer">${spotsHtml}</div>
        </div>
        <div class="mg-sponge-cursor" id="mgSpongeCursor">🧽</div>
        <div class="mg-result-banner"></div>
      </div>
      <div class="mg-footer-note">Move the sponge to remove dirt</div>
    </div>
  `;

  const sinkArea = overlay.querySelector('#mgSinkArea');
  const spotsLayer = overlay.querySelector('#mgSinkSpotsLayer');
  const spongeEl = overlay.querySelector('#mgSpongeCursor');
  let isPointerDown = false;
  let lastSplashTime = 0;

  const updateProgressUI = () => {
    const totalInitial = activeMinigame.spots.length;
    const remaining = activeMinigame.spots.reduce((acc, s) => acc + Math.max(0, s.hp), 0);
    const pct = Math.min(100, Math.round(((totalInitial - remaining) / totalInitial) * 100));
    const fillEl = document.getElementById('mgSinkProgressFill');
    if (fillEl) fillEl.style.width = `${pct}%`;

    const prodImg = document.getElementById('mgSinkProductImg');
    if (prodImg && pct >= 85) {
      prodImg.classList.remove('unwashed-filter');
    }
    return remaining <= 0.01;
  };

  updateProgressUI();

  const scrubAtClientPos = (clientX, clientY) => {
    if (isPausedForSettings() || !activeMinigame || activeMinigame.status !== 'playing' || !sinkArea || !spotsLayer) return;
    const areaRect = sinkArea.getBoundingClientRect();
    const relX = Math.max(0, Math.min(areaRect.width, clientX - areaRect.left));
    const relY = Math.max(0, Math.min(areaRect.height, clientY - areaRect.top));

    if (spongeEl) {
      spongeEl.style.left = `${relX}px`;
      spongeEl.style.top = `${relY}px`;
      spongeEl.classList.add('scrubbing');
    }

    const layerRect = spotsLayer.getBoundingClientRect();
    let scrubbedAny = false;

    activeMinigame.spots.forEach((spot, idx) => {
      if (spot.hp <= 0) return;
      const spotCenterX = layerRect.left + (spot.x / 100) * layerRect.width;
      const spotCenterY = layerRect.top + (spot.y / 100) * layerRect.height;
      const dist = Math.hypot(clientX - spotCenterX, clientY - spotCenterY);
      const hitRadius = spot.radius + 14;

      if (dist <= hitRadius) {
        spot.hp = Math.max(0, spot.hp - 0.015);
        scrubbedAny = true;
        const spotEl = spotsLayer.querySelector(`[data-spot-idx="${idx}"]`);
        if (spotEl) {
          if (spot.hp <= 0) {
            spotEl.style.display = 'none';
          } else {
            spotEl.style.opacity = String(spot.hp);
            spotEl.style.transform = `translate(-50%, -50%) scale(${0.35 + spot.hp * 0.65})`;
          }
        }
      }
    });

    if (scrubbedAny) {
      const now = Date.now();
      if (now - lastSplashTime > 150) {
        lastSplashTime = now;
        const xPct = (relX / Math.max(1, areaRect.width)) * 100;
        const yPct = (relY / Math.max(1, areaRect.height)) * 100;
        spawnSinkWaterSplash(sinkArea, xPct, yPct);
      }
      saveMinigameState();
      if (updateProgressUI()) {
        applyMinigameOutcome(activeMinigame, true);
      }
    }
  };

  sinkArea?.addEventListener('pointerdown', (e) => {
    isPointerDown = true;
    scrubAtClientPos(e.clientX, e.clientY);
  });

  pointerMoveHandler = (e) => {
    if (!activeMinigame || activeMinigame.status !== 'playing') return;
    if (e.pointerType === 'mouse' || isPointerDown) {
      scrubAtClientPos(e.clientX, e.clientY);
    }
  };
  pointerUpHandler = () => {
    isPointerDown = false;
    spongeEl?.classList.remove('scrubbing');
  };

  window.addEventListener('pointermove', pointerMoveHandler);
  window.addEventListener('pointerup', pointerUpHandler);

  keydownHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  window.addEventListener('keydown', keydownHandler, true);

  if (!hasTimer) return;

  const loop = () => {
    if (!activeMinigame || activeMinigame.status !== 'playing') return;
    if (isPausedForSettings()) {
      rafId = requestAnimationFrame(loop);
      return;
    }
    const elapsed = Date.now() - activeMinigame.startedAt;
    const remainingMs = Math.max(0, activeMinigame.durationMs - elapsed);
    const timerEl = document.getElementById('mgSinkTimer');
    if (timerEl) {
      timerEl.innerText = `${(remainingMs / 1000).toFixed(1)}s`;
      timerEl.classList.toggle('low-time', remainingMs <= 2500);
    }

    if (remainingMs <= 0) {
      const allClean = activeMinigame.spots.every(s => s.hp <= 0);
      applyMinigameOutcome(activeMinigame, allClean);
      return;
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

function mountMinigame(mg) {
  cleanupLoopAndListeners();
  const nowMs = Date.now();
  if (typeof mg.pausedAt === 'number') {
    shiftStationTimersOnResume(mg.pausedAt, nowMs);
  }
  mg.pausedAt = nowMs;
  activeMinigame = mg;
  saveMinigameState();

  const overlay = document.getElementById('minigameOverlay');
  if (!overlay) return;

  document.body.classList.add('minigame-open');
  overlay.classList.add('open');

  if (mg.type === 'grill') buildGrillMinigameUI(overlay, mg);
  else if (mg.type === 'board') buildBoardMinigameUI(overlay, mg);
  else if (mg.type === 'sink') buildSinkMinigameUI(overlay, mg);

  const pausedElapsed = Math.max(0, nowMs - (mg.pausedAt || nowMs));
  const remainingGlobal = Math.max(0, GLOBAL_TIMEOUT_MS - pausedElapsed);
  timeoutTimerId = setTimeout(() => {
    if (activeMinigame && activeMinigame.status === 'playing') {
      closeMinigameOverlay({ timedOut: true });
    }
  }, remainingGlobal);
}

export function tryStartStationMinigame(type, slotIndex) {
  if (!state.minigamesEnabled) return false;
  if (activeMinigame) return false;
  if (Math.random() >= MINIGAME_TRIGGER_CHANCE) return false;

  if (type === 'grill') {
    const slot = state.grillSlots[slotIndex];
    if (!slot) return false;
    const stage0 = getGrillStageParams(0);
    const mg = {
      type: 'grill',
      slotIndex,
      rawId: slot.rawId,
      isDirty: Boolean(slot.isDirty),
      isGlowing: Boolean(slot.isGlowing),
      startedAt: Date.now(),
      durationMs: GLOBAL_TIMEOUT_MS,
      noTimer: false,
      cursorPos: 0,
      cursorDir: 1,
      cursorSpeed: stage0.speed,
      greenStart: stage0.greenStart,
      greenEnd: stage0.greenEnd,
      grillStep: 0,
      grillTotalSteps: 3,
      status: 'playing',
      isSuccess: false
    };
    mountMinigame(mg);
    callHook('logAction', 'minigames', `Started ${getMinigameLabel(mg)}`);
    return true;
  }

  if (type === 'board') {
    const slot = state.boardSlots[slotIndex];
    if (!slot) return false;
    const randomTargetClicks = 7 + Math.floor(Math.random() * 5);
    const { durationMs, noTimer } = getBoardAndSinkDurationMs();
    const mg = {
      type: 'board',
      slotIndex,
      produceKey: slot.produceKey,
      isDirty: Boolean(slot.isDirty),
      isGlowing: Boolean(slot.isGlowing),
      startedAt: Date.now(),
      durationMs,
      noTimer,
      clicks: 0,
      targetClicks: randomTargetClicks,
      status: 'playing',
      isSuccess: false
    };
    mountMinigame(mg);
    callHook('logAction', 'minigames', `Started ${getMinigameLabel(mg)}`);
    return true;
  }

  if (type === 'sink') {
    const slot = state.sinkSlots[slotIndex];
    if (!slot) return false;
    const { durationMs, noTimer } = getBoardAndSinkDurationMs();
    const spotsCount = 5;
    const spots = [];
    for (let i = 0; i < spotsCount; i++) {
      spots.push({
        x: 24 + Math.round(Math.random() * 52),
        y: 24 + Math.round(Math.random() * 52),
        radius: 16 + Math.round(Math.random() * 5),
        hp: 1
      });
    }
    const mg = {
      type: 'sink',
      slotIndex,
      unwashedId: slot.unwashedId,
      isDirty: true,
      isGlowing: false,
      startedAt: Date.now(),
      durationMs,
      noTimer,
      spots,
      status: 'playing',
      isSuccess: false
    };
    mountMinigame(mg);
    callHook('logAction', 'minigames', `Started ${getMinigameLabel(mg)}`);
    return true;
  }

  return false;
}

export function restoreActiveMinigameIfNeeded() {
  const raw = localStorage.getItem(getMinigameStorageKey());
  if (!raw) {
    closeMinigameOverlay({ timedOut: false });
    return;
  }

  let saved;
  try {
    saved = JSON.parse(raw);
  } catch (e) {
    clearSavedMinigameState();
    return;
  }

  if (!saved || !saved.type || !state.minigamesEnabled) {
    clearSavedMinigameState();
    return;
  }

  const slotValid =
    (saved.type === 'grill' && state.grillSlots[saved.slotIndex]) ||
    (saved.type === 'board' && state.boardSlots[saved.slotIndex]) ||
    (saved.type === 'sink' && state.sinkSlots[saved.slotIndex]);

  if (!slotValid) {
    clearSavedMinigameState();
    return;
  }

  if (saved.status === 'finished') {
    clearSavedMinigameState();
    shiftStationTimersOnResume(saved.pausedAt, Date.now());
    return;
  }

  const pausedElapsed = typeof saved.pausedAt === 'number' ? Math.max(0, Date.now() - saved.pausedAt) : 0;
  if (pausedElapsed >= GLOBAL_TIMEOUT_MS) {
    clearSavedMinigameState();
    shiftStationTimersOnResume(saved.pausedAt, Date.now());
    callHook('logAction', 'minigames', `${getMinigameLabel(saved)} timed out while away`);
    showToast('Mini game was open for too long so it was closed', '', 'warning');
    return;
  }

  mountMinigame(saved);
}

registerHook('isMinigameActive', isMinigameActive);
registerHook('tryStartStationMinigame', tryStartStationMinigame);
registerHook('abortMinigameOnReset', abortMinigameOnReset);
