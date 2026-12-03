import { GRILLABLE_ITEMS, BOARD_PRODUCE_ITEMS, SINK_WASHABLE_ITEMS } from './config.js';
import {
  state,
  callHook,
  getModeKey,
  getOrderMultiplier,
  saveGrillState,
  saveBoardState,
  saveSinkState,
  showToast
} from './state.js';
import { SOUNDS, playSound } from './audio.js';

const MINIGAME_STORAGE_BASE = 'burger_active_minigame';
const MINIGAME_CHANCE = 0.20;
const SAFETY_TIMEOUT_MS = 30000;
const FEEDBACK_DELAY_MS = 1400;

let activeSession = null;
let rafId = null;
let safetyTimerId = null;
let feedbackTimerId = null;
let lastFrameTs = 0;

function getStorageKey() {
  return getModeKey(MINIGAME_STORAGE_BASE);
}

export function isMinigamesDisabled() {
  return localStorage.getItem('burger_minigames_disabled') === 'true';
}

export function setMinigamesDisabled(disabled) {
  localStorage.setItem('burger_minigames_disabled', disabled ? 'true' : 'false');
}

export function isMinigameActive() {
  return Boolean(activeSession);
}

export function isMinigamePausingTimers() {
  return Boolean(activeSession && !activeSession.isFinishing);
}

function getSlotByRef(station, slotIndex) {
  if (station === 'grill') return state.grillSlots[slotIndex] || null;
  if (station === 'board') return state.boardSlots[slotIndex] || null;
  if (station === 'sink') return state.sinkSlots[slotIndex] || null;
  return null;
}

function saveStationByRef(station) {
  if (station === 'grill') saveGrillState();
  else if (station === 'board') saveBoardState();
  else if (station === 'sink') saveSinkState();
}

function getParticleColorForProduce(produceKey) {
  const palette = {
    champignons: '#d7ccc8',
    lettuce: '#7cb342',
    tomato: '#e53935',
    pickles: '#689f38',
    'red-onion': '#ab47bc',
    'white-onion': '#fffde7',
    cheese: '#ffb300'
  };
  return palette[produceKey] || '#ffb300';
}

function createSessionObject(station, slotIndex, extra = {}) {
  const now = Date.now();
  return {
    id: `${station}_${slotIndex}_${now}_${Math.random().toString(36).slice(2, 7)}`,
    station,
    slotIndex,
    startedAt: now,
    elapsedMs: 0,
    isFinishing: false,
    outcome: null,
    // Grill state
    cursorPos: 0.15,
    cursorDir: 1,
    greenStart: 0.36,
    greenEnd: 0.64,
    // Board state
    taps: 0,
    targetTaps: 10,
    boardDurationMs: 5000,
    // Sink state
    sinkDurationMs: 10000,
    spots: [],
    ...extra
  };
}

function generateSinkSpots() {
  const spots = [];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + (Math.random() * 0.4 - 0.2);
    const radius = 16 + Math.random() * 14;
    spots.push({
      id: `spot_${i}`,
      x: 50 + Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius,
      baseRadius: 15 + Math.random() * 4,
      progress: 0
    });
  }
  return spots;
}

function saveActiveMinigameState() {
  if (!activeSession || activeSession.isFinishing) {
    localStorage.removeItem(getStorageKey());
    return;
  }
  const payload = {
    ...activeSession,
    savedAt: Date.now()
  };
  localStorage.setItem(getStorageKey(), JSON.stringify(payload));
}

export function clearActiveMinigameState() {
  localStorage.removeItem(getStorageKey());
}

export function tryTriggerMinigame(station, slotIndex) {
  if (activeSession || isMinigamesDisabled()) return false;
  if (Math.random() >= MINIGAME_CHANCE) return false;

  const slot = getSlotByRef(station, slotIndex);
  if (!slot) return false;

  if (station === 'grill') {
    const start = 0.22 + Math.random() * 0.44;
    const width = 0.24 + Math.random() * 0.08;
    activeSession = createSessionObject('grill', slotIndex, {
      cursorPos: 0.08,
      cursorDir: 1,
      greenStart: start,
      greenEnd: Math.min(0.92, start + width)
    });
  } else if (station === 'board') {
    activeSession = createSessionObject('board', slotIndex, {
      taps: 0,
      targetTaps: 10,
      boardDurationMs: 5000
    });
  } else if (station === 'sink') {
    activeSession = createSessionObject('sink', slotIndex, {
      sinkDurationMs: 10000,
      spots: generateSinkSpots()
    });
  } else {
    return false;
  }

  saveActiveMinigameState();
  mountMinigameOverlay();
  startMinigameLoops();
  return true;
}

export function restoreActiveMinigameIfNeeded() {
  if (activeSession) return;
  const raw = localStorage.getItem(getStorageKey());
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.station || typeof parsed.slotIndex !== 'number') {
      localStorage.removeItem(getStorageKey());
      return;
    }
    const slot = getSlotByRef(parsed.station, parsed.slotIndex);
    if (!slot) {
      localStorage.removeItem(getStorageKey());
      return;
    }
    const restoredElapsed = (Number(parsed.elapsedMs) || 0) + Math.max(0, Date.now() - (Number(parsed.savedAt) || Date.now()));
    activeSession = {
      ...parsed,
      elapsedMs: restoredElapsed,
      isFinishing: false,
      outcome: null
    };
    if (restoredElapsed >= SAFETY_TIMEOUT_MS) {
      finishMinigame(false, 'Timeout!', true);
      return;
    }
    mountMinigameOverlay();
    startMinigameLoops();
  } catch (e) {
    localStorage.removeItem(getStorageKey());
  }
}

function stopMinigameLoops() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (safetyTimerId !== null) {
    clearTimeout(safetyTimerId);
    safetyTimerId = null;
  }
  if (feedbackTimerId !== null) {
    clearTimeout(feedbackTimerId);
    feedbackTimerId = null;
  }
  lastFrameTs = 0;
}

function getVisualInfoForSession(session) {
  const slot = getSlotByRef(session.station, session.slotIndex);
  if (session.station === 'grill') {
    const cfg = slot ? GRILLABLE_ITEMS[slot.rawId] : null;
    return {
      title: 'Perfect Flip',
      subtitle: 'Click, tap or press Space in the green zone',
      image: cfg ? (cfg.rawImage || cfg.menuImage) : 'images/raw-beef-patty.png',
      isDirty: Boolean(slot && slot.isDirty),
      produceKey: slot ? slot.rawId : ''
    };
  }
  if (session.station === 'board') {
    const cfg = slot ? BOARD_PRODUCE_ITEMS[slot.produceKey] : null;
    return {
      title: 'Quick Chop',
      subtitle: 'Tap 10 times before 5.00s runs out',
      image: cfg ? cfg.rawImage : 'images/uncut-tomato.png',
      isDirty: Boolean(slot && slot.isDirty),
      produceKey: slot ? slot.produceKey : ''
    };
  }
  const cfg = slot ? SINK_WASHABLE_ITEMS[slot.unwashedId] : null;
  return {
    title: 'Scrub Stains',
    subtitle: 'Drag 🧽 over all brown spots within 10s',
    image: cfg ? cfg.rawImage : 'images/uncut-tomato.png',
    isDirty: true,
    produceKey: slot ? slot.unwashedId : ''
  };
}

function removeMinigameOverlay() {
  const el = document.getElementById('minigameOverlay');
  if (el) el.remove();
}

function mountMinigameOverlay() {
  removeMinigameOverlay();
  if (!activeSession) return;

  const info = getVisualInfoForSession(activeSession);
  const overlay = document.createElement('div');
  overlay.id = 'minigameOverlay';
  overlay.className = `minigame-overlay station-${activeSession.station}`;

  // Strict no manual close (no backdrop close, no Esc close, no X button)
  overlay.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!activeSession || activeSession.isFinishing) return;
    if (activeSession.station === 'grill') {
      handleGrillHitAttempt();
    }
  });

  const card = document.createElement('div');
  card.className = `minigame-card minigame-${activeSession.station}`;
  card.addEventListener('click', (e) => e.stopPropagation());

  if (activeSession.station === 'grill') {
    const greenLeftPct = (activeSession.greenStart * 100).toFixed(1);
    const greenWidthPct = ((activeSession.greenEnd - activeSession.greenStart) * 100).toFixed(1);
    card.innerHTML = `
      <div class="minigame-header">
        <span class="minigame-badge">🔥 GRILL</span>
        <h3>${info.title}</h3>
        <p>${info.subtitle}</p>
      </div>
      <div class="grill-minigame-stage">
        <div class="grill-meter-track">
          <div class="grill-meter-green" style="left:${greenLeftPct}%; width:${greenWidthPct}%;"></div>
          <div class="grill-meter-cursor" id="grillMinigameCursor" style="left:8%;"></div>
        </div>
        <div class="grill-minigame-food-wrap">
          <img src="${info.image}" alt="" id="grillMinigameImg" class="minigame-food-img ${info.isDirty ? 'unwashed-filter' : ''}">
        </div>
      </div>
      <div class="minigame-status" id="minigameStatusText">Aim for green!</div>
    `;
  } else if (activeSession.station === 'board') {
    card.innerHTML = `
      <div class="minigame-header">
        <span class="minigame-badge">🔪 BOARD</span>
        <h3>${info.title}</h3>
        <p>${info.subtitle}</p>
      </div>
      <div class="board-minigame-hud">
        <span class="minigame-timer" id="boardMinigameTimer">5.00s</span>
        <span class="minigame-counter" id="boardMinigameCounter">0 / 10</span>
      </div>
      <div class="minigame-progress-track">
        <div class="minigame-progress-fill" id="boardMinigameProgress" style="width:0%;"></div>
      </div>
      <div class="board-minigame-arena" id="boardMinigameArena">
        <div class="board-particles-layer" id="boardParticlesLayer"></div>
        <button type="button" class="board-tap-target" id="boardTapTarget">
          <img src="${info.image}" alt="" id="boardMinigameImg" class="minigame-food-img ${info.isDirty ? 'unwashed-filter' : ''}">
        </button>
      </div>
      <div class="minigame-status" id="minigameStatusText">Tap the ingredient!</div>
    `;
    const tapBtn = card.querySelector('#boardTapTarget');
    tapBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleBoardTap();
    });
  } else if (activeSession.station === 'sink') {
    const spotsHtml = activeSession.spots.map(sp => {
      const r = sp.baseRadius * (1 - sp.progress);
      const size = Math.max(0, r * 2);
      return `<div class="sink-stain-circle" data-spot-id="${sp.id}" style="left:${sp.x}%; top:${sp.y}%; width:${size}px; height:${size}px; opacity:${sp.progress >= 1 ? 0 : 1};"></div>`;
    }).join('');

    card.innerHTML = `
      <div class="minigame-header">
        <span class="minigame-badge">🚿 SINK</span>
        <h3>${info.title}</h3>
        <p>${info.subtitle}</p>
      </div>
      <div class="board-minigame-hud">
        <span class="minigame-timer" id="sinkMinigameTimer">10.0s</span>
        <span class="minigame-counter" id="sinkMinigameCounter">0%</span>
      </div>
      <div class="minigame-progress-track">
        <div class="minigame-progress-fill" id="sinkMinigameProgress" style="width:0%;"></div>
      </div>
      <div class="sink-minigame-arena" id="sinkMinigameArena">
        <div class="sink-food-surface" id="sinkFoodSurface">
          <img src="${info.image}" alt="" id="sinkMinigameImg" class="minigame-food-img unwashed-filter">
          <div class="sink-stains-layer" id="sinkStainsLayer">${spotsHtml}</div>
          <div class="sink-splashes-layer" id="sinkSplashesLayer"></div>
        </div>
        <div class="sink-sponge-cursor" id="sinkSpongeCursor" style="left:50%; top:50%;">🧽</div>
      </div>
      <div class="minigame-status" id="minigameStatusText">Scrub all spots with the sponge!</div>
    `;
    bindSinkSpongeControls(card);
  }

  overlay.appendChild(card);
  document.body.appendChild(overlay);
  updateMinigameDomImmediate();
}

function spawnBoardParticles(color) {
  const layer = document.getElementById('boardParticlesLayer');
  if (!layer) return;
  for (let i = 0; i < 8; i++) {
    const p = document.createElement('span');
    p.className = 'board-particle';
    const angle = (Math.PI * 2 * i) / 8 + (Math.random() * 0.4 - 0.2);
    const dist = 34 + Math.random() * 34;
    p.style.setProperty('--px', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--py', `${Math.sin(angle) * dist}px`);
    p.style.background = color;
    layer.appendChild(p);
    setTimeout(() => p.remove(), 460);
  }
}

function spawnSinkSplash(xPct, yPct) {
  const layer = document.getElementById('sinkSplashesLayer');
  if (!layer) return;
  for (let i = 0; i < 4; i++) {
    const drop = document.createElement('span');
    drop.className = 'sink-water-drop';
    const angle = Math.random() * Math.PI * 2;
    const dist = 12 + Math.random() * 18;
    drop.style.left = `${xPct}%`;
    drop.style.top = `${yPct}%`;
    drop.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    drop.style.setProperty('--dy', `${Math.sin(angle) * dist - 8}px`);
    layer.appendChild(drop);
    setTimeout(() => drop.remove(), 420);
  }
}

function bindSinkSpongeControls(card) {
  const arena = card.querySelector('#sinkMinigameArena');
  const sponge = card.querySelector('#sinkSpongeCursor');
  if (!arena || !sponge) return;

  let isPointerDown = false;
  let lastPointerPos = null;
  let lastSplashAt = 0;

  const updateFromClientPoint = (clientX, clientY) => {
    if (!activeSession || activeSession.isFinishing || activeSession.station !== 'sink') return;
    const rect = arena.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const clampedX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const clampedY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const xPct = (clampedX / rect.width) * 100;
    const yPct = (clampedY / rect.height) * 100;

    let moveDistPx = 6;
    if (lastPointerPos) {
      moveDistPx = Math.hypot(clientX - lastPointerPos.x, clientY - lastPointerPos.y);
    }
    lastPointerPos = { x: clientX, y: clientY };

    sponge.style.left = `${xPct}%`;
    sponge.style.top = `${yPct}%`;
    sponge.classList.add('scrubbing');

    if (moveDistPx > 0.5) {
      let scrubbedAny = false;
      const scrubDelta = Math.min(0.14, 0.025 + moveDistPx * 0.0028);
      activeSession.spots.forEach(sp => {
        if (sp.progress >= 1) return;
        const dx = xPct - sp.x;
        const dy = yPct - sp.y;
        const distPct = Math.hypot(dx, dy);
        if (distPct <= 18) {
          sp.progress = Math.min(1, sp.progress + scrubDelta);
          scrubbedAny = true;
        }
      });

      if (scrubbedAny) {
        const now = Date.now();
        if (now - lastSplashAt > 90) {
          lastSplashAt = now;
          spawnSinkSplash(xPct, yPct);
        }
        const allClean = activeSession.spots.every(sp => sp.progress >= 1);
        if (allClean) {
          finishMinigame(true, 'Spots scrubbed clean! ✨');
        }
      }
    }
  };

  arena.addEventListener('pointerdown', (e) => {
    if (!activeSession || activeSession.isFinishing) return;
    isPointerDown = true;
    lastPointerPos = { x: e.clientX, y: e.clientY };
    updateFromClientPoint(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (!isPointerDown || !activeSession || activeSession.isFinishing || activeSession.station !== 'sink') return;
    updateFromClientPoint(e.clientX, e.clientY);
  });

  const stopScrub = () => {
    isPointerDown = false;
    lastPointerPos = null;
    if (sponge) sponge.classList.remove('scrubbing');
  };
  window.addEventListener('pointerup', stopScrub);
  window.addEventListener('pointercancel', stopScrub);
}

function handleGrillHitAttempt() {
  if (!activeSession || activeSession.isFinishing || activeSession.station !== 'grill') return;
  const hitGreen = activeSession.cursorPos >= activeSession.greenStart && activeSession.cursorPos <= activeSession.greenEnd;
  if (hitGreen) {
    finishMinigame(true, 'Perfect flip! ✨');
  } else {
    finishMinigame(false, 'Missed the green zone! 🔥');
  }
}

function handleBoardTap() {
  if (!activeSession || activeSession.isFinishing || activeSession.station !== 'board') return;
  if (activeSession.elapsedMs >= activeSession.boardDurationMs) return;

  activeSession.taps += 1;
  playSound(SOUNDS.chop);

  const img = document.getElementById('boardMinigameImg');
  if (img) {
    img.classList.remove('pulse-anim');
    void img.offsetWidth;
    img.classList.add('pulse-anim');
  }

  const slot = getSlotByRef('board', activeSession.slotIndex);
  spawnBoardParticles(getParticleColorForProduce(slot ? slot.produceKey : ''));

  if (activeSession.taps >= activeSession.targetTaps) {
    finishMinigame(true, 'Fast chop complete! +3 bonus');
  } else {
    saveActiveMinigameState();
  }
}

export function handleMinigameKeyDown(e) {
  if (!activeSession || activeSession.isFinishing) return false;
  if (activeSession.station === 'grill' && (e.code === 'Space' || e.key === ' ')) {
    e.preventDefault();
    e.stopPropagation();
    handleGrillHitAttempt();
    return true;
  }
  return false;
}

function applyMinigameResultToSlot(session, won) {
  const slot = getSlotByRef(session.station, session.slotIndex);
  if (!slot) return;

  if (session.station === 'grill') {
    const cfg = GRILLABLE_ITEMS[slot.rawId];
    const now = Date.now();
    if (won) {
      slot.isFlipped = true;
      slot.state = 'ready';
      slot.burnStartTime = now;
      slot.notified = true;
      slot.hasOrangeGlow = true;
      playSound(SOUNDS.notification);
    } else {
      slot.state = 'charred';
      slot.hasOrangeGlow = false;
      playSound(SOUNDS.burnt);
      if (cfg) showToast('Burnt!', `${cfg.name} turned into charcoal!`, 'error');
    }
    saveGrillState();
    callHook('renderGrill');
  } else if (session.station === 'board') {
    if (won) {
      slot.state = 'ready';
      slot.notified = true;
      slot.bonusYield = 3;
      playSound(SOUNDS.notification);
    } else {
      slot.state = 'ready';
      slot.notified = true;
      slot.isSpoiled = true;
      slot.spoiledYield = 1;
      slot.hasOrangeGlow = false;
      playSound(SOUNDS.wrongOrder);
      showToast('Spoiled!', 'Item spoiled on board (1x output, bin only).', 'error');
    }
    saveBoardState();
    callHook('renderBoard');
  } else if (session.station === 'sink') {
    if (won) {
      slot.state = 'ready';
      slot.notified = true;
      slot.hasOrangeGlow = true;
      playSound(SOUNDS.notification);
    } else {
      slot.state = 'ready';
      slot.notified = true;
      slot.hasOrangeGlow = false;
      playSound(SOUNDS.buttons);
      showToast('Stains left', 'Item stays dirty; ready to collect.', 'warning');
    }
    saveSinkState();
    callHook('renderSink');
  }
}

function finishMinigame(won, statusLabel, fromSafetyTimeout = false) {
  if (!activeSession || activeSession.isFinishing) return;
  activeSession.isFinishing = true;
  activeSession.outcome = won ? 'win' : 'lose';
  clearActiveMinigameState();

  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (safetyTimerId !== null) {
    clearTimeout(safetyTimerId);
    safetyTimerId = null;
  }

  const completedSession = { ...activeSession };
  applyMinigameResultToSlot(completedSession, won);

  const card = document.querySelector('#minigameOverlay .minigame-card');
  const statusEl = document.getElementById('minigameStatusText');
  if (card) card.classList.add(won ? 'result-win' : 'result-lose');
  if (statusEl) {
    statusEl.innerText = fromSafetyTimeout ? 'Time limit reached — failed' : statusLabel;
    statusEl.className = `minigame-status ${won ? 'win' : 'lose'}`;
  }

  if (completedSession.station === 'grill') {
    const img = document.getElementById('grillMinigameImg');
    if (img) {
      img.classList.add(won ? 'flip-success-anim' : 'shake-fail-anim');
      if (won) {
        const cfg = GRILLABLE_ITEMS[getSlotByRef('grill', completedSession.slotIndex)?.rawId || ''];
        if (cfg && cfg.cookedImage) img.src = cfg.cookedImage;
        img.classList.remove('unwashed-filter');
      }
    }
  }

  feedbackTimerId = setTimeout(() => {
    activeSession = null;
    feedbackTimerId = null;
    removeMinigameOverlay();
  }, FEEDBACK_DELAY_MS);
}

function updateMinigameDomImmediate() {
  if (!activeSession) return;
  if (activeSession.station === 'grill') {
    const cursor = document.getElementById('grillMinigameCursor');
    if (cursor) {
      cursor.style.left = `${(activeSession.cursorPos * 100).toFixed(2)}%`;
    }
  } else if (activeSession.station === 'board') {
    const remainingMs = Math.max(0, activeSession.boardDurationMs - activeSession.elapsedMs);
    const timerEl = document.getElementById('boardMinigameTimer');
    const counterEl = document.getElementById('boardMinigameCounter');
    const progEl = document.getElementById('boardMinigameProgress');
    if (timerEl) timerEl.innerText = `${(remainingMs / 1000).toFixed(2)}s`;
    if (counterEl) counterEl.innerText = `${activeSession.taps} / ${activeSession.targetTaps}`;
    if (progEl) progEl.style.width = `${Math.min(100, (activeSession.taps / activeSession.targetTaps) * 100)}%`;
  } else if (activeSession.station === 'sink') {
    const remainingMs = Math.max(0, activeSession.sinkDurationMs - activeSession.elapsedMs);
    const timerEl = document.getElementById('sinkMinigameTimer');
    const counterEl = document.getElementById('sinkMinigameCounter');
    const progEl = document.getElementById('sinkMinigameProgress');
    const avgProg = activeSession.spots.length
      ? activeSession.spots.reduce((acc, s) => acc + s.progress, 0) / activeSession.spots.length
      : 0;
    const pct = Math.round(avgProg * 100);
    if (timerEl) timerEl.innerText = `${(remainingMs / 1000).toFixed(1)}s`;
    if (counterEl) counterEl.innerText = `${pct}%`;
    if (progEl) progEl.style.width = `${pct}%`;

    activeSession.spots.forEach(sp => {
      const el = document.querySelector(`.sink-stain-circle[data-spot-id="${sp.id}"]`);
      if (el) {
        const r = sp.baseRadius * (1 - sp.progress);
        const size = Math.max(0, r * 2);
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.opacity = sp.progress >= 1 ? '0' : '1';
      }
    });
  }
}

function startMinigameLoops() {
  if (!activeSession || activeSession.isFinishing) return;
  const remainingSafetyMs = Math.max(250, SAFETY_TIMEOUT_MS - activeSession.elapsedMs);
  safetyTimerId = setTimeout(() => {
    if (activeSession && !activeSession.isFinishing) {
      finishMinigame(false, 'Timeout!', true);
    }
  }, remainingSafetyMs);

  lastFrameTs = performance.now();
  const step = (now) => {
    if (!activeSession || activeSession.isFinishing) return;
    const dtMs = Math.min(100, Math.max(0, now - lastFrameTs));
    lastFrameTs = now;
    const dtSec = dtMs / 1000;

    activeSession.elapsedMs += dtMs;
    if (activeSession.elapsedMs >= SAFETY_TIMEOUT_MS) {
      finishMinigame(false, 'Timeout!', true);
      return;
    }

    if (activeSession.station === 'grill') {
      const speed = 1.05;
      activeSession.cursorPos += activeSession.cursorDir * speed * dtSec;
      if (activeSession.cursorPos >= 0.96) {
        activeSession.cursorPos = 0.96;
        activeSession.cursorDir = -1;
      } else if (activeSession.cursorPos <= 0.04) {
        activeSession.cursorPos = 0.04;
        activeSession.cursorDir = 1;
      }
    } else if (activeSession.station === 'board') {
      if (activeSession.elapsedMs >= activeSession.boardDurationMs) {
        updateMinigameDomImmediate();
        finishMinigame(false, 'Too slow! Spoiled!');
        return;
      }
    } else if (activeSession.station === 'sink') {
      if (activeSession.elapsedMs >= activeSession.sinkDurationMs) {
        updateMinigameDomImmediate();
        finishMinigame(false, 'Time up! Stains remain');
        return;
      }
    }

    updateMinigameDomImmediate();
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);
}

export function getGlowingItemBonusPerUnit(itemPrice = 5) {
  if (state.currentGameMode === 'sandbox') return 0;
  const mult = state.currentGameMode === 'turbo' ? 1.25 : getOrderMultiplier();
  const rawBonus = Math.max(1.5, itemPrice * 0.45) * mult;
  return Math.round(rawBonus * 100) / 100;
}
