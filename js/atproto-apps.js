/**
 * Friendly catalog of ATProto / Atmosphere lexicon namespaces.
 * Maps reverse-DNS prefixes to human-readable app names, icons, and categories.
 */

export const KNOWN_APPS = [
  // Bluesky core (counted as Bluesky ecosystem, separated from broader Atmosphere apps)
  { prefix: 'app.bsky', name: 'Bluesky', emoji: '🦋', category: 'Microblogging', isBluesky: true },
  { prefix: 'chat.bsky', name: 'Bluesky Chat', emoji: '💬', category: 'Messaging', isBluesky: true },

  // Broader ATProto / Atmosphere apps
  { prefix: 'cool.myatproto', name: 'myatproto.cool', emoji: '🪿', category: 'Levels & Badges' },
  { prefix: 'pub.leaflet', name: 'Leaflet', emoji: '🍃', category: 'Publishing' },
  { prefix: 'sh.tangled', name: 'Tangled', emoji: '🧶', category: 'Git & Code' },
  { prefix: 'social.grain', name: 'Grain', emoji: '📸', category: 'Photography' },
  { prefix: 'place.stream', name: 'Streamplace', emoji: '📺', category: 'Live Video' },
  { prefix: 'com.whtwnd', name: 'WhiteWind', emoji: '📝', category: 'Blogging' },
  { prefix: 'events.smokesignal', name: 'Smoke Signal', emoji: '📅', category: 'Events' },
  { prefix: 'community.lexicon.calendar', name: 'Atmosphere Calendar', emoji: '🗓️', category: 'Events' },
  { prefix: 'community.lexicon', name: 'Community Lexicon', emoji: '🌐', category: 'Open Standards' },
  { prefix: 'xyz.statusphere', name: 'Statusphere', emoji: '🫧', category: 'Status' },
  { prefix: 'net.anisota', name: 'Anisota', emoji: '🌿', category: 'Atmosphere Labs' },
  { prefix: 'blue.flashes', name: 'Flashes', emoji: '✨', category: 'Photos & Video' },
  { prefix: 'fm.teal', name: 'Teal.fm', emoji: '🎵', category: 'Music' },
  { prefix: 'app.rocksky', name: 'Rocksky', emoji: '🎸', category: 'Music' },
  { prefix: 'fyi.unravel.frontpage', name: 'Frontpage', emoji: '🗞️', category: 'Link News' },
  { prefix: 'blue.linkat', name: 'Linkat', emoji: '🔗', category: 'Links' },
  { prefix: 'social.psky', name: 'Picosky', emoji: '💭', category: 'Chat' },
  { prefix: 'app.popsky', name: 'Popsky', emoji: '🎬', category: 'Reviews' },
  { prefix: 'my.skylights', name: 'Skylights', emoji: '⭐', category: 'Media Log' },
  { prefix: 'com.shinolabs.pinksea', name: 'PinkSea', emoji: '🎨', category: 'Drawing' },
  { prefix: 'pink.sea', name: 'PinkSea', emoji: '🎨', category: 'Drawing' },
  { prefix: 'site.standard', name: 'Standard.site', emoji: '📰', category: 'Publishing' },
  { prefix: 'social.colibri', name: 'Colibri', emoji: '🐦', category: 'Communities' },
  { prefix: 'town.delve', name: 'Delve', emoji: '🔎', category: 'Discovery' },
  { prefix: 'app.sidetrail', name: 'Sidetrail', emoji: '🥾', category: 'Trails' },
  { prefix: 'com.germnetwork', name: 'Germ', emoji: '🔐', category: 'Private Chat' },
  { prefix: 'org.hypercerts', name: 'Hypercerts', emoji: '🌍', category: 'Impact' },
  { prefix: 'dev.npmx', name: 'npmx', emoji: '📦', category: 'Packages' },
  { prefix: 'a.guestbook', name: 'PDS Guestbook', emoji: '📖', category: 'Guestbook' },
  { prefix: 'actor.rpg', name: 'ATProto RPG', emoji: '⚔️', category: 'Games' },
  { prefix: 'equipment.rpg', name: 'ATProto RPG', emoji: '⚔️', category: 'Games' },
  { prefix: 'group.standards', name: 'Standards Group', emoji: '📐', category: 'Specs' },
  { prefix: 'so.sprk', name: 'Spark', emoji: '🔥', category: 'Social' },
  { prefix: 'blue.zio', name: 'Zio', emoji: '⚡', category: 'Tools' },
  { prefix: 'com.atproto', name: 'ATProto Core', emoji: '🛰️', category: 'Protocol' },
];

/**
 * Checks whether a lexicon NSID belongs to core Bluesky namespaces.
 * @param {string} nsid
 * @returns {boolean}
 */
export function isBlueskyCollection(nsid) {
  return typeof nsid === 'string' && (nsid.startsWith('app.bsky.') || nsid.startsWith('chat.bsky.'));
}

/**
 * Derives a readable app descriptor from an ATProto collection NSID.
 * @param {string} nsid
 */
export function classifyCollection(nsid) {
  for (const app of KNOWN_APPS) {
    if (nsid === app.prefix || nsid.startsWith(`${app.prefix}.`)) {
      return {
        id: app.prefix === 'equipment.rpg' ? 'actor.rpg' : app.prefix,
        name: app.name,
        emoji: app.emoji,
        category: app.category,
        isBluesky: Boolean(app.isBluesky),
      };
    }
  }

  // Fallback: turn first two reverse-DNS segments into a friendly domain name
  const parts = String(nsid).split('.').filter(Boolean);
  const authority = parts.slice(0, 2).join('.');
  const friendlyHost = parts.length >= 2 ? `${parts[1]}.${parts[0]}` : nsid;

  return {
    id: authority || nsid,
    name: friendlyHost,
    emoji: '🪐',
    category: 'Atmosphere App',
    isBluesky: false,
  };
}

/**
 * Groups an array of collection NSIDs into Bluesky vs broader Atmosphere apps.
 * @param {string[]} collections
 */
export function groupCollections(collections = []) {
  const blueskyCollections = [];
  const otherCollections = [];
  const appMap = new Map();

  for (const nsid of collections) {
    if (typeof nsid !== 'string' || !nsid.trim()) continue;
    const info = classifyCollection(nsid);
    if (info.isBluesky) {
      blueskyCollections.push(nsid);
      continue;
    }

    otherCollections.push(nsid);
    const existing = appMap.get(info.id);
    if (existing) {
      existing.collections.push(nsid);
    } else {
      appMap.set(info.id, {
        ...info,
        collections: [nsid],
      });
    }
  }

  const atmosphereApps = [...appMap.values()].sort(
    (a, b) => b.collections.length - a.collections.length || a.name.localeCompare(b.name),
  );

  return {
    blueskyCollections,
    otherCollections,
    atmosphereApps,
  };
}

/**
 * Picks up to `maxCount` distinct non-Bluesky collections to probe for recent ATProto activity.
 * Prefers content/activity collections over static profile/key collections.
 * @param {Array<{ id: string, collections: string[] }>} atmosphereApps
 * @param {number} maxCount
 * @returns {string[]}
 */
export function pickCollectionsToProbe(atmosphereApps, maxCount = 3) {
  const preferredSuffixes = [
    '.post',
    '.document',
    '.entry',
    '.status',
    '.message',
    '.event',
    '.rsvp',
    '.repo',
    '.play',
    '.scrobble',
    '.photo',
    '.comment',
    '.like',
    '.session',
    '.log',
    '.review',
    '.link',
    '.profile',
  ];

  const chosen = [];
  for (const app of atmosphereApps) {
    if (chosen.length >= maxCount) break;
    // Skip com.example.* toy test schemas when real apps exist
    if (app.id === 'com.example' && atmosphereApps.length > maxCount) continue;

    let best = app.collections[0];
    for (const suffix of preferredSuffixes) {
      const match = app.collections.find((c) => c.endsWith(suffix));
      if (match) {
        best = match;
        break;
      }
    }
    if (best) chosen.push(best);
  }

  return chosen;
}
