/**
 * 10 Flying-Creature Levels (0–100 in 10-point bands), cute chibi SVG mascots,
 * collectible Achievements, and `cool.myatproto.actor` lexicon record builder.
 */

export const LEXICON_COLLECTION = 'cool.myatproto.actor';
export const LEXICON_RKEY = 'self';

export const LEVELS = [
  {
    tier: 1,
    id: 'grasshopper',
    name: 'Grasshopper',
    bandLabel: '0–10',
    minScore: 0,
    maxScore: 10,
    emoji: '🦗',
    badgeColor: '#3f7d20',
    tagline: 'Little spring-loaded hops into the big blue Atmosphere!',
  },
  {
    tier: 2,
    id: 'flying-fish',
    name: 'Flying Fish',
    bandLabel: '10–20',
    minScore: 10,
    maxScore: 20,
    emoji: '🐟',
    badgeColor: '#0284c7',
    tagline: 'Skimming sparkling waves and catching your first updrafts!',
  },
  {
    tier: 3,
    id: 'flying-squirrel',
    name: 'Flying Squirrel',
    bandLabel: '20–30',
    minScore: 20,
    maxScore: 30,
    emoji: '🐿️',
    badgeColor: '#b45309',
    tagline: 'Cozy tree-to-tree gliders exploring friendly branches of the sky.',
  },
  {
    tier: 4,
    id: 'hummingbird',
    name: 'Hummingbird',
    bandLabel: '30–40',
    minScore: 30,
    maxScore: 40,
    emoji: '🐦',
    badgeColor: '#0d9488',
    tagline: 'Zipping fast with bright feathers and sweet social energy!',
  },
  {
    tier: 5,
    id: 'sparrow',
    name: 'Sparrow',
    bandLabel: '40–50',
    minScore: 40,
    maxScore: 50,
    emoji: '🐤',
    badgeColor: '#c2410c',
    tagline: 'Cheerful neighborhood regular chirping across the timelines.',
  },
  {
    tier: 6,
    id: 'stork',
    name: 'Stork',
    bandLabel: '50–60',
    minScore: 50,
    maxScore: 60,
    emoji: '🪶',
    badgeColor: '#be185d',
    tagline: 'Steady wingbeats delivering great posts across the open sky!',
  },
  {
    tier: 7,
    id: 'condor',
    name: 'Condor',
    bandLabel: '60–70',
    minScore: 60,
    maxScore: 70,
    emoji: '🦅',
    badgeColor: '#7c2d12',
    tagline: 'Riding wide Atmosphere thermals with effortless altitude.',
  },
  {
    tier: 8,
    id: 'whooper-swan',
    name: 'Whooper Swan',
    bandLabel: '70–80',
    minScore: 70,
    maxScore: 80,
    emoji: '🦢',
    badgeColor: '#0369a1',
    tagline: 'Graceful high-altitude voyager gliding across open protocols!',
  },
  {
    tier: 9,
    id: 'crane',
    name: 'Crane',
    bandLabel: '80–90',
    minScore: 80,
    maxScore: 90,
    emoji: '🕊️',
    badgeColor: '#6d28d9',
    tagline: 'Radiant sky navigator uniting Bluesky and the broader ATProto!',
  },
  {
    tier: 10,
    id: 'space-goose',
    name: 'Space Goose',
    bandLabel: '90–100',
    minScore: 90,
    maxScore: 100,
    emoji: '🪿',
    badgeColor: '#047857',
    tagline: 'HONK! Orbiting the entire open Atmosphere in full astro-feather glory!',
  },
];

/**
 * Returns the flying level for any 0–100 score.
 * Bands: 0–9 -> tier 1, 10–19 -> tier 2, ..., 80–89 -> tier 9, 90–100 -> tier 10.
 * @param {number} score
 */
export function getLevelForScore(score) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const index = clamped >= 90 ? 9 : Math.floor(clamped / 10);
  return LEVELS[index];
}

export const ACHIEVEMENT_CATALOG = [
  {
    id: 'first-flight',
    name: 'First Flight',
    emoji: '🐣',
    category: 'bluesky',
    description: 'Published your first post on Bluesky.',
  },
  {
    id: 'chatterbox',
    name: 'Sky Conversationalist',
    emoji: '💬',
    category: 'bluesky',
    description: 'Active in conversations with 3+ replies in recent posts.',
  },
  {
    id: 'prolific-chirper',
    name: 'Thousand Chirps',
    emoji: '📣',
    category: 'bluesky',
    description: 'Shared 1,000 or more posts on Bluesky.',
  },
  {
    id: 'alt-text-hero',
    name: 'Alt-Text Champion',
    emoji: '♿',
    category: 'bluesky',
    description: '90%+ alt-text coverage on recent images.',
  },
  {
    id: 'community-weaver',
    name: 'Community Weaver',
    emoji: '🧺',
    category: 'bluesky',
    description: 'Created a custom feed, list, starter pack, or labeler.',
  },
  {
    id: 'verified-feathers',
    name: 'Verified Feathers',
    emoji: '✨',
    category: 'bluesky',
    description: 'Holds a verified Bluesky checkmark.',
  },
  {
    id: 'sky-elder',
    name: 'Early Sky Pioneer',
    emoji: '🕰️',
    category: 'atmosphere',
    description: 'Part of the ATProto skies for 2+ years.',
  },
  {
    id: 'domain-owner',
    name: 'Own Your Nest',
    emoji: '🌐',
    category: 'atproto',
    description: 'Uses a verified custom domain handle.',
  },
  {
    id: 'atmosphere-hopper',
    name: 'Atmosphere Hopper',
    emoji: '🪐',
    category: 'atproto',
    description: 'Active across 3+ non-Bluesky ATProto apps.',
  },
  {
    id: 'lexicon-collector',
    name: 'Lexicon Collector',
    emoji: '📚',
    category: 'atproto',
    description: 'Stores 20+ unique lexicon collections in their PDS repo.',
  },
  {
    id: 'pds-captain',
    name: 'Self-Hosted Captain',
    emoji: '🛰️',
    category: 'atproto',
    description: 'Flies from an independent or self-hosted PDS.',
  },
  {
    id: 'did-voyager',
    name: 'DID Voyager',
    emoji: '🔑',
    category: 'atproto',
    description: 'Runs a self-managed did:web or 3+ PLC stewardship updates.',
  },
  {
    id: 'balanced-wings',
    name: 'Balanced Wings',
    emoji: '⚖️',
    category: 'atmosphere',
    description: 'Scored 60+ on both Bluesky and ATProto within 15 points.',
  },
  {
    id: 'space-goose-club',
    name: 'Space Goose Club',
    emoji: '🚀',
    category: 'atmosphere',
    description: 'Reached Level 10: Space Goose (90–100)!',
  },
  {
    id: 'record-keeper',
    name: 'On-Protocol Badge',
    emoji: '🏅',
    category: 'atproto',
    description: 'Saved a cool.myatproto.actor record right inside their PDS.',
  },
];

/**
 * Evaluates all 15 achievements for a computed score context.
 * @param {object} ctx
 * @param {string} nowIso
 */
export function evaluateAchievements(ctx, nowIso) {
  const checks = {
    'first-flight': ctx.postsCount >= 1,
    chatterbox: ctx.repliesCount >= 3,
    'prolific-chirper': ctx.postsCount >= 1000,
    'alt-text-hero': ctx.altTextRating.totalImages > 0 && ctx.altTextRating.percentage >= 90,
    'community-weaver': ctx.creationsTotal > 0,
    'verified-feathers': Boolean(ctx.verified),
    'sky-elder': ctx.ageDays >= 730,
    'domain-owner': Boolean(ctx.isCustomDomain && ctx.handleIsCorrect),
    'atmosphere-hopper': ctx.nonBskyAppCount >= 3,
    'lexicon-collector': ctx.totalCollections >= 20,
    'pds-captain': Boolean(ctx.isIndependentPds),
    'did-voyager': ctx.didMethod === 'did:web' || ctx.plcOpsCount >= 3,
    'balanced-wings':
      ctx.blueskyScore >= 60 &&
      ctx.atprotoScore >= 60 &&
      Math.abs(ctx.blueskyScore - ctx.atprotoScore) <= 15,
    'space-goose-club': ctx.overallScore >= 90,
    'record-keeper': Boolean(ctx.hasStoredActorRecord),
  };

  const prevById = new Map();
  if (Array.isArray(ctx.storedRecord?.achievements)) {
    for (const a of ctx.storedRecord.achievements) {
      if (a?.id && a?.unlockedAt) prevById.set(a.id, a.unlockedAt);
    }
  }

  const unlocked = [];
  const locked = [];

  for (const def of ACHIEVEMENT_CATALOG) {
    if (checks[def.id]) {
      unlocked.push({
        ...def,
        unlocked: true,
        unlockedAt: prevById.get(def.id) || nowIso,
      });
    } else {
      locked.push({
        ...def,
        unlocked: false,
      });
    }
  }

  return { unlocked, locked, total: ACHIEVEMENT_CATALOG.length };
}

/**
 * Builds a valid `cool.myatproto.actor` lexicon record ready for `com.atproto.repo.putRecord`.
 * Includes the on-protocol `record-keeper` achievement since the user is storing it!
 * @param {any} report
 * @param {string} [nowIso]
 */
export function buildActorRecord(report, nowIso = new Date().toISOString()) {
  const prevById = new Map();
  if (Array.isArray(report?.storedRecord?.achievements)) {
    for (const a of report.storedRecord.achievements) {
      if (a?.id && a?.unlockedAt) prevById.set(a.id, a.unlockedAt);
    }
  }

  const unlockedMap = new Map();
  for (const a of report.achievements?.unlocked || []) {
    unlockedMap.set(a.id, {
      id: a.id,
      name: a.name,
      category: a.category,
      unlockedAt: prevById.get(a.id) || a.unlockedAt || nowIso,
    });
  }

  // Saving the record automatically unlocks the On-Protocol Badge achievement!
  if (!unlockedMap.has('record-keeper')) {
    const rk = ACHIEVEMENT_CATALOG.find((a) => a.id === 'record-keeper');
    if (rk) {
      unlockedMap.set(rk.id, {
        id: rk.id,
        name: rk.name,
        category: rk.category,
        unlockedAt: prevById.get(rk.id) || nowIso,
      });
    }
  }

  return {
    $type: LEXICON_COLLECTION,
    level: {
      tier: report.level.tier,
      id: report.level.id,
      name: report.level.name,
      minScore: report.level.minScore,
      maxScore: report.level.maxScore,
    },
    overallScore: Math.round(report.overallScore),
    blueskyScore: Math.round(report.blueskyScore),
    atprotoScore: Math.round(report.atprotoScore),
    scores: {
      bluesky: (report.blueskyFactors || []).map((f) => ({
        id: f.id,
        label: f.label,
        points: Math.round(f.points),
        maxPoints: Math.round(f.maxPoints),
      })),
      atproto: (report.atprotoFactors || []).map((f) => ({
        id: f.id,
        label: f.label,
        points: Math.round(f.points),
        maxPoints: Math.round(f.maxPoints),
      })),
    },
    achievements: [...unlockedMap.values()],
    updatedAt: nowIso,
  };
}

// ============================================================================
// Cute Hand-Crafted Chibi SVG Mascots (Zero innerHTML, Safe createElementNS)
// ============================================================================

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

/**
 * Adds adorable chibi eyes, sparkles, and rosy cheeks to any creature head!
 */
function addCuteFace(svg, { cx = 60, cy = 54, eyeGap = 11, mouthY = 60, beak = null }) {
  // Rosy cheeks
  svg.append(
    svgEl('ellipse', { cx: cx - eyeGap - 4, cy: cy + 5, rx: 4.5, ry: 2.8, fill: '#fb7185', opacity: '0.55' }),
    svgEl('ellipse', { cx: cx + eyeGap + 4, cy: cy + 5, rx: 4.5, ry: 2.8, fill: '#fb7185', opacity: '0.55' }),
  );
  // Eyes with tiny white catchlight
  for (const x of [cx - eyeGap, cx + eyeGap]) {
    svg.append(
      svgEl('circle', { cx: x, cy, r: 4.2, fill: '#1e293b' }),
      svgEl('circle', { cx: x + 1.4, cy: cy - 1.4, r: 1.4, fill: '#ffffff' }),
    );
  }
  if (beak) {
    svg.append(beak);
  } else {
    svg.append(
      svgEl('path', {
        d: `M${cx - 4} ${mouthY} Q${cx} ${mouthY + 5} ${cx + 4} ${mouthY}`,
        fill: 'none',
        stroke: '#1e293b',
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
      }),
    );
  }
}

/**
 * Creates an adorable pastel chibi SVG mascot for each of the 10 flying levels.
 * @param {string} levelId
 * @param {{ size?: number }} [options]
 * @returns {SVGSVGElement}
 */
export function createMascotSvg(levelId, { size = 96 } = {}) {
  const svg = svgEl('svg', {
    viewBox: '0 0 120 120',
    width: size,
    height: size,
    'aria-hidden': 'true',
    class: 'mascot-svg',
  });

  // Soft pastel sticker circle backdrop per level
  const bgColors = {
    grasshopper: '#dcfce7',
    'flying-fish': '#e0f2fe',
    'flying-squirrel': '#fef3c7',
    hummingbird: '#ccfbf1',
    sparrow: '#ffedd5',
    stork: '#fce7f3',
    condor: '#f3e8ff',
    'whooper-swan': '#dbeafe',
    crane: '#ede9fe',
    'space-goose': '#1e1b4b',
  };

  svg.append(
    svgEl('circle', {
      cx: 60,
      cy: 60,
      r: 56,
      fill: bgColors[levelId] || '#e0f2fe',
      stroke: levelId === 'space-goose' ? '#818cf8' : '#ffffff',
      'stroke-width': 4,
    }),
  );

  // Cute tiny background sparkles
  const sparkleColor = levelId === 'space-goose' ? '#fde047' : '#ffffff';
  svg.append(
    svgEl('path', { d: 'M24 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', fill: sparkleColor, opacity: '0.85' }),
    svgEl('circle', { cx: 95, cy: 28, r: 2.5, fill: sparkleColor, opacity: '0.85' }),
    svgEl('circle', { cx: 98, cy: 84, r: 2, fill: sparkleColor, opacity: '0.7' }),
  );

  switch (levelId) {
    case 'grasshopper': {
      // Antennae + jumping legs + plump green chibi grasshopper
      svg.append(
        svgEl('path', { d: 'M46 34 Q36 18 28 24', fill: 'none', stroke: '#4d7c0f', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        svgEl('path', { d: 'M74 34 Q84 18 92 24', fill: 'none', stroke: '#4d7c0f', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        svgEl('path', { d: 'M34 74 L20 56 L28 86', fill: 'none', stroke: '#65a30d', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        svgEl('path', { d: 'M86 74 L100 56 L92 86', fill: 'none', stroke: '#65a30d', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        svgEl('ellipse', { cx: 60, cy: 74, rx: 22, ry: 20, fill: '#84cc16' }),
        svgEl('ellipse', { cx: 60, cy: 79, rx: 14, ry: 11, fill: '#bef264' }),
        svgEl('circle', { cx: 60, cy: 50, r: 21, fill: '#84cc16' }),
      );
      addCuteFace(svg, { cx: 60, cy: 49, eyeGap: 9, mouthY: 56 });
      break;
    }

    case 'flying-fish': {
      // Bubbly blue chibi fish with wide wing-fins
      svg.append(
        svgEl('path', { d: 'M20 58 Q30 34 52 54 Z', fill: '#38bdf8' }),
        svgEl('path', { d: 'M100 58 Q90 34 68 54 Z', fill: '#38bdf8' }),
        svgEl('path', { d: 'M48 88 L60 76 L72 88 Q60 95 48 88 Z', fill: '#0284c7' }),
        svgEl('ellipse', { cx: 60, cy: 60, rx: 26, ry: 22, fill: '#0ea5e9' }),
        svgEl('ellipse', { cx: 60, cy: 67, rx: 19, ry: 12, fill: '#bae6fd' }),
        svgEl('circle', { cx: 88, cy: 40, r: 3.5, fill: '#7dd3fc' }),
      );
      addCuteFace(svg, { cx: 60, cy: 56, eyeGap: 10, mouthY: 63 });
      break;
    }

    case 'flying-squirrel': {
      // Fluffy cinnamon squirrel gliding with outstretched patagium & big tail
      svg.append(
        svgEl('ellipse', { cx: 84, cy: 72, rx: 18, ry: 24, fill: '#d97706', transform: 'rotate(20 84 72)' }),
        svgEl('path', { d: 'M24 58 Q60 40 96 58 Q88 86 60 88 Q32 86 24 58 Z', fill: '#f59e0b' }),
        svgEl('ellipse', { cx: 60, cy: 70, rx: 18, ry: 16, fill: '#fef3c7' }),
        svgEl('circle', { cx: 44, cy: 36, r: 9, fill: '#d97706' }),
        svgEl('circle', { cx: 76, cy: 36, r: 9, fill: '#d97706' }),
        svgEl('circle', { cx: 44, cy: 36, r: 5, fill: '#fde68a' }),
        svgEl('circle', { cx: 76, cy: 36, r: 5, fill: '#fde68a' }),
        svgEl('circle', { cx: 60, cy: 52, r: 22, fill: '#f59e0b' }),
        svgEl('ellipse', { cx: 60, cy: 58, rx: 15, ry: 11, fill: '#fef3c7' }),
      );
      addCuteFace(svg, { cx: 60, cy: 51, eyeGap: 9, mouthY: 57 });
      svg.append(svgEl('circle', { cx: 60, cy: 54, r: 2.5, fill: '#78350f' }));
      break;
    }

    case 'hummingbird': {
      // Iridescent teal & ruby-throated hummingbird with zippy wings
      svg.append(
        svgEl('ellipse', { cx: 30, cy: 52, rx: 16, ry: 8, fill: '#2dd4bf', transform: 'rotate(-25 30 52)' }),
        svgEl('ellipse', { cx: 90, cy: 52, rx: 16, ry: 8, fill: '#2dd4bf', transform: 'rotate(25 90 52)' }),
        svgEl('circle', { cx: 60, cy: 62, r: 24, fill: '#14b8a6' }),
        svgEl('ellipse', { cx: 60, cy: 71, rx: 13, ry: 10, fill: '#fb7185' }),
      );
      addCuteFace(svg, {
        cx: 60,
        cy: 56,
        eyeGap: 9,
        beak: svgEl('path', { d: 'M57 60 L60 72 L63 60 Z', fill: '#f59e0b' }),
      });
      break;
    }

    case 'sparrow': {
      // Round cozy chubby brown/cream sparrow
      svg.append(
        svgEl('ellipse', { cx: 32, cy: 68, rx: 12, ry: 17, fill: '#92400e', transform: 'rotate(20 32 68)' }),
        svgEl('ellipse', { cx: 88, cy: 68, rx: 12, ry: 17, fill: '#92400e', transform: 'rotate(-20 88 68)' }),
        svgEl('circle', { cx: 60, cy: 62, r: 28, fill: '#b45309' }),
        svgEl('ellipse', { cx: 60, cy: 72, rx: 20, ry: 16, fill: '#fef3c7' }),
        svgEl('path', { d: 'M46 36 Q60 28 74 36 Q60 44 46 36 Z', fill: '#78350f' }),
      );
      addCuteFace(svg, {
        cx: 60,
        cy: 55,
        eyeGap: 10,
        beak: svgEl('polygon', { points: '55,60 65,60 60,67', fill: '#f59e0b' }),
      });
      break;
    }

    case 'stork': {
      // Cute white stork with charcoal wingtips and coral bill
      svg.append(
        svgEl('path', { d: 'M20 56 Q34 38 50 62 Q34 74 20 56 Z', fill: '#334155' }),
        svgEl('path', { d: 'M100 56 Q86 38 70 62 Q86 74 100 56 Z', fill: '#334155' }),
        svgEl('ellipse', { cx: 60, cy: 74, rx: 22, ry: 20, fill: '#ffffff', stroke: '#cbd5e1', 'stroke-width': 2 }),
        svgEl('circle', { cx: 60, cy: 48, r: 19, fill: '#ffffff', stroke: '#cbd5e1', 'stroke-width': 2 }),
      );
      addCuteFace(svg, {
        cx: 60,
        cy: 47,
        eyeGap: 8,
        beak: svgEl('polygon', { points: '55,52 65,52 60,69', fill: '#f43f5e' }),
      });
      break;
    }

    case 'condor': {
      // Regal fluffy-collar cute condor with wide soaring wings
      svg.append(
        svgEl('path', { d: 'M14 54 Q34 32 54 62 Q32 76 14 54 Z', fill: '#312e81' }),
        svgEl('path', { d: 'M106 54 Q86 32 66 62 Q88 76 106 54 Z', fill: '#312e81' }),
        svgEl('ellipse', { cx: 60, cy: 76, rx: 22, ry: 18, fill: '#1e1b4b' }),
        // Fluffy white neck ruff
        svgEl('circle', { cx: 48, cy: 66, r: 9, fill: '#f8fafc' }),
        svgEl('circle', { cx: 60, cy: 68, r: 10, fill: '#f8fafc' }),
        svgEl('circle', { cx: 72, cy: 66, r: 9, fill: '#f8fafc' }),
        svgEl('circle', { cx: 60, cy: 48, r: 18, fill: '#f472b6' }),
        svgEl('path', { d: 'M53 31 Q60 22 67 31 Z', fill: '#ec4899' }),
      );
      addCuteFace(svg, {
        cx: 60,
        cy: 48,
        eyeGap: 8,
        beak: svgEl('path', { d: 'M55 53 Q60 63 65 53 Z', fill: '#fbbf24' }),
      });
      break;
    }

    case 'whooper-swan': {
      // Snowy white swan with iconic golden-yellow & black bill
      svg.append(
        svgEl('path', { d: 'M18 68 Q34 42 54 70 Q34 86 18 68 Z', fill: '#f8fafc', stroke: '#93c5fd', 'stroke-width': 2 }),
        svgEl('path', { d: 'M102 68 Q86 42 66 70 Q86 86 102 68 Z', fill: '#f8fafc', stroke: '#93c5fd', 'stroke-width': 2 }),
        svgEl('ellipse', { cx: 60, cy: 78, rx: 25, ry: 18, fill: '#ffffff', stroke: '#93c5fd', 'stroke-width': 2 }),
        svgEl('rect', { x: 52, y: 46, width: 16, height: 28, rx: 8, fill: '#ffffff' }),
        svgEl('circle', { cx: 60, cy: 44, r: 18, fill: '#ffffff', stroke: '#93c5fd', 'stroke-width': 2 }),
      );
      const swanBeak = svgEl('g');
      swanBeak.append(
        svgEl('polygon', { points: '54,48 66,48 60,59', fill: '#facc15' }),
        svgEl('polygon', { points: '57,54 63,54 60,59', fill: '#1e293b' }),
      );
      addCuteFace(svg, { cx: 60, cy: 43, eyeGap: 8, beak: swanBeak });
      break;
    }

    case 'crane': {
      // Elegant red-crowned crane with outstretched snowy wings & crimson crown
      svg.append(
        svgEl('path', { d: 'M14 52 Q36 28 54 60 Q32 76 14 52 Z', fill: '#ffffff', stroke: '#a78bfa', 'stroke-width': 2 }),
        svgEl('path', { d: 'M106 52 Q84 28 66 60 Q88 76 106 52 Z', fill: '#ffffff', stroke: '#a78bfa', 'stroke-width': 2 }),
        svgEl('ellipse', { cx: 60, cy: 76, rx: 21, ry: 19, fill: '#ffffff', stroke: '#a78bfa', 'stroke-width': 2 }),
        svgEl('rect', { x: 54, y: 48, width: 12, height: 22, rx: 6, fill: '#1e293b' }),
        svgEl('circle', { cx: 60, cy: 44, r: 17, fill: '#ffffff', stroke: '#a78bfa', 'stroke-width': 2 }),
        // Signature crimson crown!
        svgEl('ellipse', { cx: 60, cy: 30, rx: 8, ry: 4.5, fill: '#e11d48' }),
      );
      addCuteFace(svg, {
        cx: 60,
        cy: 44,
        eyeGap: 8,
        beak: svgEl('polygon', { points: '56,49 64,49 60,61', fill: '#fbbf24' }),
      });
      break;
    }

    case 'space-goose':
    default: {
      // LEVEL 10: ADORABLE GOOSE IN A SPACE SUIT!! 🚀🪿
      // Tiny floating planet & stars in cosmic backdrop
      svg.append(
        svgEl('circle', { cx: 24, cy: 86, r: 5, fill: '#38bdf8', opacity: '0.8' }),
        svgEl('ellipse', { cx: 24, cy: 86, rx: 9, ry: 2.5, fill: 'none', stroke: '#fde047', 'stroke-width': 1.5, transform: 'rotate(-20 24 86)' }),
        // Space suit torso (white & sky-blue with gold chest patch)
        svgEl('path', {
          d: 'M34 98 C34 74 44 68 60 68 C76 68 86 74 86 98 Z',
          fill: '#f8fafc',
          stroke: '#94a3b8',
          'stroke-width': 2.5,
        }),
        // Cute little space-suit wings waving!
        svgEl('ellipse', { cx: 30, cy: 82, rx: 10, ry: 6, fill: '#e2e8f0', stroke: '#94a3b8', 'stroke-width': 2, transform: 'rotate(-30 30 82)' }),
        svgEl('ellipse', { cx: 90, cy: 82, rx: 10, ry: 6, fill: '#e2e8f0', stroke: '#94a3b8', 'stroke-width': 2, transform: 'rotate(30 90 82)' }),
        // Suit collar ring + mission patch
        svgEl('rect', { x: 42, y: 69, width: 36, height: 7, rx: 3.5, fill: '#38bdf8' }),
        svgEl('rect', { x: 52, y: 81, width: 16, height: 10, rx: 3, fill: '#6366f1' }),
        svgEl('circle', { cx: 56, cy: 86, r: 2, fill: '#34d399' }),
        svgEl('circle', { cx: 64, cy: 86, r: 2, fill: '#fde047' }),
        // Glass space helmet bubble (back)
        svgEl('circle', {
          cx: 60,
          cy: 48,
          r: 29,
          fill: '#dbeafe',
          'fill-opacity': '0.28',
          stroke: '#93c5fd',
          'stroke-width': 3,
        }),
        // Cute chubby white goose head inside helmet!
        svgEl('circle', { cx: 60, cy: 50, r: 19, fill: '#ffffff' }),
      );
      addCuteFace(svg, {
        cx: 60,
        cy: 47,
        eyeGap: 8,
        beak: svgEl('ellipse', { cx: 60, cy: 54, rx: 7.5, ry: 4.5, fill: '#f97316' }),
      });
      // Glossy curved visor reflection on the helmet
      svg.append(
        svgEl('path', {
          d: 'M40 34 Q46 25 57 25',
          fill: 'none',
          stroke: '#ffffff',
          'stroke-width': 3.5,
          'stroke-linecap': 'round',
          opacity: '0.85',
        }),
      );
      break;
    }
  }

  return svg;
}
