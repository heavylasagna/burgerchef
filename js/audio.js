export const SOUNDS = {
  add: 'audio/ingredients.mp3',
  remove: 'audio/pop.mp3',
  eat: 'audio/eat.mp3',
  serve: 'audio/coins.mp3',
  squeeze: 'audio/squeeze.mp3',
  trash: 'audio/trash.mp3',
  buttons: 'audio/buttons.mp3',
  buy: 'audio/buy.mp3',
  burnt: 'audio/burnt.mp3',
  chop: 'audio/chop.mp3',
  complete: 'audio/complete.mp3',
  notification: 'audio/notification.mp3',
  newOrder: 'audio/new-order.mp3',
  wrongOrder: 'audio/wrong-order.mp3',
  achievement: 'audio/achievement.mp3',
  secret: 'audio/secret.mp3'
};

export const MUSIC_PLAYLIST = [
  { title: 'Lo-Fi Burger Lounge', src: 'audio/music-1.mp3' },
  { title: 'Sunset Diner Groove', src: 'audio/music-2.mp3' },
  { title: 'Midnight Grill Chill', src: 'audio/music-3.mp3' }
];

export let sfxVolume = parseFloat(localStorage.getItem('burger_sfx_volume') ?? localStorage.getItem('burger_volume') ?? '0.5');
if (isNaN(sfxVolume) || sfxVolume < 0 || sfxVolume > 1) sfxVolume = 0.5;

export let musicVolume = parseFloat(localStorage.getItem('burger_music_volume') ?? '0.05');
if (isNaN(musicVolume) || musicVolume < 0 || musicVolume > 1) musicVolume = 0.05;

export let currentTrackIndex = parseInt(localStorage.getItem('burger_music_track_index') ?? '0', 10);
if (isNaN(currentTrackIndex) || currentTrackIndex < 0 || currentTrackIndex >= MUSIC_PLAYLIST.length) currentTrackIndex = 0;

export let savedMusicPosition = parseFloat(localStorage.getItem('burger_music_position') ?? '0');
if (isNaN(savedMusicPosition) || savedMusicPosition < 0) savedMusicPosition = 0;

export let isMusicPlaying = false;
export const bgMusicAudio = new Audio();
bgMusicAudio.preload = 'metadata';
bgMusicAudio.loop = false;
bgMusicAudio.volume = musicVolume;

export let musicToastEl = null;
export let musicToastHideTimer = null;
let pendingSeekTime = savedMusicPosition > 0 ? savedMusicPosition : null;
let lastPositionSaveTs = 0;

export function setSfxVolumeLevel(val) {
  sfxVolume = Math.max(0, Math.min(1, Number(val) || 0));
}

export function setMusicVolumeLevel(val) {
  musicVolume = Math.max(0, Math.min(1, Number(val) || 0));
  bgMusicAudio.volume = musicVolume;
}

export function setCurrentTrackIndex(idx) {
  currentTrackIndex = ((Number(idx) || 0) % MUSIC_PLAYLIST.length + MUSIC_PLAYLIST.length) % MUSIC_PLAYLIST.length;
}

export function setSavedMusicPosition(pos) {
  savedMusicPosition = Math.max(0, Number(pos) || 0);
}

export function setPendingSeekTime(sec) {
  pendingSeekTime = sec === null || sec === undefined ? null : Math.max(0, Number(sec) || 0);
}

export function playSound(src) {
  if (!src) return;
  try {
    const audio = new Audio(src);
    audio.volume = sfxVolume;
    audio.play().catch(() => {});
  } catch (e) {}
}

export function getPlayPauseBtnEl() {
  return document.getElementById('musicPlayPauseBtn') || document.getElementById('musicToggleBtn');
}

export function positionMusicToast() {
  if (!musicToastEl) return;
  const settingsModal = document.getElementById('settingsModal');
  if (settingsModal && settingsModal.classList.contains('open')) {
    musicToastEl.classList.remove('visible');
    return;
  }
  const isMobile = window.innerWidth <= 900;
  if (isMobile) {
    const bottomPanel = document.getElementById('bottomPanel');
    const bottomRect = bottomPanel ? bottomPanel.getBoundingClientRect() : null;
    const bottomOffset = bottomRect && !document.body.classList.contains('ui-hidden')
      ? Math.max(12, Math.round(window.innerHeight - bottomRect.top + 8))
      : 14;
    musicToastEl.style.top = 'auto';
    musicToastEl.style.left = '12px';
    musicToastEl.style.right = '12px';
    musicToastEl.style.bottom = `${bottomOffset}px`;
    musicToastEl.style.maxWidth = 'none';
    return;
  }

  musicToastEl.style.bottom = 'auto';
  musicToastEl.style.right = 'auto';
  musicToastEl.style.maxWidth = '340px';
  const topWidget = document.getElementById('topOrderWidget');
  const topRect = topWidget && !topWidget.classList.contains('hidden') ? topWidget.getBoundingClientRect() : null;
  if (topRect && topRect.width > 0 && topRect.height > 0) {
    musicToastEl.style.top = `${Math.max(10, Math.round(topRect.top))}px`;
    musicToastEl.style.left = `${Math.min(window.innerWidth - 350, Math.round(topRect.right + 12))}px`;
  } else {
    musicToastEl.style.top = '14px';
    musicToastEl.style.left = '240px';
  }
}

export function showMusicToast(trackTitle, isNowPlaying) {
  if (!musicToastEl) {
    musicToastEl = document.createElement('div');
    musicToastEl.id = 'musicNowPlayingToast';
    musicToastEl.className = 'music-toast';
    document.body.appendChild(musicToastEl);
  }
  musicToastEl.innerHTML = `<span class="music-toast-icon">${isNowPlaying ? '🎵' : '⏸️'}</span><span class="music-toast-text">${isNowPlaying ? 'Now Playing' : 'Music Paused'}: <strong>${trackTitle}</strong></span>`;
  positionMusicToast();
  musicToastEl.classList.add('visible');
  clearTimeout(musicToastHideTimer);
  musicToastHideTimer = setTimeout(() => {
    musicToastEl.classList.remove('visible');
  }, 2600);
}

export function updateMusicUI() {
  const track = MUSIC_PLAYLIST[currentTrackIndex] || MUSIC_PLAYLIST[0];
  const titleEl = document.getElementById('musicTrackTitle');
  if (titleEl) titleEl.innerText = track.title;
  const playPauseBtn = getPlayPauseBtnEl();
  if (playPauseBtn) playPauseBtn.innerText = isMusicPlaying ? '⏸' : '▶';
  localStorage.setItem('burger_music_track_index', String(currentTrackIndex));
  localStorage.setItem('burger_music_playing', isMusicPlaying ? 'true' : 'false');
}

export function saveMusicPositionNow(force = false) {
  const now = Date.now();
  if (!force && now - lastPositionSaveTs < 1000) return;
  lastPositionSaveTs = now;
  const pos = Number.isFinite(bgMusicAudio.currentTime) ? bgMusicAudio.currentTime : savedMusicPosition;
  savedMusicPosition = Math.max(0, pos);
  localStorage.setItem('burger_music_position', String(savedMusicPosition));
}

export function applyPendingSeekIfReady() {
  if (pendingSeekTime === null || pendingSeekTime <= 0) return;
  if (Number.isFinite(bgMusicAudio.duration) && bgMusicAudio.duration > 0) {
    const target = Math.min(pendingSeekTime, Math.max(0, bgMusicAudio.duration - 0.5));
    try {
      bgMusicAudio.currentTime = target;
      savedMusicPosition = target;
      localStorage.setItem('burger_music_position', String(target));
      pendingSeekTime = null;
    } catch (e) {}
  }
}

export function loadMusicTrack(index, autoPlay = false, showToastNotify = false, seekSeconds = null) {
  currentTrackIndex = ((index % MUSIC_PLAYLIST.length) + MUSIC_PLAYLIST.length) % MUSIC_PLAYLIST.length;
  const track = MUSIC_PLAYLIST[currentTrackIndex];
  if (seekSeconds !== null && seekSeconds !== undefined) {
    pendingSeekTime = Math.max(0, Number(seekSeconds) || 0);
    savedMusicPosition = pendingSeekTime;
    localStorage.setItem('burger_music_position', String(savedMusicPosition));
  }
  bgMusicAudio.src = track.src;
  bgMusicAudio.volume = musicVolume;
  bgMusicAudio.load();
  updateMusicUI();

  if (autoPlay) {
    bgMusicAudio.play().then(() => {
      isMusicPlaying = true;
      updateMusicUI();
      if (showToastNotify) showMusicToast(track.title, true);
    }).catch(() => {
      isMusicPlaying = false;
      updateMusicUI();
    });
  } else {
    isMusicPlaying = false;
    updateMusicUI();
  }
}

export function stopMusicPlayback() {
  bgMusicAudio.pause();
  bgMusicAudio.currentTime = 0;
  isMusicPlaying = false;
  savedMusicPosition = 0;
  pendingSeekTime = null;
  localStorage.setItem('burger_music_position', '0');
  updateMusicUI();
}

export function toggleMusicPlayback(showToastNotify = true) {
  const track = MUSIC_PLAYLIST[currentTrackIndex] || MUSIC_PLAYLIST[0];
  if (!bgMusicAudio.src) {
    loadMusicTrack(currentTrackIndex, false, false, savedMusicPosition);
  }
  if (isMusicPlaying) {
    bgMusicAudio.pause();
    isMusicPlaying = false;
    saveMusicPositionNow(true);
    updateMusicUI();
    if (showToastNotify) showMusicToast(track.title, false);
  } else {
    bgMusicAudio.volume = musicVolume;
    applyPendingSeekIfReady();
    bgMusicAudio.play().then(() => {
      isMusicPlaying = true;
      updateMusicUI();
      if (showToastNotify) showMusicToast(track.title, true);
    }).catch(() => {});
  }
}

export function prevMusicTrack() {
  playSound(SOUNDS.buttons);
  const shouldPlay = isMusicPlaying;
  loadMusicTrack(currentTrackIndex - 1, shouldPlay, true, 0);
}

export function nextMusicTrack() {
  playSound(SOUNDS.buttons);
  const shouldPlay = isMusicPlaying;
  loadMusicTrack(currentTrackIndex + 1, shouldPlay, true, 0);
}

bgMusicAudio.addEventListener('loadedmetadata', () => {
  applyPendingSeekIfReady();
});

bgMusicAudio.addEventListener('canplay', () => {
  applyPendingSeekIfReady();
});

bgMusicAudio.addEventListener('timeupdate', () => {
  if (!bgMusicAudio.paused && Number.isFinite(bgMusicAudio.currentTime)) {
    savedMusicPosition = bgMusicAudio.currentTime;
    saveMusicPositionNow(false);
  }
});

bgMusicAudio.addEventListener('pause', () => {
  saveMusicPositionNow(true);
});

bgMusicAudio.addEventListener('ended', () => {
  savedMusicPosition = 0;
  pendingSeekTime = 0;
  localStorage.setItem('burger_music_position', '0');
  const nextIdx = (currentTrackIndex + 1) % MUSIC_PLAYLIST.length;
  loadMusicTrack(nextIdx, true, true, 0);
});

window.addEventListener('beforeunload', () => {
  saveMusicPositionNow(true);
});
