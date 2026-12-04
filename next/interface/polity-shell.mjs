import {paintSecondaryCargo} from './secondary-freight-map.mjs';
import {foodRoadSummary,paintFullFoodRoad} from './food-road-display.mjs';
import {paintRivalWorkSite,workSiteText} from './rival-work-site.mjs';
// AEON D3 Rival Realms, Territory & Agreements — Map-First Shell Wrapper (wraps mountRegionShell, zero simulation rules)

import { paintEmptySettlement, paintSettlementFootprint, routeCargoWidth, settlementShieldRadius, worldTileToScreen } from './depth-shell.mjs';
import { mountRegionShell } from './region-shell.mjs';
import { CLAIM_LIFETIME } from '../polity-contracts.mjs';
import { adaptNativeMultiAudit } from '../engine/campaign-rival-treaty-audit.mjs';
import { paintRecentRivalConstruction, recentConstructionSheetText } from './recent-construction.mjs';

export const POLITY_VERSION = 7;
export const POLITY_RULESET = 'aeon-polity-d3.1';
export const MAX_CLAIMS_PER_REALM = 3;

export function rivalTownSubtitle(realm, marker, town, tile, eraName) {
  const population = town.youth + town.adults + town.elders;
  const eraLabel = eraName ? ` · Era: ${eraName}` : '';
  return `${realm.name} (${marker.numeral})${eraLabel} · Pop ${population} · Focus ${capitalize(town.focus)} · (${tile.x}, ${tile.y})`;
}

export const REALM_MARKERS = Object.freeze({
  1: Object.freeze({
    id: 1,
    numeral: 'I',
    glyph: '●',
    shape: 'circle',
    lineStyle: 'solid',
    dash: [],
    stroke: '#e0ab48',
    fill: '#142737',
    text: '#fde4a4',
    role: 'Your Realm',
  }),
  2: Object.freeze({
    id: 2,
    numeral: 'II',
    glyph: '◆',
    shape: 'diamond',
    lineStyle: 'dashed',
    dash: [6, 3],
    stroke: '#c4a0f0',
    fill: '#281d42',
    text: '#efe4ff',
    role: 'Rival Realm',
  }),
  3: Object.freeze({
    id: 3,
    numeral: 'III',
    glyph: '▲',
    shape: 'triangle',
    lineStyle: 'dotted',
    dash: [2.5, 3],
    stroke: '#eb8c6e',
    fill: '#3c1f1a',
    text: '#ffe2d6',
    role: 'Rival Realm',
  }),
});

export const MOTIVE_LABELS = Object.freeze({
  'food-reserve': 'Food reserve',
  'productive-land': 'Productive land',
  'haul-access': 'Haul access',
  stability: 'Civic stability',
  'keep-commitment': 'Keep commitment',
  'no-viable-action': 'No viable action',
});

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export function getRealmMarker(realmId) {
  return REALM_MARKERS[realmId] || REALM_MARKERS[1];
}

export function getRealmById(polityState, realmId) {
  return polityState.realms.find((r) => r.id === realmId) || null;
}

export function getPlayerRelation(polityState, rivalId) {
  return (
    polityState.relations.find(
      (r) => (r.a === 1 && r.b === rivalId) || (r.b === 1 && r.a === rivalId)
    ) || null
  );
}

/**
 * Pure read-only formatter distinguishing authoritative Stance, active Truce remaining turns,
 * and Expired Truce (never conflating expired agreements with active commitments).
 */
export function formatRelationStatus(rel, currentTurn) {
  if (!rel) {
    return {
      stance: 'uncommitted',
      label: 'Uncommitted',
      tone: 'info',
      truceActive: false,
      truceExpired: false,
      turnsLeft: 0,
      until: 0,
    };
  }
  const turnsLeft = Math.max(0, rel.until - currentTurn);
  if (rel.stance === 'truce' && turnsLeft > 0) {
    return {
      stance: 'truce',
      label: `Truce · ${turnsLeft}t left (until T${rel.until})`,
      tone: 'ok',
      truceActive: true,
      truceExpired: false,
      turnsLeft,
      until: rel.until,
    };
  }
  if ((rel.stance === 'truce' && turnsLeft <= 0) || (rel.stance === 'uncommitted' && rel.until > 0 && rel.until <= currentTurn)) {
    return {
      stance: 'uncommitted',
      label: `Truce Expired (T${rel.until}) · Uncommitted`,
      tone: 'warn',
      truceActive: false,
      truceExpired: true,
      turnsLeft: 0,
      until: rel.until,
    };
  }
  if (rel.stance === 'rivalry') {
    return {
      stance: 'rivalry',
      label: 'Rivalry',
      tone: 'danger',
      truceActive: false,
      truceExpired: false,
      turnsLeft: 0,
      until: rel.until,
    };
  }
  return {
    stance: 'uncommitted',
    label: 'Uncommitted',
    tone: 'info',
    truceActive: false,
    truceExpired: false,
    turnsLeft: 0,
    until: rel.until,
  };
}

/**
 * Returns the latest recorded past PolityDecision for a realm.
 * Always presented as observed past action (committed/refused), never future hidden intent.
 */
export function getLatestObservedDecision(polityState, realmId) {
  let latest = null;
  for (const d of polityState.decisions) {
    if (d.realm !== realmId) continue;
    if (!latest || d.turn >= latest.turn) latest = d;
  }
  return latest;
}

export function getTilePolityOwnership(polityState, tileId) {
  for (const realm of polityState.realms) {
    const town = realm.state.base.towns.find((t) => t.tile === tileId);
    if (town) return { kind: 'town', realm, town, claim: null };
  }
  const claim = polityState.claims.find((c) => c.tile === tileId) || null;
  if (claim) {
    const realm = getRealmById(polityState, claim.realm);
    return { kind: 'claim', realm, town: null, claim };
  }
  return { kind: 'none', realm: null, town: null, claim: null };
}

export function claimExpiryText(claim) {
  return `Expires at Season ${claim.established + CLAIM_LIFETIME} if unsettled.`;
}

export function countRealmClaims(polityState, realmId) {
  return polityState.claims.filter((c) => c.realm === realmId).length;
}

/**
 * Single Polytopia-style actionable summary chip incorporating authoritative D3 diplomacy signals
 * without adding a dashboard or treaty spreadsheet.
 */
export function buildPolityActionableSummary(polityState, baseSummary) {
  if (baseSummary && baseSummary.tone === 'danger') return baseSummary;

  const rivals = polityState.realms.filter((r) => r.id !== 1);
  for (const rival of rivals) {
    const rel = getPlayerRelation(polityState, rival.id);
    const st = formatRelationStatus(rel, polityState.turn);
    if (st.truceExpired) {
      const m = getRealmMarker(rival.id);
      return {
        tone: 'warn',
        label: `Truce expired: ${m.glyph} ${rival.name}`,
        detail: `Truce with ${rival.name} expired at Turn ${st.until}. Tap to review diplomacy.`,
        action: { kind: 'policy', tab: 'realms' },
      };
    }
  }

  for (const rival of rivals) {
    const rel = getPlayerRelation(polityState, rival.id);
    const st = formatRelationStatus(rel, polityState.turn);
    if (st.stance === 'rivalry') {
      const m = getRealmMarker(rival.id);
      return {
        tone: 'warn',
        label: `Rivalry: ${m.glyph} ${rival.name} (T${rel ? rel.trust : 0})`,
        detail: `${rival.name} is in Rivalry (Trust ${rel ? rel.trust : 0}). Inspect borders or diplomacy.`,
        action: { kind: 'policy', tab: 'realms' },
      };
    }
  }

  return baseSummary;
}

/**
 * Map-integrated non-color territory/faction overlay:
 * - Realm 1 (Player): Solid border + Circle + I
 * - Realm 2 (Rival A): Dashed border + Diamond + II
 * - Realm 3 (Rival B): Dotted border + Triangle + III
 */
export function rivalHousingTier(town, tilePx) {
  const people = town.youth + town.adults + town.elders;
  if (!Number.isFinite(tilePx) || tilePx < 24 || !(people > 0) || !Number.isSafeInteger(town.housing) || town.housing < 10) return 0;
  return town.housing >= 16 ? 3 : 2;
}

// Keep the faction sigil inside the shield. Draw the housing tier as whole-pixel marks.
export function paintRivalHousingTier(ctx, town, tilePx, cx, cy, r, color) {
  const count = rivalHousingTier(town, tilePx);
  if (!count) return;
  const width = Math.max(1, Math.min(2, Math.floor((2*r - count + 1) / count)));
  const span = count*width + count-1;
  const left = Math.round(cx - span/2);
  const base = Math.round(cy + 3);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const height = count === 3 && i === 1 ? 8 : 6;
    ctx.rect(left + i*(width+1), base-height, width, height);
  }
  ctx.fill();
}

export function rivalTownHousingText(town) {
  return `Housing: ${town.housing} beds · ${town.adults + town.youth + town.elders} residents`;
}

// Faction dashes identify ownership. Stroke weight and a static arrow encode committed cargo without color alone.
export function paintRivalRoute(ctx, world, route, marker, camera, w, h, showDevelopment) {
  if (!route.path || route.path.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(9, 19, 28, 0.8)';
  ctx.lineWidth = Math.max(3.5, camera.tilePx * 0.14);
  ctx.beginPath();
  route.path.forEach((tid, idx) => {
    const t = world.tiles[tid];
    if (!t) return;
    const pt = worldTileToScreen(t.x + 0.5, t.y + 0.5, camera, w, h);
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.stroke();

  ctx.strokeStyle = marker.stroke;
  ctx.lineWidth = showDevelopment
    ? routeCargoWidth(camera.tilePx, route.lastShipped, route.capacity)
    : Math.max(2, camera.tilePx * 0.08);
  ctx.setLineDash(marker.dash);
  ctx.stroke();
  ctx.setLineDash([]);

  if (showDevelopment && Number.isSafeInteger(route.lastShipped) && route.lastShipped > 0 &&
      Number.isSafeInteger(route.capacity) && route.capacity > 0) {
    const mid = Math.floor((route.path.length - 1) / 2);
    const a = world.tiles[route.path[mid]];
    const b = world.tiles[route.path[mid + 1]];
    if (a && b && (a.x !== b.x || a.y !== b.y)) {
      const {x, y} = worldTileToScreen((a.x + b.x + 1) / 2, (a.y + b.y + 1) / 2, camera, w, h);
      const size = Math.max(4.5, Math.min(9, camera.tilePx * 0.33));
      if (x >= -size && x <= w + size && y >= -size && y <= h + size) {
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        paintFullFoodRoad(ctx,route,camera.tilePx,size);
        ctx.fillStyle = marker.stroke;
        ctx.strokeStyle = '#09131c';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(size * 0.7, 0);
        ctx.lineTo(-size * 0.55, -size * 0.5);
        ctx.lineTo(-size * 0.22, 0);
        ctx.lineTo(-size * 0.55, size * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// Receipt endpoints denote participants, never a route geometry. Validate once per immutable audit.
export function rivalTownExchange(audit) {
  const towns=new Map();
  if(!audit)return towns;
  try {
    const verified=adaptNativeMultiAudit(audit);
    for(const lot of verified.trades){
      if(lot.posted<=0||lot.cost<=0)continue;
      for(const [side,other,flow] of [[lot.from,lot.to,'sold'],[lot.to,lot.from,'bought']]){
        if(side.realm===1)continue;
        const key=side.realm+':'+side.town;
        const row=towns.get(key)??{bought:false,sold:false,entries:[]};
        row[flow]=true;
        row.entries.push({flow,other:other.realm,good:lot.good==='wood'?'timber':lot.good,units:lot.posted,credits:lot.cost});
        towns.set(key,row);
      }
    }
  } catch {
    // An unavailable or unrecognized audit must not imply that a trade happened.
    towns.clear();
  }
  return towns;
}

export function paintRivalExchangeBadge(ctx, row, tilePx, cx, cy, r) {
  if(!row||tilePx<24||(!row.bought&&!row.sold))return;
  const x=cx+Math.min(12,r+3), y=cy-Math.min(10,r+1);
  ctx.save();
  ctx.beginPath();ctx.fillStyle='#09131c';ctx.strokeStyle='#f4e6bb';ctx.lineWidth=1;
  ctx.roundRect(x-5,y-5,10,10,2);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.lineWidth=1.25;
  ctx.moveTo(x-2.5,y+(row.bought&&row.sold?-1.5:0));
  ctx.lineTo(x+2.5,y+(row.bought&&row.sold?-1.5:0));
  if(row.bought){ctx.moveTo(x,y-2.5);ctx.lineTo(x,y+(row.sold ? 0.5 : 2.5));}
  if(row.bought&&row.sold){ctx.moveTo(x-2.5,y+2);ctx.lineTo(x+2.5,y+2);}
  ctx.stroke();ctx.restore();
}

// Companion player-settlement endpoint map from the same verified committed audit.
export function playerTownExchange(audit) {
  const towns = new Map();
  if (!audit) return towns;
  try {
    const verified = adaptNativeMultiAudit(audit);
    for (const lot of verified.trades) {
      if (lot.posted <= 0 || lot.cost <= 0) continue;
      for (const [side, other, flow] of [[lot.from, lot.to, 'sold'], [lot.to, lot.from, 'bought']]) {
        if (side.realm !== 1) continue;
        const row = towns.get(side.town) ?? { bought: false, sold: false, entries: [] };
        row[flow] = true;
        row.entries.push({ flow, other: other.realm, good: lot.good === 'wood' ? 'timber' : lot.good, units: lot.posted, credits: lot.cost });
        towns.set(side.town, row);
      }
    }
  } catch {
    towns.clear();
  }
  return towns;
}

// Lower-right of player shield (clear of upper-right warning pip, left work marks, and bottom pill).
export function paintPlayerExchangeBadge(ctx, row, tilePx, cx, cy, r) {
  if (!row || tilePx < 24 || (!row.bought && !row.sold)) return;
  const x = cx + Math.min(13, r + 4);
  const y = cy + Math.min(5, r * 0.45);
  ctx.save();
  ctx.beginPath();
  ctx.fillStyle = '#09131c';
  ctx.strokeStyle = '#f4e6bb';
  ctx.lineWidth = 1;
  ctx.roundRect(x - 5, y - 5, 10, 10, 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.lineWidth = 1.25;
  ctx.moveTo(x - 2.5, y + (row.bought && row.sold ? -1.5 : 0));
  ctx.lineTo(x + 2.5, y + (row.bought && row.sold ? -1.5 : 0));
  if (row.bought) { ctx.moveTo(x, y - 2.5); ctx.lineTo(x, y + (row.sold ? 0.5 : 2.5)); }
  if (row.bought && row.sold) { ctx.moveTo(x - 2.5, y + 2); ctx.lineTo(x + 2.5, y + 2); }
  ctx.stroke();
  ctx.restore();
}

// Authoritative committed player-rival agreement status only (never infers rival-to-rival pairs).
export function rivalAgreementBadgeState(polityState, realmId) {
  if (!polityState || realmId === 1) return null;
  const st = formatRelationStatus(getPlayerRelation(polityState, realmId), polityState.turn);
  return st.truceActive ? 'active' : st.truceExpired ? 'expired' : null;
}

// Upper-left mirror of paintRivalExchangeBadge: solid border + '=' (active) vs dashed border + broken '/' (expired).
export function paintRivalAgreementBadge(ctx, agreementState, tilePx, cx, cy, r) {
  if ((agreementState !== 'active' && agreementState !== 'expired') || tilePx < 16) return;
  const x = cx - Math.min(12, r + 3);
  const y = cy - Math.min(10, r + 1);
  ctx.save();
  ctx.fillStyle = '#09131c';
  ctx.strokeStyle = agreementState === 'active' ? '#7cd69c' : '#e6b85c';
  ctx.lineWidth = 1.25;
  if (agreementState === 'expired') ctx.setLineDash([2.5, 1.5]);
  ctx.beginPath();
  ctx.roundRect(x - 5, y - 5, 10, 10, 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  if (agreementState === 'active') {
    ctx.moveTo(x - 2.8, y - 1.5); ctx.lineTo(x + 2.8, y - 1.5);
    ctx.moveTo(x - 2.8, y + 1.5); ctx.lineTo(x + 2.8, y + 1.5);
  } else {
    ctx.moveTo(x - 2.8, y); ctx.lineTo(x - 1, y);
    ctx.moveTo(x + 1, y); ctx.lineTo(x + 2.8, y);
    ctx.moveTo(x - 1.5, y + 2.6); ctx.lineTo(x + 1.5, y - 2.6);
  }
  ctx.stroke();
  ctx.restore();
}

export const RIVAL_LOW_HEALTH_THRESHOLD = 60;

// Exact persisted per-town status only (never realm averages, never inferred clinic recovery).
// Distinguishes active hunger from low health (< 60) without hunger; hides empty and healthy towns.
export function rivalTownWellbeingState(town) {
  if (!town) return null;
  const pop = (town.youth || 0) + (town.adults || 0) + (town.elders || 0);
  if (!(pop > 0)) return null;
  if (Array.isArray(town.warnings) && town.warnings.includes('hunger')) return 'hunger';
  if (Number.isFinite(town.health) && town.health < RIVAL_LOW_HEALTH_THRESHOLD) return 'low-health';
  return null;
}

export function rivalTownWellbeingText(town) {
  const state = rivalTownWellbeingState(town);
  if (state === 'hunger') return `Wellbeing: Hungry now · Health ${town.health}. Map: triangle !.`;
  if (state === 'low-health') return `Wellbeing: Low health (no hunger) · Health ${town.health}. Map: dashed circle v.`;
  return null;
}

// Lower-right of rival shield (clears shield, top roofs, upper-left treaty, upper-right trade, bottom pill).
// Non-color distinction: solid triangle + '!' (hungry now) vs dashed circle + 'v' (low health without hunger).
export function paintRivalWellbeingBadge(ctx, wellbeingState, tilePx, cx, cy, r) {
  if ((wellbeingState !== 'hunger' && wellbeingState !== 'low-health') || tilePx < 24) return;
  const x = cx + r * 1.15 + 3.5;
  const y = cy + Math.min(5, r * 0.35);
  ctx.save();
  ctx.fillStyle = '#09131c';
  ctx.lineWidth = 1.25;
  if (wellbeingState === 'hunger') {
    ctx.strokeStyle = '#e45b4d';
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y + 4.5);
    ctx.lineTo(x - 5, y + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 2.2); ctx.lineTo(x, y + 0.8);
    ctx.moveTo(x, y + 2.3); ctx.lineTo(x, y + 3.1);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#e6b85c';
    ctx.setLineDash([2.5, 1.5]);
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x - 2.6, y - 1.2); ctx.lineTo(x, y + 2); ctx.lineTo(x + 2.6, y - 1.2);
    ctx.stroke();
  }
  ctx.restore();
}


// Match player settlement geometry without replacing the rival's non-color ownership shield.
export function paintRivalSettlementDevelopment(ctx, cx, cy, radius, tilePx, town, marker, enabled, earnedLocalBuild = false) {
  if (!enabled || tilePx < 24) return;
  ctx.save();
  const roofY = cy - radius * 1.65;
  const roofScale = Math.max(7, radius * 0.85);
  if (town.adults + town.youth + town.elders === 0) {
    paintEmptySettlement(ctx, cx, roofY, roofScale);
  } else {
    ctx.fillStyle = marker.text;
    paintSettlementFootprint(ctx, cx, roofY, roofScale, town, true);
    // A high-zoom bracket marks an independently attributed local industry-to-housing result.
    // Leave the town label, identity shield and trade badge in their existing lanes.
    if (earnedLocalBuild && tilePx >= 36) {
      const x = roofScale * .93, y = roofScale * .52, tip = roofScale * .21;
      ctx.strokeStyle = marker.text;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      for (const sign of [-1, 1]) {
        ctx.moveTo(cx + sign * (x-tip), roofY-y);
        ctx.lineTo(cx + sign * x, roofY-y);
        ctx.lineTo(cx + sign * x, roofY+y);
        ctx.lineTo(cx + sign * (x-tip), roofY+y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export const RIVAL_ERA_MIN_TILE_PX = 24;

// Authoritative historical era reached by a rival realm (never inferred from stock/tech,
// or any inferred industry). Only achieved eras above Foundations return a tier.
export function rivalAchievedEraTier(era) {
  if (typeof era !== 'string') return null;
  const norm = era.trim().toLowerCase();
  if (norm === 'regional') return 'regional';
  if (norm === 'commonwealth') return 'commonwealth';
  if (norm === 'industrial') return 'industrial';
  return null;
}

// Non-color-only concentric shield bezel at detail zoom (>= 24 px/tile), drawn strictly inside
// the existing rival shield bounds so it clears roofs, treaty/exchange/wellbeing badges, and pill.
// Foundations (non-achieved): 0 strokes. Regional: 1 inner bezel. Commonwealth: 1 inner bezel + stepped flank/base notches.
export function paintRivalAchievedEra(ctx, era, tilePx, cx, cy, r, marker) {
  if (!marker || tilePx < RIVAL_ERA_MIN_TILE_PX || r < 7) return null;
  const tier = rivalAchievedEraTier(era);
  if (!tier) return null;

  const advanced=tier==='commonwealth'||tier==='industrial';
  const inset = 0.72;
  ctx.save();
  ctx.strokeStyle = tier==='industrial'?'#f5e3c6':advanced?'#f2dfa8':marker.text;
  ctx.lineWidth = advanced ? 1.25 : 1.1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  if (marker.shape === 'diamond') {
    const ir = r * 1.15 * inset;
    ctx.moveTo(cx, cy - ir);
    ctx.lineTo(cx + ir, cy);
    ctx.lineTo(cx, cy + ir);
    ctx.lineTo(cx - ir, cy);
    ctx.closePath();
    if (advanced) {
      const w = r * 0.24;
      ctx.moveTo(cx - ir, cy);
      ctx.lineTo(cx - ir - w, cy);
      ctx.moveTo(cx + ir, cy);
      ctx.lineTo(cx + ir + w, cy);
    }
  } else {
    const topY = cy - r * 1.18 * inset;
    const baseY = cy + r * 0.92 * inset;
    const halfX = r * 1.12 * inset;
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx + halfX, baseY);
    ctx.lineTo(cx - halfX, baseY);
    ctx.closePath();
    if (advanced) {
      const stepY = cy + r * 0.92 * 0.88;
      const stepHalf = r * 1.12 * 0.52;
      ctx.moveTo(cx - stepHalf, stepY);
      ctx.lineTo(cx + stepHalf, stepY);
    }
  }
  if(tier==='industrial'){
    // Two small shoulder bars, outside the numeral but inside the existing shield.
    for(const side of [-1,1]){
      const x=cx+side*r*.40;
      ctx.moveTo(x-r*.12,cy-r*.36);
      ctx.lineTo(x+r*.12,cy-r*.36);
    }
  }
  ctx.stroke();
  ctx.restore();
  return tier;
}

let activeRivalEraForWorld = null;

function drawPolityMapOverlay(ctx, polityState, camera, viewport, showDevelopment, localBuild, playerExchange, exchange, recentConstruction, workSite, secondaryFreight) {
  const world = polityState.realms[0].state.base.world;
  const { width: w, height: h } = viewport;

  // 0. Player settlement paid-exchange endpoint badges (close zoom only, immediately previous close)
  if (showDevelopment && playerExchange && playerExchange.size > 0) {
    for (const town of polityState.realms[0].state.base.towns) {
      const row = playerExchange.get(town.id);
      if (!row) continue;
      const tile = world.tiles[town.tile];
      if (!tile) continue;
      const pos = worldTileToScreen(tile.x, tile.y, camera, w, h);
      const s = pos.size;
      if (s < 24 || pos.x + s < -24 || pos.y + s < -24 || pos.x > w + 24 || pos.y > h + 24) continue;
      paintPlayerExchangeBadge(ctx, row, s, pos.x + s * 0.5, pos.y + s * 0.5, settlementShieldRadius(s, town));
    }
  }

  // 1. All realms' explicit territorial Claims (color + non-color dash & shape + Roman numeral)
  for (const claim of polityState.claims) {
    const tile = world.tiles[claim.tile];
    if (!tile) continue;
    const pos = worldTileToScreen(tile.x, tile.y, camera, w, h);
    const s = pos.size;
    if (pos.x + s < -16 || pos.y + s < -16 || pos.x > w + 16 || pos.y > h + 16) continue;
    const m = getRealmMarker(claim.realm);
    const cx = pos.x + s * 0.5;
    const cy = pos.y + s * 0.5;

    ctx.save();
    ctx.strokeStyle = m.stroke;
    ctx.lineWidth = Math.max(1.8, Math.min(3, s * 0.09));
    ctx.setLineDash(m.dash);
    ctx.strokeRect(pos.x + 2, pos.y + 2, Math.max(4, s - 4), Math.max(4, s - 4));
    ctx.setLineDash([]);

    // Non-color shape sigil inside claim
    const sr = Math.max(4.5, Math.min(9, s * 0.22));
    ctx.fillStyle = m.fill;
    ctx.strokeStyle = m.stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (m.shape === 'circle') {
      ctx.arc(cx, cy, sr, 0, Math.PI * 2);
    } else if (m.shape === 'diamond') {
      ctx.moveTo(cx, cy - sr * 1.15);
      ctx.lineTo(cx + sr * 1.15, cy);
      ctx.lineTo(cx, cy + sr * 1.15);
      ctx.lineTo(cx - sr * 1.15, cy);
      ctx.closePath();
    } else {
      ctx.moveTo(cx, cy - sr * 1.15);
      ctx.lineTo(cx + sr * 1.1, cy + sr * 0.9);
      ctx.lineTo(cx - sr * 1.1, cy + sr * 0.9);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    if (s >= 18) {
      ctx.fillStyle = m.text;
      ctx.font = `700 ${Math.max(8, Math.min(10, Math.round(s * 0.3)))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.numeral, cx, cy + 0.5);
    }
    ctx.restore();
  }

  // 2. Rival Realms (IDs 2 & 3): routes + distinct non-color town shields
  for (const realm of polityState.realms) {
    if (realm.id === 1) continue;
    const m = getRealmMarker(realm.id);
    const rBase = realm.state.base;
    const agreementState = showDevelopment ? rivalAgreementBadgeState(polityState, realm.id) : null;
    const rivalEra = showDevelopment ? activeRivalEraForWorld?.(polityState, realm.id) : undefined;

    for (const route of rBase.routes) {
      paintRivalRoute(ctx, world, route, m, camera, w, h, showDevelopment);
      const extra=showDevelopment&&camera.tilePx>=24&&secondaryFreight?.road(realm.id,route.id,polityState.turn);
      if(extra&&route.path?.length>=2){
        const mid=Math.floor((route.path.length-1)/2),a=world.tiles[route.path[mid]],b=world.tiles[route.path[mid+1]];
        if(a&&b){
          const pt=worldTileToScreen((a.x+b.x+1)/2,(a.y+b.y+1)/2,camera,w,h);
          paintSecondaryCargo(ctx,pt.x,pt.y,camera.tilePx,w,h,extra);
        }
      }
    }

    // Rival towns (Diamond for II, Triangle for III — visually unmistakable without color)
    for (const town of rBase.towns) {
      const tile = world.tiles[town.tile];
      if (!tile) continue;
      const pos = worldTileToScreen(tile.x, tile.y, camera, w, h);
      const s = pos.size;
      if (pos.x + s < -24 || pos.y + s < -24 || pos.x > w + 24 || pos.y > h + 24) continue;
      const cx = pos.x + s * 0.5;
      const cy = pos.y + s * 0.5;
      const r = settlementShieldRadius(s, town);

      ctx.save();
      ctx.fillStyle = m.fill;
      ctx.strokeStyle = m.stroke;
      ctx.lineWidth = Math.max(2, s * 0.08);
      ctx.beginPath();
      if (m.shape === 'diamond') {
        ctx.moveTo(cx, cy - r * 1.15);
        ctx.lineTo(cx + r * 1.15, cy);
        ctx.lineTo(cx, cy + r * 1.15);
        ctx.lineTo(cx - r * 1.15, cy);
        ctx.closePath();
      } else {
        ctx.moveTo(cx, cy - r * 1.18);
        ctx.lineTo(cx + r * 1.12, cy + r * 0.92);
        ctx.lineTo(cx - r * 1.12, cy + r * 0.92);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
      if (showDevelopment && rivalEra) paintRivalAchievedEra(ctx, rivalEra, s, cx, cy, r, m);

      paintRivalSettlementDevelopment(ctx, cx, cy, r, s, town, m, showDevelopment, s>=36 && Boolean(localBuild?.(realm.id,town.id,polityState.turn)));

      // Numeral inside shield
      ctx.fillStyle = m.text;
      ctx.font = `700 ${Math.max(8, Math.min(11, Math.round(r * 0.9)))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.numeral, cx, m.shape === 'triangle' ? cy + r * 0.22 : cy + 0.5);

      // Scaled name pill when legible
      if (s >= 18) {
        const townName = town.name.length > 11 ? `${town.name.slice(0, 10)}…` : town.name;
        const label = `${m.glyph} ${townName}`;
        const fontSize = Math.max(10, Math.min(12, Math.round(s * 0.32)));
        ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        const tw = ctx.measureText(label).width;
        const pw = tw + 10;
        const ph = fontSize + 5;
        const px = cx - pw / 2;
        const py = cy + r + 3;
        ctx.fillStyle = 'rgba(10, 21, 31, 0.94)';
        ctx.strokeStyle = m.stroke;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = m.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const labelY = py + ph / 2 + 0.5;
        if (showDevelopment && rivalHousingTier(town, s)) {
          const glyphWidth = ctx.measureText(m.glyph).width;
          const glyphLane = tw - ctx.measureText(townName).width;
          // Replace the repeated faction glyph; keep the pill's existing bounds and the shield sigil.
          paintRivalHousingTier(ctx, town, s, px + 5 + glyphWidth / 2, labelY, glyphWidth * .52, m.text);
          ctx.textAlign = 'left';
          ctx.fillText(townName, px + 5 + glyphLane, labelY);
        } else {
          ctx.fillText(label, cx, labelY);
        }
      }
      ctx.restore();
      if(showDevelopment&&exchange)paintRivalExchangeBadge(ctx,exchange.get(realm.id+':'+town.id),s,cx,cy,r);
      if(agreementState)paintRivalAgreementBadge(ctx,agreementState,s,cx,cy,r);
      if(showDevelopment)paintRivalWellbeingBadge(ctx,rivalTownWellbeingState(town),s,cx,cy,r);
      if(showDevelopment&&s>=32&&workSite)
        paintRivalWorkSite(ctx,workSite(realm.id,town.id,polityState.turn),cx,cy,r,s);
      if(showDevelopment&&recentConstruction)paintRecentRivalConstruction(ctx,cx,cy,r,s,town,recentConstruction(realm.id,town.id,polityState.turn),showDevelopment);
    }
  }
}

/**
 * Mount the AEON D3 Rival Realms, Territory & Agreements shell over the D2/D1 map.
 * Returns a callable teardown function (`() => void`).
 *
 * @param {HTMLElement} root
 * @param {import('../polity-contracts.mts').PolityPort} port
 * @param {{ mode?: 'live' | 'preview', previewLabel?: string }} [options]
 */
export function mountPolityShell(root, port, options = {}) {
  if (!root) throw new Error('mountPolityShell requires a root element.');
  if (
    !port ||
    typeof port.snapshot !== 'function' ||
    typeof port.submit !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountPolityShell requires a valid PolityPort (snapshot, submit, subscribe).');
  }

  let polityState = port.snapshot();
  if (
    !polityState ||
    polityState.version !== POLITY_VERSION ||
    polityState.ruleset !== POLITY_RULESET ||
    !Array.isArray(polityState.realms) ||
    !polityState.realms.find((r) => r.id === 1)
  ) {
    throw new Error(
      `mountPolityShell requires a PolityState (version === ${POLITY_VERSION}, ruleset === '${POLITY_RULESET}', realms with player id 1).`
    );
  }

  const getPlayerRealm = () => polityState.realms.find((r) => r.id === 1) || polityState.realms[0];
  let selectedRivalId = (polityState.realms.find((r) => r.id !== 1) || { id: 2 }).id;

  // Adapt PolityPort -> RegionPort for the player's realm (id: 1)
  const regionPortAdapter = {
    snapshot: () => getPlayerRealm().state,
    submit(command) {
      const res = port.submit(command);
      if (res && res.ok) {
        polityState = res.state;
        return { ok: true, state: getPlayerRealm().state };
      }
      return res;
    },
    subscribe(observer) {
      return port.subscribe((nextPolityState) => {
        if (!nextPolityState) return;
        polityState = nextPolityState;
        observer(getPlayerRealm().state);
      });
    },
  };

  function submitPolitical(command, api) {
    const res = port.submit(command);
    if (!res || !res.ok) {
      const msg = (res && res.reason) || 'Political action refused.';
      api.setInlineError(msg);
      api.announce(msg, true);
      api.syncAll();
      return res;
    }
    polityState = res.state;
    api.clearInlineError();
    if (command.type === 'mark-claim') {
      api.showToast(`Claimed tile #${command.tile} (${countRealmClaims(polityState, 1)}/${MAX_CLAIMS_PER_REALM}).`, 'ok');
    } else if (command.type === 'offer-truce') {
      const rival = getRealmById(polityState, command.realm);
      const rel = getPlayerRelation(polityState, command.realm);
      const st = formatRelationStatus(rel, polityState.turn);
      api.showToast(
        st.truceActive
          ? `Truce agreed with ${rival ? rival.name : `Realm ${command.realm}`} (${st.turnsLeft}t left).`
          : `Offered truce to ${rival ? rival.name : `Realm ${command.realm}`}.`,
        'ok'
      );
    } else if (command.type === 'renew-truce') {
      const rival = getRealmById(polityState, command.realm);
      api.showToast('Renewed truce with '+(rival?.name??('Realm '+command.realm))+'.','ok');
    } else if (command.type === 'withdraw-truce') {
      const rival = getRealmById(polityState, command.realm);
      api.showToast(`Withdrew truce with ${rival ? rival.name : `Realm ${command.realm}`}.`, 'warn');
    }
    api.syncAll();
    return res;
  }

  function renderRivalDiplomacyControls(containerEl, rival, api, focusControl) {
    const m = getRealmMarker(rival.id);
    const rel = getPlayerRelation(polityState, rival.id);
    const st = formatRelationStatus(rel, polityState.turn);
    const latest = getLatestObservedDecision(polityState, rival.id);
    const rClaims = countRealmClaims(polityState, rival.id);

    const statusRow = api.createEl('div', { class: 'aeon-p-status-row', 'data-testid': `rival-status-${rival.id}` });
    statusRow.append(
      api.createEl('span', { class: 'aeon-p-sigil', 'data-realm': rival.id }, `${m.glyph} ${m.numeral} · ${rival.name}`),
      api.createEl('span', { class: 'aeon-d-chip', 'data-tone': st.tone, 'data-testid': 'diplomacy-stance-chip' }, st.label),
      api.createEl('span', { class: 'aeon-d-chip', 'data-testid': 'diplomacy-trust-chip' }, `Trust ${rel ? rel.trust : 0}`),
      api.createEl('span', { class: 'aeon-d-chip' }, `Claims ${rClaims}/${MAX_CLAIMS_PER_REALM}`)
    );
    containerEl.appendChild(statusRow);
    const tradeWindow=options.describeRivalTreaty?.(rel,polityState.turn);
    if(tradeWindow)containerEl.appendChild(api.createEl('p',
      {class:'aeon-d-note','data-testid':'rival-next-trade-window'},tradeWindow));

    // Explicitly label recorded past decision — NEVER hidden future rival intent
    const motiveCard = api.createEl('p', { class: 'aeon-p-motive-card', 'data-testid': 'rival-observed-motive' });
    const lead = document.createElement('strong');
    if (latest) {
      const mLabel = MOTIVE_LABELS[latest.motive] || capitalize(latest.motive);
      const outcome = latest.accepted ? 'Committed' : 'Refused';
      lead.textContent = `Observed (T${latest.turn}): `;
      motiveCard.append(lead, document.createTextNode(`${mLabel} · ${outcome} (past action, not future intent).`));
    } else {
      lead.textContent = 'Observed: ';
      motiveCard.append(lead, document.createTextNode('No recorded rival action yet.'));
    }
    containerEl.appendChild(motiveCard);

    // Single contextual diplomacy action row (Offer Truce vs Withdraw Truce) + jump to rival town
    const actionRow = api.createEl('div', { class: 'aeon-p-action-row' });
    const dipBtn = api.createEl(
      'button',
      {
        type: 'button',
        class: st.truceActive ? 'aeon-d-btn aeon-d-btn-danger' : 'aeon-d-btn aeon-d-btn-primary',
        'data-testid': st.truceActive ? 'withdraw-truce-btn' : 'offer-truce-btn',
      },
      st.truceActive ? 'Withdraw Truce (−Trust)' : st.truceExpired ? 'Renew Truce' : 'Offer Truce'
    );
    dipBtn.addEventListener('click', () => {
      submitPolitical(
        st.truceActive
          ? { type: 'withdraw-truce', realm: rival.id }
          : { type: 'offer-truce', realm: rival.id },
        api
      );
    });
    if(options.canRenewRivalTreaty?.(rel,polityState.turn)){
      options.renderRivalTreatyForecast?.(containerEl,rival.id,tile=>api.selectTile(tile,{openSheet:true,focusControl:true,pan:true}));
      const renew=api.createEl('button',{type:'button',class:'aeon-d-btn aeon-d-btn-primary',
        'data-testid':'renew-before-delivery-btn'},'Renew before next delivery');
      renew.addEventListener('click',()=>submitPolitical({type:'renew-truce',realm:rival.id},api));
      actionRow.appendChild(renew);
    }
    actionRow.appendChild(dipBtn);
    if(st.truceActive&&options.renderRivalWithdrawalForecast){
      const extra=api.createEl('details', {class:'aeon-d-note','data-testid':'withdrawal-preview-disclosure'});
      extra.appendChild(api.createEl('summary',{},'Compare current truce'));
      options.renderRivalWithdrawalForecast(extra,rival.id);
      containerEl.appendChild(extra);
    }


    const firstTown = rival.state.base.towns[0];
    if (firstTown) {
      const locateBtn = api.createEl(
        'button',
        { type: 'button', class: 'aeon-d-btn', 'data-testid': `locate-rival-${rival.id}` },
        `Inspect ${firstTown.name}`
      );
      locateBtn.addEventListener('click', () => {
        api.selectTile(firstTown.tile, { openSheet: true, focusControl: true, pan: true });
      });
      actionRow.appendChild(locateBtn);
    }
    containerEl.appendChild(actionRow);

    const err = api.getInlineError();
    if (err) {
      containerEl.appendChild(api.createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, err));
    }
    if (focusControl) dipBtn.focus();
  }

  const eraExt = options.eraExtension || null;
  let lastPlayerExchangeAudit, lastPlayerExchange;
  const currentPlayerExchange = () => {
    const audit = options.paidExchangeAudit?.();
    if (!audit || audit.turn !== polityState.turn) return null;
    if (audit !== lastPlayerExchangeAudit) { lastPlayerExchangeAudit = audit; lastPlayerExchange = playerTownExchange(audit); }
    return lastPlayerExchange;
  };
  let lastExchangeAudit, lastExchange;
  const currentExchange=()=>{
    const audit=options.paidExchangeAudit?.();
    if(!audit||audit.turn!==polityState.turn)return null;
    if(audit!==lastExchangeAudit){lastExchangeAudit=audit;lastExchange=rivalTownExchange(audit);}
    return lastExchange;
  };

  const polityExtension = {
    shellClass: eraExt?.shellClass ? `aeon-p-shell ${eraExt.shellClass}` : 'aeon-p-shell',
    dockAriaLabel: eraExt?.dockAriaLabel,
    dockTitle: eraExt?.dockTitle,
    previewNoteText(label) {
      if (eraExt?.previewNoteText) return eraExt.previewNoteText(label);
      return `${label}: local deterministic mock PolityPort (V7 / ${POLITY_RULESET}) for interface development only (not real polityEngine or polityRules).`;
    },
    mountHudExtras: eraExt?.mountHudExtras,
    mountFloatingExtras: eraExt?.mountFloatingExtras,
    syncHud: eraExt?.syncHud,
    getSheetHeaderMeta: eraExt?.getSheetHeaderMeta,
    renderTechTab: eraExt?.renderTechTab,
    renderGuideSheet: eraExt?.renderGuideSheet,
    summarizeAdvance: eraExt?.summarizeAdvance,
    drawMapOverlay(ctx, _baseState, camera, viewport, selectedTileId) {
      activeRivalEraForWorld = options.rivalEraForWorld ?? null;
      try {
        drawPolityMapOverlay(ctx, polityState, camera, viewport, Boolean(options.paintTerrainRelief), options.rivalLocalBuild, currentPlayerExchange(), currentExchange(), options.recentRivalConstruction, options.rivalWorkSite, options.secondaryFreight);
      } finally {
        activeRivalEraForWorld = null;
      }
    },
    buildSummary(_regionState, baseSummary) {
      const pSummary = buildPolityActionableSummary(polityState, baseSummary);
      return eraExt?.buildSummary ? eraExt.buildSummary(polityState, pSummary) : pSummary;
    },
    interceptTileSheet(tile, _baseState, sheetEl, api, focusControl) {
      const own = getTilePolityOwnership(polityState, tile.id);

      // A) Foreign Rival Town inspection sheet (color + non-color sigil, observed motive, contextual diplomacy)
      if (own.kind === 'town' && own.realm && own.realm.id !== 1) {
        const m = getRealmMarker(own.realm.id);
        const era = options.rivalEraForWorld?.(polityState, own.realm.id);
        sheetEl.setAttribute('aria-label', `${own.town.name}, ${own.realm.name} rival town`);

        const header = api.createEl('div', { class: 'aeon-d-sheet-header' });
        const titles = api.createEl('div', { class: 'aeon-d-sheet-titles' });
        titles.append(
          api.createEl('h2', { class: 'aeon-d-sheet-title', 'data-testid': 'rival-town-title' }, `${m.glyph} ${own.town.name}`),
          api.createEl(
            'p',
            { class: 'aeon-d-sheet-sub', 'data-testid': 'rival-town-sub' },
            rivalTownSubtitle(own.realm, m, own.town, tile, era)
          )
        );
        const closeBtn = api.createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'close-sheet-btn', 'aria-label': 'Close rival town panel' },
          '×'
        );
        closeBtn.addEventListener('click', () => api.closeOverlay());
        header.append(titles, closeBtn);
        sheetEl.appendChild(header);

        if (options.paintTerrainRelief) sheetEl.appendChild(api.createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'rival-housing-capacity',
        }, rivalTownHousingText(own.town)));
        const recentText = options.paintTerrainRelief && options.recentRivalConstruction
          ? recentConstructionSheetText(own.town, options.recentRivalConstruction(own.realm.id, own.town.id, polityState.turn))
          : null;
        if (recentText) sheetEl.appendChild(api.createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'rival-recent-construction',
        }, recentText));
        const workText=options.paintTerrainRelief&&workSiteText(options.rivalWorkSite?.(own.realm.id,own.town.id,polityState.turn));
        if (workText) sheetEl.appendChild(api.createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'rival-work-site',
        }, workText));
        const fullFoodRoads=options.paintTerrainRelief&&foodRoadSummary(own.realm,own.town.id);
        if(fullFoodRoads)sheetEl.appendChild(api.createEl('p',{
          class:'aeon-d-note','data-testid':'rival-food-road-capacity',
        },fullFoodRoads));
        const secondary=options.paintTerrainRelief&&options.secondaryFreight?.label(own.realm.id,own.town.id,polityState.turn);
        if(secondary)sheetEl.appendChild(api.createEl('p',{
          class:'aeon-d-note','data-testid':'rival-secondary-cargo',
        },secondary));
        const wellbeingText = options.paintTerrainRelief ? rivalTownWellbeingText(own.town) : null;
        if (wellbeingText) sheetEl.appendChild(api.createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'rival-town-wellbeing',
        }, wellbeingText));
        const exchange=currentExchange()?.get(own.realm.id+':'+own.town.id);
        if(exchange){
          const details=exchange.entries.map(({flow,other,good,units,credits})=>
            `${flow} ${units} ${good} ${flow==='sold'?'to':'from'} ${polityState.realms.find(r=>r.id===other)?.name??'Realm '+other} for ${credits} ${credits===1?'credit':'credits'}`);
          sheetEl.appendChild(api.createEl('p',{class:'aeon-d-note','data-testid':'rival-town-paid-exchange'},
            `Last close (T${polityState.turn}): ${details.join('; ')}. Map: + bought, − sold.`));
        }
        renderRivalDiplomacyControls(sheetEl, own.realm, api, focusControl);
        return true;
      }

      // B) Foreign Claimed Tile inspection sheet (explicitly shows owner sigil + prevents founding; refusal testable)
      if (own.kind === 'claim' && own.claim && own.claim.realm !== 1) {
        const m = getRealmMarker(own.claim.realm);
        const ownerName = own.realm ? own.realm.name : `Realm ${own.claim.realm}`;
        sheetEl.setAttribute('aria-label', `Foreign claim by ${ownerName} at ${tile.x}, ${tile.y}`);

        const header = api.createEl('div', { class: 'aeon-d-sheet-header' });
        const titles = api.createEl('div', { class: 'aeon-d-sheet-titles' });
        titles.append(
          api.createEl('h2', { class: 'aeon-d-sheet-title', 'data-testid': 'foreign-claim-title' }, `${m.glyph} Claimed Land (${tile.x}, ${tile.y})`),
          api.createEl(
            'p',
            { class: 'aeon-d-sheet-sub', 'data-testid': 'foreign-claim-sub' },
            `${ownerName} (${m.numeral}) · Established T${own.claim.established} · ${capitalize(tile.terrain)}`
          )
        );
        const closeBtn = api.createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'close-sheet-btn', 'aria-label': 'Close claimed tile panel' },
          '×'
        );
        closeBtn.addEventListener('click', () => api.closeOverlay());
        header.append(titles, closeBtn);
        sheetEl.appendChild(header);

        sheetEl.appendChild(
          api.createEl(
            'p',
            { class: 'aeon-p-claim-banner', 'data-owner': 'foreign', 'data-testid': 'foreign-claim-banner' },
            `${m.glyph} ${m.numeral} ${ownerName} holds a legal claim here (since T${own.claim.established}). Founding or overwriting this claim is refused while it is active. ${claimExpiryText(own.claim)}`
          )
        );

        const row = api.createEl('div', { class: 'aeon-p-action-row' });
        const testClaimBtn = api.createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn', 'data-testid': 'attempt-foreign-claim-btn' },
          'Mark Claim (Refused)'
        );
        testClaimBtn.addEventListener('click', () => {
          submitPolitical({ type: 'mark-claim', tile: tile.id }, api);
        });
        row.appendChild(testClaimBtn);

        if (own.realm && own.realm.state.base.towns[0]) {
          const dipJumpBtn = api.createEl(
            'button',
            { type: 'button', class: 'aeon-d-btn', 'data-testid': 'inspect-claim-owner-btn' },
            `Diplomacy: ${ownerName}`
          );
          dipJumpBtn.addEventListener('click', () => {
            selectedRivalId = own.realm.id;
            api.selectTile(own.realm.state.base.towns[0].tile, { openSheet: true, focusControl: true, pan: true });
          });
          row.appendChild(dipJumpBtn);
        }
        sheetEl.appendChild(row);

        const err = api.getInlineError();
        if (err) {
          sheetEl.appendChild(api.createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, err));
        }
        if (focusControl) closeBtn.focus();
        return true;
      }

      return false;
    },
    renderTileExtras(tile, baseState, api) {
      if (tile.terrain === 'water') return null;
      const own = getTilePolityOwnership(polityState, tile.id);
      const myClaims = countRealmClaims(polityState, 1);
      const preview = options.describeSettlementLink?.(baseState, tile.id);
      const withPreview = control => {
        if (!preview) return control;
        const group = api.createEl('div');
        group.append(control, api.createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'settlement-link-preview',
        }, preview));
        return group;
      };

      if (own.kind === 'claim' && own.claim && own.claim.realm === 1) {
        return withPreview(api.createEl(
          'p',
          { class: 'aeon-p-claim-banner', 'data-owner': 'player', 'data-testid': 'player-claim-banner' },
          `● I Your legal claim (since T${own.claim.established}) · ${myClaims}/${MAX_CLAIMS_PER_REALM} claims · A claim reserves land; settlement requirements still apply. ${claimExpiryText(own.claim)}`
        ));
      }

      const row = api.createEl('div', { class: 'aeon-p-claim-row' });
      const claimBtn = api.createEl(
        'button',
        {
          type: 'button',
          class: 'aeon-d-btn',
          'data-testid': 'mark-claim-btn',
          style: 'flex:1',
        },
        `● I Mark Claim (${myClaims}/${MAX_CLAIMS_PER_REALM})`
      );
      claimBtn.addEventListener('click', () => {
        submitPolitical({ type: 'mark-claim', tile: tile.id }, api);
      });
      row.appendChild(claimBtn);
      const note=options.describeClaimConsequence?.(tile.id);
      if(note){
        const explanation=api.createEl('p',{class:'aeon-d-note',id:'claim-consequence','data-testid':'claim-consequence'},note);
        claimBtn.setAttribute('aria-describedby','claim-consequence');
        const group=api.createEl('div');
        group.append(row,explanation);
        return withPreview(group);
      }
      return withPreview(row);
    },
    renderRealmsTab(sheetEl, api, focusControl, restoreInner) {
      const rivals = polityState.realms.filter((r) => r.id !== 1);
      if (!rivals.some((r) => r.id === selectedRivalId) && rivals.length > 0) {
        selectedRivalId = rivals[0].id;
      }

      const switcher = api.createEl('div', {
        class: 'aeon-p-rival-switch',
        role: 'group',
        'aria-label': 'Select rival realm',
      });
      for (const r of rivals) {
        const m = getRealmMarker(r.id);
        const rel = getPlayerRelation(polityState, r.id);
        const st = formatRelationStatus(rel, polityState.turn);
        const shortTag = st.truceActive
          ? `${st.turnsLeft}t`
          : st.truceExpired
            ? 'Exp'
            : st.stance === 'rivalry'
              ? 'Rival'
              : 'Open';
        const btn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn',
            'data-testid': `select-rival-${r.id}`,
            'aria-pressed': r.id === selectedRivalId ? 'true' : 'false',
          },
          `${m.glyph} ${r.name} · ${shortTag}`
        );
        btn.addEventListener('click', () => {
          selectedRivalId = r.id;
          api.clearInlineError();
          api.setOverlay('extension', false);
        });
        switcher.appendChild(btn);
      }
      sheetEl.appendChild(switcher);

      const activeRival = getRealmById(polityState, selectedRivalId);
      if (activeRival) {
        renderRivalDiplomacyControls(sheetEl, activeRival, api, focusControl);
      } else {
        sheetEl.appendChild(api.createEl('p', { class: 'aeon-d-note' }, 'No rival realms active on this board.'));
      }
      if (typeof options.renderRivalResearch === 'function') {
        const region = api.createEl('div', {'data-testid': 'rival-research-context'});
        sheetEl.appendChild(region);
        options.renderRivalResearch(region);
      }
      if (!options.isTradeChallenge && typeof options.renderTradePriority === 'function') {
        const region = api.createEl('div', {'data-testid': 'trade-priority-context'});
        sheetEl.appendChild(region);
        options.renderTradePriority(region);
      }
      if (typeof options.renderTradeEvidence === 'function') {
        const region = api.createEl('div', {'data-testid': 'trade-evidence-context'});
        sheetEl.appendChild(region);
        options.renderTradeEvidence(region);
      }
      if (typeof options.renderLocalMarket === 'function') {
        const disclosure = api.createEl('details', {'data-testid': 'local-market-context'});
        disclosure.appendChild(api.createEl('summary', {}, 'Regional markets'));
        const region = api.createEl('div', {});
        disclosure.appendChild(region);
        sheetEl.appendChild(disclosure);
        options.renderLocalMarket(region,{onLocate:tile=>api.selectTile(tile,{openSheet:true,focusControl:true,pan:true})});
      }
      if (typeof options.renderTrustEvidence === 'function') {
        const disclosure = api.createEl('details', {'data-testid': 'trust-evidence-context'});
        disclosure.appendChild(api.createEl('summary', {}, 'Trade and trust'));
        const region = api.createEl('div', {});
        disclosure.appendChild(region);
        sheetEl.appendChild(disclosure);
        options.renderTrustEvidence(region);
      }
      if (!focusControl && typeof restoreInner === 'function') restoreInner();
    },
    renderLedgerSection(_baseState, api, openPolicyTab) {
      const sec = api.createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-polity-section' });
      sec.appendChild(
        api.createEl(
          'h3',
          { class: 'aeon-d-section-title' },
          `Realms & Diplomacy · Claims ${countRealmClaims(polityState, 1)}/${MAX_CLAIMS_PER_REALM}`
        )
      );

      const list = api.createEl('ul', { class: 'aeon-d-list', 'data-testid': 'ledger-realms-list' });
      for (const rival of polityState.realms.filter((r) => r.id !== 1)) {
        const m = getRealmMarker(rival.id);
        const rel = getPlayerRelation(polityState, rival.id);
        const st = formatRelationStatus(rel, polityState.turn);
        const li = api.createEl('li');
        const btn = api.createEl('button', {
          type: 'button',
          class: 'aeon-d-btn aeon-d-list-btn',
          'data-testid': `ledger-rival-${rival.id}`,
        });
        btn.append(
          api.createEl('span', {}, `${m.glyph} ${m.numeral} ${rival.name}`),
          api.createEl('span', {}, `${st.truceActive ? `Truce ${st.turnsLeft}t` : st.truceExpired ? 'Expired' : capitalize(st.stance)} · T${rel ? rel.trust : 0}`)
        );
        btn.addEventListener('click', () => {
          selectedRivalId = rival.id;
          openPolicyTab('realms');
        });
        li.appendChild(btn);
        list.appendChild(li);
      }
      sec.appendChild(list);

      // Observed past decisions log (explicitly past actions)
      if (polityState.decisions.length > 0) {
        const recent = polityState.decisions.slice(-4).reverse();
        const dText = recent
          .map((d) => {
            const r = getRealmById(polityState, d.realm);
            const m = getRealmMarker(d.realm);
            return `T${d.turn} ${m.glyph}${r ? r.name : d.realm}: ${MOTIVE_LABELS[d.motive] || d.motive} (${d.accepted ? 'ok' : 'refused'})`;
          })
          .join(' · ');
        sec.appendChild(api.createEl('p', { class: 'aeon-d-note', 'data-testid': 'ledger-decisions-note' }, `Observed log: ${dText}`));
      }

      if (eraExt?.renderLedgerSection) {
        const frag = document.createDocumentFragment();
        const eSec = eraExt.renderLedgerSection(_baseState, api, openPolicyTab);
        if (eSec) frag.appendChild(eSec);
        frag.appendChild(sec);
        return frag;
      }

      return sec;
    },
    onKeyDown(e, api, openPolicyTab) {
      if (eraExt?.onKeyDown && eraExt.onKeyDown(e, api, openPolicyTab)) {
        return true;
      }
      if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        openPolicyTab('realms');
        return true;
      }
      return false;
    },
  };

  const regionTeardown = mountRegionShell(root, regionPortAdapter, { ...options, polityExtension });

  function teardown() {
    regionTeardown();
  }
  teardown.destroy = teardown;
  teardown.getPolityState = () => polityState;
  teardown.getState = () => polityState;
  teardown.getCamera = () => regionTeardown.getCamera();
  teardown.getUiState = () => ({ ...regionTeardown.getUiState(), selectedRivalId });
  teardown.selectTile = regionTeardown.selectTile;
  teardown.selectRoute = regionTeardown.selectRoute;

  return teardown;
}
