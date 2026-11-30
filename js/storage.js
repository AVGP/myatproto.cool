/**
 * Offline-resilient localStorage layer for recent score snapshots & theme preference.
 * Enables viewing previously checked Atmosphere accounts completely offline.
 */

import { normalizeActorInput } from './format.js';

const SCORES_KEY = 'myatproto:recent-scores:v1';
const THEME_KEY = 'myatproto:color-scheme';
const MAX_RECENT = 12;

/**
 * Reads all recently cached score reports (newest first).
 * @returns {Array<any>}
 */
export function getRecentScores() {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Saves a score report to the recent offline cache (deduplicated by DID).
 * @param {any} report
 */
export function saveScoreReport(report) {
  if (!report?.identityInfo?.did) return;
  try {
    const existing = getRecentScores().filter(
      (item) => item?.identityInfo?.did !== report.identityInfo.did,
    );
    const next = [report, ...existing].slice(0, MAX_RECENT);
    localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota / private browsing errors gracefully
  }
}

/**
 * Looks up a cached score report by normalized handle or DID.
 * @param {string} rawActor
 * @returns {any | null}
 */
export function findCachedScore(rawActor) {
  const key = normalizeActorInput(rawActor);
  if (!key) return null;
  const list = getRecentScores();
  return (
    list.find(
      (item) =>
        item?.identityInfo?.did?.toLowerCase() === key ||
        item?.identityInfo?.handle?.toLowerCase() === key,
    ) || null
  );
}

/**
 * Reads pinned color-scheme override ('light' | 'dark' | null for system).
 */
export function getSavedColorScheme() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Persists pinned color-scheme override, or clears it to follow system preference.
 * @param {'light' | 'dark' | null} scheme
 */
export function setSavedColorScheme(scheme) {
  try {
    if (scheme === 'light' || scheme === 'dark') {
      localStorage.setItem(THEME_KEY, scheme);
    } else {
      localStorage.removeItem(THEME_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
