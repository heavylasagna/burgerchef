import { state, callHook, isPausedForSettings } from './state.js';

function safeAudio(path) {
  try {
    const a = new Audio(path);
    a.onerror = () => {};
    return a;
  } catch (e) {
    return null;
  }
}

export const SOUNDS = {
  eating: safeAudio('audio/eating.mp3'),
  sauce: safeAudio('audio/sauce.mp3'),
  ingridients: safeAudio('audio/ingridients.mp3'),
  buttons: safeAudio('audio/buttons.mp3'),
  squeeze: safeAudio('audio/squeeze.mp3'),
  achievement: safeAudio('audio/achievement.mp3'),
  buy: safeAudio('audio/buy.mp3'),
  order: safeAudio('audio/order.mp3'),
  complete: safeAudio('audio/complete.mp3'),
  bin: safeAudio('audio/bin.mp3'),
  wrongOrder: safeAudio('audio/wrong-order.mp3'),
  cheeseburger: safeAudio('audio/cheeseburger.mp3'),
  tomatonator: safeAudio('audio/tomatonator.mp3'),
  lilypad: safeAudio('audio/lilypad.mp3'),
  saturnBurger: safeAudio('audio/saturn-burger.mp3'),
  bustanator: safeAudio('audio/bustanator.mp3'),
  mcPicklePounder: safeAudio('audio/mc-pickle-pounder.mp3'),
  sizzling: safeAudio('audio/sizzling.mp3'),
  burnt: safeAudio('audio/burnt.mp3'),
  chop: safeAudio('audio/ingridients.mp3'),
  cutting: safeAudio('audio/cutting.mp3'),
  washing: safeAudio('audio/washing.mp3'),
  notification: safeAudio('audio/notification.mp3')
};

export const MUSIC_TRACKS = [
  { title: 'Aqua Frutiger Aero Chillwave', artist: '9jackjack8', src: 'music/9jackjack8-aqua-frutiger-aero-chillwave-532669.mp3' },
  { title: 'Dreamy Glass Aerowave', artist: '9jackjack8', src: 'music/9jackjack8-dreamy-glass-aerowave-556871.mp3' },
  { title: 'Drift Away Ambient Texture', artist: '9jackjack8', src: 'music/9jackjack8-drift-away-ambient-texture-619612.mp3' },
  { title: 'Future Office Frutiger Aero Chill', artist: '9jackjack8', src: 'music/9jackjack8-future-office-frutiger-aero-chill-nostalgic-624710.mp3' },
  { title: 'Ocean Bubbles Frutiger Aqua Game', artist: '9jackjack8', src: 'music/9jackjack8-ocean-bubbles-frutiger-aqua-game-550245.mp3' },
  { title: 'Petal Frutiger Aero Ambient', artist: '9jackjack8', src: 'music/9jackjack8-petal-frutiger-aero-ambient-587794.mp3' },
  { title: 'White Space Aerowave Ambient', artist: '9jackjack8', src: 'music/9jackjack8-white-space-aerowave-ambient-nostalgic-600046.mp3' },
  { title: 'Angelic Frutiger Aero', artist: 'mewwwwwww', src: 'music/mewwwwwww-angelic-frutiger-aero-554728.mp3' },
  { title: 'Frutiger Aero', artist: 'mewwwwwww', src: 'music/mewwwwwww-frutiger-aero-472282.mp3' },
  { title: 'Technozen', artist: 'mewwwwwww', src: 'music/mewwwwwww-technozen-554729.mp3' }
];

export function formatTrackDisplay(track) {
  if (!track) return '';
  const title = (track.title || '').trim();
  const artist = (track.artist || '').trim();
  if (artist && title) {
    if (title.includes('–') || title.includes('—') || title.toLowerCase().includes(artist.toLowerCase())) {
      return title;
    }
    return `${title} – ${artist}`;
  }
  return title || artist;
}

export let sfxVolumeLevel = (() => {
  let v = parseFloat(localStorage.getItem('burger_sfx_volume'));
  if (isNaN(v)) {
    const legacy = parseFloat(localStorage.getItem('burger_volume'));
    v = isNaN(legacy) ? 0.5 : legacy;
  }
  return v;
})();

export let musicVolumeLevel = (() => {
  const v = parseFloat(localStorage.getItem('burger_music_volume'));
  return isNaN(v) ? 0.05 : v;
})();

export function setSfxVolumeLevel(val) { sfxVolumeLevel = val; }
export function setMusicVolumeLevel(val) {
  musicVolumeLevel = val;
  if (musicAudio) musicAudio.volume = musicVolumeLevel;
}

export function playSound(audio) {
  if (!audio) return;
  if (isPausedForSettings()) return;
  try {
    const vol = Math.max(0, Math.min(1, Number(sfxVolumeLevel) || 0));
    if (vol <= 0) return;

    audio.currentTime = 0;
    audio.volume = vol;
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  } catch (e) {}
}

export function stopSound(audio) {
  if (!audio) return;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch (e) {}
}

export function pauseAllSfxExceptMusic() {
  Object.values(SOUNDS).forEach(snd => {
    if (!snd) return;
    try {
      snd.pause();
    } catch (e) {}
  });
  callHook('stopAllStationAudio');
}

export let currentTrackIndex = (() => {
  const idx = parseInt(localStorage.getItem('burger_music_track_index'), 10);
  return isNaN(idx) || idx < 0 || idx >= MUSIC_TRACKS.length ? 0 : idx;
})();
export function setCurrentTrackIndex(v) { currentTrackIndex = v; }

export let savedMusicPosition = (() => {
  const pos = parseFloat(localStorage.getItem('burger_music_position'));
  return isNaN(pos) || pos < 0 ? 0 : pos;
})();
export function setSavedMusicPosition(v) { savedMusicPosition = v; }

const savedPlayingRaw = localStorage.getItem('burger_music_playing');
export let isMusicPlaying = savedPlayingRaw === null ? true : savedPlayingRaw === 'true';

let musicAudio = null;
let musicToastTimer = null;
export let musicToastEl = null;
let unlockListenerAttached = false;
let unlockHandlerRef = null;
let pendingPlayOnReady = false;
let pendingToastOnPlay = false;
let pendingToastPrefix = '🎵 Now playing';
let readyPlayTimeout = null;
let pendingSeekTime = null;
let lastLoggedMusicEvent = '';
export function setPendingSeekTime(v) { pendingSeekTime = v; }

function logMusicEvent(eventKey, message) {
  if (lastLoggedMusicEvent === eventKey) return;
  lastLoggedMusicEvent = eventKey;
  callHook('logAction', 'music', message);
}

function isSettingsOpen() {
  const sm = document.getElementById('settingsModal');
  return Boolean(sm && sm.classList.contains('open'));
}

function getMobileIngredientsTopAnchor() {
  for (const id of ['rightPanel', 'ingredientsMenu']) {
    const el = document.getElementById(id);
    if (el) {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display !== 'none' && rect.width > 0 && rect.height > 0) return rect;
    }
  }
  return null;
}

export function positionMusicToast() {
  if (!musicToastEl) return;
  Object.assign(musicToastEl.style, {
    top: 'auto', bottom: 'auto', left: 'auto', right: 'auto', transform: 'none',
    width: 'max-content', maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
  });

  if (document.body.classList.contains('ui-hidden') || isSettingsOpen()) {
    musicToastEl.style.display = 'none';
    return;
  }
  musicToastEl.style.display = '';

  const isMobile = window.innerWidth <= 900;
  const lp = document.getElementById('leftPanel');
  const bp = document.getElementById('bottomPanel');

  if (isMobile) {
    const menuRect = getMobileIngredientsTopAnchor();
    const serveBtn = document.getElementById('serveFloatingBtn');
    let leftPos = 10;
    let bottomPos = 12;

    if (menuRect) {
      leftPos = Math.max(8, Math.min(menuRect.left, window.innerWidth - 180));
      let topObstacle = menuRect.top;
      if (serveBtn && state.currentScreen === 'assembly') {
        const sbStyle = window.getComputedStyle(serveBtn);
        const sbRect = serveBtn.getBoundingClientRect();
        if (sbStyle.display !== 'none' && !serveBtn.classList.contains('hidden-serve-btn') && sbRect.width > 0 && sbRect.height > 0 && sbRect.top < topObstacle) {
          topObstacle = sbRect.top;
        }
      }
      bottomPos = Math.max(8, window.innerHeight - topObstacle + 8);
    } else if (bp) {
      const bpRect = bp.getBoundingClientRect();
      if (window.getComputedStyle(bp).display !== 'none' && bpRect.width > 0 && bpRect.height > 0) {
        leftPos = Math.max(8, bpRect.left);
        bottomPos = Math.max(8, window.innerHeight - bpRect.top + 8);
      }
    }
    musicToastEl.style.maxWidth = `calc(100vw - ${leftPos + 12}px)`;
    musicToastEl.style.left = `${leftPos}px`;
    musicToastEl.style.bottom = `${bottomPos}px`;
  } else {
    let leftPos = 16;
    let bottomPos = 16;
    if (lp) {
      const lpRect = lp.getBoundingClientRect();
      if (lpRect.width > 0 && lpRect.height > 0) {
        leftPos = Math.max(12, lpRect.right + 8);
        if (bp) {
          const bpRect = bp.getBoundingClientRect();
          bottomPos = bpRect.width > 0 && bpRect.height > 0 ? Math.max(12, window.innerHeight - bpRect.top + 8) : Math.max(12, window.innerHeight - lpRect.bottom);
        } else {
          bottomPos = Math.max(12, window.innerHeight - lpRect.bottom);
        }
      }
    } else if (bp) {
      const bpRect = bp.getBoundingClientRect();
      if (bpRect.width > 0 && bpRect.height > 0) {
        leftPos = Math.max(12, bpRect.left);
        bottomPos = Math.max(12, window.innerHeight - bpRect.top + 8);
      }
    }
    musicToastEl.style.maxWidth = `calc(100vw - ${leftPos + 16}px)`;
    musicToastEl.style.left = `${leftPos}px`;
    musicToastEl.style.bottom = `${bottomPos}px`;
  }
}

export function ensureMusicToastEl() {
  if (!musicToastEl) {
    musicToastEl = document.getElementById('musicToast');
    if (!musicToastEl) {
      musicToastEl = document.createElement('div');
      musicToastEl.id = 'musicToast';
      musicToastEl.className = 'music-toast';
      document.body.appendChild(musicToastEl);
    }
    musicToastEl.style.position = 'fixed';
    musicToastEl.style.zIndex = '9500';
    musicToastEl.style.pointerEvents = 'none';
  }
  positionMusicToast();
  return musicToastEl;
}

export function showMusicToast(trackTitle, statusPrefix = '🎵 Now playing') {
  if (isSettingsOpen()) return;
  const toast = ensureMusicToastEl();
  if (!toast) return;
  toast.innerText = `${statusPrefix}: ${trackTitle}`;
  positionMusicToast();
  toast.classList.add('visible');
  if (musicToastTimer) clearTimeout(musicToastTimer);
  musicToastTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

function unbindUnlockMusicListeners() {
  unlockListenerAttached = false;
  if (unlockHandlerRef) {
    window.removeEventListener('pointerdown', unlockHandlerRef, true);
    window.removeEventListener('touchstart', unlockHandlerRef, true);
    window.removeEventListener('keydown', unlockHandlerRef, true);
    unlockHandlerRef = null;
  }
}

function bindUnlockMusicOnFirstInteraction() {
  if (unlockListenerAttached || localStorage.getItem('burger_music_playing') === 'false') return;
  unlockListenerAttached = true;
  unlockHandlerRef = () => {
    unbindUnlockMusicListeners();
    if (localStorage.getItem('burger_music_playing') === 'false') return;
    const track = MUSIC_TRACKS[currentTrackIndex];
    if (!track) return;
    const label = formatTrackDisplay(track);
    if (!musicAudio || !musicAudio.src) {
      loadMusicTrack(currentTrackIndex, true, !isSettingsOpen(), savedMusicPosition);
    } else {
      applyPendingSeekIfReady();
      executePlayNow(track, !isSettingsOpen(), '🎵 Now playing', label);
    }
  };
  window.addEventListener('pointerdown', unlockHandlerRef, { capture: true, once: true });
  window.addEventListener('touchstart', unlockHandlerRef, { capture: true, once: true });
  window.addEventListener('keydown', unlockHandlerRef, { capture: true, once: true });
}

export function getTrackTitleEl() {
  return document.getElementById('musicTrackDisplay') || document.getElementById('musicTrackTitle');
}
export function getPlayPauseBtnEl() {
  return document.getElementById('musicPlayPauseBtn') || document.getElementById('musicToggleBtn');
}

export function updateMusicPlayerUI() {
  const titleEl = getTrackTitleEl();
  const toggleBtn = getPlayPauseBtnEl();
  const track = MUSIC_TRACKS[currentTrackIndex];
  if (titleEl && track) {
    const label = formatTrackDisplay(track);
    titleEl.innerText = label;
    titleEl.title = label;
  }
  if (toggleBtn) {
    toggleBtn.innerText = isMusicPlaying ? '⏸' : '▶';
    toggleBtn.title = isMusicPlaying ? 'Pause' : 'Play';
  }
}

export function saveMusicPosition(forceTime = null) {
  let pos = 0;
  if (typeof forceTime === 'number' && !isNaN(forceTime) && forceTime >= 0) pos = forceTime;
  else if (musicAudio && !isNaN(musicAudio.currentTime) && musicAudio.currentTime > 0) pos = musicAudio.currentTime;
  else if (pendingSeekTime !== null && pendingSeekTime >= 0) pos = pendingSeekTime;
  else pos = savedMusicPosition;

  savedMusicPosition = Math.max(0, pos);
  localStorage.setItem('burger_music_position', String(savedMusicPosition));
}

function applyPendingSeekIfReady() {
  if (!musicAudio || pendingSeekTime === null || pendingSeekTime <= 0) return;
  if (musicAudio.readyState >= 1) {
    const target = (musicAudio.duration && isFinite(musicAudio.duration))
      ? Math.min(pendingSeekTime, Math.max(0, musicAudio.duration - 0.5))
      : pendingSeekTime;
    try {
      musicAudio.currentTime = Math.max(0, target);
      pendingSeekTime = null;
    } catch (e) {}
  }
}

function executePlayNow(track, showToastNotify, toastPrefix = '🎵 Now playing', displayLabel = null) {
  if (!musicAudio || !track) return;
  if (readyPlayTimeout) { clearTimeout(readyPlayTimeout); readyPlayTimeout = null; }
  pendingPlayOnReady = false;
  applyPendingSeekIfReady();
  musicAudio.volume = musicVolumeLevel;
  const label = displayLabel || formatTrackDisplay(track);

  let playPromise;
  try { playPromise = musicAudio.play(); } catch (e) {
    isMusicPlaying = false;
    localStorage.setItem('burger_music_playing', 'false');
    updateMusicPlayerUI();
    return;
  }

  if (playPromise && typeof playPromise.then === 'function') {
    playPromise.then(() => {
      unbindUnlockMusicListeners();
      applyPendingSeekIfReady();
      isMusicPlaying = true;
      localStorage.setItem('burger_music_playing', 'true');
      updateMusicPlayerUI();
      logMusicEvent(`play:${currentTrackIndex}:${track.src}`, `Playing track: ${label}`);
      if (showToastNotify && !isSettingsOpen()) showMusicToast(label, toastPrefix);
    }).catch((err) => {
      if (!err || err.name === 'NotAllowedError' || err.name === 'AbortError') {
        isMusicPlaying = true;
        localStorage.setItem('burger_music_playing', 'true');
        updateMusicPlayerUI();
        bindUnlockMusicOnFirstInteraction();
      } else {
        isMusicPlaying = false;
        localStorage.setItem('burger_music_playing', 'false');
        updateMusicPlayerUI();
        if (showToastNotify && !isSettingsOpen()) callHook('showToast', 'Playback unavailable', 'Check audio file or browser permissions', 'warning');
      }
    });
  } else {
    unbindUnlockMusicListeners();
    isMusicPlaying = true;
    localStorage.setItem('burger_music_playing', 'true');
    updateMusicPlayerUI();
    logMusicEvent(`play:${currentTrackIndex}:${track.src}`, `Playing track: ${label}`);
    if (showToastNotify && !isSettingsOpen()) showMusicToast(label, toastPrefix);
  }
}

function startMusicPlay(track, showToastNotify, toastPrefix = '🎵 Now playing') {
  if (!musicAudio || !track) return;
  musicAudio.volume = musicVolumeLevel;
  if (pendingSeekTime !== null && pendingSeekTime > 0 && musicAudio.readyState >= 1) applyPendingSeekIfReady();
  if (musicAudio.readyState >= 2 && pendingSeekTime === null) {
    executePlayNow(track, showToastNotify, toastPrefix, formatTrackDisplay(track));
    return;
  }
  pendingPlayOnReady = true;
  pendingToastOnPlay = Boolean(showToastNotify);
  pendingToastPrefix = toastPrefix;
  if (readyPlayTimeout) clearTimeout(readyPlayTimeout);
  readyPlayTimeout = setTimeout(() => {
    if (pendingPlayOnReady) {
      const shouldNotify = pendingToastOnPlay;
      const prefix = pendingToastPrefix;
      pendingPlayOnReady = false;
      executePlayNow(track, shouldNotify, prefix, formatTrackDisplay(track));
    }
  }, 450);
  try { musicAudio.load(); } catch (e) {}
}

function ensureMusicAudioInstance() {
  if (!musicAudio) {
    musicAudio = new Audio();
    musicAudio.preload = 'auto';
    musicAudio.loop = false;

    const onMetaOrReady = () => {
      applyPendingSeekIfReady();
      if (pendingPlayOnReady && musicAudio.readyState >= 2) {
        const track = MUSIC_TRACKS[currentTrackIndex];
        const shouldNotify = pendingToastOnPlay;
        const prefix = pendingToastPrefix;
        pendingPlayOnReady = false;
        if (track) executePlayNow(track, shouldNotify, prefix, formatTrackDisplay(track));
      }
    };

    musicAudio.addEventListener('loadedmetadata', onMetaOrReady);
    musicAudio.addEventListener('canplay', onMetaOrReady);
    musicAudio.addEventListener('loadeddata', onMetaOrReady);
    musicAudio.addEventListener('timeupdate', () => {
      if (musicAudio && !musicAudio.paused && !isNaN(musicAudio.currentTime)) {
        savedMusicPosition = musicAudio.currentTime;
        localStorage.setItem('burger_music_position', String(savedMusicPosition));
      }
    });
    musicAudio.addEventListener('ended', () => {
      savedMusicPosition = 0;
      pendingSeekTime = 0;
      localStorage.setItem('burger_music_position', '0');
      loadMusicTrack(currentTrackIndex + 1, true, !isSettingsOpen(), 0);
    });
    musicAudio.addEventListener('error', () => {
      if (readyPlayTimeout) { clearTimeout(readyPlayTimeout); readyPlayTimeout = null; }
      pendingPlayOnReady = false;
      isMusicPlaying = false;
      localStorage.setItem('burger_music_playing', 'false');
      updateMusicPlayerUI();
      const track = MUSIC_TRACKS[currentTrackIndex];
      if (track) callHook('showToast', 'Audio load error', track.src, 'error');
    });
  }
  return musicAudio;
}

export function loadMusicTrack(index, autoPlay = false, showToastNotify = false, startPosition = 0) {
  if (MUSIC_TRACKS.length === 0) return;
  currentTrackIndex = ((index % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
  localStorage.setItem('burger_music_track_index', String(currentTrackIndex));

  const safeStart = Math.max(0, Number(startPosition) || 0);
  savedMusicPosition = safeStart;
  pendingSeekTime = safeStart > 0 ? safeStart : null;
  localStorage.setItem('burger_music_position', String(safeStart));

  const track = MUSIC_TRACKS[currentTrackIndex];
  const audio = ensureMusicAudioInstance();
  if (readyPlayTimeout) { clearTimeout(readyPlayTimeout); readyPlayTimeout = null; }
  pendingPlayOnReady = false;

  try { audio.pause(); } catch (e) {}
  audio.src = track.src;
  audio.volume = musicVolumeLevel;
  audio.load();

  if (autoPlay) {
    isMusicPlaying = true;
    localStorage.setItem('burger_music_playing', 'true');
    updateMusicPlayerUI();
    startMusicPlay(track, showToastNotify && !isSettingsOpen(), '🎵 Now playing');
  } else {
    isMusicPlaying = false;
    localStorage.setItem('burger_music_playing', 'false');
    updateMusicPlayerUI();
  }
}

export function toggleMusicPlayback(showToastNotify = true) {
  const track = MUSIC_TRACKS[currentTrackIndex];
  const label = formatTrackDisplay(track);
  if (!musicAudio || !musicAudio.src) {
    loadMusicTrack(currentTrackIndex, true, showToastNotify && !isSettingsOpen(), savedMusicPosition);
    return;
  }
  if (!musicAudio.paused) {
    if (readyPlayTimeout) { clearTimeout(readyPlayTimeout); readyPlayTimeout = null; }
    pendingPlayOnReady = false;
    saveMusicPosition();
    try { musicAudio.pause(); } catch (e) {}
    isMusicPlaying = false;
    localStorage.setItem('burger_music_playing', 'false');
    updateMusicPlayerUI();
    logMusicEvent(`pause:${currentTrackIndex}`, `Paused track: ${label}`);
    if (showToastNotify && track && !isSettingsOpen()) showMusicToast(label, '⏸ Paused');
  } else {
    startMusicPlay(track, showToastNotify && !isSettingsOpen(), '🎵 Now playing');
  }
}

export function prevMusicTrack() {
  playSound(SOUNDS.buttons);
  lastLoggedMusicEvent = '';
  loadMusicTrack(currentTrackIndex - 1, true, !isSettingsOpen(), 0);
}

export function nextMusicTrack() {
  playSound(SOUNDS.buttons);
  lastLoggedMusicEvent = '';
  loadMusicTrack(currentTrackIndex + 1, true, !isSettingsOpen(), 0);
}

export function stopMusicPlayback() {
  unbindUnlockMusicListeners();
  if (readyPlayTimeout) { clearTimeout(readyPlayTimeout); readyPlayTimeout = null; }
  pendingPlayOnReady = false;
  savedMusicPosition = 0;
  pendingSeekTime = null;
  localStorage.setItem('burger_music_position', '0');
  if (musicAudio) {
    try {
      musicAudio.pause();
      musicAudio.currentTime = 0;
      musicAudio.removeAttribute('src');
      musicAudio.load();
    } catch (e) {}
  }
  isMusicPlaying = false;
  localStorage.setItem('burger_music_playing', 'false');
  updateMusicPlayerUI();
  logMusicEvent('stop', 'Stopped music playback');
}

export function handleBeforeUnloadMusic() {
  saveMusicPosition();
  localStorage.setItem('burger_music_track_index', String(currentTrackIndex));
  localStorage.setItem('burger_music_playing', String(isMusicPlaying));
}

export function handleVisibilityMusic() {
  if (document.hidden) {
    saveMusicPosition();
  } else if (musicAudio && musicAudio.src && musicAudio.paused && !unlockListenerAttached) {
    const shouldResume = localStorage.getItem('burger_music_playing') === 'true' || pendingPlayOnReady;
    if (shouldResume) {
      const track = MUSIC_TRACKS[currentTrackIndex];
      if (track) startMusicPlay(track, false);
    }
  }
}
