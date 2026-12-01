import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { groupCollections, pickCollectionsToProbe } from '../js/atproto-apps.js';
import {
  formatAccountAge,
  getOptimizedAvatarSources,
  normalizeActorInput,
  safeHttpsUrl,
  validateActor,
} from '../js/format.js';
import { buildActorRecord, createMascotSvg, getLevelForScore, LEVELS, LEXICON_COLLECTION } from '../js/levels.js';
import { OAUTH_SCOPE } from '../js/pds-store.js';
import { computeCredScore } from '../js/scoring.js';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

test('normalizeActorInput handles @handles, at:// URIs, DIDs, and bsky.app URLs', () => {
  assert.equal(normalizeActorInput('  @Dame.IS  '), 'dame.is');
  assert.equal(normalizeActorInput('at://pfrazee.com/'), 'pfrazee.com');
  assert.equal(normalizeActorInput('https://bsky.app/profile/jay.bsky.team'), 'jay.bsky.team');
  assert.equal(
    normalizeActorInput('did:plc:gq4fo3u6tqzzdkjlwzpb23tj'),
    'did:plc:gq4fo3u6tqzzdkjlwzpb23tj',
  );
});

test('validateActor accepts valid handles & DIDs and rejects invalid inputs', () => {
  assert.deepEqual(validateActor('dame.is'), { valid: true, type: 'handle' });
  assert.deepEqual(validateActor('did:plc:gq4fo3u6tqzzdkjlwzpb23tj'), {
    valid: true,
    type: 'did:plc',
  });
  assert.deepEqual(validateActor('did:web:brid.gy'), { valid: true, type: 'did:web' });
  assert.equal(validateActor('notahandle').valid, false);
  assert.equal(validateActor('did:plc:short').valid, false);
  assert.equal(validateActor('').valid, false);
});

test('safeHttpsUrl blocks javascript:, data:, and http: URLs', () => {
  assert.equal(safeHttpsUrl('https://pds.atpota.to'), 'https://pds.atpota.to/');
  assert.equal(safeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(safeHttpsUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeHttpsUrl('http://insecure.example.com'), null);
});

test('getOptimizedAvatarSources rewrites Bluesky CDN avatars to tiny WebP/JPEG thumbnails', () => {
  const src =
    'https://cdn.bsky.app/img/avatar/plain/did:plc:gq4fo3u6tqzzdkjlwzpb23tj/bafkreib123@jpeg';
  const out = getOptimizedAvatarSources(src);
  assert.equal(
    out.webp,
    'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:gq4fo3u6tqzzdkjlwzpb23tj/bafkreib123@webp',
  );
  assert.equal(
    out.fallback,
    'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:gq4fo3u6tqzzdkjlwzpb23tj/bafkreib123@jpeg',
  );
});

test('all 10 flying levels map across 0–99 and 100 unlocks secret Galactic Goose', () => {
  assert.equal(LEVELS.length, 10);
  assert.ok(LEVELS.every((l) => l.id !== 'galactic-goose' && !l.secret));
  const expected = [
    [0, 'Grasshopper'],
    [9, 'Grasshopper'],
    [10, 'Flying Fish'],
    [19, 'Flying Fish'],
    [20, 'Flying Squirrel'],
    [30, 'Hummingbird'],
    [40, 'Sparrow'],
    [50, 'Stork'],
    [60, 'Condor'],
    [70, 'Whooper Swan'],
    [80, 'Crane'],
    [89, 'Crane'],
    [90, 'Space Goose'],
    [99, 'Space Goose'],
  ];

  for (const [score, name] of expected) {
    const lvl = getLevelForScore(score);
    assert.equal(lvl.name, name, `score ${score} should map to ${name}`);
    assert.ok(!lvl.secret, `score ${score} should not be secret`);
  }

  const spaceGoose = getLevelForScore(99);
  assert.equal(spaceGoose.tier, 10);
  assert.equal(spaceGoose.maxScore, 99);

  const secret = getLevelForScore(100);
  assert.equal(secret.id, 'galactic-goose');
  assert.equal(secret.name, 'Galactic Goose');
  assert.equal(secret.tier, 11);
  assert.equal(secret.minScore, 100);
  assert.equal(secret.maxScore, 100);
  assert.equal(secret.secret, true);
});

test('cool.myatproto.actor lexicon and client-metadata.json are valid JSON', () => {
  const lexicon = JSON.parse(
    fs.readFileSync(new URL('../lexicons/cool/myatproto/actor.json', import.meta.url), 'utf8'),
  );
  assert.equal(lexicon.lexicon, 1);
  assert.equal(lexicon.id, 'cool.myatproto.actor');
  assert.equal(lexicon.defs.main.key, 'literal:self');
  assert.equal(lexicon.defs.level.properties.tier.maximum, 11);
  assert.ok(!lexicon.defs.level.properties.id.knownValues.includes('galactic-goose'));

  const meta = JSON.parse(
    fs.readFileSync(new URL('../client-metadata.json', import.meta.url), 'utf8'),
  );
  assert.equal(meta.dpop_bound_access_tokens, true);
  assert.equal(meta.token_endpoint_auth_method, 'none');
  assert.equal(meta.scope, 'atproto repo:cool.myatproto.actor');
  assert.equal(OAUTH_SCOPE, 'atproto repo:cool.myatproto.actor');

  // Public markup and docs must not spoil the secret rank
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /galactic\s+goose/i);
  assert.doesNotMatch(readme, /galactic\s+goose/i);
});

test('groupCollections recognizes cool.myatproto and separates Bluesky namespaces', () => {
  const { blueskyCollections, otherCollections, atmosphereApps } = groupCollections([
    'app.bsky.feed.post',
    'chat.bsky.actor.declaration',
    'cool.myatproto.actor',
    'pub.leaflet.document',
    'pub.leaflet.publication',
    'sh.tangled.repo',
  ]);
  assert.equal(blueskyCollections.length, 2);
  assert.equal(otherCollections.length, 4);
  assert.equal(atmosphereApps.length, 3);
  assert.ok(atmosphereApps.some((a) => a.name === 'myatproto.cool'));
  const probes = pickCollectionsToProbe(atmosphereApps, 2);
  assert.equal(probes.length, 2);
});

test('computeCredScore + buildActorRecord populate level, individual scores, and achievements', async () => {
  const previousUnlocked = '2026-01-15T10:00:00.000Z';
  const powerUser = await computeCredScore(
    {
      did: 'did:plc:gq4fo3u6tqzzdkjlwzpb23tj',
      handle: 'dame.is',
      profile: {
        displayName: 'dame',
        avatar: 'https://cdn.bsky.app/img/avatar/plain/did:plc:gq4fo3u6tqzzdkjlwzpb23tj/abc@jpeg',
        banner: 'https://cdn.bsky.app/img/banner/plain/did:plc:gq4fo3u6tqzzdkjlwzpb23tj/def@jpeg',
        description: 'Atmosphere builder',
        pinnedPost: { uri: 'at://did/post/1' },
        verification: { verifiedStatus: 'valid' },
        postsCount: 20_000,
        followersCount: 6_500,
        followsCount: 250,
        associated: { lists: 8, feedgens: 10, starterPacks: 2, labeler: false },
        createdAt: '2023-03-02T13:44:40.420Z',
      },
      didDoc: { verificationMethod: [{ id: '#atproto' }] },
      plcAuditLog: [
        { createdAt: '2023-03-02T13:44:40.420Z' },
        { createdAt: '2024-01-10T10:00:00.000Z' },
        { createdAt: '2025-05-01T10:00:00.000Z' },
      ],
      pdsEndpoint: 'https://pds.atpota.to',
      repoDescription: {
        handleIsCorrect: true,
        collections: [
          'app.bsky.feed.post',
          'app.bsky.feed.like',
          'app.bsky.graph.follow',
          'pub.leaflet.document',
          'sh.tangled.repo',
          'social.grain.actor.profile',
          'place.stream.livestream',
          'events.smokesignal.profile',
          'xyz.statusphere.status',
          'net.anisota.beta.game.session',
          'com.whtwnd.blog.entry',
          'blue.flashes.feed.post',
          'fm.teal.alpha.feed.play',
          'blue.linkat.board',
          'site.standard.document',
          'town.delve.feed.post',
          'a.guestbook.for.my.pds',
          'actor.rpg.stats',
          'social.colibri.message',
          'app.sidetrail.completion',
        ],
      },
      recentPosts: Array.from({ length: 20 }, (_, i) => ({
        createdAt: new Date(NOW - i * 18 * 3_600_000).toISOString(),
        reply: i % 2 === 0 ? { root: {}, parent: {} } : undefined,
        embed:
          i < 5
            ? { images: [{ alt: 'A bright sunlit field with horses grazing.' }] }
            : undefined,
      })),
      recentLikes: Array.from({ length: 12 }, (_, i) => ({
        createdAt: new Date(NOW - i * 12 * 3_600_000).toISOString(),
      })),
      nonBskySamples: [
        {
          collection: 'pub.leaflet.document',
          records: [
            { value: { createdAt: new Date(NOW - 2 * 86_400_000).toISOString() } },
            { value: { createdAt: new Date(NOW - 6 * 86_400_000).toISOString() } },
          ],
        },
      ],
      storedActorRecord: {
        achievements: [{ id: 'first-flight', name: 'First Flight', category: 'bluesky', unlockedAt: previousUnlocked }],
      },
    },
    NOW,
  );

  assert.equal(powerUser.blueskyFactors.reduce((s, f) => s + f.maxPoints, 0), 100);
  assert.equal(powerUser.atprotoFactors.reduce((s, f) => s + f.maxPoints, 0), 100);
  assert.equal(
    powerUser.overallScore,
    Math.round((powerUser.blueskyScore + powerUser.atprotoScore) / 2),
  );
  assert.equal(powerUser.level.tier, 10);
  assert.equal(powerUser.level.name, 'Space Goose');
  assert.equal(powerUser.achievements.total, 15);
  assert.ok(powerUser.achievements.unlocked.some((a) => a.id === 'space-goose-club'));
  assert.ok(powerUser.achievements.unlocked.some((a) => a.id === 'pds-captain'));
  assert.ok(!powerUser.achievements.unlocked.some((a) => a.id === 'galactic-ascension'));
  assert.ok(!powerUser.achievements.locked.some((a) => a.id === 'galactic-ascension'));

  // Build lexicon record & verify schema compliance + unlockedAt preservation
  const record = buildActorRecord(powerUser, new Date(NOW).toISOString());
  assert.equal(record.$type, LEXICON_COLLECTION);
  assert.equal(record.level.id, 'space-goose');
  assert.equal(record.level.tier, 10);
  assert.equal(record.overallScore, powerUser.overallScore);
  assert.equal(record.blueskyScore, powerUser.blueskyScore);
  assert.equal(record.atprotoScore, powerUser.atprotoScore);
  assert.equal(record.scores.bluesky.length, 6);
  assert.equal(record.scores.atproto.length, 6);
  assert.ok(record.achievements.some((a) => a.id === 'record-keeper'));
  assert.equal(
    record.achievements.find((a) => a.id === 'first-flight')?.unlockedAt,
    previousUnlocked,
  );
});

test('perfect 100/100 unlocks secret Galactic Goose rank and secret achievement', async () => {
  const collections = [
    'app.bsky.feed.post',
    'app.bsky.feed.like',
    'app.bsky.graph.follow',
    'app.bsky.actor.profile',
    'pub.leaflet.document',
    'pub.leaflet.publication',
    'pub.leaflet.comment',
    'sh.tangled.repo',
    'sh.tangled.star',
    'sh.tangled.profile',
    'social.grain.actor.profile',
    'social.grain.gallery',
    'social.grain.photo',
    'place.stream.livestream',
    'place.stream.chat.message',
    'events.smokesignal.profile',
    'events.smokesignal.calendar.event',
    'events.smokesignal.calendar.rsvp',
    'xyz.statusphere.status',
    'net.anisota.beta.game.session',
    'com.whtwnd.blog.entry',
    'blue.flashes.feed.post',
    'fm.teal.alpha.feed.play',
    'fm.teal.alpha.actor.status',
    'blue.linkat.board',
    'site.standard.document',
    'site.standard.publication',
    'town.delve.feed.post',
    'a.guestbook.for.my.pds',
    'actor.rpg.stats',
    'social.colibri.message',
    'app.sidetrail.completion',
    'cool.myatproto.actor',
    'my.skylights.rel',
    'blue.moji.collection.item',
    'app.popsky.review',
    'app.rocksky.scrobble',
    'app.bsky.graph.list',
    'app.bsky.feed.generator',
    'app.bsky.graph.starterpack',
  ];

  const perfect = await computeCredScore(
    {
      did: 'did:web:goose.example',
      handle: 'goose.example',
      profile: {
        displayName: 'Cosmic Goose',
        avatar: 'https://cdn.bsky.app/img/avatar/plain/did:plc:abc/a@jpeg',
        banner: 'https://cdn.bsky.app/img/banner/plain/did:plc:abc/b@jpeg',
        description: 'Pure open-protocol starlight',
        pinnedPost: { uri: 'at://did:web:goose.example/app.bsky.feed.post/1' },
        verification: { verifiedStatus: 'valid' },
        postsCount: 10_000,
        followersCount: 5_000,
        followsCount: 300,
        associated: { lists: 6, feedgens: 6, starterPacks: 2, labeler: false },
        createdAt: '2023-03-02T13:44:40.420Z',
      },
      didDoc: { verificationMethod: [{ id: '#atproto' }] },
      plcAuditLog: null,
      pdsEndpoint: 'https://pds.goose.example',
      repoDescription: {
        handleIsCorrect: true,
        collections,
      },
      recentPosts: Array.from({ length: 20 }, (_, i) => ({
        createdAt: new Date(NOW - i * 16 * 3_600_000).toISOString(),
        reply: i % 2 === 0 ? { root: {}, parent: {} } : undefined,
        embed: { images: [{ alt: 'Starlight across the open Atmosphere.' }] },
      })),
      recentLikes: Array.from({ length: 12 }, (_, i) => ({
        createdAt: new Date(NOW - i * 10 * 3_600_000).toISOString(),
      })),
      nonBskySamples: [
        {
          collection: 'pub.leaflet.document',
          records: Array.from({ length: 12 }, (_, i) => ({
            value: { createdAt: new Date(NOW - i * 6 * 3_600_000).toISOString() },
          })),
        },
      ],
    },
    NOW,
  );

  assert.equal(perfect.blueskyScore, 100);
  assert.equal(perfect.atprotoScore, 100);
  assert.equal(perfect.overallScore, 100);
  assert.equal(perfect.level.id, 'galactic-goose');
  assert.equal(perfect.level.name, 'Galactic Goose');
  assert.equal(perfect.level.tier, 11);
  assert.equal(perfect.level.secret, true);
  assert.equal(perfect.achievements.total, 16);
  assert.equal(perfect.achievements.unlocked[0].id, 'galactic-ascension');
  assert.equal(perfect.achievements.unlocked[0].secret, true);

  const record = buildActorRecord(perfect, new Date(NOW).toISOString());
  assert.equal(record.level.id, 'galactic-goose');
  assert.equal(record.level.tier, 11);
  assert.equal(record.overallScore, 100);
  assert.ok(record.achievements.some((a) => a.id === 'galactic-ascension'));
});

test('computeCredScore handles Bluesky-only user & quiet user fairly within 0-100', async () => {
  const bskyOnly = await computeCredScore(
    {
      did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa',
      handle: 'alice.bsky.social',
      profile: {
        displayName: 'Alice',
        avatar: 'https://cdn.bsky.app/img/avatar/plain/did:plc:aaa/1@jpeg',
        description: 'Hello sky!',
        postsCount: 400,
        followersCount: 180,
        followsCount: 220,
        associated: { lists: 1, feedgens: 0, starterPacks: 0 },
        createdAt: '2025-02-01T00:00:00.000Z',
      },
      didDoc: { verificationMethod: [{ id: '#atproto' }] },
      plcAuditLog: [{ createdAt: '2025-02-01T00:00:00.000Z' }],
      pdsEndpoint: 'https://morel.us-east.host.bsky.network',
      repoDescription: {
        handleIsCorrect: true,
        collections: [
          'app.bsky.actor.profile',
          'app.bsky.feed.post',
          'app.bsky.feed.like',
          'app.bsky.graph.follow',
          'app.bsky.graph.list',
        ],
      },
      recentPosts: [
        { createdAt: new Date(NOW - 86_400_000).toISOString(), reply: { root: {} } },
        { createdAt: new Date(NOW - 3 * 86_400_000).toISOString() },
        { createdAt: new Date(NOW - 7 * 86_400_000).toISOString() },
      ],
      recentLikes: [
        { createdAt: new Date(NOW - 3_600_000).toISOString() },
        { createdAt: new Date(NOW - 2 * 86_400_000).toISOString() },
      ],
      nonBskySamples: [],
    },
    NOW,
  );

  assert.ok(bskyOnly.blueskyScore > bskyOnly.atprotoScore);
  assert.equal(bskyOnly.level.tier, getLevelForScore(bskyOnly.overallScore).tier);

  const emptyAccount = await computeCredScore(
    {
      did: 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb',
      handle: 'newbie.bsky.social',
      profile: { postsCount: 0, followersCount: 0, followsCount: 0, createdAt: new Date(NOW - 3_600_000).toISOString() },
      didDoc: null,
      plcAuditLog: [],
      pdsEndpoint: null,
      repoDescription: { collections: [] },
      recentPosts: [],
      recentLikes: [],
      nonBskySamples: [],
    },
    NOW,
  );

  assert.equal(emptyAccount.level.id, 'grasshopper');
  assert.equal(
    emptyAccount.overallScore,
    Math.round((emptyAccount.blueskyScore + emptyAccount.atprotoScore) / 2),
  );
});

test('createMascotSvg builds Galactic Goose with unique per-instance gradient IDs', () => {
  const prevDocument = globalThis.document;
  const makeNode = (tag) => ({
    tag,
    attrs: new Map(),
    children: [],
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
  });
  globalThis.document = {
    createElementNS: (_ns, tag) => makeNode(tag),
  };

  try {
    const first = createMascotSvg('galactic-goose', { size: 92 });
    const second = createMascotSvg('galactic-goose', { size: 68 });

    const collect = (node, ids = new Set(), refs = new Set()) => {
      const id = node.attrs.get('id');
      if (id) ids.add(id);
      for (const val of node.attrs.values()) {
        const m = String(val).match(/^url\(#([^)]+)\)$/);
        if (m) refs.add(m[1]);
      }
      for (const child of node.children) collect(child, ids, refs);
      return { ids, refs };
    };

    const a = collect(first);
    const b = collect(second);

    assert.equal(first.attrs.get('width'), '92');
    assert.equal(second.attrs.get('width'), '68');
    assert.equal(a.ids.size, 10);
    assert.equal(b.ids.size, 10);
    for (const ref of a.refs) assert.ok(a.ids.has(ref), `first SVG missing def ${ref}`);
    for (const ref of b.refs) assert.ok(b.ids.has(ref), `second SVG missing def ${ref}`);
    for (const id of a.ids) assert.ok(!b.ids.has(id), `duplicate gradient id ${id}`);
  } finally {
    globalThis.document = prevDocument;
  }
});

test('formatAccountAge formats durations cleanly', () => {
  const age = formatAccountAge('2024-06-30T12:00:00.000Z', NOW);
  assert.match(age, /2 years/);
});
