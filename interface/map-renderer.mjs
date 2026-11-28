// AEON M1 Canvas Cartographic Map Renderer & Camera Math (dependency-free)

export const MIN_TILE_PX = 24;
export const MAX_TILE_PX = 148;

const TERRAIN_PALETTE = {
  water: { base: '#1a4966', accent: '#256286', stroke: '#13374d' },
  plain: { base: '#5f7d4e', accent: '#759660', stroke: '#4c663e' },
  forest: { base: '#2f5a3e', accent: '#427653', stroke: '#234530' },
  hill: { base: '#856c47', accent: '#9e8359', stroke: '#6c5637' },
  mountain: { base: '#5e666e', accent: '#838c94', stroke: '#484f57' },
};

const CLIMATE_TINT = {
  dry: 'rgba(224, 168, 76, 0.14)',
  temperate: 'rgba(0, 0, 0, 0)',
  cold: 'rgba(182, 224, 248, 0.18)',
};

const PRIORITY_BADGE = {
  food: { letter: 'F', color: '#7bc96f' },
  growth: { letter: 'G', color: '#e6b84c' },
  industry: { letter: 'I', color: '#d88b52' },
  knowledge: { letter: 'K', color: '#74b9e6' },
};

/**
 * Compute bounds for zoom given viewport and grid dimensions.
 */
export function getZoomBounds(viewportWidth, viewportHeight, gridWidth, gridHeight) {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const fitX = (safeW * 0.9) / Math.max(1, gridWidth);
  const fitY = (safeH * 0.9) / Math.max(1, gridHeight);
  const fitTilePx = Math.max(MIN_TILE_PX, Math.min(MAX_TILE_PX, Math.min(fitX, fitY)));
  const minTilePx = Math.max(18, Math.min(MIN_TILE_PX, Math.floor(fitTilePx * 0.65)));
  const maxTilePx = Math.max(MAX_TILE_PX, Math.ceil(fitTilePx * 2.4));
  return { fitTilePx, minTilePx, maxTilePx };
}

/**
 * Fit camera so the entire tile grid sits comfortably centered inside the viewport.
 */
export function fitCamera(viewportWidth, viewportHeight, gridWidth, gridHeight) {
  const { fitTilePx } = getZoomBounds(viewportWidth, viewportHeight, gridWidth, gridHeight);
  return clampCamera(
    {
      cx: gridWidth / 2,
      cy: gridHeight / 2,
      tilePx: fitTilePx,
    },
    viewportWidth,
    viewportHeight,
    gridWidth,
    gridHeight
  );
}

/**
 * Clamp camera so zoom stays within safe bounds and the map stays reachable in view.
 */
export function clampCamera(camera, viewportWidth, viewportHeight, gridWidth, gridHeight) {
  const { minTilePx, maxTilePx } = getZoomBounds(viewportWidth, viewportHeight, gridWidth, gridHeight);
  const tilePx = Math.max(minTilePx, Math.min(maxTilePx, camera.tilePx));
  const halfVisibleW = Math.max(0.5, viewportWidth / (2 * tilePx));
  const halfVisibleH = Math.max(0.5, viewportHeight / (2 * tilePx));
  const padX = Math.min(1.5, gridWidth * 0.25);
  const padY = Math.min(1.5, gridHeight * 0.25);

  let cx = camera.cx;
  let cy = camera.cy;

  if (gridWidth <= halfVisibleW * 2) {
    // Allow subtle panning even when the whole map fits, while keeping map visible.
    const slackX = Math.max(0.75, halfVisibleW * 0.35);
    cx = Math.max(gridWidth / 2 - slackX, Math.min(gridWidth / 2 + slackX, cx));
  } else {
    const minX = Math.max(0, halfVisibleW - padX);
    const maxX = Math.min(gridWidth, gridWidth - halfVisibleW + padX);
    cx = minX <= maxX ? Math.max(minX, Math.min(maxX, cx)) : gridWidth / 2;
  }

  if (gridHeight <= halfVisibleH * 2) {
    const slackY = Math.max(0.75, halfVisibleH * 0.35);
    cy = Math.max(gridHeight / 2 - slackY, Math.min(gridHeight / 2 + slackY, cy));
  } else {
    const minY = Math.max(0, halfVisibleH - padY);
    const maxY = Math.min(gridHeight, gridHeight - halfVisibleH + padY);
    cy = minY <= maxY ? Math.max(minY, Math.min(maxY, cy)) : gridHeight / 2;
  }

  return { cx, cy, tilePx };
}

/**
 * Pan camera by CSS pixel delta (drag right moves camera center left).
 */
export function panCameraBy(camera, dxPx, dyPx, viewportWidth, viewportHeight, gridWidth, gridHeight) {
  return clampCamera(
    {
      cx: camera.cx - dxPx / camera.tilePx,
      cy: camera.cy - dyPx / camera.tilePx,
      tilePx: camera.tilePx,
    },
    viewportWidth,
    viewportHeight,
    gridWidth,
    gridHeight
  );
}

/**
 * Zoom camera around a screen anchor point (CSS px relative to canvas top-left).
 */
export function zoomCameraAt(
  camera,
  factor,
  anchorX,
  anchorY,
  viewportWidth,
  viewportHeight,
  gridWidth,
  gridHeight
) {
  const { minTilePx, maxTilePx } = getZoomBounds(viewportWidth, viewportHeight, gridWidth, gridHeight);
  const nextTilePx = Math.max(minTilePx, Math.min(maxTilePx, camera.tilePx * factor));
  const worldX = camera.cx + (anchorX - viewportWidth / 2) / camera.tilePx;
  const worldY = camera.cy + (anchorY - viewportHeight / 2) / camera.tilePx;
  const nextCx = worldX - (anchorX - viewportWidth / 2) / nextTilePx;
  const nextCy = worldY - (anchorY - viewportHeight / 2) / nextTilePx;
  return clampCamera(
    { cx: nextCx, cy: nextCy, tilePx: nextTilePx },
    viewportWidth,
    viewportHeight,
    gridWidth,
    gridHeight
  );
}

/**
 * Convert canvas CSS coordinates to tile grid coordinates & row-major tile ID, or null if outside grid.
 */
export function screenToTile(screenX, screenY, camera, viewportWidth, viewportHeight, gridWidth, gridHeight) {
  const worldX = camera.cx + (screenX - viewportWidth / 2) / camera.tilePx;
  const worldY = camera.cy + (screenY - viewportHeight / 2) / camera.tilePx;
  const tx = Math.floor(worldX);
  const ty = Math.floor(worldY);
  if (tx < 0 || ty < 0 || tx >= gridWidth || ty >= gridHeight) {
    return null;
  }
  return { x: tx, y: ty, id: ty * gridWidth + tx };
}

/**
 * Convert tile grid coordinates to top-left CSS pixel coordinates on canvas.
 */
export function tileToScreen(tx, ty, camera, viewportWidth, viewportHeight) {
  return {
    x: (tx - camera.cx) * camera.tilePx + viewportWidth / 2,
    y: (ty - camera.cy) * camera.tilePx + viewportHeight / 2,
    size: camera.tilePx,
  };
}

/**
 * Ensure a specific tile is comfortably inside the visible viewport by shifting camera minimally.
 */
export function panToTile(camera, tx, ty, viewportWidth, viewportHeight, gridWidth, gridHeight) {
  const pos = tileToScreen(tx, ty, camera, viewportWidth, viewportHeight);
  const margin = Math.min(48, Math.min(viewportWidth, viewportHeight) * 0.16);
  let dx = 0;
  let dy = 0;
  if (pos.x < margin) dx = margin - pos.x;
  else if (pos.x + pos.size > viewportWidth - margin) dx = viewportWidth - margin - (pos.x + pos.size);

  if (pos.y < margin) dy = margin - pos.y;
  else if (pos.y + pos.size > viewportHeight - margin) dy = viewportHeight - margin - (pos.y + pos.size);

  if (dx === 0 && dy === 0) return camera;
  return panCameraBy(camera, dx, dy, viewportWidth, viewportHeight, gridWidth, gridHeight);
}

function drawTerrainDetail(ctx, terrain, x, y, size, tileId, fertility) {
  const palette = TERRAIN_PALETTE[terrain] || TERRAIN_PALETTE.plain;

  if (terrain === 'water') {
    ctx.strokeStyle = 'rgba(173, 219, 240, 0.25)';
    ctx.lineWidth = Math.max(1, size * 0.025);
    const waveY1 = y + size * 0.36;
    const waveY2 = y + size * 0.64;
    ctx.beginPath();
    ctx.moveTo(x + size * 0.18, waveY1);
    ctx.quadraticCurveTo(x + size * 0.35, waveY1 - size * 0.06, x + size * 0.52, waveY1);
    ctx.quadraticCurveTo(x + size * 0.68, waveY1 + size * 0.06, x + size * 0.82, waveY1);
    ctx.moveTo(x + size * 0.24, waveY2);
    ctx.quadraticCurveTo(x + size * 0.44, waveY2 - size * 0.05, x + size * 0.64, waveY2);
    ctx.stroke();
    return;
  }

  if (terrain === 'plain') {
    // Subtle fertility grass strokes
    const blades = fertility >= 60 ? 3 : 2;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(1, size * 0.03);
    for (let i = 0; i < blades; i++) {
      const ox = x + size * (0.26 + ((tileId * 17 + i * 29) % 48) / 100);
      const oy = y + size * (0.34 + ((tileId * 13 + i * 31) % 42) / 100);
      ctx.beginPath();
      ctx.moveTo(ox, oy + size * 0.09);
      ctx.lineTo(ox - size * 0.03, oy);
      ctx.moveTo(ox, oy + size * 0.09);
      ctx.lineTo(ox + size * 0.04, oy + size * 0.01);
      ctx.stroke();
    }
    return;
  }

  if (terrain === 'forest') {
    const trees = [
      [0.34, 0.46, 0.15],
      [0.64, 0.42, 0.14],
      [0.48, 0.64, 0.16],
    ];
    for (const [rx, ry, r] of trees) {
      const cx = x + size * rx;
      const cy = y + size * ry;
      const w = size * r;
      const h = size * r * 1.45;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h);
      ctx.lineTo(cx - w, cy + h * 0.3);
      ctx.lineTo(cx + w, cy + h * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1b3524';
      ctx.fillRect(cx - w * 0.18, cy + h * 0.3, w * 0.36, h * 0.3);
    }
    return;
  }

  if (terrain === 'hill') {
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(x + size * 0.38, y + size * 0.66, size * 0.24, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + size * 0.64, y + size * 0.62, size * 0.21, Math.PI, 0);
    ctx.fill();
    return;
  }

  if (terrain === 'mountain') {
    const peakX = x + size * 0.5;
    const peakY = y + size * 0.2;
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(peakX, peakY);
    ctx.lineTo(x + size * 0.18, y + size * 0.78);
    ctx.lineTo(x + size * 0.82, y + size * 0.78);
    ctx.closePath();
    ctx.fill();
    // Snow cap
    ctx.fillStyle = 'rgba(244, 248, 252, 0.82)';
    ctx.beginPath();
    ctx.moveTo(peakX, peakY);
    ctx.lineTo(x + size * 0.38, y + size * 0.43);
    ctx.lineTo(x + size * 0.5, y + size * 0.39);
    ctx.lineTo(x + size * 0.62, y + size * 0.43);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSettlement(ctx, settlement, x, y, size, isShortage) {
  const cx = x + size * 0.5;
  const cy = y + size * 0.46;
  const iconR = Math.max(8, size * 0.22);

  // Shortage halo
  if (isShortage) {
    ctx.strokeStyle = '#ff6354';
    ctx.lineWidth = Math.max(2.5, size * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, iconR * 1.45, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm parchment medallion
  ctx.fillStyle = '#1b2b38';
  ctx.strokeStyle = isShortage ? '#ff7d70' : '#f0be5b';
  ctx.lineWidth = Math.max(1.5, size * 0.035);
  ctx.beginPath();
  ctx.arc(cx, cy, iconR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Simple architectural roof + keep silhouette
  ctx.fillStyle = '#f4efe3';
  ctx.beginPath();
  ctx.moveTo(cx, cy - iconR * 0.56);
  ctx.lineTo(cx - iconR * 0.52, cy - iconR * 0.04);
  ctx.lineTo(cx + iconR * 0.52, cy - iconR * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(cx - iconR * 0.38, cy - iconR * 0.04, iconR * 0.76, iconR * 0.54);

  // Priority pip at top-right of medallion
  const badge = PRIORITY_BADGE[settlement.priority] || PRIORITY_BADGE.food;
  const pipR = Math.max(5.5, size * 0.11);
  const pipX = cx + iconR * 0.85;
  const pipY = cy - iconR * 0.75;
  ctx.fillStyle = badge.color;
  ctx.beginPath();
  ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0c1720';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  if (size >= 44) {
    ctx.fillStyle = '#11161b';
    ctx.font = `700 ${Math.max(8, Math.round(pipR * 1.25))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge.letter, pipX, pipY + 0.5);
  }

  // Settlement name ribbon when zoomed enough to read clearly
  if (size >= 40) {
    const label = settlement.name.length > 12 ? settlement.name.slice(0, 11) + '…' : settlement.name;
    const fontSize = Math.max(10, Math.min(13, Math.round(size * 0.17)));
    ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
    const textW = ctx.measureText(label).width;
    const pillW = Math.min(size * 0.94, textW + 10);
    const pillH = fontSize + 5;
    const pillX = cx - pillW / 2;
    const pillY = y + size - pillH - Math.max(2, size * 0.04);

    ctx.fillStyle = isShortage ? 'rgba(92, 20, 18, 0.92)' : 'rgba(13, 24, 34, 0.9)';
    ctx.strokeStyle = isShortage ? '#ff6b5e' : 'rgba(240, 190, 91, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8f3e8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, pillY + pillH / 2 + 0.5, pillW - 6);
  }
}

/**
 * Render the full map frame (demand-driven; caller invokes only on state/camera/UI changes).
 */
export function renderMap(ctx, viewport, camera, state, ui) {
  const { width: vw, height: vh } = viewport;
  const { width: gw, height: gh } = state.config;
  const tilePx = camera.tilePx;

  ctx.clearRect(0, 0, vw, vh);

  // Subtle parchment-navy sea backdrop frame around the world
  const origin = tileToScreen(0, 0, camera, vw, vh);
  const mapW = gw * tilePx;
  const mapH = gh * tilePx;

  // Map drop shadow & outer chart border
  ctx.save();
  ctx.fillStyle = '#0a131b';
  ctx.fillRect(origin.x - 4, origin.y - 4, mapW + 8, mapH + 8);
  ctx.strokeStyle = 'rgba(224, 171, 72, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(origin.x - 4, origin.y - 4, mapW + 8, mapH + 8);
  ctx.restore();

  // Index settlements by tile ID for O(1) lookup
  const settlementByTile = new Map();
  for (const s of state.settlements) {
    settlementByTile.set(s.tile, s);
  }

  // Visible tile bounds (culls offscreen tiles for 64x64 performance)
  const startX = Math.max(0, Math.floor(camera.cx - vw / (2 * tilePx)) - 1);
  const endX = Math.min(gw - 1, Math.ceil(camera.cx + vw / (2 * tilePx)) + 1);
  const startY = Math.max(0, Math.floor(camera.cy - vh / (2 * tilePx)) - 1);
  const endY = Math.min(gh - 1, Math.ceil(camera.cy + vh / (2 * tilePx)) + 1);

  for (let ty = startY; ty <= endY; ty++) {
    for (let tx = startX; tx <= endX; tx++) {
      const id = ty * gw + tx;
      const tile = state.tiles[id];
      if (!tile) continue;

      const sx = origin.x + tx * tilePx;
      const sy = origin.y + ty * tilePx;
      const palette = TERRAIN_PALETTE[tile.terrain] || TERRAIN_PALETTE.plain;

      // Base terrain fill
      ctx.fillStyle = palette.base;
      ctx.fillRect(sx, sy, tilePx + 0.5, tilePx + 0.5);

      // Climate atmospheric tint
      const tint = CLIMATE_TINT[tile.climate];
      if (tint && tint !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = tint;
        ctx.fillRect(sx, sy, tilePx, tilePx);
      }

      // Cartographic terrain motif
      if (tilePx >= 26) {
        drawTerrainDetail(ctx, tile.terrain, sx, sy, tilePx, tile.id, tile.fertility);
      }

      // Subtle grid hairlines
      ctx.strokeStyle = 'rgba(12, 23, 32, 0.34)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, tilePx - 1, tilePx - 1);

      // Owned territory border highlight
      if (tile.owner) {
        ctx.strokeStyle = 'rgba(240, 190, 91, 0.78)';
        ctx.lineWidth = Math.max(2, tilePx * 0.045);
        ctx.strokeRect(sx + 2, sy + 2, tilePx - 4, tilePx - 4);
      }

      // Settlement marker
      const settlement = settlementByTile.get(tile.id);
      if (settlement) {
        const isShortage =
          settlement.stock.food <= 0 || Boolean(ui.shortageSettlementIds?.has(settlement.id));
        drawSettlement(ctx, settlement, sx, sy, tilePx, isShortage);
      }
    }
  }

  // Selected / keyboard-focused tile reticle
  if (ui.selectedTileId !== null && ui.selectedTileId !== undefined) {
    const tile = state.tiles[ui.selectedTileId];
    if (tile) {
      const sx = origin.x + tile.x * tilePx;
      const sy = origin.y + tile.y * tilePx;
      ctx.save();
      ctx.strokeStyle = '#0c1720';
      ctx.lineWidth = 5;
      ctx.strokeRect(sx + 2.5, sy + 2.5, tilePx - 5, tilePx - 5);
      ctx.strokeStyle = ui.keyboardActive ? '#7cd4ff' : '#f7d06b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sx + 2.5, sy + 2.5, tilePx - 5, tilePx - 5);
      ctx.restore();
    }
  }

  // On-map contextual callout badges (e.g. "+2 Food", "Shortage!", "Founded!")
  if (ui.callouts && ui.callouts.length > 0) {
    ctx.save();
    ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const callout of ui.callouts) {
      const tile = state.tiles[callout.tileId];
      if (!tile) continue;
      const sx = origin.x + (tile.x + 0.5) * tilePx;
      const sy = origin.y + tile.y * tilePx - 8;
      const textW = ctx.measureText(callout.text).width;
      const w = textW + 12;
      const h = 20;
      const bx = Math.max(6, Math.min(vw - w - 6, sx - w / 2));
      const by = Math.max(6, Math.min(vh - h - 6, sy - h / 2));
      ctx.fillStyle =
        callout.tone === 'shortage'
          ? 'rgba(130, 26, 22, 0.94)'
          : callout.tone === 'success'
            ? 'rgba(22, 72, 46, 0.94)'
            : 'rgba(18, 36, 50, 0.94)';
      ctx.strokeStyle =
        callout.tone === 'shortage'
          ? '#ff7d70'
          : callout.tone === 'success'
            ? '#7bc96f'
            : '#e0ab48';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, h, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9ee';
      ctx.fillText(callout.text, bx + w / 2, by + h / 2 + 0.5);
    }
    ctx.restore();
  }
}
