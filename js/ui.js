/**
 * XSS-safe DOM rendering and progressive-enhancement helpers for modern web APIs.
 * Zero innerHTML assignments with untrusted API data — strictly createElement + textContent.
 */

import {
  formatCompact,
  formatInteger,
  formatTimeAgo,
  getOptimizedAvatarSources,
  normalizeActorInput,
  validateActor,
} from './format.js';
import { buildActorRecord, createMascotSvg, LEVELS } from './levels.js';
import { getSavedColorScheme, setSavedColorScheme } from './storage.js';

const el = (id) => document.getElementById(id);

function create(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function isSecretLevel(lvl) {
  return Boolean(lvl?.secret || lvl?.id === 'galactic-goose');
}

function formatLevelBadge(lvl) {
  return isSecretLevel(lvl) ? `Secret Rank · ${lvl.name}` : `Level ${lvl.tier} · ${lvl.name}`;
}

function formatLevelShort(lvl) {
  return isSecretLevel(lvl) ? lvl.name : `Level ${lvl.tier} (${lvl.name})`;
}

function formatLevelPlain(lvl) {
  return isSecretLevel(lvl) ? `Secret Rank ${lvl.name}` : `Level ${lvl.tier} ${lvl.name}`;
}

// ============================================================================
// Progressive Enhancement Fallbacks (modern-web-guidance compliant)
// ============================================================================

export function initAccessibleValidation(form) {
  const input = form.querySelector('#actor-input');
  if (!input) return;

  const supportsUserInvalid =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('selector(:user-invalid)');

  const syncValidity = (field) => {
    const normalized = normalizeActorInput(field.value);
    if (!field.value.trim()) {
      field.setCustomValidity('Please enter an Atmosphere handle or DID.');
    } else if (!validateActor(normalized).valid) {
      field.setCustomValidity('Enter a valid handle (like name.bsky.social) or DID (did:plc:...).');
    } else {
      field.setCustomValidity('');
    }
  };

  if (supportsUserInvalid) {
    const syncAria = (field) => {
      if (field !== input) return;
      syncValidity(field);
      if (field.matches(':user-invalid')) {
        field.setAttribute('aria-invalid', 'true');
      } else {
        field.removeAttribute('aria-invalid');
      }
    };

    form.addEventListener('blur', (e) => syncAria(e.target), true);
    form.addEventListener('focus', (e) => syncAria(e.target), true);
    form.addEventListener('input', (e) => {
      if (e.target !== input) return;
      syncValidity(input);
      if (input.getAttribute('aria-invalid') === 'true') {
        syncAria(input);
      }
    });
  } else {
    const dirtyState = new WeakMap();
    const updateFallback = (field) => {
      syncValidity(field);
      const valid = field.checkValidity();
      field.classList.toggle('user-invalid-fallback', !valid);
      field.classList.toggle('user-valid-fallback', valid);
      if (!valid) {
        field.setAttribute('aria-invalid', 'true');
      } else {
        field.removeAttribute('aria-invalid');
      }
    };

    form.addEventListener(
      'blur',
      (e) => {
        if (e.target !== input) return;
        const state = dirtyState.get(input) || { interacted: false, blurred: false };
        state.blurred = true;
        dirtyState.set(input, state);
        if (state.interacted) updateFallback(input);
      },
      true,
    );

    form.addEventListener('input', (e) => {
      if (e.target !== input) return;
      const state = dirtyState.get(input) || { interacted: false, blurred: false };
      state.interacted = true;
      dirtyState.set(input, state);
      if (state.blurred) updateFallback(input);
    });
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) {
      e.preventDefault();
    }
  });

  return {
    validateNow() {
      syncValidity(input);
      const ok = input.checkValidity();
      if (!ok) {
        input.classList.add('user-invalid-fallback');
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      } else {
        input.classList.remove('user-invalid-fallback');
        input.removeAttribute('aria-invalid');
      }
      return ok;
    },
    clearValidation() {
      input.setCustomValidity('');
      input.classList.remove('user-invalid-fallback', 'user-valid-fallback');
      input.removeAttribute('aria-invalid');
    },
  };
}

export function initInvokerCommandsFallback() {
  if ('commandForElement' in HTMLButtonElement.prototype) return;

  document.addEventListener('click', (event) => {
    const button = event.composedPath().find((node) => node.matches?.('button[commandfor]'));
    if (!button) return;

    const targetId = button.getAttribute('commandfor');
    const command = button.getAttribute('command');
    const target = targetId ? document.getElementById(targetId) : null;
    if (!target || !command) return;

    if (command === 'show-modal' && typeof target.showModal === 'function') {
      if (!target.open) target.showModal();
    } else if (command === 'close' && typeof target.close === 'function') {
      if (target.open) target.close();
    } else if (command === 'toggle-popover' && typeof target.togglePopover === 'function') {
      target.togglePopover();
    }
  });
}

export function initDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        dialog.close();
      }
    });
  }
}

export function initThemeToggle() {
  const btn = el('theme-toggle-btn');
  const icon = el('theme-toggle-icon');
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!btn || !icon) return;

  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  const applyTheme = (pinned) => {
    const root = document.documentElement;
    root.classList.remove('theme-light', 'theme-dark');

    if (pinned === 'light' || pinned === 'dark') {
      root.classList.add(`theme-${pinned}`);
      if (meta) meta.content = pinned;
    } else {
      if (meta) meta.content = 'light dark';
    }

    const effectiveDark = pinned ? pinned === 'dark' : darkQuery.matches;
    icon.textContent = effectiveDark ? '☀️' : '🌙';
    btn.setAttribute('aria-pressed', String(Boolean(pinned)));
    btn.setAttribute(
      'aria-label',
      effectiveDark ? 'Switch to light theme' : 'Switch to dark theme',
    );
  };

  applyTheme(getSavedColorScheme());
  darkQuery.addEventListener('change', () => applyTheme(getSavedColorScheme()));

  btn.addEventListener('click', () => {
    const currentPinned = getSavedColorScheme();
    const systemScheme = darkQuery.matches ? 'dark' : 'light';
    const oppositeScheme = systemScheme === 'dark' ? 'light' : 'dark';
    const nextPinned = currentPinned === oppositeScheme ? null : oppositeScheme;
    setSavedColorScheme(nextPinned);
    applyTheme(nextPinned);
  });
}

// ============================================================================
// Toast Notifications & Screen Reader Announcer
// ============================================================================

let toastTimer = null;

export function showToast(message, durationMs = 3400) {
  const toast = el('app-toast');
  const msgEl = el('toast-message');
  if (!toast || !msgEl) return;

  msgEl.textContent = message;
  clearTimeout(toastTimer);

  const supportsPopover = 'popover' in HTMLElement.prototype && typeof toast.showPopover === 'function';
  if (supportsPopover) {
    try {
      if (!toast.matches(':popover-open')) toast.showPopover();
    } catch {
      toast.classList.add('is-open-fallback');
    }
  } else {
    toast.classList.add('is-open-fallback');
  }

  toastTimer = setTimeout(() => {
    if (supportsPopover) {
      try {
        if (toast.matches(':popover-open')) toast.hidePopover();
      } catch {
        toast.classList.remove('is-open-fallback');
      }
    } else {
      toast.classList.remove('is-open-fallback');
    }
  }, durationMs);
}

export function initToastFallback() {
  const toast = el('app-toast');
  const closeBtn = toast?.querySelector('.toast-close');
  if (!toast || !closeBtn) return;

  if (!('popover' in HTMLElement.prototype)) {
    closeBtn.addEventListener('click', () => {
      clearTimeout(toastTimer);
      toast.classList.remove('is-open-fallback');
    });
  }
}

export function announce(message) {
  const region = el('sr-announcer');
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = message;
  });
}

export function transitionView(updateDom, focusTarget = null) {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || prefersReduced) {
    updateDom();
    if (focusTarget) focusTarget.focus();
    return;
  }

  const transition = document.startViewTransition(() => {
    updateDom();
  });

  if (focusTarget) {
    transition.finished.finally(() => {
      focusTarget.focus();
    });
  }
}

// ============================================================================
// Analog Gauge Animation + Stage Renderers
// ============================================================================

function setAnalogGauge(gaugeId, meterId, numberId, score) {
  const gauge = el(gaugeId);
  const meter = el(meterId);
  const num = el(numberId);
  if (!gauge || !num) return;

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  num.textContent = String(clamped);
  if (meter) {
    meter.value = clamped;
    meter.setAttribute('value', String(clamped));
  }

  gauge.style.setProperty('--score', '0');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      gauge.style.setProperty('--score', String(clamped));
    });
  });
}

export function updateNetworkBanner({ online, saveData, effectiveType }) {
  const banner = el('network-banner');
  const icon = el('network-banner-icon');
  const text = el('network-banner-text');
  if (!banner || !icon || !text) return;

  if (!online) {
    icon.textContent = '✈️';
    text.textContent = 'Offline mode — tap any recent lookup to view its cached score.';
    banner.hidden = false;
  } else if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') {
    icon.textContent = '🪶';
    text.textContent = 'Data-Saver mode active.';
    banner.hidden = false;
  } else {
    banner.hidden = true;
  }
}

export function renderRecentChips(recentReports, onSelect) {
  const section = el('recent-section');
  const list = el('recent-chips');
  if (!section || !list) return;

  list.replaceChildren();
  if (!recentReports || recentReports.length === 0) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  for (const report of recentReports.slice(0, 6)) {
    const handle = report?.identityInfo?.handle || report?.identityInfo?.did;
    if (!handle) continue;

    const btn = create('button', 'chip');
    btn.type = 'button';
    btn.dataset.actor = handle;

    const emoji = report?.level?.emoji || '☁️';
    const label = create('span', '', `${emoji} @${handle}`);
    const badge = create('span', 'chip-score', `${report.overallScore}`);
    badge.setAttribute('aria-label', `score ${report.overallScore} out of 100`);

    btn.append(label, badge);
    btn.addEventListener('click', () => onSelect(handle));
    list.append(btn);
  }
}

export function showLoadingStage({ actor, step = 1, message = 'Connecting to Bluesky & ATProto…' }) {
  el('welcome-cards').hidden = true;
  el('error-stage').hidden = true;
  el('results-stage').hidden = true;
  el('loading-stage').hidden = false;

  el('loading-title').textContent = `Checking @${actor}…`;
  el('loading-status').textContent = message;

  const items = document.querySelectorAll('#loading-steps li');
  for (const item of items) {
    const itemStep = Number(item.dataset.step);
    item.classList.toggle('is-done', itemStep < step);
    item.classList.toggle('is-active', itemStep === step);
  }
}

export function showErrorStage(message, { cachedReport, onUseCached } = {}) {
  el('loading-stage').hidden = true;
  el('results-stage').hidden = true;
  el('error-stage').hidden = false;
  el('error-stage-message').textContent = message;

  const cachedBtn = el('use-cached-btn');
  if (cachedReport && onUseCached) {
    cachedBtn.hidden = false;
    cachedBtn.onclick = () => onUseCached(cachedReport);
  } else {
    cachedBtn.hidden = true;
    cachedBtn.onclick = null;
  }
}

export function showWelcomeStage() {
  el('loading-stage').hidden = true;
  el('error-stage').hidden = true;
  el('results-stage').hidden = true;
  el('welcome-cards').hidden = false;
  document.title = 'myatproto.cool — Bluesky & ATProto Activity Score';
}

function renderFactorList(containerId, factors) {
  const list = el(containerId);
  if (!list) return;
  list.replaceChildren();

  for (const factor of factors) {
    const li = create('li', 'factor-item');
    const head = create('div', 'factor-head');
    head.append(
      create('span', 'factor-name', factor.label),
      create('span', 'factor-points', `${factor.points} / ${factor.maxPoints}`),
    );

    const bar = create('div', 'factor-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = create('div', 'factor-bar-fill');
    const pct = factor.maxPoints > 0 ? Math.round((factor.points / factor.maxPoints) * 100) : 0;
    fill.style.setProperty('--pct', `${pct}%`);
    bar.append(fill);

    li.append(head, bar, create('span', 'factor-metric', factor.metric));
    list.append(li);
  }
}

function renderQuickStats(containerId, stats) {
  const dl = el(containerId);
  if (!dl) return;
  dl.replaceChildren();

  for (const { label, value } of stats) {
    const tile = create('div', 'stat-tile');
    tile.append(create('dt', '', label), create('dd', '', value));
    dl.append(tile);
  }
}

function renderAchievements(achievements) {
  const unlocked = achievements?.unlocked || [];
  const locked = achievements?.locked || [];
  const total = achievements?.total || unlocked.length + locked.length;

  el('achievements-count-pill').textContent = `${unlocked.length} / ${total}`;

  const unlockedList = el('achievements-unlocked');
  unlockedList.replaceChildren();

  if (unlocked.length === 0) {
    unlockedList.append(create('li', 'achievement-sticker', '🌱 None unlocked yet'));
  } else {
    for (const item of unlocked) {
      const li = create('li', 'achievement-sticker');
      li.dataset.category = item.category || 'atmosphere';
      if (item.secret) li.dataset.secret = 'true';
      const emoji = create('span', '', item.emoji || '🏅');
      emoji.setAttribute('aria-hidden', 'true');
      li.append(emoji, document.createTextNode(item.name));
      unlockedList.append(li);
    }
  }

  const lockedDetails = el('locked-achievements-details');
  const lockedList = el('achievements-locked');
  lockedList.replaceChildren();
  el('locked-count-label').textContent = String(locked.length);

  if (locked.length === 0) {
    lockedDetails.hidden = true;
  } else {
    lockedDetails.hidden = false;
    for (const item of locked) {
      const li = create('li', 'achievement-sticker');
      const emoji = create('span', '', '🔒');
      emoji.setAttribute('aria-hidden', 'true');
      li.append(emoji, document.createTextNode(`${item.name} — ${item.description}`));
      lockedList.append(li);
    }
  }
}

export function populateSaveDialog(report, oauthEnv) {
  if (!report) return;
  const record = buildActorRecord(report);
  const lvl = report.level;
  const id = report.identityInfo;

  const mascotSlot = el('save-preview-mascot');
  const galactic = isSecretLevel(lvl);
  mascotSlot.replaceChildren(createMascotSvg(lvl.id, { size: galactic ? 68 : 60 }));

  el('save-preview-level').textContent = galactic
    ? `Secret Rank: ${lvl.name} (${report.overallScore}/100)`
    : `Level ${lvl.tier}: ${lvl.name} (${report.overallScore}/100)`;
  el('save-preview-meta').textContent =
    `Bluesky ${report.blueskyScore} · ATProto ${report.atprotoScore} · ${record.achievements.length} achievements`;

  el('save-handle').value = id.handle || id.did || '';
  el('current-password').value = '';
  el('save-dialog-error').hidden = true;
  el('save-dialog-success').hidden = true;

  const oauthBtn = el('oauth-save-btn');
  const oauthHint = el('oauth-hint');
  const loopbackLink = el('oauth-loopback-link');

  if (oauthEnv?.supported) {
    oauthBtn.disabled = false;
    oauthHint.textContent =
      oauthEnv.mode === 'loopback'
        ? 'Loopback ATProto OAuth (DPoP + PKCE) is ready on 127.0.0.1.'
        : 'Redirects safely to your Personal Data Server using DPoP + PKCE.';
    loopbackLink.hidden = true;
  } else {
    oauthBtn.disabled = true;
    oauthHint.textContent = oauthEnv?.reason || 'Use App Password below to write directly to your PDS.';
    if (oauthEnv?.needsLoopbackIp && oauthEnv.loopbackUrl) {
      loopbackLink.href = oauthEnv.loopbackUrl;
      loopbackLink.hidden = false;
    } else {
      loopbackLink.hidden = true;
    }
  }

  el('record-json-code').textContent = JSON.stringify(record, null, 2);
  return record;
}

export function setSaveDialogFeedback({ error = null, success = null, busy = false } = {}) {
  const errEl = el('save-dialog-error');
  const okEl = el('save-dialog-success');
  const pwBtn = el('app-password-submit-btn');
  const oauthBtn = el('oauth-save-btn');

  if (error) {
    errEl.textContent = `⚠️ ${error}`;
    errEl.hidden = false;
  } else {
    errEl.hidden = true;
  }

  if (success) {
    okEl.textContent = `🎉 ${success}`;
    okEl.hidden = false;
  } else {
    okEl.hidden = true;
  }

  if (pwBtn) {
    pwBtn.disabled = busy;
    pwBtn.textContent = busy ? 'Saving to PDS…' : 'Save level & badges to my PDS';
  }
  if (oauthBtn && busy) {
    oauthBtn.disabled = true;
  }
}

export function renderScoreReport(report, { fromCache = false, saveData = false } = {}) {
  const id = report.identityInfo;
  const pds = report.pdsInfo;
  const lvl = report.level || LEVELS[0];

  document.title = `${report.overallScore}/100 · ${lvl.name} · @${id.handle} | myatproto.cool`;

  const updateDom = () => {
    el('welcome-cards').hidden = true;
    el('loading-stage').hidden = true;
    el('error-stage').hidden = true;
    el('results-stage').hidden = false;

    // Notices
    const noticesWrap = el('result-notices');
    noticesWrap.replaceChildren();
    const notices = [];
    if (fromCache) {
      notices.push(`📦 Saved offline snapshot from ${formatTimeAgo(report.fetchedAt)}.`);
    }
    for (const w of report.warnings || []) {
      notices.push(`ℹ️ ${w}`);
    }
    if (notices.length > 0) {
      for (const msg of notices) noticesWrap.append(create('p', 'notice-banner', msg));
      noticesWrap.hidden = false;
    } else {
      noticesWrap.hidden = true;
    }

    // Avatar
    const avatarSlot = el('profile-avatar-slot');
    avatarSlot.replaceChildren();
    const initial = (id.displayName || id.handle || '?').trim().charAt(0).toUpperCase();
    const sources = !saveData ? getOptimizedAvatarSources(id.avatar) : { webp: null, fallback: null };

    if (sources.fallback) {
      const pic = document.createElement('picture');
      if (sources.webp) {
        const srcWebp = document.createElement('source');
        srcWebp.type = 'image/webp';
        srcWebp.srcset = sources.webp;
        pic.append(srcWebp);
      }
      const img = document.createElement('img');
      img.src = sources.fallback;
      img.alt = '';
      img.width = 56;
      img.height = 56;
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => avatarSlot.replaceChildren(create('span', '', initial)), { once: true });
      pic.append(img);
      avatarSlot.append(pic);
    } else {
      avatarSlot.append(create('span', '', initial));
    }

    // Profile Identity
    el('profile-display-name').textContent = id.displayName || id.handle;
    el('profile-verified-badge').hidden = !id.verified;

    const bskyLink = el('profile-bsky-link');
    bskyLink.textContent = `@${id.handle}`;
    bskyLink.href = `https://bsky.app/profile/${encodeURIComponent(id.did || id.handle)}`;
    el('profile-age').textContent = id.accountAge || '';

    // Max 3 concise badges so the header stays clean
    const pills = el('profile-pills');
    pills.replaceChildren();
    if (id.isCustomDomain) {
      pills.append(create('span', 'pill pill--mint', 'Custom Domain'));
    }
    pills.append(
      create(
        'span',
        pds.isIndependent ? 'pill pill--atproto' : 'pill pill--bsky',
        pds.isIndependent ? `PDS: ${pds.host}` : pds.host,
      ),
    );
    if (report.storedRecord) {
      pills.append(create('span', 'pill pill--candy', '🏅 Saved on ATProto'));
    } else if (report.altTextRating.percentage !== null) {
      pills.append(
        create(
          'span',
          report.altTextRating.percentage >= 80 ? 'pill pill--mint' : 'pill pill--sunny',
          `Alt Text ${report.altTextRating.percentage}%`,
        ),
      );
    }

    // Share intent
    const galactic = isSecretLevel(lvl);
    const shareUrl = `${window.location.origin}${window.location.pathname}?actor=${encodeURIComponent(id.handle)}`;
    const unlockedCount = report.achievements?.unlocked?.length ?? 0;
    const totalAch = report.achievements?.total ?? 15;
    const shareHeadline = galactic
      ? `I unlocked the secret rank: ${lvl.emoji} ${lvl.name} (${report.overallScore}/100)`
      : `I'm Level ${lvl.tier}: ${lvl.emoji} ${lvl.name} (${report.overallScore}/100)`;
    const shareText = `${shareHeadline} on myatproto.cool!\n\n🦋 Bluesky: ${report.blueskyScore}/100\n🪐 ATProto: ${report.atprotoScore}/100\n🏆 ${unlockedCount}/${totalAch} achievements\n\nCheck yours: ${shareUrl}`;
    el('share-bsky-link').href = `https://bsky.app/intent/compose?text=${encodeURIComponent(shareText)}`;

    // Mascot + Level Headline (no Band pill!)
    const heroCard = document.querySelector('.hero-card');
    heroCard?.classList.toggle('is-galactic', galactic);

    const mascotSlot = el('level-mascot-slot');
    mascotSlot.classList.toggle('is-galactic', galactic);
    mascotSlot.replaceChildren(createMascotSvg(lvl.id, { size: galactic ? 92 : 78 }));
    el('results-heading').textContent =
      `Score report for @${id.handle}: ${report.overallScore} out of 100, ${formatLevelPlain(lvl)}`;

    const tierBadge = el('tier-badge');
    tierBadge.classList.toggle('is-galactic', galactic);
    tierBadge.style.setProperty('--badge-bg', lvl.badgeColor || '#047857');
    el('tier-emoji').textContent = lvl.emoji;
    el('tier-name').textContent = formatLevelBadge(lvl);
    el('tier-tagline').textContent = lvl.tagline;

    // Clean 50/50 Mix + Protocol Balance
    el('mix-summary').textContent = `Bluesky ${report.blueskyScore} · ATProto ${report.atprotoScore} (50/50)`;
    el('balance-label').textContent = report.protocolBalance.label;
    el('balance-bar-bsky').style.setProperty('--bsky-share', `${report.protocolBalance.blueskyShare}%`);

    // Compact On-Protocol Stored Strip
    const statusTitle = el('stored-record-status');
    const saveBtn = el('open-save-dialog-btn');
    if (report.storedRecord) {
      const savedLvlObj = report.storedRecord.level || lvl;
      const savedLabel = isSecretLevel(savedLvlObj)
        ? savedLvlObj.name
        : `Level ${savedLvlObj.tier || lvl.tier} ${savedLvlObj.name || lvl.name}`;
      statusTitle.textContent = `🏅 Stored on PDS: ${savedLabel} (${formatTimeAgo(report.storedRecord.updatedAt)})`;
      saveBtn.textContent = 'Update on ATProto';
    } else {
      statusTitle.textContent = `Save ${formatLevelShort(lvl)} & ${unlockedCount} badges to cool.myatproto.actor`;
      saveBtn.textContent = 'Save to ATProto';
    }

    // Quick stats
    renderQuickStats('bsky-quick-stats', [
      { label: 'Posts', value: formatCompact(id.postsCount) },
      { label: 'Followers', value: formatCompact(id.followersCount) },
      { label: 'Alt-Text', value: report.altTextRating.percentage !== null ? `${report.altTextRating.percentage}%` : 'N/A' },
    ]);

    renderQuickStats('atproto-quick-stats', [
      { label: 'Extra Apps', value: formatInteger(report.atmosphereApps.length) },
      { label: 'Collections', value: formatInteger(report.totalCollections) },
      { label: 'PDS', value: pds.isIndependent ? 'Independent' : 'Federated' },
    ]);

    // Factor breakdowns
    renderFactorList('bsky-factors', report.blueskyFactors);
    renderFactorList('atproto-factors', report.atprotoFactors);

    // Compact Achievements
    renderAchievements(report.achievements);

    // Compact Atmosphere Apps Shelf
    const apps = report.atmosphereApps || [];
    el('apps-count-pill').textContent = `${apps.length} app${apps.length === 1 ? '' : 's'}`;
    const shelf = el('apps-shelf');
    shelf.replaceChildren();
    if (apps.length === 0) {
      const empty = create('li', 'app-badge');
      empty.append(
        create('span', '', '🦋'),
        create('span', 'app-badge-name', 'Bluesky only so far'),
      );
      shelf.append(empty);
    } else {
      for (const app of apps) {
        const li = create('li', 'app-badge');
        const emojiSpan = create('span', '', app.emoji);
        emojiSpan.setAttribute('aria-hidden', 'true');
        li.append(
          emojiSpan,
          create('span', 'app-badge-name', app.name),
          create('span', 'app-badge-meta', `${app.collections.length}`),
        );
        shelf.append(li);
      }
    }

    // Raw Collections List
    const allCols = [...(report.otherCollections || []), ...(report.blueskyCollections || [])];
    el('collections-count-label').textContent = String(allCols.length);
    const colList = el('collections-list');
    colList.replaceChildren();
    if (allCols.length === 0) {
      colList.append(create('li', '', 'Repository collection list unavailable'));
    } else {
      for (const nsid of allCols) {
        const isAtproto = !nsid.startsWith('app.bsky.') && !nsid.startsWith('chat.bsky.');
        colList.append(create('li', isAtproto ? 'is-atproto' : '', nsid));
      }
    }

    // Accessible Data Table
    const tbody = el('score-table-body');
    tbody.replaceChildren();
    const addRow = (category, label, metric, scoreText, isTotal = false) => {
      const tr = create('tr', isTotal ? 'table-total' : '');
      const th = create('th', '', category);
      th.scope = 'row';
      tr.append(th, create('td', '', label), create('td', '', metric), create('td', '', scoreText));
      tbody.append(tr);
    };

    for (const f of report.blueskyFactors) {
      addRow('Bluesky', f.label, f.metric, `${f.points} / ${f.maxPoints}`);
    }
    addRow('Bluesky Subtotal', '50% weight', 'Bluesky Activity', `${report.blueskyScore} / 100`, true);

    for (const f of report.atprotoFactors) {
      addRow('ATProto', f.label, f.metric, `${f.points} / ${f.maxPoints}`);
    }
    addRow('ATProto Subtotal', '50% weight', 'ATProto Activity', `${report.atprotoScore} / 100`, true);
    addRow(
      'Overall',
      '50/50 Blend',
      `${formatLevelBadge(lvl)} · ${unlockedCount}/${totalAch} achievements`,
      `${report.overallScore} / 100`,
      true,
    );

    const speedNote = report.fetchDurationMs
      ? ` · ${(report.fetchDurationMs / 1000).toFixed(2)}s`
      : '';
    el('report-meta').textContent = `${id.did} · Updated ${formatTimeAgo(report.fetchedAt)}${speedNote}`;

    setAnalogGauge('overall-gauge', 'overall-meter', 'overall-score-number', report.overallScore);
    setAnalogGauge('bsky-gauge', 'bsky-meter', 'bsky-score-number', report.blueskyScore);
    setAnalogGauge('atproto-gauge', 'atproto-meter', 'atproto-score-number', report.atprotoScore);
  };

  transitionView(updateDom, el('results-heading'));
  announce(
    `Score ready for ${id.handle}: Overall ${report.overallScore} out of 100, ${formatLevelPlain(lvl)}. Bluesky ${report.blueskyScore}, ATProto ${report.atprotoScore}.`,
  );
}
