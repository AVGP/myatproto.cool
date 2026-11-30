/**
 * Formatting, Temporal duration calculations, and URL safety utilities.
 * Uses native Temporal + Intl.DurationFormat when available, with lightweight
 * zero-network fallbacks for slow 3G and offline resilience.
 */

const compactFormatter = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});

/**
 * Formats large numbers compactly (e.g., 12.4K, 1.2M).
 * @param {number} value
 */
export function formatCompact(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) < 1000) return integerFormatter.format(n);
  return compactFormatter.format(n);
}

/**
 * Formats exact integers with locale grouping.
 * @param {number} value
 */
export function formatInteger(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return integerFormatter.format(Math.round(n));
}

/**
 * Parses an ISO date string safely to epoch milliseconds.
 * @param {string | undefined | null} iso
 * @returns {number | null}
 */
export function parseTimestampMs(iso) {
  if (typeof iso !== 'string' || !iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Formats an elapsed duration since `isoString` using Temporal + Intl.DurationFormat
 * when supported, with a zero-dependency fallback for unsupported browsers.
 * @param {string | null | undefined} isoString
 * @param {number} [nowMs]
 * @returns {string}
 */
export function formatAccountAge(isoString, nowMs = Date.now()) {
  const startMs = parseTimestampMs(isoString);
  if (startMs === null) return 'Unknown';
  if (startMs >= nowMs) return 'Brand new';

  // Prefer native Temporal API when available (per modern-web-guidance)
  if (typeof globalThis.Temporal !== 'undefined') {
    try {
      const tz = Temporal.Now.timeZoneId();
      const start = Temporal.Instant.fromEpochMilliseconds(startMs).toZonedDateTimeISO(tz);
      const now = Temporal.Instant.fromEpochMilliseconds(nowMs).toZonedDateTimeISO(tz);
      const diff = now.since(start, { largestUnit: 'year' });

      const parts = {};
      if (diff.years > 0) {
        parts.years = diff.years;
        if (diff.months > 0) parts.months = diff.months;
      } else if (diff.months > 0) {
        parts.months = diff.months;
        if (diff.days > 0) parts.days = diff.days;
      } else if (diff.days > 0) {
        parts.days = diff.days;
      } else {
        parts.hours = Math.max(1, diff.hours);
      }

      if (typeof Intl.DurationFormat !== 'undefined') {
        const df = new Intl.DurationFormat(undefined, { style: 'long' });
        return df.format(parts);
      }

      return formatDurationPartsManual(parts);
    } catch {
      // Fall through to lightweight fallback
    }
  }

  // Zero-dependency fallback (avoids downloading polyfill over slow 3G)
  const totalDays = Math.floor((nowMs - startMs) / 86_400_000);
  const parts = {};
  if (totalDays >= 365) {
    parts.years = Math.floor(totalDays / 365.25);
    const remMonths = Math.floor((totalDays % 365.25) / 30.4375);
    if (remMonths > 0) parts.months = remMonths;
  } else if (totalDays >= 30) {
    parts.months = Math.floor(totalDays / 30.4375);
    const remDays = Math.floor(totalDays % 30.4375);
    if (remDays > 0) parts.days = remDays;
  } else if (totalDays >= 1) {
    parts.days = totalDays;
  } else {
    parts.hours = Math.max(1, Math.floor((nowMs - startMs) / 3_600_000));
  }

  if (typeof Intl.DurationFormat !== 'undefined') {
    try {
      return new Intl.DurationFormat(undefined, { style: 'long' }).format(parts);
    } catch {
      // Fall through to manual string
    }
  }

  return formatDurationPartsManual(parts);
}

/**
 * Manual pluralized duration formatter fallback.
 * @param {{ years?: number, months?: number, days?: number, hours?: number }} parts
 */
function formatDurationPartsManual(parts) {
  const segments = [];
  if (parts.years) segments.push(`${parts.years} ${parts.years === 1 ? 'year' : 'years'}`);
  if (parts.months) segments.push(`${parts.months} ${parts.months === 1 ? 'month' : 'months'}`);
  if (parts.days) segments.push(`${parts.days} ${parts.days === 1 ? 'day' : 'days'}`);
  if (parts.hours) segments.push(`${parts.hours} ${parts.hours === 1 ? 'hour' : 'hours'}`);
  return segments.join(', ') || 'Today';
}

/**
 * Formats how recently an event occurred (e.g., "3 hours ago", "5 days ago").
 * @param {string | number | null | undefined} timestamp
 * @param {number} [nowMs]
 */
export function formatTimeAgo(timestamp, nowMs = Date.now()) {
  const ms = typeof timestamp === 'number' ? timestamp : parseTimestampMs(timestamp);
  if (ms === null) return 'No recent activity';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));

  const rtf = typeof Intl.RelativeTimeFormat !== 'undefined'
    ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
    : null;

  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    return rtf ? rtf.format(-mins, 'minute') : `${mins}m ago`;
  }
  if (diffSec < 86_400) {
    const hrs = Math.floor(diffSec / 3600);
    return rtf ? rtf.format(-hrs, 'hour') : `${hrs}h ago`;
  }
  if (diffSec < 86_400 * 30) {
    const days = Math.floor(diffSec / 86_400);
    return rtf ? rtf.format(-days, 'day') : `${days}d ago`;
  }
  if (diffSec < 86_400 * 365) {
    const months = Math.floor(diffSec / (86_400 * 30.4375));
    return rtf ? rtf.format(-months, 'month') : `${months}mo ago`;
  }
  const years = Math.floor(diffSec / (86_400 * 365.25));
  return rtf ? rtf.format(-years, 'year') : `${years}y ago`;
}

/**
 * Validates that an external URL uses strictly HTTPS (prevents javascript: or data: injection).
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
export function safeHttpsUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Converts a Bluesky CDN full-size avatar URL (~100 KB) into tiny WebP & JPEG
 * thumbnail URLs (~2–3 KB) for fast slow-3G loading.
 * @param {string | null | undefined} rawUrl
 * @returns {{ webp: string | null, fallback: string | null }}
 */
export function getOptimizedAvatarSources(rawUrl) {
  const safe = safeHttpsUrl(rawUrl);
  if (!safe) return { webp: null, fallback: null };

  try {
    const url = new URL(safe);
    if (url.hostname === 'cdn.bsky.app' && url.pathname.startsWith('/img/avatar/plain/')) {
      const thumbPath = url.pathname
        .replace('/img/avatar/plain/', '/img/avatar_thumbnail/plain/')
        .replace(/@(jpeg|jpg|png|webp)$/i, '');
      return {
        webp: `https://cdn.bsky.app${thumbPath}@webp`,
        fallback: `https://cdn.bsky.app${thumbPath}@jpeg`,
      };
    }
  } catch {
    // Fall back to validated URL
  }

  return { webp: null, fallback: safe };
}

/**
 * Normalizes user input: strips leading @, at://, or pasted bsky.app profile URLs.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeActorInput(raw) {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();

  // Handle pasted Bluesky profile URLs like https://bsky.app/profile/dame.is
  const profileUrlMatch = value.match(/^https?:\/\/(?:www\.)?bsky\.app\/profile\/([^/?#]+)/i);
  if (profileUrlMatch) {
    value = decodeURIComponent(profileUrlMatch[1]);
  }

  // Strip at:// prefix or leading @
  value = value.replace(/^at:\/\//i, '').replace(/^@+/, '').trim();

  // Strip trailing slash or whitespace artifacts
  value = value.replace(/\/+$/, '');

  // DIDs keep lowercase prefix; handles are case-insensitive -> lowercase
  return value.toLowerCase();
}

/**
 * Checks whether a normalized actor string is a valid ATProto DID or handle.
 * @param {string} actor
 * @returns {{ valid: boolean, type: 'did:plc' | 'did:web' | 'handle' | null }}
 */
export function validateActor(actor) {
  if (!actor || actor.length > 256) return { valid: false, type: null };
  if (/^did:plc:[a-z2-7]{24}$/.test(actor)) {
    return { valid: true, type: 'did:plc' };
  }
  if (/^did:web:[a-z0-9.-]+(?::[a-z0-9._%-]+)*$/.test(actor) && actor.includes('.')) {
    return { valid: true, type: 'did:web' };
  }
  // Standard domain handle (at least two labels, valid DNS characters)
  if (/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(actor)) {
    return { valid: true, type: 'handle' };
  }
  return { valid: false, type: null };
}
