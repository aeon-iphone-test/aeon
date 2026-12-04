// Subdued close-zoom cue for a rival town's completed housing addition on the latest committed close.
// Backed strictly by the last two consecutive committed settledRivalFrames (never stocks, realm totals, or animation).

export function recentRivalHousingDelta(frames, realmId, townId, turn) {
  if ((realmId !== 2 && realmId !== 3) || !Array.isArray(frames) || frames.length < 2) return null;
  if (!Number.isSafeInteger(turn) || turn < 1) return null;
  const prior = frames.at(-2);
  const current = frames.at(-1);
  if (!prior || !current || current.season !== turn || prior.season !== turn - 1) return null;
  const priorTown = prior.actors?.find((a) => a.id === realmId)?.towns?.find((t) => t.id === townId);
  const currTown = current.actors?.find((a) => a.id === realmId)?.towns?.find((t) => t.id === townId);
  // Existing town only (hide initial founding) with valid non-negative integer beds.
  if (!priorTown || !currTown) return null;
  if (!Number.isSafeInteger(priorTown.housing) || !Number.isSafeInteger(currTown.housing)) return null;
  const delta = currTown.housing - priorTown.housing;
  if (delta <= 0) return null;
  return Object.freeze({ delta, season: turn, fromHousing: priorTown.housing, toHousing: currTown.housing });
}

// Compute once per committed snapshot, never per pan frame or settlement draw.
export function createRecentRivalConstructionLookup(game, isCommitted = () => true) {
  let seen;
  let byTown;
  return (realmId, townId, turn) => {
    const snapshot = game.snapshot();
    if (!snapshot || !isCommitted(snapshot)) return null;
    if (snapshot.world?.era?.world?.turn !== turn) return null;
    if (snapshot !== seen) {
      byTown = new Map();
      const frames = game.settledRivalFrames?.();
      const current = Array.isArray(frames) ? frames.at(-1) : null;
      if (current?.season === turn) {
        for (const actor of current.actors ?? []) {
          if (actor.id !== 2 && actor.id !== 3) continue;
          for (const t of actor.towns ?? []) {
            const info = recentRivalHousingDelta(frames, actor.id, t.id, turn);
            if (info) byTown.set(`${actor.id}:${t.id}`, info);
          }
        }
      }
      seen = snapshot;
    }
    return byTown.get(`${realmId}:${townId}`) ?? null;
  };
}

export function isOccupiedForeignTown(town) {
  return Boolean(town && (town.youth || 0) + (town.adults || 0) + (town.elders || 0) > 0);
}

export function recentConstructionSheetText(town, info) {
  if (!isOccupiedForeignTown(town) || !info || !(info.delta > 0)) return null;
  const unit = info.delta === 1 ? 'bed' : 'beds';
  return `Recent construction (S${info.season}): +${info.delta} ${unit} completed (${info.fromHousing} → ${info.toHousing} beds). Map: roof ridge bar.`;
}

// One static bounded path (subdued horizontal ridge bar with center keystone) directly above the rival roof silhouette.
// Clears shield, roofs, optional earnedLocalBuild brackets, agreement/exchange/wellbeing badges, and name pill.
export function paintRecentRivalConstruction(ctx, cx, cy, r, tilePx, town, info, enabled) {
  if (!enabled || tilePx < 24 || !isOccupiedForeignTown(town) || !info || !(info.delta > 0)) return;
  const roofY = cy - r * 1.65;
  const roofScale = Math.max(7, r * 0.85);
  const barY = roofY - roofScale * 0.78 - 1.5;
  const hw = Math.max(4, roofScale * 0.55);
  ctx.save();
  ctx.fillStyle = '#e8d8a8';
  ctx.strokeStyle = '#09131c';
  ctx.lineWidth = 0.9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - hw, barY + 1);
  ctx.lineTo(cx - hw, barY - 1);
  ctx.lineTo(cx - 1.5, barY - 1);
  ctx.lineTo(cx - 1.5, barY - 2.5);
  ctx.lineTo(cx + 1.5, barY - 2.5);
  ctx.lineTo(cx + 1.5, barY - 1);
  ctx.lineTo(cx + hw, barY - 1);
  ctx.lineTo(cx + hw, barY + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
