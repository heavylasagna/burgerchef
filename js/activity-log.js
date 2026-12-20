import {
  ITEM_PRICES,
  REGULAR_RECIPES,
  SECRET_ACHIEVEMENTS,
  CUSTOMER_TRAITS,
  RAW_TO_COOKED_RECIPE_ITEM
} from './config.js';
import {
  state,
  registerHook,
  callHook,
  getModeKey,
  normalizeIngredientIdForOrder
} from './state.js';
import { SOUNDS, playSound, positionMusicToast } from './audio.js';

const MODES = ['sandbox', 'casual', 'turbo'];
const MAX_ORDERS_PER_MODE = 100;
const MAX_ACTIONS_PER_MODE = 200;
const ALL_STATS_KEY = 'burger_activity_all_stats_v1';

let activeLogTab = 'orders';
let activeOrderFilter = 'all';
let activeActionCategories = {
  orders: true,
  cooking: true,
  economy: true,
  system: true
};

function createEmptyStats() {
  return {
    totalOrders: 0,
    qualityCounts: {
      perfect: 0,
      fine: 0,
      wrong: 0,
      skipped: 0
    },
    currentStreak: 0,
    bestStreak: 0,
    orderNameCounts: {},
    problemBurgerCounts: {},
    totalServeDurationSec: 0,
    servedDurationCount: 0,
    totalEarned: 0,
    totalSpent: 0,
    bonusesTotal: 0,
    bonusesByType: {},
    penaltiesTotal: 0,
    refundsTotal: 0,
    maxOrderPayout: 0,
    station: {
      cooked: 0,
      burned: 0,
      washed: 0,
      chopped: 0,
      binnedBurgers: 0
    },
    customerTraitsServed: {},
    playtimeMs: 0
  };
}

function createEmptyAllStats() {
  return {
    cumulative: createEmptyStats(),
    byMode: {
      sandbox: createEmptyStats(),
      casual: createEmptyStats(),
      turbo: createEmptyStats()
    }
  };
}

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function getOrdersKey(mode = state.currentGameMode) {
  return `burger_activity_orders_${mode}`;
}

function getActionsKey(mode = state.currentGameMode) {
  return `burger_activity_actions_${mode}`;
}

function getModeStatsKey(mode = state.currentGameMode) {
  return `burger_activity_stats_${mode}`;
}

function loadModeOrders(mode = state.currentGameMode) {
  const arr = safeParseJson(localStorage.getItem(getOrdersKey(mode)), []);
  return Array.isArray(arr) ? arr : [];
}

function saveModeOrders(orders, mode = state.currentGameMode) {
  const trimmed = orders.slice(-MAX_ORDERS_PER_MODE);
  localStorage.setItem(getOrdersKey(mode), JSON.stringify(trimmed));
}

function loadModeActions(mode = state.currentGameMode) {
  const arr = safeParseJson(localStorage.getItem(getActionsKey(mode)), []);
  return Array.isArray(arr) ? arr : [];
}

function saveModeActions(actions, mode = state.currentGameMode) {
  const trimmed = actions.slice(-MAX_ACTIONS_PER_MODE);
  localStorage.setItem(getActionsKey(mode), JSON.stringify(trimmed));
}

function mergeStatsInto(target, delta) {
  if (!delta) return;
  target.totalOrders += Number(delta.totalOrders) || 0;
  target.qualityCounts.perfect += Number(delta.qualityCounts?.perfect) || 0;
  target.qualityCounts.fine += Number(delta.qualityCounts?.fine) || 0;
  target.qualityCounts.wrong += Number(delta.qualityCounts?.wrong) || 0;
  target.qualityCounts.skipped += Number(delta.qualityCounts?.skipped) || 0;
  target.totalServeDurationSec += Number(delta.totalServeDurationSec) || 0;
  target.servedDurationCount += Number(delta.servedDurationCount) || 0;
  target.totalEarned += Number(delta.totalEarned) || 0;
  target.totalSpent += Number(delta.totalSpent) || 0;
  target.bonusesTotal += Number(delta.bonusesTotal) || 0;
  target.penaltiesTotal += Number(delta.penaltiesTotal) || 0;
  target.refundsTotal += Number(delta.refundsTotal) || 0;
  target.maxOrderPayout = Math.max(target.maxOrderPayout || 0, Number(delta.maxOrderPayout) || 0);
  target.playtimeMs += Number(delta.playtimeMs) || 0;

  if (delta.bestStreak) {
    target.bestStreak = Math.max(target.bestStreak || 0, Number(delta.bestStreak) || 0);
  }

  ['cooked', 'burned', 'washed', 'chopped', 'binnedBurgers'].forEach(k => {
    target.station[k] = (target.station[k] || 0) + (Number(delta.station?.[k]) || 0);
  });

  Object.entries(delta.bonusesByType || {}).forEach(([k, v]) => {
    target.bonusesByType[k] = (target.bonusesByType[k] || 0) + (Number(v) || 0);
  });

  Object.entries(delta.customerTraitsServed || {}).forEach(([k, v]) => {
    target.customerTraitsServed[k] = (target.customerTraitsServed[k] || 0) + (Number(v) || 0);
  });

  Object.entries(delta.orderNameCounts || {}).forEach(([k, v]) => {
    target.orderNameCounts[k] = (target.orderNameCounts[k] || 0) + (Number(v) || 0);
  });

  Object.entries(delta.problemBurgerCounts || {}).forEach(([k, v]) => {
    target.problemBurgerCounts[k] = (target.problemBurgerCounts[k] || 0) + (Number(v) || 0);
  });
}

function loadModeStats(mode = state.currentGameMode) {
  const base = createEmptyStats();
  const parsed = safeParseJson(localStorage.getItem(getModeStatsKey(mode)), null);
  if (!parsed) return base;
  mergeStatsInto(base, parsed);
  base.currentStreak = Number(parsed.currentStreak) || 0;
  base.bestStreak = Math.max(base.currentStreak, Number(parsed.bestStreak) || 0);
  return base;
}

function saveModeStats(stats, mode = state.currentGameMode) {
  localStorage.setItem(getModeStatsKey(mode), JSON.stringify(stats));
}

function loadAllStats() {
  const base = createEmptyAllStats();
  const parsed = safeParseJson(localStorage.getItem(ALL_STATS_KEY), null);
  if (!parsed) return base;
  mergeStatsInto(base.cumulative, parsed.cumulative);
  base.cumulative.bestStreak = Math.max(base.cumulative.bestStreak || 0, Number(parsed.cumulative?.bestStreak) || 0);
  MODES.forEach(m => {
    mergeStatsInto(base.byMode[m], parsed.byMode?.[m]);
    base.byMode[m].currentStreak = Number(parsed.byMode?.[m]?.currentStreak) || 0;
    base.byMode[m].bestStreak = Math.max(base.byMode[m].currentStreak, Number(parsed.byMode?.[m]?.bestStreak) || 0);
  });
  return base;
}

function saveAllStats(allStats) {
  localStorage.setItem(ALL_STATS_KEY, JSON.stringify(allStats));
}

function formatClockHMS(date = new Date()) {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(n => String(n).padStart(2, '0'))
    .join(':');
}

function formatDurationMs(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

function humanizeIngredientId(id) {
  const clean = normalizeIngredientIdForOrder(id);
  const map = {
    'top-bun': 'Top bun',
    'bottom-bun': 'Bottom bun',
    'beef-patty': 'Beef patty',
    'chicken-patty': 'Chicken patty',
    'fish-patty': 'Fish patty',
    'hashbrown': 'Hashbrown',
    'fried-bacon': 'Bacon',
    'fried-egg': 'Egg',
    'cheese': 'Cheese',
    'raw-cheese': 'Cheese',
    'champignons': 'Champignons',
    'lettuce': 'Lettuce',
    'tomato': 'Tomato',
    'pickles': 'Pickles',
    'red-onion': 'Red onion',
    'white-onion': 'White onion',
    'mayo': 'Mayo',
    'ketchup': 'Ketchup',
    'mustard': 'Mustard',
    'spicy': 'Spicy sauce',
    'bbq': 'BBQ sauce'
  };
  return map[clean] || clean.replace(/-/g, ' ');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function logAction(category, message, mode = state.currentGameMode) {
  const validCat = ['orders', 'cooking', 'economy', 'system'].includes(category) ? category : 'system';
  const actions = loadModeActions(mode);
  actions.push({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    time: formatClockHMS(),
    category: validCat,
    message: String(message || '')
  });
  saveModeActions(actions, mode);
  if (document.getElementById('activityLogModal')?.classList.contains('open') && activeLogTab === 'actions') {
    renderActivityLogModal();
  }
}

function mutateModeAndCumulative(mode, mutator) {
  const stats = loadModeStats(mode);
  const allStats = loadAllStats();
  mutator(stats, allStats.byMode[mode], allStats.cumulative);
  saveModeStats(stats, mode);
  saveAllStats(allStats);
}

export function recordStationAction(station, action, mode = state.currentGameMode) {
  mutateModeAndCumulative(mode, (s, m, c) => {
    [s, m, c].forEach(obj => {
      if (!obj.station) obj.station = { cooked: 0, burned: 0, washed: 0, chopped: 0, binnedBurgers: 0 };
      obj.station[action] = (obj.station[action] || 0) + 1;
    });
  });
  const labelMap = {
    cooked: `Cooked item on ${station}`,
    burned: `Burned item on ${station}`,
    washed: `Washed item in ${station}`,
    chopped: `Chopped item on ${station}`,
    binnedBurgers: 'Discarded assembled burger in bin'
  };
  logAction('cooking', labelMap[action] || `${station}: ${action}`, mode);
}

export function recordFinanceSpend(amount, kind = 'spend', detail = '', mode = state.currentGameMode) {
  const val = Math.max(0, Number(amount) || 0);
  if (val <= 0 || mode === 'sandbox') return;
  mutateModeAndCumulative(mode, (s, m, c) => {
    [s, m, c].forEach(obj => {
      obj.totalSpent = Math.round(((obj.totalSpent || 0) + val) * 100) / 100;
      if (kind === 'penalty') {
        obj.penaltiesTotal = Math.round(((obj.penaltiesTotal || 0) + val) * 100) / 100;
      } else if (kind === 'refund') {
        obj.refundsTotal = Math.round(((obj.refundsTotal || 0) + val) * 100) / 100;
      }
    });
  });
  if (detail) {
    logAction('economy', `${detail} (-$${val.toFixed(2)})`, mode);
  }
}

export function recordOrderOutcome(record, mode = state.currentGameMode) {
  const orders = loadModeOrders(mode);
  orders.push({
    ...record,
    timestamp: Date.now()
  });
  saveModeOrders(orders, mode);

  const quality = record.quality || 'wrong';
  const burgerName = record.burgerName || 'Unknown Burger';
  const payout = Math.max(0, Number(record.payout) || 0);
  const bonuses = Array.isArray(record.bonuses) ? record.bonuses : [];
  const bonusSum = bonuses.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

  mutateModeAndCumulative(mode, (s, m, c) => {
    [s, m, c].forEach(obj => {
      obj.totalOrders = (obj.totalOrders || 0) + 1;
      obj.qualityCounts[quality] = (obj.qualityCounts[quality] || 0) + 1;
      obj.orderNameCounts[burgerName] = (obj.orderNameCounts[burgerName] || 0) + 1;

      if (quality === 'wrong' || quality === 'skipped') {
        obj.problemBurgerCounts[burgerName] = (obj.problemBurgerCounts[burgerName] || 0) + 1;
      }

      if (typeof record.elapsedSec === 'number' && !isNaN(record.elapsedSec) && quality !== 'skipped') {
        obj.totalServeDurationSec = (obj.totalServeDurationSec || 0) + record.elapsedSec;
        obj.servedDurationCount = (obj.servedDurationCount || 0) + 1;
      }

      if (mode !== 'sandbox' && payout > 0) {
        obj.totalEarned = Math.round(((obj.totalEarned || 0) + payout) * 100) / 100;
        obj.maxOrderPayout = Math.max(obj.maxOrderPayout || 0, payout);
      }

      if (mode !== 'sandbox' && bonusSum > 0) {
        obj.bonusesTotal = Math.round(((obj.bonusesTotal || 0) + bonusSum) * 100) / 100;
        bonuses.forEach(b => {
          const label = b.label || 'Bonus';
          obj.bonusesByType[label] = Math.round(((obj.bonusesByType[label] || 0) + (Number(b.amount) || 0)) * 100) / 100;
        });
      }

      (record.traits || []).forEach(tr => {
        obj.customerTraitsServed[tr] = (obj.customerTraitsServed[tr] || 0) + 1;
      });
    });

    [s, m].forEach(obj => {
      if (quality === 'perfect' || quality === 'fine') {
        obj.currentStreak = (obj.currentStreak || 0) + 1;
        obj.bestStreak = Math.max(obj.bestStreak || 0, obj.currentStreak);
      } else {
        obj.currentStreak = 0;
      }
    });

    if (quality === 'perfect' || quality === 'fine') {
      c.currentStreak = (c.currentStreak || 0) + 1;
      c.bestStreak = Math.max(c.bestStreak || 0, c.currentStreak);
    } else {
      c.currentStreak = 0;
    }
  });

  if (document.getElementById('activityLogModal')?.classList.contains('open')) {
    renderActivityLogModal();
  }
}

export function recordPlaytimeDelta(deltaMs, mode = state.currentGameMode) {
  const val = Math.max(0, Number(deltaMs) || 0);
  if (val <= 0) return;
  mutateModeAndCumulative(mode, (s, m, c) => {
    s.playtimeMs = (s.playtimeMs || 0) + val;
    m.playtimeMs = (m.playtimeMs || 0) + val;
    c.playtimeMs = (c.playtimeMs || 0) + val;
  });
}

export function buildServedItemsComparison(burgerLayers = [], targetIds = [], isSkipped = false) {
  if (isSkipped) {
    return {
      servedHtml: '<span class="log-muted">None (skipped)</span>',
      expectedHtml: (targetIds || []).map(id => escapeHtml(humanizeIngredientId(id))).join(', ') || 'None'
    };
  }

  const normalizedTarget = (targetIds || []).map(normalizeIngredientIdForOrder);
  const targetRemaining = [...normalizedTarget];
  const servedChips = [];
  const mismatches = [];

  (burgerLayers || []).forEach((layer, idx) => {
    const normId = normalizeIngredientIdForOrder(layer.id);
    const labelBase = humanizeIngredientId(layer.id);
    const flags = [];
    if (layer.isRaw || RAW_TO_COOKED_RECIPE_ITEM[layer.id]) flags.push('raw');
    if (layer.isDirty) flags.push('dirty');
    if (layer.isGlowing) flags.push('shiny');
    const text = flags.length ? `${labelBase} (${flags.join(', ')})` : labelBase;

    const isExtra = !normalizedTarget.includes(normId);
    const isBurnedOrRaw = Boolean(layer.isRaw || RAW_TO_COOKED_RECIPE_ITEM[layer.id]);
    const isDirty = Boolean(layer.isDirty);
    const expectedAtIdx = normalizedTarget[idx];

    let colorClass = '';
    let tooltip = 'Matches recipe';

    if (isExtra) {
      colorClass = 'log-item-wrong';
      tooltip = 'Extra ingredient (not in recipe)';
      mismatches.push(`Extra: ${labelBase}`);
    } else if (isBurnedOrRaw) {
      colorClass = 'log-item-warn';
      tooltip = 'Not cooked properly (raw)';
      mismatches.push(`Raw: ${labelBase}`);
    } else if (isDirty) {
      colorClass = 'log-item-warn';
      tooltip = 'Not washed properly (dirty)';
      mismatches.push(`Dirty: ${labelBase}`);
    } else if (expectedAtIdx !== normId) {
      colorClass = 'log-item-warn';
      tooltip = `Wrong position (expected ${humanizeIngredientId(expectedAtIdx || 'none')} here)`;
      mismatches.push(`Position #${idx + 1}: ${labelBase}`);
    }

    const remIdx = targetRemaining.indexOf(normId);
    if (remIdx !== -1) targetRemaining.splice(remIdx, 1);

    servedChips.push(
      `<span class="log-ing-chip ${colorClass}" title="${escapeHtml(tooltip)}">${escapeHtml(text)}</span>`
    );
  });

  const missingLabels = targetRemaining.map(id => humanizeIngredientId(id));
  const expectedParts = [];
  if (missingLabels.length) expectedParts.push(`Missing: ${missingLabels.join(', ')}`);
  if (mismatches.length) expectedParts.push(mismatches.join('; '));

  return {
    servedHtml: servedChips.join(', ') || '<span class="log-muted">Empty</span>',
    expectedHtml: expectedParts.length
      ? escapeHtml(expectedParts.join(' | '))
      : (mismatches.length === 0 && servedChips.length === normalizedTarget.length ? '' : escapeHtml(normalizedTarget.map(humanizeIngredientId).join(', ')))
  };
}

export function resetModeActivityData(mode) {
  if (!MODES.includes(mode)) return;
  localStorage.removeItem(getOrdersKey(mode));
  localStorage.removeItem(getActionsKey(mode));
  localStorage.removeItem(getModeStatsKey(mode));
  const allStats = loadAllStats();
  allStats.byMode[mode] = createEmptyStats();
  saveAllStats(allStats);
  logAction('system', `Reset logs & stats for ${mode} mode`, mode);
  if (document.getElementById('activityLogModal')?.classList.contains('open')) {
    renderActivityLogModal();
  }
}

export function clearAllActivityLogsAndStats() {
  MODES.forEach(m => {
    localStorage.removeItem(getOrdersKey(m));
    localStorage.removeItem(getActionsKey(m));
    localStorage.removeItem(getModeStatsKey(m));
  });
  localStorage.removeItem(ALL_STATS_KEY);
}

function getTopEntry(countsObj) {
  const entries = Object.entries(countsObj || {}).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return '—';
  return `${entries[0][0]} (${entries[0][1]})`;
}

function renderStatsCardsHtml(stats, isAllStats = false, allStatsObj = null) {
  const total = stats.totalOrders || 0;
  const q = stats.qualityCounts || { perfect: 0, fine: 0, wrong: 0, skipped: 0 };
  const successful = (q.perfect || 0) + (q.fine || 0);
  const accuracy = total > 0 ? `${Math.round((successful / total) * 100)}%` : '0%';
  const avgTime = stats.servedDurationCount > 0
    ? `${(stats.totalServeDurationSec / stats.servedDurationCount).toFixed(1)}s`
    : '—';

  const bonusBreakdown = Object.entries(stats.bonusesByType || {})
    .map(([k, v]) => `${escapeHtml(k)}: $${Number(v).toFixed(2)}`)
    .join(', ') || 'None';

  const currentBalance = state.currentGameMode === 'sandbox'
    ? '∞'
    : `$${Number(state.playerMoney || 0).toFixed(2)}`;

  const traitsHtml = Object.entries(stats.customerTraitsServed || {}).length
    ? Object.entries(stats.customerTraitsServed)
        .map(([tr, cnt]) => `<span class="log-stat-pill">${escapeHtml(CUSTOMER_TRAITS[tr]?.name || tr)}: ${cnt}</span>`)
        .join('')
    : '<span class="log-muted">None</span>';

  let comparisonHtml = '';
  if (isAllStats && allStatsObj) {
    const rows = MODES.map(m => {
      const ms = allStatsObj.byMode[m] || createEmptyStats();
      const label = m[0].toUpperCase() + m.slice(1);
      return `
        <tr>
          <td><strong>${label}</strong></td>
          <td>${ms.totalOrders}</td>
          <td>$${Number(ms.totalEarned || 0).toFixed(2)}</td>
          <td>$${Number(ms.totalSpent || 0).toFixed(2)}</td>
          <td>${formatDurationMs(ms.playtimeMs)}</td>
        </tr>
      `;
    }).join('');

    const unlockedAch = Object.keys(state.unlockedAchievements || {}).length;
    const totalAch = SECRET_ACHIEVEMENTS.length;
    const totalRecipes = REGULAR_RECIPES.length + totalAch;

    comparisonHtml = `
      <div class="log-stats-section">
        <h4>Mode Comparison</h4>
        <table class="log-compare-table">
          <thead>
            <tr><th>Mode</th><th>Orders</th><th>Earned</th><th>Spent</th><th>Playtime</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="log-stats-section">
        <h4>Global Progress</h4>
        <div class="log-stats-grid">
          <div class="log-stat-box"><span>Achievements</span><strong>${unlockedAch} / ${totalAch}</strong></div>
          <div class="log-stat-box"><span>Recipe Book</span><strong>${REGULAR_RECIPES.length + unlockedAch} / ${totalRecipes}</strong></div>
        </div>
      </div>
    `;
  }

  return `
    <div class="log-stats-section">
      <h4>Orders</h4>
      <div class="log-stats-grid">
        <div class="log-stat-box"><span>Total orders</span><strong>${total}</strong></div>
        <div class="log-stat-box"><span>Perfect / Fine</span><strong>${q.perfect} / ${q.fine}</strong></div>
        <div class="log-stat-box"><span>Wrong / Skipped</span><strong>${q.wrong} / ${q.skipped}</strong></div>
        <div class="log-stat-box"><span>Accuracy</span><strong>${accuracy}</strong></div>
        <div class="log-stat-box"><span>Streak (Cur / Best)</span><strong>${stats.currentStreak} / ${stats.bestStreak}</strong></div>
        <div class="log-stat-box"><span>Avg serve time</span><strong>${avgTime}</strong></div>
        <div class="log-stat-box"><span>Most ordered</span><strong>${escapeHtml(getTopEntry(stats.orderNameCounts))}</strong></div>
        <div class="log-stat-box"><span>Most problematic</span><strong>${escapeHtml(getTopEntry(stats.problemBurgerCounts))}</strong></div>
      </div>
    </div>

    <div class="log-stats-section">
      <h4>Finances</h4>
      <div class="log-stats-grid">
        ${!isAllStats ? `<div class="log-stat-box"><span>Balance</span><strong>${currentBalance}</strong></div>` : ''}
        <div class="log-stat-box"><span>Total earned</span><strong>$${Number(stats.totalEarned || 0).toFixed(2)}</strong></div>
        <div class="log-stat-box"><span>Total spent</span><strong>$${Number(stats.totalSpent || 0).toFixed(2)}</strong></div>
        <div class="log-stat-box"><span>Bonuses earned</span><strong>$${Number(stats.bonusesTotal || 0).toFixed(2)}</strong></div>
        <div class="log-stat-box"><span>Penalties &amp; refunds</span><strong>$${Number((stats.penaltiesTotal || 0) + (stats.refundsTotal || 0)).toFixed(2)}</strong></div>
        <div class="log-stat-box"><span>Best order payout</span><strong>$${Number(stats.maxOrderPayout || 0).toFixed(2)}</strong></div>
      </div>
      <div class="log-muted" style="margin-top:6px; font-size:0.74rem;">Bonus breakdown: ${bonusBreakdown}</div>
    </div>

    <div class="log-stats-section">
      <h4>Kitchen &amp; Customers</h4>
      <div class="log-stats-grid">
        <div class="log-stat-box"><span>Cooked</span><strong>${stats.station?.cooked || 0}</strong></div>
        <div class="log-stat-box"><span>Burned</span><strong>${stats.station?.burned || 0}</strong></div>
        <div class="log-stat-box"><span>Washed</span><strong>${stats.station?.washed || 0}</strong></div>
        <div class="log-stat-box"><span>Chopped</span><strong>${stats.station?.chopped || 0}</strong></div>
        <div class="log-stat-box"><span>Binned burgers</span><strong>${stats.station?.binnedBurgers || 0}</strong></div>
        <div class="log-stat-box"><span>Playtime</span><strong>${formatDurationMs(stats.playtimeMs)}</strong></div>
      </div>
      <div class="log-pills-row" style="margin-top:8px;">${traitsHtml}</div>
    </div>

    ${comparisonHtml}
  `;
}

export function renderActivityLogModal() {
  const filtersBar = document.getElementById('activityLogFiltersBar');
  const body = document.getElementById('activityLogBody');
  if (!body) return;

  document.querySelectorAll('#activityLogTabs .recipe-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.logTab === activeLogTab);
  });

  if (activeLogTab === 'orders') {
    const orderFilters = [
      { id: 'all', label: 'All' },
      { id: 'perfect', label: 'Perfect' },
      { id: 'fine', label: 'Fine' },
      { id: 'wrong', label: 'Wrong / Failed' },
      { id: 'skipped', label: 'Skipped' }
    ];
    if (filtersBar) {
      filtersBar.style.display = 'flex';
      filtersBar.innerHTML = orderFilters.map(f => `
        <button type="button" class="log-filter-btn ${activeOrderFilter === f.id ? 'active' : ''}" data-order-filter="${f.id}">${f.label}</button>
      `).join('');
      filtersBar.querySelectorAll('[data-order-filter]').forEach(btn => {
        btn.onclick = () => {
          activeOrderFilter = btn.dataset.orderFilter;
          renderActivityLogModal();
        };
      });
    }

    const orders = loadModeOrders().slice().reverse().filter(o => activeOrderFilter === 'all' || o.quality === activeOrderFilter);
    if (!orders.length) {
      body.innerHTML = '<div class="log-empty">No order records yet for this mode.</div>';
      return;
    }

    body.innerHTML = orders.map(o => {
      const statusText = o.quality === 'skipped'
        ? ' (Skipped)'
        : (o.changedFrom ? ` (Changed from ${o.changedFrom})` : '');
      const durationText = typeof o.elapsedSec === 'number' ? `${o.elapsedSec.toFixed(1)}s` : '—';
      const traitText = (o.traits && o.traits.length)
        ? o.traits.map(t => CUSTOMER_TRAITS[t]?.name || t).join(', ')
        : 'None';
      const bonusText = (o.bonuses && o.bonuses.length)
        ? ' ' + o.bonuses.map(b => `+ $${Number(b.amount || 0).toFixed(2)} (${b.label})`).join(' ')
        : '';
      const rewardText = (o.quality === 'skipped' || !o.payout || o.payout <= 0)
        ? 'None'
        : `$${Number(o.payout).toFixed(2)}${bonusText}`;

      return `
        <div class="log-order-card quality-${escapeHtml(o.quality)}">
          <div class="log-order-header">
            <div>
              <strong>${escapeHtml(o.burgerName)}</strong>
              <span class="log-muted">${escapeHtml(statusText)}</span>
            </div>
            <div class="log-order-meta">
              <span class="log-quality-badge ${escapeHtml(o.quality)}">${escapeHtml(String(o.quality || '').toUpperCase())}</span>
              <span class="log-muted">${escapeHtml(durationText)}</span>
            </div>
          </div>
          <div class="log-order-row"><span>Customer trait:</span> ${escapeHtml(traitText)}</div>
          <div class="log-order-row"><span>Served:</span> ${o.servedHtml || '<span class="log-muted">None</span>'}</div>
          ${o.expectedHtml ? `<div class="log-order-row"><span>Expected / Missing:</span> ${o.expectedHtml}</div>` : ''}
          <div class="log-order-row"><span>Reward:</span> ${escapeHtml(rewardText)}</div>
        </div>
      `;
    }).join('');
    return;
  }

  if (activeLogTab === 'actions') {
    const cats = [
      { id: 'orders', label: 'Orders' },
      { id: 'cooking', label: 'Cooking' },
      { id: 'economy', label: 'Economy & Upgrades' },
      { id: 'system', label: 'System & Alerts' }
    ];
    if (filtersBar) {
      filtersBar.style.display = 'flex';
      filtersBar.innerHTML = cats.map(c => `
        <label class="log-cat-toggle">
          <input type="checkbox" data-cat-toggle="${c.id}" ${activeActionCategories[c.id] ? 'checked' : ''}>
          <span>${c.label}</span>
        </label>
      `).join('');
      filtersBar.querySelectorAll('[data-cat-toggle]').forEach(inp => {
        inp.onchange = () => {
          activeActionCategories[inp.dataset.catToggle] = inp.checked;
          renderActivityLogModal();
        };
      });
    }

    const actions = loadModeActions().slice().reverse().filter(a => activeActionCategories[a.category] !== false);
    if (!actions.length) {
      body.innerHTML = '<div class="log-empty">No actions recorded for selected categories.</div>';
      return;
    }

    body.innerHTML = actions.map(a => `
      <div class="log-action-row">
        <span class="log-action-time">[${escapeHtml(a.time)}]</span>
        <span class="log-action-tag cat-${escapeHtml(a.category)}">${escapeHtml(a.category)}</span>
        <span class="log-action-msg">${escapeHtml(a.message)}</span>
      </div>
    `).join('');
    return;
  }

  if (filtersBar) {
    filtersBar.style.display = 'none';
    filtersBar.innerHTML = '';
  }

  if (activeLogTab === 'current_stats') {
    body.innerHTML = renderStatsCardsHtml(loadModeStats(state.currentGameMode), false);
    return;
  }

  const allStats = loadAllStats();
  body.innerHTML = renderStatsCardsHtml(allStats.cumulative, true, allStats);
}

export function openActivityLogModal() {
  const modal = document.getElementById('activityLogModal');
  if (!modal) return;
  playSound(SOUNDS.buttons);
  renderActivityLogModal();
  modal.classList.add('open');
  document.body.classList.add('modal-open');
  positionMusicToast();
}

export function closeActivityLogModal() {
  const modal = document.getElementById('activityLogModal');
  if (!modal) return;
  playSound(SOUNDS.buttons);
  modal.classList.remove('open');
  if (!document.querySelector('.modal-overlay.open')) {
    document.body.classList.remove('modal-open');
  }
  positionMusicToast();
}

export function initActivityLogFeature() {
  document.getElementById('openActivityLogBtn')?.addEventListener('click', openActivityLogModal);
  document.getElementById('closeActivityLogModal')?.addEventListener('click', closeActivityLogModal);

  document.getElementById('clearActivityLogBtn')?.addEventListener('click', () => {
    if (activeLogTab === 'orders') {
      saveModeOrders([], state.currentGameMode);
      logAction('system', `Cleared Orders log for ${state.currentGameMode} mode`);
    } else if (activeLogTab === 'actions') {
      saveModeActions([], state.currentGameMode);
      logAction('system', `Cleared Actions log for ${state.currentGameMode} mode`);
    } else {
      resetModeActivityData(state.currentGameMode);
    }
    renderActivityLogModal();
  });

  document.querySelectorAll('#activityLogTabs .recipe-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      activeLogTab = tab.dataset.logTab || 'orders';
      renderActivityLogModal();
    });
  });

  const modal = document.getElementById('activityLogModal');
  if (modal) {
    let downOnBackdrop = false;
    modal.addEventListener('pointerdown', e => { downOnBackdrop = e.target === modal; });
    modal.addEventListener('click', e => {
      if (e.target === modal && downOnBackdrop) closeActivityLogModal();
      downOnBackdrop = false;
    });
  }
}

registerHook('logAction', logAction);
registerHook('recordOrderOutcome', recordOrderOutcome);
registerHook('recordStationAction', recordStationAction);
registerHook('recordFinanceSpend', recordFinanceSpend);
registerHook('recordPlaytimeDelta', recordPlaytimeDelta);
registerHook('resetModeActivityData', resetModeActivityData);
registerHook('clearAllActivityLogsAndStats', clearAllActivityLogsAndStats);
