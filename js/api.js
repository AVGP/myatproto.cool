/**
 * Slow-3G-optimized client-side ATProto & Bluesky fetcher.
 * Uses direct PDS com.atproto.repo.listRecords (~17 KB) instead of hydrated
 * AppView feeds (~143 KB) to stay fast on slow 3G and mid-tier Android devices.
 */

import { groupCollections, pickCollectionsToProbe } from './atproto-apps.js';
import { normalizeActorInput, safeHttpsUrl, validateActor } from './format.js';
import { LEXICON_COLLECTION, LEXICON_RKEY } from './levels.js';

const BSKY_PUBLIC_API = 'https://public.api.bsky.app/xrpc';
const PLC_DIRECTORY = 'https://plc.directory';

/**
 * Detects whether the user is on Save-Data or a constrained cellular link.
 */
export function getNetworkProfile() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(conn?.saveData);
  const effectiveType = conn?.effectiveType || 'unknown';
  const constrained = saveData || effectiveType === 'slow-2g' || effectiveType === '2g';
  return { saveData, effectiveType, constrained };
}

/**
 * Fetches JSON with cancellation + per-request timeout.
 * @param {string} url
 * @param {{ signal?: AbortSignal, timeoutMs?: number, forceLive?: boolean }} [options]
 */
async function fetchJson(url, { signal, timeoutMs = 12_000, forceLive = false } = {}) {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(signal?.reason);

  if (signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      signal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: forceLive ? 'reload' : 'default',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onParentAbort);
    }
  }
}

/**
 * Resolves a DID document from plc.directory (did:plc) or /.well-known/did.json (did:web).
 * @param {string} did
 * @param {AbortSignal} [signal]
 * @param {boolean} [forceLive]
 */
async function fetchDidDocument(did, signal, forceLive = false) {
  if (did.startsWith('did:plc:')) {
    return fetchJson(`${PLC_DIRECTORY}/${encodeURIComponent(did)}`, {
      signal,
      timeoutMs: 10_000,
      forceLive,
    });
  }
  if (did.startsWith('did:web:')) {
    const parts = did.slice('did:web:'.length).split(':').map(decodeURIComponent);
    const host = parts[0];
    const path = parts.length > 1 ? `/${parts.slice(1).join('/')}/did.json` : '/.well-known/did.json';
    const url = safeHttpsUrl(`https://${host}${path}`);
    if (!url) return null;
    return fetchJson(url, { signal, timeoutMs: 10_000, forceLive });
  }
  return null;
}

/**
 * Extracts the validated HTTPS PDS endpoint from a DID document.
 * @param {any} didDoc
 * @returns {string | null}
 */
function extractPdsEndpoint(didDoc) {
  const services = Array.isArray(didDoc?.service) ? didDoc.service : [];
  const pds = services.find(
    (s) => s?.id === '#atproto_pds' || s?.type === 'AtprotoPersonalDataServer',
  );
  const clean = safeHttpsUrl(pds?.serviceEndpoint);
  return clean ? clean.replace(/\/+$/, '') : null;
}

/**
 * Extracts handle from DID doc `alsoKnownAs` array (e.g. "at://dame.is").
 * @param {any} didDoc
 * @returns {string | null}
 */
function extractHandleFromDidDoc(didDoc) {
  const aka = Array.isArray(didDoc?.alsoKnownAs) ? didDoc.alsoKnownAs : [];
  const atEntry = aka.find((v) => typeof v === 'string' && v.startsWith('at://'));
  return atEntry ? atEntry.slice(5).toLowerCase() : null;
}

/**
 * Main entry point: fetches all public Bluesky + ATProto signals for a handle or DID.
 * @param {string} rawInput
 * @param {{ onProgress?: (info: { step: number, total: number, message: string, profile?: any }) => void, signal?: AbortSignal }} [options]
 */
export async function fetchAtmosphereData(rawInput, { onProgress, signal, forceLive = false } = {}) {
  const startedAt = performance.now();
  const actor = normalizeActorInput(rawInput);
  const validation = validateActor(actor);

  if (!validation.valid) {
    throw new Error(
      'Please enter a valid Atmosphere handle (like dame.is or user.bsky.social) or DID (did:plc:... / did:web:...).',
    );
  }

  const net = getNetworkProfile();
  const warnings = [];
  let profile = null;
  let did = validation.type === 'handle' ? null : actor;
  let didDoc = null;
  let plcAuditLog = null;

  onProgress?.({ step: 1, total: 3, message: `Looking up ${actor}…` });

  // Wave 1: Parallel identity & Bluesky profile resolution
  if (did) {
    const [profileRes, docRes, auditRes] = await Promise.allSettled([
      fetchJson(`${BSKY_PUBLIC_API}/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`, {
        signal,
        forceLive,
      }),
      fetchDidDocument(did, signal, forceLive),
      did.startsWith('did:plc:')
        ? fetchJson(`${PLC_DIRECTORY}/${encodeURIComponent(did)}/log/audit`, {
            signal,
            timeoutMs: 10_000,
            forceLive,
          })
        : Promise.resolve(null),
    ]);

    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');

    if (profileRes.status === 'fulfilled') profile = profileRes.value;
    if (docRes.status === 'fulfilled') didDoc = docRes.value;
    if (auditRes.status === 'fulfilled') plcAuditLog = auditRes.value;

    if (!profile && !didDoc) {
      throw new Error(`Could not find an Atmosphere account for "${actor}". Double-check the DID and try again.`);
    }
  } else {
    // Handle input: getProfile gives both profile AND DID in one tiny 2.4 KB call
    try {
      profile = await fetchJson(
        `${BSKY_PUBLIC_API}/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`,
        { signal, forceLive },
      );
      did = profile?.did || null;
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fallback for ATProto-only accounts without a Bluesky profile
      try {
        const resolved = await fetchJson(
          `${BSKY_PUBLIC_API}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`,
          { signal, forceLive },
        );
        did = resolved?.did || null;
      } catch {
        // Handled below
      }
    }

    if (!did) {
      throw new Error(
        `No Bluesky or ATProto account found for "@${actor}". Check the handle spelling (don't forget .bsky.social if needed).`,
      );
    }

    onProgress?.({
      step: 2,
      total: 3,
      message: 'Resolving DID document & Personal Data Server…',
      profile,
    });

    // Wave 2: Resolve DID document & PLC audit log in parallel
    const [docRes, auditRes] = await Promise.allSettled([
      fetchDidDocument(did, signal, forceLive),
      did.startsWith('did:plc:')
        ? fetchJson(`${PLC_DIRECTORY}/${encodeURIComponent(did)}/log/audit`, {
            signal,
            timeoutMs: 10_000,
            forceLive,
          })
        : Promise.resolve(null),
    ]);

    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    if (docRes.status === 'fulfilled') didDoc = docRes.value;
    if (auditRes.status === 'fulfilled') plcAuditLog = auditRes.value;
  }

  const pdsEndpoint = extractPdsEndpoint(didDoc);
  const resolvedHandle = profile?.handle || extractHandleFromDidDoc(didDoc) || actor;

  onProgress?.({
    step: 3,
    total: 3,
    message: pdsEndpoint
      ? `Scanning repository on ${new URL(pdsEndpoint).hostname}…`
      : 'Analyzing Bluesky & ATProto activity…',
    profile,
  });

  // Wave 3: Lean direct PDS queries (describeRepo + recent posts + recent likes)
  let repoDescription = null;
  let recentPosts = [];
  let recentLikes = [];
  let storedActorRecord = null;
  let storedActorRecordUri = null;
  let pdsFallbackUsed = false;

  const postLimit = net.constrained ? 16 : 30;
  const likeLimit = net.constrained ? 8 : 15;

  if (pdsEndpoint) {
    const [repoRes, postsRes, likesRes] = await Promise.allSettled([
      fetchJson(
        `${pdsEndpoint}/xrpc/com.atproto.repo.describeRepo?repo=${encodeURIComponent(did)}`,
        { signal, timeoutMs: 11_000, forceLive },
      ),
      fetchJson(
        `${pdsEndpoint}/xrpc/com.atproto.repo.listRecords?repo=${encodeURIComponent(did)}&collection=app.bsky.feed.post&limit=${postLimit}`,
        { signal, timeoutMs: 11_000, forceLive },
      ),
      fetchJson(
        `${pdsEndpoint}/xrpc/com.atproto.repo.listRecords?repo=${encodeURIComponent(did)}&collection=app.bsky.feed.like&limit=${likeLimit}`,
        { signal, timeoutMs: 11_000, forceLive },
      ),
    ]);

    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');

    if (repoRes.status === 'fulfilled') {
      repoDescription = repoRes.value;
    } else {
      pdsFallbackUsed = true;
      warnings.push(
        `Direct PDS repo inspection on ${new URL(pdsEndpoint).hostname} was blocked or timed out; using Bluesky AppView fallback where possible.`,
      );
    }

    if (postsRes.status === 'fulfilled' && Array.isArray(postsRes.value?.records)) {
      recentPosts = postsRes.value.records.map((r) => r?.value).filter(Boolean);
    }
    if (likesRes.status === 'fulfilled' && Array.isArray(likesRes.value?.records)) {
      recentLikes = likesRes.value.records.map((r) => r?.value).filter(Boolean);
    }
  } else {
    pdsFallbackUsed = true;
    warnings.push('Could not locate a direct PDS endpoint in the DID document; using public Bluesky signals.');
  }

  // Fallback for posts if PDS listRecords failed (e.g., strict CORS on a custom PDS)
  if (pdsFallbackUsed && recentPosts.length === 0 && profile) {
    try {
      const feedRes = await fetchJson(
        `${BSKY_PUBLIC_API}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(did)}&limit=15&filter=posts_with_replies`,
        { signal, timeoutMs: 12_000, forceLive },
      );
      if (Array.isArray(feedRes?.feed)) {
        recentPosts = feedRes.feed
          .filter((item) => !item?.reason && item?.post?.author?.did === did)
          .map((item) => item?.post?.record)
          .filter(Boolean);
      }
    } catch {
      // Proceed gracefully with profile totals
    }
  }

  // Wave 4: Probe up to 3 (or 1 on Save-Data) non-Bluesky ATProto collections (~1 KB each)
  // plus fetch `cool.myatproto.actor/self` only if that collection is present in the repo!
  const collections = Array.isArray(repoDescription?.collections) ? repoDescription.collections : [];
  const { atmosphereApps } = groupCollections(collections);
  const nonBskySamples = [];
  const hasActorCollection = collections.includes(LEXICON_COLLECTION);

  if (pdsEndpoint && !pdsFallbackUsed && (atmosphereApps.length > 0 || hasActorCollection)) {
    const toProbe = pickCollectionsToProbe(atmosphereApps, net.constrained ? 1 : 3);
    const storedRecordPromise = hasActorCollection
      ? fetchJson(
          `${pdsEndpoint}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=${encodeURIComponent(LEXICON_COLLECTION)}&rkey=${encodeURIComponent(LEXICON_RKEY)}`,
          { signal, timeoutMs: 8_000, forceLive },
        ).catch(() => null)
      : Promise.resolve(null);

    const [storedVal, ...probeResults] = await Promise.all([
      storedRecordPromise,
      ...toProbe.map((collection) =>
        fetchJson(
          `${pdsEndpoint}/xrpc/com.atproto.repo.listRecords?repo=${encodeURIComponent(did)}&collection=${encodeURIComponent(collection)}&limit=5`,
          { signal, timeoutMs: 7_000, forceLive },
        )
          .then((data) => ({
            collection,
            records: Array.isArray(data?.records) ? data.records : [],
          }))
          .catch(() => null),
      ),
    ]);

    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');

    if (storedVal?.value) {
      storedActorRecord = storedVal.value;
      storedActorRecordUri = storedVal.uri || `at://${did}/${LEXICON_COLLECTION}/${LEXICON_RKEY}`;
    }

    for (const res of probeResults) {
      if (res && res.records.length > 0) {
        nonBskySamples.push(res);
      }
    }
  }

  return {
    queriedActor: actor,
    did,
    handle: resolvedHandle,
    profile,
    didDoc,
    plcAuditLog: Array.isArray(plcAuditLog) ? plcAuditLog : null,
    pdsEndpoint,
    repoDescription,
    recentPosts,
    recentLikes,
    storedActorRecord,
    storedActorRecordUri,
    nonBskySamples,
    pdsFallbackUsed,
    warnings,
    networkProfile: net,
    fetchedAt: new Date().toISOString(),
    fetchDurationMs: Math.round(performance.now() - startedAt),
  };
}
