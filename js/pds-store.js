/**
 * Zero-dependency client-side ATProto PDS writer for `cool.myatproto.actor/self`.
 * Supports:
 * 1) ATProto OAuth (Web Crypto ES256 DPoP + PKCE S256 + PAR) on HTTPS & 127.0.0.1 loopback.
 * 2) Direct PDS App Password one-shot session (createSession -> putRecord -> deleteSession).
 * Never persists passwords or long-lived session tokens in localStorage.
 */

import { normalizeActorInput, safeHttpsUrl } from './format.js';
import { LEXICON_COLLECTION, LEXICON_RKEY } from './levels.js';

const OAUTH_DB = 'myatproto-oauth-v1';
const OAUTH_STORE = 'pending';
export const OAUTH_SCOPE = `atproto repo:${LEXICON_COLLECTION}`;

// ============================================================================
// Base64URL & Web Crypto Helpers (DPoP ES256 + PKCE S256)
// ============================================================================

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function jsonToBase64Url(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return bytesToBase64Url(bytes);
}

function randomBase64Url(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

async function sha256Base64Url(str) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return bytesToBase64Url(new Uint8Array(digest));
}

async function createDpopKeyPair() {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false, // private key stays non-extractable inside IndexedDB
    ['sign', 'verify'],
  );
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  return {
    privateKey: keyPair.privateKey,
    publicJwk: {
      kty: publicJwk.kty,
      crv: publicJwk.crv,
      x: publicJwk.x,
      y: publicJwk.y,
    },
  };
}

async function signDpopProof({ privateKey, publicJwk, method, url, nonce, accessToken }) {
  const cleanUrl = (() => {
    const parsed = new URL(url);
    parsed.search = '';
    parsed.hash = '';
    return parsed.href;
  })();

  const header = {
    typ: 'dpop+jwt',
    alg: 'ES256',
    jwk: publicJwk,
  };

  const payload = {
    jti: randomBase64Url(18),
    htm: method.toUpperCase(),
    htu: cleanUrl,
    iat: Math.floor(Date.now() / 1000),
  };

  if (nonce) payload.nonce = nonce;
  if (accessToken) payload.ath = await sha256Base64Url(accessToken);

  const signingInput = `${jsonToBase64Url(header)}.${jsonToBase64Url(payload)}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(signingInput),
  );

  return `${signingInput}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

async function dpopFetch(url, options, dpopCtx) {
  let nonce = dpopCtx.nonce || null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const proof = await signDpopProof({
      privateKey: dpopCtx.privateKey,
      publicJwk: dpopCtx.publicJwk,
      method: options.method || 'GET',
      url,
      nonce,
      accessToken: dpopCtx.accessToken,
    });

    const headers = new Headers(options.headers || {});
    headers.set('DPoP', proof);
    if (dpopCtx.accessToken) {
      headers.set('Authorization', `DPoP ${dpopCtx.accessToken}`);
    }

    const res = await fetch(url, { ...options, headers });
    const nextNonce = res.headers.get('DPoP-Nonce');
    if (nextNonce) {
      nonce = nextNonce;
      dpopCtx.nonce = nextNonce;
    }

    if (attempt === 0 && (res.status === 400 || res.status === 401) && nextNonce) {
      const cloneText = await res.clone().text().catch(() => '');
      if (cloneText.includes('use_dpop_nonce') || res.headers.get('WWW-Authenticate')?.includes('use_dpop_nonce')) {
        continue;
      }
    }

    return res;
  }

  throw new Error('DPoP request failed after nonce retry.');
}

// ============================================================================
// IndexedDB Storage for Ephemeral OAuth Pending State & Non-Extractable Keys
// ============================================================================

function openOAuthDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OAUTH_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OAUTH_STORE)) {
        db.createObjectStore(OAUTH_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePendingOAuth(state, data) {
  const db = await openOAuthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OAUTH_STORE, 'readwrite');
    tx.objectStore(OAUTH_STORE).put(data, state);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function takePendingOAuth(state) {
  const db = await openOAuthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OAUTH_STORE, 'readwrite');
    const store = tx.objectStore(OAUTH_STORE);
    const getReq = store.get(state);
    getReq.onsuccess = () => {
      const val = getReq.result || null;
      store.delete(state);
      resolve(val);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

// ============================================================================
// ATProto OAuth Availability & Flow
// ============================================================================

/**
 * Determines whether browser-side ATProto OAuth is available on the current origin.
 */
export function getOAuthEnvironment() {
  const { protocol, hostname, port, pathname } = window.location;
  const hasCrypto = Boolean(window.crypto?.subtle && window.indexedDB);
  const redirectUri = `${window.location.origin}${pathname}`;

  if (!hasCrypto) {
    return {
      supported: false,
      reason: 'Your browser does not expose Web Crypto + IndexedDB in this context.',
    };
  }

  if (protocol === 'https:') {
    const clientId = `${window.location.origin}/client-metadata.json`;
    return { supported: true, mode: 'https', clientId, redirectUri };
  }

  if (protocol === 'http:' && (hostname === '127.0.0.1' || hostname === '[::1]')) {
    const clientId = `http://localhost?redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(OAUTH_SCOPE)}`;
    return { supported: true, mode: 'loopback', clientId, redirectUri };
  }

  if (protocol === 'http:' && hostname === 'localhost') {
    const loopbackUrl = `http://127.0.0.1${port ? `:${port}` : ''}${pathname}${window.location.search}`;
    return {
      supported: false,
      needsLoopbackIp: true,
      loopbackUrl,
      reason: 'ATProto OAuth loopback requires 127.0.0.1 instead of localhost — use App Password below or open on 127.0.0.1.',
    };
  }

  return {
    supported: false,
    reason: 'ATProto OAuth requires HTTPS or 127.0.0.1. You can still save using an App Password below.',
  };
}

/**
 * Starts the ATProto OAuth PAR + redirect flow to write `cool.myatproto.actor/self`.
 * @param {{ did: string, handle: string, pdsEndpoint: string, record: object }} params
 */
export async function startOAuthSave({ did, handle, pdsEndpoint, record }) {
  const env = getOAuthEnvironment();
  if (!env.supported) {
    throw new Error(env.reason);
  }

  const safePds = safeHttpsUrl(pdsEndpoint);
  if (!safePds) {
    throw new Error('Could not find a valid HTTPS Personal Data Server for this account.');
  }
  const pdsBase = safePds.replace(/\/+$/, '');

  // 1. Discover Authorization Server from PDS protected-resource metadata
  const prRes = await fetch(`${pdsBase}/.well-known/oauth-protected-resource`);
  if (!prRes.ok) {
    throw new Error(`PDS ${new URL(pdsBase).hostname} did not return OAuth resource metadata.`);
  }
  const prMeta = await prRes.json();
  const authServerIssuer = safeHttpsUrl(prMeta?.authorization_servers?.[0]);
  if (!authServerIssuer) {
    throw new Error('Could not determine the OAuth authorization server for this PDS.');
  }

  const asRes = await fetch(`${authServerIssuer.replace(/\/+$/, '')}/.well-known/oauth-authorization-server`);
  if (!asRes.ok) {
    throw new Error('Failed to load OAuth authorization server metadata.');
  }
  const asMeta = await asRes.json();
  const parEndpoint = safeHttpsUrl(asMeta?.pushed_authorization_request_endpoint);
  const authEndpoint = safeHttpsUrl(asMeta?.authorization_endpoint);
  const tokenEndpoint = safeHttpsUrl(asMeta?.token_endpoint);
  if (!parEndpoint || !authEndpoint || !tokenEndpoint) {
    throw new Error('Authorization server is missing required OAuth PAR/token endpoints.');
  }

  // 2. Generate ephemeral ES256 DPoP keypair + PKCE verifier/challenge + state
  const { privateKey, publicJwk } = await createDpopKeyPair();
  const codeVerifier = randomBase64Url(48);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const state = randomBase64Url(24);
  const dpopCtx = { privateKey, publicJwk, nonce: null, accessToken: null };

  // 3. Pushed Authorization Request (PAR)
  const parBody = new URLSearchParams({
    response_type: 'code',
    client_id: env.clientId,
    redirect_uri: env.redirectUri,
    scope: OAUTH_SCOPE,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    login_hint: handle || did,
  });

  const parRes = await dpopFetch(
    parEndpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: parBody.toString(),
    },
    dpopCtx,
  );

  const parData = await parRes.json().catch(() => ({}));
  if (!parRes.ok || !parData.request_uri) {
    throw new Error(
      parData.error_description || parData.error || `OAuth PAR failed (HTTP ${parRes.status}). Try App Password instead.`,
    );
  }

  // 4. Persist pending state + non-extractable key + prepared record in IndexedDB
  await savePendingOAuth(state, {
    did,
    handle,
    pdsBase,
    issuer: asMeta.issuer || authServerIssuer.replace(/\/+$/, ''),
    tokenEndpoint,
    clientId: env.clientId,
    redirectUri: env.redirectUri,
    codeVerifier,
    privateKey,
    publicJwk,
    nonce: dpopCtx.nonce,
    record,
    createdAt: Date.now(),
  });

  // 5. Redirect browser to PDS authorization consent screen
  const redirectUrl = new URL(authEndpoint);
  redirectUrl.searchParams.set('client_id', env.clientId);
  redirectUrl.searchParams.set('request_uri', parData.request_uri);
  window.location.assign(redirectUrl.href);
}

/**
 * Checks if the current URL is an ATProto OAuth callback and, if so, completes
 * the token exchange and writes `cool.myatproto.actor/self` to the user's PDS!
 * @returns {Promise<null | { ok: true, did: string, handle: string, uri: string, cid: string, record: object } | { ok: false, error: string, actor?: string }>}
 */
export async function completeOAuthCallbackIfPresent() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const error = params.get('error');
  const iss = params.get('iss');

  if (!code && !error) return null;

  // Clean sensitive OAuth query params from URL immediately
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('code');
  cleanUrl.searchParams.delete('state');
  cleanUrl.searchParams.delete('iss');
  cleanUrl.searchParams.delete('error');
  cleanUrl.searchParams.delete('error_description');

  if (error) {
    const desc = params.get('error_description') || error;
    window.history.replaceState({}, '', cleanUrl);
    return { ok: false, error: `ATProto OAuth was cancelled or failed: ${desc}` };
  }

  if (!state) {
    window.history.replaceState({}, '', cleanUrl);
    return { ok: false, error: 'Missing OAuth state parameter.' };
  }

  const pending = await takePendingOAuth(state).catch(() => null);
  if (!pending) {
    window.history.replaceState({}, '', cleanUrl);
    return { ok: false, error: 'OAuth sign-in session expired. Please try saving again.' };
  }

  cleanUrl.searchParams.set('actor', pending.handle || pending.did);
  window.history.replaceState({}, '', cleanUrl);

  if (iss && pending.issuer && iss.replace(/\/+$/, '') !== pending.issuer.replace(/\/+$/, '')) {
    return { ok: false, actor: pending.handle, error: 'OAuth issuer mismatch detected; aborted for safety.' };
  }

  try {
    const dpopCtx = {
      privateKey: pending.privateKey,
      publicJwk: pending.publicJwk,
      nonce: pending.nonce,
      accessToken: null,
    };

    const tokenBody = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: pending.redirectUri,
      client_id: pending.clientId,
      code_verifier: pending.codeVerifier,
    });

    const tokenRes = await dpopFetch(
      pending.tokenEndpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      },
      dpopCtx,
    );

    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token || !tokenData.sub) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed.');
    }

    if (tokenData.sub !== pending.did) {
      throw new Error(
        `Signed in as ${tokenData.sub}, which doesn't match the inspected account (${pending.handle}). Look up your own handle first, then save!`,
      );
    }

    // Write cool.myatproto.actor/self to user's PDS with DPoP-bound access token
    dpopCtx.accessToken = tokenData.access_token;
    dpopCtx.nonce = null; // PDS resource server has its own DPoP nonce domain

    const putRes = await dpopFetch(
      `${pending.pdsBase}/xrpc/com.atproto.repo.putRecord`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: tokenData.sub,
          collection: LEXICON_COLLECTION,
          rkey: LEXICON_RKEY,
          record: pending.record,
        }),
      },
      dpopCtx,
    );

    const putData = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      throw new Error(putData.message || putData.error || `PDS putRecord failed (HTTP ${putRes.status}).`);
    }

    return {
      ok: true,
      did: tokenData.sub,
      handle: pending.handle,
      uri: putData.uri || `at://${tokenData.sub}/${LEXICON_COLLECTION}/${LEXICON_RKEY}`,
      cid: putData.cid || '',
      record: pending.record,
    };
  } catch (err) {
    return {
      ok: false,
      actor: pending.handle || pending.did,
      error: err?.message || 'Failed to save cool.myatproto.actor record via OAuth.',
    };
  }
}

// ============================================================================
// Method 2: One-Shot App Password Save (createSession -> putRecord -> deleteSession)
// ============================================================================

/**
 * Authenticates directly against the account's PDS with a revocable App Password,
 * writes `cool.myatproto.actor/self`, and immediately deletes the temporary session.
 * @param {{ identifier: string, password: string, expectedDid: string, pdsEndpoint: string, record: object }} params
 */
export async function saveRecordWithAppPassword({
  identifier,
  password,
  expectedDid,
  pdsEndpoint,
  record,
}) {
  const cleanId = normalizeActorInput(identifier);
  if (!cleanId || !password) {
    throw new Error('Please enter your handle/DID and a Bluesky App Password.');
  }

  const safePds = safeHttpsUrl(pdsEndpoint) || 'https://bsky.social';
  const pdsBase = safePds.replace(/\/+$/, '');

  // 1. Create ephemeral PDS session
  const sessionRes = await fetch(`${pdsBase}/xrpc/com.atproto.server.createSession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: cleanId, password }),
  });

  const sessionData = await sessionRes.json().catch(() => ({}));
  if (!sessionRes.ok || !sessionData.accessJwt || !sessionData.did) {
    throw new Error(
      sessionData.message ||
        'Could not sign in to your PDS. Make sure you entered an App Password (xxxx-xxxx-xxxx-xxxx) for this exact account.',
    );
  }

  try {
    if (expectedDid && sessionData.did !== expectedDid) {
      throw new Error(
        `Signed in as @${sessionData.handle || sessionData.did}, which doesn’t match the score report you’re viewing. Look up your own handle first so we store your own scores!`,
      );
    }

    // 2. Put the `cool.myatproto.actor` record at rkey `self`
    const putRes = await fetch(`${pdsBase}/xrpc/com.atproto.repo.putRecord`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionData.accessJwt}`,
      },
      body: JSON.stringify({
        repo: sessionData.did,
        collection: LEXICON_COLLECTION,
        rkey: LEXICON_RKEY,
        record,
      }),
    });

    const putData = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      throw new Error(putData.message || putData.error || `Failed to save record (HTTP ${putRes.status}).`);
    }

    return {
      ok: true,
      did: sessionData.did,
      handle: sessionData.handle || cleanId,
      uri: putData.uri || `at://${sessionData.did}/${LEXICON_COLLECTION}/${LEXICON_RKEY}`,
      cid: putData.cid || '',
      record,
    };
  } finally {
    // 3. Immediately revoke the ephemeral session so no token remains active
    if (sessionData.refreshJwt) {
      fetch(`${pdsBase}/xrpc/com.atproto.server.deleteSession`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionData.refreshJwt}` },
      }).catch(() => {});
    }
  }
}
