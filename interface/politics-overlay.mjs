// AEON M4 Border Accord Map Overlay & Trust/Claim Assessment (dependency-free)

import { tileToScreen } from './map-renderer.mjs';

export const MAX_CLAIMS = 4;
export const NEAR_BORDER = 3;
export const MAX_TRUST = 6;
export const COMPACT_MIN_TRUST = 3;
export const ACCORD_TARGET_FOOD = 4;
export const DIPLOMACY_MAX_DISTANCE = 8;

export const CHARTER_INFO = {
  council: {
    id: 'council',
    label: 'Council',
    aidFoodCost: 2,
    claimWoodCost: 3,
    summary: 'Aid 2 Food (+1 Trust) · Claim 3 Wood',
  },
  stewards: {
    id: 'stewards',
    label: 'Stewards',
    aidFoodCost: 3,
    claimWoodCost: 2,
    summary: 'Aid 3 Food (+1 Trust) · Claim 2 Wood',
  },
};

export function manhattan(tileA, tileB) {
  if (!tileA || !tileB) return Infinity;
  return Math.abs(tileA.x - tileB.x) + Math.abs(tileA.y - tileB.y);
}

/**
 * Pure UI-only assessment of claiming a tile as an outpost from a chosen town.
 * Surfaces exact charter wood cost, Manhattan distance, and trust consequence before dispatch.
 */
export function getClaimAssessment(state, tileId, townId) {
  const politics = state.politics;
  const charter = CHARTER_INFO[politics.charter] || CHARTER_INFO.council;
  const tile = state.tiles[tileId];
  const neighborTile = state.tiles[politics.neighborTile];
  const town = state.settlements.find((s) => s.id === townId) || null;
  const townTile = town ? state.tiles[town.tile] : null;

  const distTown = townTile && tile ? manhattan(townTile, tile) : Infinity;
  const distNeighbor = neighborTile && tile ? manhattan(neighborTile, tile) : Infinity;
  const nearNeighbor = distNeighbor <= NEAR_BORDER;
  const alreadyClaimed = politics.claims.some((c) => c.tile === tileId);
  const claimCapReached = politics.claims.length >= MAX_CLAIMS;
  const validTerrain = Boolean(tile && (tile.terrain === 'plain' || tile.terrain === 'forest' || tile.terrain === 'hill'));
  const occupiedOrOwned = Boolean(
    !tile ||
      tile.owner !== null ||
      tile.id === politics.neighborTile ||
      state.settlements.some((s) => s.tile === tile.id)
  );
  const validDistance = distTown === 2 || distTown === 3;
  const closesCompact = nearNeighbor && politics.compact === 'open' && politics.trust === COMPACT_MIN_TRUST;
  const blockedZeroTrust = nearNeighbor && politics.trust <= 0;

  let trustImpact = 'Safe border · no trust penalty';
  let trustTone = 'safe';
  if (blockedZeroTrust) {
    trustImpact = `Near ${politics.neighborName} (d${distNeighbor} ≤ ${NEAR_BORDER}): refused at Trust 0`;
    trustTone = 'danger';
  } else if (closesCompact) {
    trustImpact = `Near ${politics.neighborName} (d${distNeighbor} ≤ ${NEAR_BORDER}): −1 Trust & closes Compact!`;
    trustTone = 'danger';
  } else if (nearNeighbor) {
    trustImpact = `Near ${politics.neighborName} (d${distNeighbor} ≤ ${NEAR_BORDER}): −1 Trust`;
    trustTone = 'warn';
  }

  let eligibilityNote = `Cost ${charter.claimWoodCost} Wood (${charter.label}) · Dist ${Number.isFinite(distTown) ? distTown : '—'}`;
  if (alreadyClaimed) eligibilityNote = 'Tile already holds an outpost claim.';
  else if (claimCapReached) eligibilityNote = `Claim limit reached (${MAX_CLAIMS}/${MAX_CLAIMS}).`;
  else if (!validTerrain || occupiedOrOwned) eligibilityNote = 'Requires unclaimed plain, forest, or hill.';
  else if (!validDistance) eligibilityNote = `Needs distance 2–3 from town (current d${Number.isFinite(distTown) ? distTown : '—'}).`;

  return {
    townId,
    tileId,
    woodCost: charter.claimWoodCost,
    charterLabel: charter.label,
    distTown,
    distNeighbor,
    nearNeighbor,
    closesCompact,
    blockedZeroTrust,
    alreadyClaimed,
    claimCapReached,
    validTerrain,
    occupiedOrOwned,
    validDistance,
    eligibleHint: validTerrain && !occupiedOrOwned && !alreadyClaimed && !claimCapReached && validDistance && !blockedZeroTrust,
    trustImpact,
    trustTone,
    eligibilityNote,
  };
}

/**
 * Pure UI-only summary of Border Accord diplomacy status & next requirement.
 */
export function getDiplomacySummary(state) {
  const p = state.politics;
  const charter = CHARTER_INFO[p.charter] || CHARTER_INFO.council;
  const hasClaim = p.claims.length > 0;
  const trustReady = p.trust >= COMPACT_MIN_TRUST;
  const compactOpen = p.compact === 'open';
  const tradeDone = p.tradedFood >= ACCORD_TARGET_FOOD;

  let nextHint = '';
  if (p.objective === 'achieved') {
    nextHint = `Border Accord achieved with ${p.neighborName}!`;
  } else if (!trustReady) {
    nextHint = `Send Aid (${charter.aidFoodCost}F → +1 Trust) until Trust ≥ ${COMPACT_MIN_TRUST} (${p.trust}/${COMPACT_MIN_TRUST}).`;
  } else if (!compactOpen) {
    nextHint = 'Trust ≥ 3 reached. Open Compact (1 Knowledge) to unlock food→ore trade.';
  } else if (!tradeDone) {
    nextHint = `Trade 2 Food → 1 Ore (${p.tradedFood}/${ACCORD_TARGET_FOOD} food shipped).`;
  } else if (!hasClaim) {
    nextHint = `Place at least 1 border outpost claim (${charter.claimWoodCost} Wood) to finish the Accord.`;
  } else {
    nextHint = 'Maintain Trust ≥ 3 and solvent town to seal the Accord.';
  }

  return {
    charter,
    hasClaim,
    trustReady,
    compactOpen,
    tradeDone,
    nextHint,
  };
}

function drawNeighborMarker(ctx, state, x, y, size, isSelected) {
  const p = state.politics;
  const cx = x + size * 0.5;
  const cy = y + size * 0.44;
  const r = Math.max(9, size * 0.24);
  const compactOpen = p.compact === 'open';
  const trustColor = p.trust <= 0 ? '#e45b4d' : p.trust >= COMPACT_MIN_TRUST ? '#68b884' : '#e6a34a';

  ctx.save();

  // Compact open aura ring
  if (compactOpen) {
    ctx.strokeStyle = 'rgba(104, 184, 132, 0.85)';
    ctx.lineWidth = Math.max(2, size * 0.045);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.42, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Heraldic diamond shield (visually distinct from circular player settlements)
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.15);
  ctx.lineTo(cx + r * 1.08, cy);
  ctx.lineTo(cx, cy + r * 1.15);
  ctx.lineTo(cx - r * 1.08, cy);
  ctx.closePath();
  ctx.fillStyle = '#261e3e';
  ctx.fill();
  ctx.strokeStyle = isSelected ? '#7cd4ff' : compactOpen ? '#68b884' : '#c9a6f0';
  ctx.lineWidth = Math.max(1.8, size * 0.04);
  ctx.stroke();

  // Inner crown/chevron polity sigil
  ctx.fillStyle = '#f3ebff';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.46, cy + r * 0.25);
  ctx.lineTo(cx - r * 0.36, cy - r * 0.32);
  ctx.lineTo(cx, cy + r * 0.02);
  ctx.lineTo(cx + r * 0.36, cy - r * 0.32);
  ctx.lineTo(cx + r * 0.46, cy + r * 0.25);
  ctx.closePath();
  ctx.fill();

  // Trust badge pip at top-right
  const pipR = Math.max(6.5, size * 0.13);
  const pipX = cx + r * 0.85;
  const pipY = cy - r * 0.72;
  ctx.fillStyle = trustColor;
  ctx.beginPath();
  ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0c1720';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (size >= 38) {
    ctx.fillStyle = '#11161b';
    ctx.font = `700 ${Math.max(8, Math.round(pipR * 1.2))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.trust), pipX, pipY + 0.5);
  }

  // Name ribbon below shield
  if (size >= 40) {
    const shortName = p.neighborName.length > 11 ? p.neighborName.split(' ')[0] : p.neighborName;
    const fontSize = Math.max(10, Math.min(12, Math.round(size * 0.16)));
    ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
    const textW = ctx.measureText(shortName).width;
    const pillW = Math.min(size * 0.96, textW + 10);
    const pillH = fontSize + 5;
    const pillX = cx - pillW / 2;
    const pillY = y + size - pillH - Math.max(2, size * 0.04);

    ctx.fillStyle = 'rgba(28, 20, 48, 0.94)';
    ctx.strokeStyle = isSelected ? '#7cd4ff' : compactOpen ? '#68b884' : '#b794e0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3ebff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortName, cx, pillY + pillH / 2 + 0.5, pillW - 6);
  }

  ctx.restore();
}

function drawOutpostClaim(ctx, claim, state, x, y, size, camera, viewport) {
  const town = state.settlements.find((s) => s.id === claim.town);
  const townTile = town ? state.tiles[town.tile] : null;
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;

  ctx.save();

  // Subtle dotted tether back to owning town
  if (townTile) {
    const tp = tileToScreen(townTile.x, townTile.y, camera, viewport.width, viewport.height);
    ctx.beginPath();
    ctx.moveTo(tp.x + tp.size * 0.5, tp.y + tp.size * 0.46);
    ctx.lineTo(cx, cy);
    ctx.strokeStyle = 'rgba(240, 190, 91, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Distinct dashed outpost claim frame (never confused with V2 solid territory border)
  ctx.strokeStyle = 'rgba(240, 190, 91, 0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
  ctx.setLineDash([]);

  // Outpost pennon flag icon
  const poleH = Math.max(12, size * 0.36);
  const px = cx - size * 0.08;
  const py = cy + poleH * 0.42;
  ctx.strokeStyle = '#f4efe3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px, py - poleH);
  ctx.stroke();

  ctx.fillStyle = '#e0ab48';
  ctx.strokeStyle = '#14191f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px + 1, py - poleH);
  ctx.lineTo(px + poleH * 0.72, py - poleH * 0.72);
  ctx.lineTo(px + 1, py - poleH * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Render M4 neighbor polity pin, outpost claims, and border-tension preview indicator on canvas.
 */
export function renderPoliticsOverlay(ctx, viewport, camera, state, ui) {
  const p = state.politics;
  if (!p) return;

  // 1. Outpost claims
  for (const claim of p.claims) {
    const tile = state.tiles[claim.tile];
    if (!tile) continue;
    const pos = tileToScreen(tile.x, tile.y, camera, viewport.width, viewport.height);
    drawOutpostClaim(ctx, claim, state, pos.x, pos.y, pos.size, camera, viewport);
  }

  // 2. Neighbor polity marker
  const neighborTile = state.tiles[p.neighborTile];
  if (neighborTile) {
    const nPos = tileToScreen(neighborTile.x, neighborTile.y, camera, viewport.width, viewport.height);
    drawNeighborMarker(
      ctx,
      state,
      nPos.x,
      nPos.y,
      nPos.size,
      ui.selectedTileId === p.neighborTile || ui.activeOverlay === 'neighbor'
    );

    // 3. Visual border-tension preview cue when inspecting an unclaimed near-border land tile
    if (ui.tensionPreviewTileId !== null && ui.tensionPreviewTileId !== undefined) {
      const selTile = state.tiles[ui.tensionPreviewTileId];
      if (selTile) {
        const sPos = tileToScreen(selTile.x, selTile.y, camera, viewport.width, viewport.height);
        const sx = sPos.x + sPos.size * 0.5;
        const sy = sPos.y + sPos.size * 0.5;
        const nx = nPos.x + nPos.size * 0.5;
        const ny = nPos.y + nPos.size * 0.44;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(nx, ny);
        ctx.strokeStyle = 'rgba(228, 91, 77, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        const midX = (sx + nx) * 0.5;
        const midY = (sy + ny) * 0.5 - 10;
        const label = '−1 Trust';
        ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
        const tw = ctx.measureText(label).width;
        const pw = tw + 12;
        const ph = 18;
        const bx = Math.max(4, Math.min(viewport.width - pw - 4, midX - pw / 2));
        const by = Math.max(4, Math.min(viewport.height - ph - 4, midY - ph / 2));
        ctx.fillStyle = 'rgba(92, 20, 18, 0.95)';
        ctx.strokeStyle = '#ff7d70';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(bx, by, pw, ph, 999);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe2de';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + pw / 2, by + ph / 2 + 0.5);
        ctx.restore();
      }
    }
  }
}
