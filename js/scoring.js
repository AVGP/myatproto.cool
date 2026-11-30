/**
 * Transparent 0–100 Bluesky + 0–100 ATProto -> 50/50 Overall scoring engine.
 * Inspired by cred.blue's Activity, Protocol Balance, and Alt-Text Rating metrics.
 * Yields periodically with scheduler.yield() (with setTimeout fallback) to keep
 * main-thread INP snappy on mid-tier Android phones.
 */

import { groupCollections } from './atproto-apps.js';
import { formatAccountAge, formatCompact, formatTimeAgo, parseTimestampMs } from './format.js';
import { evaluateAchievements, getLevelForScore } from './levels.js';

/**
 * Yields back to the browser main thread using scheduler.yield() with setTimeout fallback.
 * (Follows modern-web-guidance: break-up-long-tasks)
 */
async function yieldToMain() {
  if (typeof globalThis.scheduler !== 'undefined' && typeof globalThis.scheduler.yield === 'function') {
    await globalThis.scheduler.yield();
    return;
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Smooth logarithmic scaling from 0..maxPoints so casual accounts earn meaningful
 * credit while massive accounts saturate gracefully without distorting the scale.
 */
function logScale(value, targetForMax, maxPoints) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const ratio = Math.log10(value + 1) / Math.log10(targetForMax + 1);
  return clamp(ratio * maxPoints, 0, maxPoints);
}

/**
 * Inspects recent post embeds for image alt-text coverage (cred.blue nod!).
 * @param {any[]} posts
 */
function analyzeAltText(posts) {
  let totalImages = 0;
  let withAlt = 0;

  for (const post of posts) {
    const embed = post?.embed;
    if (!embed) continue;
    let images = [];
    if (Array.isArray(embed.images)) {
      images = embed.images;
    } else if (Array.isArray(embed.media?.images)) {
      images = embed.media.images;
    }

    for (const img of images) {
      totalImages += 1;
      if (typeof img?.alt === 'string' && img.alt.trim().length >= 3) {
        withAlt += 1;
      }
    }
  }

  if (totalImages === 0) {
    return {
      totalImages: 0,
      withAlt: 0,
      percentage: null,
      grade: '—',
      label: 'No images in recent posts',
      points: 6, // Fair neutral baseline for text-focused posters
    };
  }

  const percentage = Math.round((withAlt / totalImages) * 100);
  const points = Math.round((percentage / 100) * 10);
  let grade = 'D';
  if (percentage >= 95) grade = 'A+';
  else if (percentage >= 85) grade = 'A';
  else if (percentage >= 70) grade = 'B';
  else if (percentage >= 45) grade = 'C';

  return {
    totalImages,
    withAlt,
    percentage,
    grade,
    label: `${percentage}% (${withAlt}/${totalImages} recent images)`,
    points,
  };
}

/**
 * Extracts the most recent ISO timestamp from a list of ATProto records.
 * @param {any[]} records
 * @param {number} nowMs
 */
function findLatestRecordMs(records, nowMs) {
  let latest = null;
  for (const rec of records) {
    const val = rec?.value || rec;
    const candidate =
      val?.createdAt || val?.publishedAt || val?.updatedAt || val?.indexedAt || val?.timestamp;
    const ms = parseTimestampMs(candidate);
    if (ms !== null && ms <= nowMs + 86_400_000) {
      if (latest === null || ms > latest) latest = ms;
    }
  }
  return latest;
}

/**
 * Picks a fun, friendly Atmosphere vibe tier for the 0–100 overall score.
 * @param {number} score
 */
export function getScoreTier(score) {
  if (score >= 90) {
    return {
      name: 'Atmosphere Luminary',
      emoji: '🌟',
      tagline: 'Shining bright across both Bluesky and the open AT Protocol!',
      tone: 'luminary',
    };
  }
  if (score >= 75) {
    return {
      name: 'Sky Regular',
      emoji: '🦋',
      tagline: 'Super active, well-rooted, and exploring the open Atmosphere.',
      tone: 'regular',
    };
  }
  if (score >= 55) {
    return {
      name: 'Cloud Cruiser',
      emoji: '☁️',
      tagline: 'Cruising comfortably with a lively presence on the network.',
      tone: 'cruiser',
    };
  }
  if (score >= 35) {
    return {
      name: 'Sprouting Signal',
      emoji: '🌱',
      tagline: 'Warming up nicely — lots of fun corners of the Atmosphere ahead!',
      tone: 'sprout',
    };
  }
  if (score >= 15) {
    return {
      name: 'Gentle Breeze',
      emoji: '🌤️',
      tagline: 'Keeping things calm and cozy in the skies.',
      tone: 'breeze',
    };
  }
  return {
    name: 'Quiet Horizon',
    emoji: '🫧',
    tagline: 'Freshly landed or peacefully resting on the open web.',
    tone: 'quiet',
  };
}

/**
 * Computes the Protocol Balance summary comparing Bluesky vs ATProto activity.
 * @param {number} blueskyScore
 * @param {number} atprotoScore
 */
function computeProtocolBalance(blueskyScore, atprotoScore) {
  const total = blueskyScore + atprotoScore;
  const blueskyShare = total > 0 ? Math.round((blueskyScore / total) * 100) : 50;
  const atprotoShare = 100 - blueskyShare;
  const diff = blueskyScore - atprotoScore;

  if (Math.abs(diff) <= 12) {
    return {
      blueskyShare,
      atprotoShare,
      diff,
      label: 'Balanced Citizen',
      summary: 'Your Bluesky energy and broader ATProto footprint are right in harmony.',
    };
  }
  if (diff > 12) {
    return {
      blueskyShare,
      atprotoShare,
      diff,
      label: 'Bluesky-Leaning',
      summary: 'Strong Bluesky activity! Exploring extra ATProto apps or a custom handle will supercharge your overall score.',
    };
  }
  return {
    blueskyShare,
    atprotoShare,
    diff,
    label: 'ATProto Pioneer',
    summary: 'Deep open-protocol roots! Posting or chatting more on Bluesky will bring your 50/50 blend even higher.',
  };
}

/**
 * Computes the complete 0–100 Bluesky, 0–100 ATProto, and 50/50 Overall score.
 * @param {import('./api.js').fetchAtmosphereData extends (...args: any) => Promise<infer R> ? R : any} data
 * @param {number} [nowMs]
 */
export async function computeCredScore(data, nowMs = Date.now()) {
  const profile = data.profile || null;
  const didDoc = data.didDoc || null;
  const recentPosts = Array.isArray(data.recentPosts) ? data.recentPosts : [];
  const recentLikes = Array.isArray(data.recentLikes) ? data.recentLikes : [];
  const collections = Array.isArray(data.repoDescription?.collections)
    ? data.repoDescription.collections
    : [];
  const nonBskySamples = Array.isArray(data.nonBskySamples) ? data.nonBskySamples : [];
  const plcAuditLog = Array.isArray(data.plcAuditLog) ? data.plcAuditLog : null;

  // Yield before heavy repository grouping if large
  let deadline = performance.now() + 45;
  const { blueskyCollections, otherCollections, atmosphereApps } = groupCollections(collections);
  if (performance.now() >= deadline) {
    await yieldToMain();
    deadline = performance.now() + 45;
  }

  // Earliest known creation date across Bluesky profile and PLC audit log
  const plcCreatedAt = plcAuditLog?.[0]?.createdAt || null;
  const bskyCreatedAt = profile?.createdAt || null;
  const earliestCreatedAt = bskyCreatedAt || plcCreatedAt || null;

  // =========================================================================
  // PART 1: BLUESKY ACTIVITY SCORE (0–100 points)
  // =========================================================================
  const postsCount = Number(profile?.postsCount ?? 0);
  const followersCount = Number(profile?.followersCount ?? 0);
  const followsCount = Number(profile?.followsCount ?? 0);

  // Factor B1: Posting Volume & Presence (0–20)
  const b1Points = Math.round(logScale(postsCount, 5_000, 20));

  // Factor B2: Recent Posting & Liking Cadence (0–25)
  const latestPostMs = findLatestRecordMs(recentPosts, nowMs);
  const latestLikeMs = findLatestRecordMs(recentLikes, nowMs);
  const latestBskyMs = Math.max(latestPostMs ?? -1, latestLikeMs ?? -1);
  const hasRecentBsky = latestBskyMs > 0;

  let recencyPts = 0;
  if (hasRecentBsky) {
    const daysSince = (nowMs - latestBskyMs) / 86_400_000;
    if (daysSince <= 1) recencyPts = 12;
    else if (daysSince <= 3) recencyPts = 11;
    else if (daysSince <= 7) recencyPts = 9;
    else if (daysSince <= 14) recencyPts = 7;
    else if (daysSince <= 30) recencyPts = 5;
    else if (daysSince <= 90) recencyPts = 2;
    else recencyPts = 1;
  }

  const thirtyDaysAgo = nowMs - 30 * 86_400_000;
  let posts30d = 0;
  let likes30d = 0;
  const activeDayKeys = new Set();

  for (const post of recentPosts) {
    const ms = parseTimestampMs(post?.createdAt);
    if (ms !== null && ms >= thirtyDaysAgo && ms <= nowMs + 86_400_000) {
      posts30d += 1;
      activeDayKeys.add(Math.floor(ms / 86_400_000));
    }
  }
  for (const like of recentLikes) {
    const ms = parseTimestampMs(like?.createdAt);
    if (ms !== null && ms >= thirtyDaysAgo && ms <= nowMs + 86_400_000) {
      likes30d += 1;
      activeDayKeys.add(Math.floor(ms / 86_400_000));
    }
  }

  const combinedActions30d = posts30d + likes30d * 0.7;
  const pacePts = Math.round(
    clamp(logScale(combinedActions30d, 25, 9) + Math.min(activeDayKeys.size / 6, 1) * 4, 0, 13),
  );
  const b2Points = profile ? clamp(recencyPts + pacePts, 0, 25) : 0;

  if (performance.now() >= deadline) {
    await yieldToMain();
    deadline = performance.now() + 45;
  }

  // Factor B3: Conversation & Social Graph Health (0–20)
  let repliesCount = 0;
  let richPostsCount = 0;
  for (const post of recentPosts) {
    if (post?.reply) repliesCount += 1;
    if ((Array.isArray(post?.facets) && post.facets.length > 0) || post?.embed) {
      richPostsCount += 1;
    }
  }

  let convoPts = 0;
  if (recentPosts.length > 0) {
    const replyRatio = repliesCount / recentPosts.length;
    const richRatio = richPostsCount / recentPosts.length;
    // Healthy blend of replies (conversational) and original posts scores highest
    const replyScore = replyRatio >= 0.15 && replyRatio <= 0.85 ? 7 : replyRatio > 0 ? 5 : 2;
    const richScore = Math.round(richRatio * 3);
    convoPts = clamp(replyScore + richScore, 0, 10);
  } else if (likes30d > 0) {
    // Active lurkers who like posts still get modest engagement credit
    convoPts = 3;
  }

  // Healthy social graph: logarithmic followers + following participation (avoids rewarding follow-spam)
  const followerPts = logScale(followersCount, 2_000, 7);
  const followingPts = logScale(Math.min(followsCount, 500), 150, 3);
  const ratioPenalty =
    followsCount > 500 && followersCount > 0 && followsCount / followersCount > 12 ? 2 : 0;
  const graphPts = profile ? clamp(Math.round(followerPts + followingPts - ratioPenalty), 0, 10) : 0;
  const b3Points = clamp(convoPts + graphPts, 0, 20);

  // Factor B4: Profile Completeness & Community Creations (0–15)
  let profilePts = 0;
  if (profile) {
    if (profile.avatar) profilePts += 2;
    if (profile.displayName?.trim()) profilePts += 1;
    if (profile.description?.trim()) profilePts += 2;
    if (profile.banner) profilePts += 1;
    if (profile.pinnedPost || profile.verification?.verifiedStatus === 'valid') profilePts += 1;
  }

  const listsCount = Number(profile?.associated?.lists ?? 0);
  const feedsCount = Number(profile?.associated?.feedgens ?? 0);
  const starterPacksCount = Number(profile?.associated?.starterPacks ?? 0);
  const isLabeler = Boolean(profile?.associated?.labeler);
  const creationsTotal = listsCount + feedsCount * 2 + starterPacksCount * 2 + (isLabeler ? 4 : 0);
  const creationPts = Math.round(logScale(creationsTotal, 10, 8));
  const b4Points = clamp(profilePts + creationPts, 0, 15);

  // Factor B5: Accessibility / Alt-Text Habit (0–10)
  const altTextRating = profile
    ? analyzeAltText(recentPosts)
    : {
        totalImages: 0,
        withAlt: 0,
        percentage: null,
        grade: '—',
        label: 'No Bluesky profile',
        points: 0,
      };
  const b5Points = altTextRating.points;

  // Factor B6: Bluesky Account Longevity (0–10)
  const bskyAgeDays = bskyCreatedAt ? Math.max(0, (nowMs - parseTimestampMs(bskyCreatedAt)) / 86_400_000) : 0;
  const b6Points = profile
    ? clamp(Math.round(logScale(bskyAgeDays, 730, 10)), 0, 10)
    : 0;

  const blueskyFactors = [
    {
      id: 'bsky-volume',
      label: 'Posting Volume',
      points: b1Points,
      maxPoints: 20,
      metric: `${formatCompact(postsCount)} posts`,
      detail: 'Total Bluesky posts published over time (log-scaled so everyone grows smoothly).',
    },
    {
      id: 'bsky-cadence',
      label: 'Recent Activity & Cadence',
      points: b2Points,
      maxPoints: 25,
      metric: hasRecentBsky ? `Active ${formatTimeAgo(latestBskyMs, nowMs)}` : 'No recent activity',
      detail: `${posts30d} posts & ${likes30d} likes in recent sample across ${activeDayKeys.size} active day${activeDayKeys.size === 1 ? '' : 's'}.`,
    },
    {
      id: 'bsky-engagement',
      label: 'Conversation & Community',
      points: b3Points,
      maxPoints: 20,
      metric: `${formatCompact(followersCount)} followers · ${repliesCount}/${recentPosts.length || 0} replies`,
      detail: 'Balances genuine conversations (replies, rich posts) with healthy follower/following connections.',
    },
    {
      id: 'bsky-creations',
      label: 'Profile & Creations',
      points: b4Points,
      maxPoints: 15,
      metric: `${feedsCount} feeds · ${listsCount} lists · ${starterPacksCount} packs`,
      detail: 'Rewards a complete profile plus creating custom feeds, lists, starter packs, or labelers.',
    },
    {
      id: 'bsky-alt-text',
      label: 'Alt-Text Accessibility',
      points: b5Points,
      maxPoints: 10,
      metric: altTextRating.label,
      detail: 'Inspired by cred.blue’s Alt Text Rating — checks image descriptions in recent posts.',
    },
    {
      id: 'bsky-longevity',
      label: 'Bluesky Longevity',
      points: b6Points,
      maxPoints: 10,
      metric: bskyCreatedAt ? formatAccountAge(bskyCreatedAt, nowMs) : 'No Bluesky profile',
      detail: 'How long this Bluesky account has been part of the sky.',
    },
  ];

  const blueskyScore = clamp(
    blueskyFactors.reduce((sum, f) => sum + f.points, 0),
    0,
    100,
  );

  // =========================================================================
  // PART 2: ATPROTO ACTIVITY SCORE (0–100 points)
  // =========================================================================
  const handle = String(data.handle || '').toLowerCase();
  const did = String(data.did || '');
  const didMethod = did.startsWith('did:web:') ? 'did:web' : did.startsWith('did:plc:') ? 'did:plc' : 'unknown';
  const isCustomDomain = Boolean(handle && !handle.endsWith('.bsky.social'));
  const handleIsCorrect = data.repoDescription?.handleIsCorrect ?? (didDoc ? true : false);

  // PDS Sovereignty analysis
  let pdsHost = 'Unknown PDS';
  let isIndependentPds = false;
  if (data.pdsEndpoint) {
    try {
      pdsHost = new URL(data.pdsEndpoint).hostname;
      isIndependentPds =
        !pdsHost.endsWith('.host.bsky.network') &&
        pdsHost !== 'bsky.social' &&
        !pdsHost.endsWith('.bsky.network');
    } catch {
      pdsHost = data.pdsEndpoint;
    }
  }

  // Factor A1: Atmosphere App Diversity — Non-Bluesky Apps (0–32)
  const nonBskyAppCount = atmosphereApps.length;
  const a1Points = Math.round(logScale(nonBskyAppCount, 12, 32));

  // Factor A2: Repository Lexicon Breadth (0–18)
  const totalCollections = collections.length;
  const a2Points = totalCollections > 0
    ? Math.round(logScale(totalCollections, 40, 18))
    : data.pdsFallbackUsed && profile
      ? 5 // Fair estimate when PDS CORS blocked describeRepo but Bluesky repo clearly exists
      : 0;

  // Factor A3: Recent Non-Bluesky ATProto Activity (0–18)
  const probedRecordsFlat = nonBskySamples.flatMap((s) => s.records);
  const latestNonBskyMs = findLatestRecordMs(probedRecordsFlat, nowMs);
  let a3Points = 0;

  // Annotate probed apps with latest timestamps for the UI badge shelf
  const probedCollectionLatest = new Map();
  for (const sample of nonBskySamples) {
    const ms = findLatestRecordMs(sample.records, nowMs);
    probedCollectionLatest.set(sample.collection, {
      count: sample.records.length,
      latestMs: ms,
    });
  }

  if (nonBskySamples.length > 0) {
    // Points for confirmed records in non-Bluesky collections + recency
    const volumePts = Math.round(logScale(probedRecordsFlat.length, 12, 8));
    let nonBskyRecencyPts = 3; // Baseline for confirmed non-Bluesky records even without createdAt field
    if (latestNonBskyMs !== null) {
      const daysAgo = (nowMs - latestNonBskyMs) / 86_400_000;
      if (daysAgo <= 7) nonBskyRecencyPts = 10;
      else if (daysAgo <= 30) nonBskyRecencyPts = 8;
      else if (daysAgo <= 90) nonBskyRecencyPts = 6;
      else if (daysAgo <= 180) nonBskyRecencyPts = 4;
      else nonBskyRecencyPts = 3;
    }
    a3Points = clamp(volumePts + nonBskyRecencyPts, 0, 18);
  } else if (otherCollections.length > 0) {
    // Has non-Bluesky collections even if probe returned empty/unreadable
    a3Points = 4;
  } else if (hasRecentBsky && totalCollections > 0) {
    // Active PDS repo commits (Bluesky only) gets small protocol liveness baseline
    a3Points = 3;
  }

  // Factor A4: Decentralized Identity Ownership (0–16)
  let a4Points = 0;
  if (isCustomDomain) a4Points += 10;
  if (handleIsCorrect) a4Points += 4;
  if (didDoc && Array.isArray(didDoc.verificationMethod) && didDoc.verificationMethod.length > 0) {
    a4Points += 2;
  } else if (didMethod === 'did:web') {
    a4Points += 2;
  }
  a4Points = clamp(a4Points, 0, 16);

  // Factor A5: PDS Sovereignty & Hosting (0–10)
  let a5Points = 0;
  if (data.pdsEndpoint) {
    a5Points = isIndependentPds ? 10 : 4;
  }

  // Factor A6: DID History & Protocol Stewardship (0–6)
  const didCreatedAt = plcCreatedAt || earliestCreatedAt;
  const didAgeDays = didCreatedAt ? Math.max(0, (nowMs - parseTimestampMs(didCreatedAt)) / 86_400_000) : 0;
  const plcOpsCount = plcAuditLog ? plcAuditLog.length : 0;
  let a6Points = 0;
  if (didMethod === 'did:web') {
    a6Points = 6; // Self-hosted did:web demonstrates full protocol stewardship
  } else {
    const agePts = logScale(didAgeDays, 730, 4);
    const opsPts = plcOpsCount >= 3 ? 2 : plcOpsCount >= 2 ? 1 : 0;
    a6Points = clamp(Math.round(agePts + opsPts), 0, 6);
  }

  const atprotoFactors = [
    {
      id: 'at-apps',
      label: 'Atmosphere App Diversity',
      points: a1Points,
      maxPoints: 32,
      metric:
        nonBskyAppCount > 0
          ? `${nonBskyAppCount} non-Bluesky app${nonBskyAppCount === 1 ? '' : 's'}`
          : 'Bluesky only so far',
      detail: 'Distinct ATProto apps beyond Bluesky found in your PDS repository (Leaflet, Tangled, Grain, Streamplace, etc.).',
    },
    {
      id: 'at-collections',
      label: 'Repository Lexicon Breadth',
      points: a2Points,
      maxPoints: 18,
      metric: `${totalCollections} collection${totalCollections === 1 ? '' : 's'}`,
      detail: `Unique lexicon record types stored in your repo (${blueskyCollections.length} Bluesky, ${otherCollections.length} Atmosphere).`,
    },
    {
      id: 'at-recent',
      label: 'Recent ATProto Activity',
      points: a3Points,
      maxPoints: 18,
      metric: latestNonBskyMs
        ? `Active ${formatTimeAgo(latestNonBskyMs, nowMs)}`
        : nonBskySamples.length > 0
          ? `${probedRecordsFlat.length} sampled records`
          : 'No non-Bluesky records yet',
      detail: 'Samples recent commits across non-Bluesky Atmosphere collections directly from your PDS.',
    },
    {
      id: 'at-identity',
      label: 'Identity Ownership',
      points: a4Points,
      maxPoints: 16,
      metric: isCustomDomain ? `Custom domain (${didMethod})` : `Default handle (${didMethod})`,
      detail: 'Checks custom domain handle ownership, bidirectional handle verification, and DID keys.',
    },
    {
      id: 'at-pds',
      label: 'PDS Sovereignty',
      points: a5Points,
      maxPoints: 10,
      metric: isIndependentPds ? `Independent (${pdsHost})` : pdsHost,
      detail: 'Self-hosted or independent community Personal Data Servers earn full sovereignty points.',
    },
    {
      id: 'at-stewardship',
      label: 'DID History & Stewardship',
      points: a6Points,
      maxPoints: 6,
      metric:
        didMethod === 'did:web'
          ? 'Self-managed did:web'
          : `${plcOpsCount || 1} PLC op${plcOpsCount === 1 ? '' : 's'} · ${formatAccountAge(didCreatedAt, nowMs)}`,
      detail: 'Longevity of your decentralized identifier plus handle updates, key rotations, or PDS migrations.',
    },
  ];

  const atprotoScore = clamp(
    atprotoFactors.reduce((sum, f) => sum + f.points, 0),
    0,
    100,
  );

  // =========================================================================
  // OVERALL 50/50 BLEND (0–100) + FLYING LEVEL + ACHIEVEMENTS
  // =========================================================================
  const exactAverage = (blueskyScore + atprotoScore) / 2;
  const overallScore = clamp(Math.round(exactAverage), 0, 100);
  const level = getLevelForScore(overallScore);
  const tier = getScoreTier(overallScore);
  const protocolBalance = computeProtocolBalance(blueskyScore, atprotoScore);

  const ageDays = earliestCreatedAt
    ? Math.max(0, (nowMs - (parseTimestampMs(earliestCreatedAt) ?? nowMs)) / 86_400_000)
    : 0;

  const hasStoredActorRecord =
    Boolean(data.storedActorRecord) || collections.includes('cool.myatproto.actor');

  const achievements = evaluateAchievements(
    {
      postsCount,
      repliesCount,
      altTextRating,
      creationsTotal,
      verified: profile?.verification?.verifiedStatus === 'valid',
      ageDays,
      isCustomDomain,
      handleIsCorrect,
      nonBskyAppCount,
      totalCollections,
      isIndependentPds,
      didMethod,
      plcOpsCount,
      blueskyScore,
      atprotoScore,
      overallScore,
      hasStoredActorRecord,
      storedRecord: data.storedActorRecord || null,
    },
    new Date(nowMs).toISOString(),
  );

  // Friendly, actionable Next Adventure tips (max 3)
  const tips = [];
  if (!isCustomDomain) {
    tips.push({
      emoji: '🌐',
      title: 'Claim a custom domain handle',
      text: 'Using your own domain as your Atmosphere handle proves identity ownership and adds +10 ATProto points.',
    });
  }
  if (nonBskyAppCount < 3) {
    tips.push({
      emoji: '🪐',
      title: 'Explore another Atmosphere app',
      text: 'Your Bluesky login works across open ATProto apps like Leaflet (writing), Grain (photos), Tangled (git), or Smoke Signal (events)!',
    });
  }
  if (altTextRating.totalImages > 0 && altTextRating.percentage < 85) {
    tips.push({
      emoji: '♿',
      title: 'Boost your Alt-Text Rating',
      text: `You’re at ${altTextRating.percentage}% alt text on recent photos — adding short descriptions helps everyone enjoy your posts.`,
    });
  }
  if (!isIndependentPds && tips.length < 3 && atprotoScore >= 45) {
    tips.push({
      emoji: '🛰️',
      title: 'Try an independent PDS',
      text: 'Migrating to a self-hosted or community PDS unlocks full PDS Sovereignty points while keeping all your posts and followers.',
    });
  }
  if (creationsTotal === 0 && tips.length < 3) {
    tips.push({
      emoji: '✨',
      title: 'Curate a Starter Pack or List',
      text: 'Sharing a favorite-accounts list or starter pack helps newcomers discover great people on Bluesky.',
    });
  }
  if (tips.length === 0) {
    tips.push({
      emoji: '🎉',
      title: 'You’re an Atmosphere trailblazer!',
      text: 'Strong Bluesky community habits and deep ATProto roots — share your score card and invite friends to check theirs.',
    });
  }

  return {
    overallScore,
    exactAverage,
    blueskyScore,
    atprotoScore,
    level,
    tier,
    achievements,
    storedRecord: data.storedActorRecord || null,
    storedRecordUri: data.storedActorRecordUri || null,
    protocolBalance,
    altTextRating,
    blueskyFactors,
    atprotoFactors,
    atmosphereApps: atmosphereApps.map((app) => {
      let latestMs = null;
      for (const col of app.collections) {
        const probe = probedCollectionLatest.get(col);
        if (probe?.latestMs && (latestMs === null || probe.latestMs > latestMs)) {
          latestMs = probe.latestMs;
        }
      }
      return { ...app, latestMs };
    }),
    blueskyCollections,
    otherCollections,
    totalCollections,
    pdsInfo: {
      endpoint: data.pdsEndpoint,
      host: pdsHost,
      isIndependent: isIndependentPds,
      fallbackUsed: Boolean(data.pdsFallbackUsed),
    },
    identityInfo: {
      did,
      didMethod,
      handle,
      displayName: profile?.displayName?.trim() || handle,
      avatar: profile?.avatar || null,
      description: profile?.description?.trim() || '',
      verified: profile?.verification?.verifiedStatus === 'valid',
      isCustomDomain,
      handleIsCorrect: Boolean(handleIsCorrect),
      createdAt: earliestCreatedAt,
      accountAge: formatAccountAge(earliestCreatedAt, nowMs),
      plcOpsCount,
      postsCount,
      followersCount,
      followsCount,
    },
    tips: tips.slice(0, 3),
    warnings: Array.isArray(data.warnings) ? data.warnings : [],
    fetchedAt: data.fetchedAt || new Date(nowMs).toISOString(),
    fetchDurationMs: data.fetchDurationMs || 0,
  };
}
