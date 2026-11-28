// AEON M3 Abstract Supply-Line Map Overlay & Hit-Testing (dependency-free)

import { tileToScreen } from './map-renderer.mjs';

export const RESOURCE_META = {
  food: { label: 'Food', short: 'Food', color: '#7bc96f', ink: '#102112' },
  wood: { label: 'Wood', short: 'Wood', color: '#c88d55', ink: '#22150a' },
  stone: { label: 'Stone', short: 'Stone', color: '#9fb0be', ink: '#141b22' },
  ore: { label: 'Ore', short: 'Ore', color: '#d97a54', ink: '#241008' },
  tools: { label: 'Tools', short: 'Tools', color: '#6ec4e8', ink: '#0b1e29' },
};

/**
 * Derive UI-only readable status (open vs blocked + rationale) from StateV2 and latest shipment event.
 * Never mutates state or runs gameplay rules.
 */
export function getRoadStatus(road, state, lastShipmentEvent = null) {
  const fromTown = state.settlements.find((s) => s.id === road.from) || null;
  const toTown = state.settlements.find((s) => s.id === road.to) || null;
  const resMeta = RESOURCE_META[road.resource] || RESOURCE_META.food;

  if (!fromTown || !toTown) {
    return {
      status: 'blocked',
      label: 'Blocked',
      rationale: 'Missing town endpoint.',
    };
  }

  const available = fromTown.stock[road.resource] ?? 0;

  if (road.lastSent > 0) {
    return {
      status: 'open',
      label: 'Open',
      rationale: `Sent ${road.lastSent}/${road.capacity} ${resMeta.label.toLowerCase()} last season.`,
    };
  }

  // Reserve policy visibility: food exporter keeps at least current population demand
  if (road.resource === 'food' && available <= fromTown.population) {
    return {
      status: 'blocked',
      label: 'Blocked',
      rationale: `Food reserve held at ${fromTown.name} (${available} ≤ ${fromTown.population} demand).`,
    };
  }

  if (available <= 0) {
    return {
      status: 'blocked',
      label: 'Blocked',
      rationale: `No ${resMeta.label.toLowerCase()} in stock at ${fromTown.name}.`,
    };
  }

  if (lastShipmentEvent && lastShipmentEvent.tick === state.tick && lastShipmentEvent.amount === 0) {
    return {
      status: 'blocked',
      label: 'Blocked',
      rationale: `0/${road.capacity} sent last season (reserve or receiver limit).`,
    };
  }

  return {
    status: 'open',
    label: 'Open',
    rationale: `Ready · up to ${road.capacity}/season from ${fromTown.name}.`,
  };
}

/**
 * Compute directed quadratic Bezier screen geometry for a road between two settlements.
 * Always curves slightly to the right-hand side of travel direction so reciprocal links
 * (A -> B and B -> A) remain visually separated and independently selectable.
 */
export function getRoadGeometry(road, state, camera, viewport) {
  const fromTown = state.settlements.find((s) => s.id === road.from);
  const toTown = state.settlements.find((s) => s.id === road.to);
  if (!fromTown || !toTown) return null;

  const fromTile = state.tiles[fromTown.tile];
  const toTile = state.tiles[toTown.tile];
  if (!fromTile || !toTile) return null;

  const p0 = tileToScreen(fromTile.x, fromTile.y, camera, viewport.width, viewport.height);
  const p1 = tileToScreen(toTile.x, toTile.y, camera, viewport.width, viewport.height);

  const x0 = p0.x + p0.size * 0.5;
  const y0 = p0.y + p0.size * 0.46;
  const x1 = p1.x + p1.size * 0.5;
  const y1 = p1.y + p1.size * 0.46;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;

  // Unit normal rotated 90 deg right of travel direction (x0,y0 -> x1,y1)
  const nx = -dy / dist;
  const ny = dx / dist;

  const hasReverse = state.network.roads.some((r) => r.from === road.to && r.to === road.from);
  const baseBend = hasReverse
    ? Math.max(22, Math.min(camera.tilePx * 0.72, dist * 0.24))
    : Math.max(14, Math.min(camera.tilePx * 0.48, dist * 0.16));

  // Shorten endpoints slightly so arcs enter/leave the settlement medallion cleanly
  const trim = Math.min(dist * 0.22, Math.max(10, camera.tilePx * 0.26));
  const sx = x0 + (dx / dist) * trim;
  const sy = y0 + (dy / dist) * trim;
  const ex = x1 - (dx / dist) * trim;
  const ey = y1 - (dy / dist) * trim;

  const cx = (sx + ex) * 0.5 + nx * baseBend;
  const cy = (sy + ey) * 0.5 + ny * baseBend;

  // Point on quadratic Bezier at t
  const pointAt = (t) => {
    const mt = 1 - t;
    return {
      x: mt * mt * sx + 2 * mt * t * cx + t * t * ex,
      y: mt * mt * sy + 2 * mt * t * cy + t * t * ey,
    };
  };

  // Tangent on quadratic Bezier at t
  const tangentAt = (t) => ({
    x: 2 * (1 - t) * (cx - sx) + 2 * t * (ex - cx),
    y: 2 * (1 - t) * (cy - sy) + 2 * t * (ey - cy),
  });

  const mid = pointAt(0.5);
  const arrowPt = pointAt(0.72);
  const arrowTan = tangentAt(0.72);
  const arrowAngle = Math.atan2(arrowTan.y, arrowTan.x);

  return {
    road,
    sx,
    sy,
    cx,
    cy,
    ex,
    ey,
    mid,
    arrowPt,
    arrowAngle,
    pointAt,
  };
}

/**
 * Hit-test canvas CSS coordinates against rendered supply lines (midpoint badge + arc samples).
 * Returns the closest matching Road within hitRadiusPx, or null.
 */
export function hitTestRoad(screenX, screenY, state, camera, viewport, hitRadiusPx = 22) {
  let bestRoad = null;
  let bestDist = hitRadiusPx;

  for (const road of state.network.roads) {
    const geom = getRoadGeometry(road, state, camera, viewport);
    if (!geom) continue;

    // Prioritize midpoint badge hit box (generous 44px-equivalent touch area)
    const midDist = Math.hypot(screenX - geom.mid.x, screenY - geom.mid.y);
    if (midDist <= Math.max(hitRadiusPx, 24) && midDist < bestDist) {
      bestDist = midDist;
      bestRoad = road;
    }

    // Sample points along the arc
    for (let i = 1; i <= 11; i++) {
      const pt = geom.pointAt(i / 12);
      const d = Math.hypot(screenX - pt.x, screenY - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestRoad = road;
      }
    }
  }

  return bestRoad;
}

/**
 * Render abstract supply lines directly onto the map canvas using the active camera.
 */
export function renderNetworkLinks(ctx, viewport, camera, state, ui) {
  const roads = state.network?.roads || [];
  if (roads.length === 0) return;

  ctx.save();

  for (const road of roads) {
    const geom = getRoadGeometry(road, state, camera, viewport);
    if (!geom) continue;

    const lastEvent = ui.lastShipmentByRoad?.get(road.id) || null;
    const statusInfo = getRoadStatus(road, state, lastEvent);
    const meta = RESOURCE_META[road.resource] || RESOURCE_META.food;
    const isSelected = ui.selectedRoadId === road.id;
    const isBlocked = statusInfo.status === 'blocked';

    // Dark outline halo for high contrast against any terrain
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(geom.sx, geom.sy);
    ctx.quadraticCurveTo(geom.cx, geom.cy, geom.ex, geom.ey);
    ctx.strokeStyle = 'rgba(10, 19, 27, 0.85)';
    ctx.lineWidth = isSelected ? 8 : 6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Primary directed link stroke
    ctx.beginPath();
    ctx.moveTo(geom.sx, geom.sy);
    ctx.quadraticCurveTo(geom.cx, geom.cy, geom.ex, geom.ey);
    ctx.strokeStyle = isSelected ? '#7cd4ff' : isBlocked ? '#e68a3c' : meta.color;
    ctx.lineWidth = isSelected ? 4 : 3;
    if (isBlocked) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Filled directional arrowhead pointing strictly from -> to
    const arrowLen = isSelected ? 11 : 9;
    ctx.translate(geom.arrowPt.x, geom.arrowPt.y);
    ctx.rotate(geom.arrowAngle);
    ctx.beginPath();
    ctx.moveTo(arrowLen * 0.55, 0);
    ctx.lineTo(-arrowLen * 0.65, -arrowLen * 0.52);
    ctx.lineTo(-arrowLen * 0.35, 0);
    ctx.lineTo(-arrowLen * 0.65, arrowLen * 0.52);
    ctx.closePath();
    ctx.fillStyle = isSelected ? '#7cd4ff' : isBlocked ? '#f2a154' : meta.color;
    ctx.strokeStyle = '#0c1720';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Compact midpoint badge showing commodity + lastSent/capacity (+ blocked mark)
    const badgeText = `${isBlocked ? '! ' : ''}${meta.short} ${road.lastSent}/${road.capacity}`;
    ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
    const textW = ctx.measureText(badgeText).width;
    const pillW = textW + 14;
    const pillH = 20;
    const bx = Math.max(4, Math.min(viewport.width - pillW - 4, geom.mid.x - pillW / 2));
    const by = Math.max(4, Math.min(viewport.height - pillH - 4, geom.mid.y - pillH / 2));

    ctx.fillStyle = isBlocked ? 'rgba(66, 30, 14, 0.95)' : 'rgba(13, 25, 35, 0.94)';
    ctx.strokeStyle = isSelected ? '#7cd4ff' : isBlocked ? '#e68a3c' : meta.color;
    ctx.lineWidth = isSelected ? 2 : 1.25;
    ctx.beginPath();
    ctx.roundRect(bx, by, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isBlocked ? '#ffd9b3' : '#f8f3e8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + pillW / 2, by + pillH / 2 + 0.5);
  }

  ctx.restore();
}
