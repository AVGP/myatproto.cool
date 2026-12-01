/**
 * App bootstrap, URL ?actor= routing, ATProto OAuth callback completion,
 * `cool.myatproto.actor` PDS saving, offline cache, PWA install, and Service Worker.
 */

import { fetchAtmosphereData, getNetworkProfile } from './api.js';
import { normalizeActorInput } from './format.js';
import { ACHIEVEMENT_CATALOG, buildActorRecord } from './levels.js';
import {
  completeOAuthCallbackIfPresent,
  getOAuthEnvironment,
  saveRecordWithAppPassword,
  startOAuthSave,
} from './pds-store.js';
import { computeCredScore } from './scoring.js';
import { findCachedScore, getRecentScores, saveScoreReport } from './storage.js';
import {
  initAccessibleValidation,
  initDialogLightDismissFallback,
  initInvokerCommandsFallback,
  initThemeToggle,
  initToastFallback,
  populateSaveDialog,
  renderRecentChips,
  renderScoreReport,
  setSaveDialogFeedback,
  showErrorStage,
  showLoadingStage,
  showToast,
  showWelcomeStage,
  updateNetworkBanner,
} from './ui.js';

let activeController = null;
let lastActor = null;
let currentReport = null;
let deferredInstallPrompt = null;

function syncNetworkStatus() {
  const net = getNetworkProfile();
  updateNetworkBanner({
    online: navigator.onLine,
    saveData: net.saveData,
    effectiveType: net.effectiveType,
  });
}

function updateUrlActor(actor, { push = true } = {}) {
  try {
    const url = new URL(window.location.href);
    if (actor) {
      url.searchParams.set('actor', actor);
    } else {
      url.searchParams.delete('actor');
    }
    if (push) {
      window.history.pushState({ actor }, '', url);
    } else {
      window.history.replaceState({ actor }, '', url);
    }
  } catch {
    // Ignore history restrictions
  }
}

async function runLookup(rawActor, { pushHistory = true, forceLive = false } = {}) {
  const actor = normalizeActorInput(rawActor);
  if (!actor) return;

  const input = document.getElementById('actor-input');
  const submitBtn = document.getElementById('lookup-btn');
  if (input) input.value = actor;
  lastActor = actor;

  if (activeController) {
    activeController.abort();
  }
  const controller = new AbortController();
  activeController = controller;

  const cached = findCachedScore(actor);
  const net = getNetworkProfile();

  if (!navigator.onLine && cached && !forceLive) {
    currentReport = cached;
    if (pushHistory) updateUrlActor(cached.identityInfo.handle || actor, { push: true });
    renderScoreReport(cached, { fromCache: true, saveData: net.constrained });
    showToast('Offline — loaded saved snapshot!');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Checking…';
  }

  showLoadingStage({ actor, step: 1, message: `Looking up ${actor}…` });

  try {
    const rawData = await fetchAtmosphereData(actor, {
      signal: controller.signal,
      forceLive,
      onProgress: ({ step, message }) => {
        if (controller.signal.aborted) return;
        showLoadingStage({ actor, step, message });
      },
    });

    if (controller.signal.aborted) return;

    const report = await computeCredScore(rawData);
    if (controller.signal.aborted) return;

    currentReport = report;
    saveScoreReport(report);
    renderRecentChips(getRecentScores(), (selected) => runLookup(selected));

    const canonical = report.identityInfo.handle || report.identityInfo.did;
    updateUrlActor(canonical, { push: pushHistory });
    renderScoreReport(report, { fromCache: false, saveData: net.constrained });
  } catch (err) {
    if (controller.signal.aborted || err?.name === 'AbortError') return;

    const friendlyMsg = !navigator.onLine
      ? 'You appear to be offline and this account hasn’t been cached yet. Connect to the network or pick one of your recent saved lookups.'
      : err?.message || 'Something went wrong while reading Bluesky and ATProto data.';

    showErrorStage(friendlyMsg, {
      cachedReport: cached,
      onUseCached: (saved) => {
        currentReport = saved;
        renderScoreReport(saved, { fromCache: true, saveData: net.constrained });
        showToast('Showing saved offline score');
      },
    });
  } finally {
    if (activeController === controller) {
      activeController = null;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Check score';
      }
    }
  }
}

/**
 * Updates `currentReport` in memory + localStorage immediately after a successful
 * `cool.myatproto.actor/self` PDS write so the saved badge and achievement reflect instantly.
 */
function markReportAsStored(record, uri) {
  if (!currentReport) return;
  const rkDef = ACHIEVEMENT_CATALOG.find((a) => a.id === 'record-keeper');
  const alreadyHasRk = currentReport.achievements?.unlocked?.some((a) => a.id === 'record-keeper');
  const unlocked = [...(currentReport.achievements?.unlocked || [])];
  const locked = (currentReport.achievements?.locked || []).filter((a) => a.id !== 'record-keeper');

  if (!alreadyHasRk && rkDef) {
    unlocked.push({ ...rkDef, unlocked: true, unlockedAt: record.updatedAt });
  }

  currentReport = {
    ...currentReport,
    storedRecord: record,
    storedRecordUri: uri,
    achievements: {
      unlocked,
      locked,
      total: currentReport.achievements?.total || ACHIEVEMENT_CATALOG.length,
    },
  };

  saveScoreReport(currentReport);
  renderRecentChips(getRecentScores(), (selected) => runLookup(selected));
  const net = getNetworkProfile();
  renderScoreReport(currentReport, { fromCache: false, saveData: net.constrained });
}

function initSaveRecordDialog() {
  const dialog = document.getElementById('save-record-dialog');
  const openBtn = document.getElementById('open-save-dialog-btn');
  const oauthBtn = document.getElementById('oauth-save-btn');
  const pwForm = document.getElementById('app-password-form');
  const handleInput = document.getElementById('save-handle');
  const pwInput = document.getElementById('current-password');
  const togglePwBtn = document.getElementById('toggle-password-btn');
  const copyJsonBtn = document.getElementById('copy-record-json-btn');

  if (!dialog) return;

  const refreshDialogState = () => {
    if (!currentReport) return;
    populateSaveDialog(currentReport, getOAuthEnvironment());
  };

  openBtn?.addEventListener('click', refreshDialogState);

  // Show / Hide password toggle (per autofill-sign-in-form best practices)
  togglePwBtn?.addEventListener('click', () => {
    if (!pwInput) return;
    const isHidden = pwInput.type === 'password';
    pwInput.type = isHidden ? 'text' : 'password';
    togglePwBtn.setAttribute('aria-pressed', String(isHidden));
    togglePwBtn.setAttribute('aria-label', isHidden ? 'Hide app password' : 'Show app password');
    togglePwBtn.textContent = isHidden ? 'Hide password' : 'Show password';
  });

  // Copy exact lexicon record JSON
  copyJsonBtn?.addEventListener('click', async () => {
    if (!currentReport) return;
    const json = JSON.stringify(buildActorRecord(currentReport), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      showToast('Copied cool.myatproto.actor JSON!');
    } catch {
      showToast('Select the JSON block to copy it.');
    }
  });

  // Option 1: ATProto OAuth PAR + DPoP redirect
  oauthBtn?.addEventListener('click', async () => {
    if (!currentReport) return;
    setSaveDialogFeedback({ busy: true });
    try {
      const record = buildActorRecord(currentReport);
      await startOAuthSave({
        did: currentReport.identityInfo.did,
        handle: currentReport.identityInfo.handle,
        pdsEndpoint: currentReport.pdsInfo.endpoint,
        record,
      });
    } catch (err) {
      setSaveDialogFeedback({ error: err?.message || 'Could not start ATProto OAuth.', busy: false });
      populateSaveDialog(currentReport, getOAuthEnvironment());
      setSaveDialogFeedback({ error: err?.message || 'Could not start ATProto OAuth.' });
    }
  });

  // Option 2: Direct PDS App Password one-shot write
  pwForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentReport) return;

    const identifier = handleInput?.value?.trim() || '';
    const password = pwInput?.value?.trim() || '';
    if (!identifier || !password) {
      setSaveDialogFeedback({ error: 'Please fill in both your handle/DID and App Password.' });
      (!identifier ? handleInput : pwInput)?.focus();
      return;
    }

    setSaveDialogFeedback({ busy: true });
    try {
      const record = buildActorRecord(currentReport);
      const result = await saveRecordWithAppPassword({
        identifier,
        password,
        expectedDid: currentReport.identityInfo.did,
        pdsEndpoint: currentReport.pdsInfo.endpoint,
        record,
      });

      // Immediately wipe password input from DOM
      if (pwInput) pwInput.value = '';
      setSaveDialogFeedback({
        success: `Saved to ${result.uri}! Temporary PDS session revoked.`,
        busy: false,
      });
      markReportAsStored(result.record, result.uri);
      const savedLabel =
        record.level.id === 'galactic-goose'
          ? record.level.name
          : `Level ${record.level.tier} (${record.level.name})`;
      showToast(`Saved ${savedLabel} to ATProto!`);
    } catch (err) {
      setSaveDialogFeedback({
        error: err?.message || 'Could not save record to your PDS.',
        busy: false,
      });
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      reg.addEventListener('updatefound', () => {
        const nextWorker = reg.installing;
        if (!nextWorker) return;
        nextWorker.addEventListener('statechange', () => {
          if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showToast('New version ready — reload to update!', 4500);
          }
        });
      });
    } catch {
      // Degrade cleanly if SW cannot register
    }
  });
}

function initPwaInstall() {
  const installBtn = document.getElementById('install-pwa-btn');
  if (!installBtn) return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.hidden = true;
    if (choice?.outcome === 'accepted') {
      showToast('myatproto.cool installed for quick offline access!');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });
}

async function bootstrap() {
  initInvokerCommandsFallback();
  initDialogLightDismissFallback();
  initThemeToggle();
  initToastFallback();
  initSaveRecordDialog();
  initPwaInstall();
  registerServiceWorker();

  const form = document.getElementById('lookup-form');
  const input = document.getElementById('actor-input');
  const validator = form ? initAccessibleValidation(form) : null;

  syncNetworkStatus();
  window.addEventListener('online', () => {
    syncNetworkStatus();
    showToast('Back online!');
  });
  window.addEventListener('offline', () => {
    syncNetworkStatus();
    showToast('You’re offline — recent cached scores still work!');
  });
  navigator.connection?.addEventListener?.('change', syncNetworkStatus);

  renderRecentChips(getRecentScores(), (selected) => {
    validator?.clearValidation();
    runLookup(selected);
  });

  for (const chip of document.querySelectorAll('.chip[data-actor]')) {
    chip.addEventListener('click', () => {
      validator?.clearValidation();
      runLookup(chip.dataset.actor);
    });
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (validator && !validator.validateNow()) return;
    runLookup(input.value);
  });

  document.getElementById('brand-home')?.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (activeController) activeController.abort();
    lastActor = null;
    currentReport = null;
    if (input) input.value = '';
    validator?.clearValidation();
    updateUrlActor(null, { push: true });
    showWelcomeStage();
  });

  document.getElementById('retry-btn')?.addEventListener('click', () => {
    if (lastActor) runLookup(lastActor, { pushHistory: false, forceLive: true });
  });

  document.getElementById('refresh-score-btn')?.addEventListener('click', () => {
    if (lastActor) runLookup(lastActor, { pushHistory: false, forceLive: true });
  });

  document.getElementById('copy-link-btn')?.addEventListener('click', async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Score link copied to clipboard!');
      } else {
        showToast(shareUrl, 5000);
      }
    } catch {
      showToast('Copy the URL from your address bar to share!', 4000);
    }
  });

  window.addEventListener('popstate', () => {
    const actor = new URLSearchParams(window.location.search).get('actor');
    if (actor) {
      runLookup(actor, { pushHistory: false });
    } else {
      currentReport = null;
      showWelcomeStage();
    }
  });

  // Handle returning ATProto OAuth callback before initial lookup
  const oauthResult = await completeOAuthCallbackIfPresent();
  if (oauthResult) {
    if (oauthResult.ok) {
      const savedLabel =
        oauthResult.record.level.id === 'galactic-goose'
          ? oauthResult.record.level.name
          : `Level ${oauthResult.record.level.tier} (${oauthResult.record.level.name})`;
      showToast(`Saved ${savedLabel} to cool.myatproto.actor!`, 5000);
      await runLookup(oauthResult.handle || oauthResult.did, { pushHistory: false, forceLive: true });
      return;
    }
    showToast(oauthResult.error, 5500);
    if (oauthResult.actor) {
      await runLookup(oauthResult.actor, { pushHistory: false });
      return;
    }
  }

  const initialActor = new URLSearchParams(window.location.search).get('actor');
  if (initialActor) {
    runLookup(initialActor, { pushHistory: false });
  }
}

bootstrap();
