import {mountOreProvisionChoice} from './ore-provision-choice.mjs';
// AEON D1 Living Settlements & Regional Economy — Map-First Mobile Shell (dependency-free, zero simulation rules)

const SEASONS = [
  { name: 'Spring', short: 'Spr' },
  { name: 'Summer', short: 'Sum' },
  { name: 'Autumn', short: 'Aut' },
  { name: 'Winter', short: 'Win' },
];

const STOCK_META = {
  food: { label: 'Food', short: 'F', color: '#68b884' },
  timber: { label: 'Timber', short: 'T', color: '#d49552' },
  ore: { label: 'Ore', short: 'O', color: '#a8b6c9' },
  tools: { label: 'Tools', short: 'Tl', color: '#74b9e6' },
};

/** A present-stock comparison only. The player chooses the focus; no command is submitted here. */
export function describeWorkshopChoice(town, quote) {
  if (town.focus !== 'craft' || !quote || quote.tools !== 0 || quote.farmFood <= quote.craftFood ||
      ![quote.farmFood, quote.craftFood].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  return `Craft has no quoted tool run with current stock and workers. Food focus could grow ${quote.farmFood} instead; new supplies can change the quote.`;
}

/** Local observation, not a shipping forecast or an order. Existing stock can be hauled even on barren land. */
export function describeOreRouteOrigin(origin, quote) {
  const stored = origin?.stocks?.ore;
  const mine = quote?.mineOre;
  if (!Number.isSafeInteger(stored) || stored < 0 || !Number.isSafeInteger(mine) || mine < 0) return null;
  if (stored > 0) return `${stored} ore stored at the origin. A delivery depends on the route and available cargo.`;
  if (mine > 0) return `No ore stored here yet. Mine focus could add ${mine} this season with current workers; check meals first.`;
  return 'No ore stored here, and Mine would produce none this season with current land and workers. Check the other town before spending timber.';
}

// A dry established road may only be missing ore at its own origin. This is a local production quote, not a shipment.
export function idleOreRoadWork(route, origin, destination, quote) {
  if (route.good !== 'ore' || route.lastShipped !== 0 || route.capacity <= 0 ||
      !origin || !destination || origin.id !== route.from || destination.id !== route.to ||
      origin.adults + origin.youth + origin.elders === 0 ||
      destination.adults + destination.youth + destination.elders === 0 ||
      origin.focus === 'mine' || origin.stocks.ore !== 0 || destination.stocks.ore !== 0 ||
      !Number.isSafeInteger(quote?.mineOre) || quote.mineOre <= 0 ||
      !Number.isSafeInteger(quote.meals) || quote.meals <= 0 ||
      !Number.isSafeInteger(quote.storedFood) || quote.storedFood < quote.meals) return null;
  return `No ore is stored at ${origin.name} or ${destination.name}. With current workers, Mine at ${origin.name} could add ${quote.mineOre} ore but grows no food. Delivery is not guaranteed.`;
}

export function bindOreRouteOrigin(note, goodSelect, origin, getQuote) {
  const sync = () => {
    const message = goodSelect.value === 'ore' ? describeOreRouteOrigin(origin, getQuote(origin.id)) : null;
    note.hidden = !message;
    note.textContent = message || '';
  };
  goodSelect.addEventListener('change', sync);
  sync();
}

// A choice from the same local production quote; never schedule work or assume a road delivery.
export function describeWorkshopInputChoice(town, quote) {
  if (!quote || quote.tools !== 0 || quote.meals <= 0 || quote.storedFood < quote.meals) return null;
  if (town.stocks.ore === 0 && quote.ore === 0 && quote.mineOre > 0) {
    return `Mine could extract ${quote.mineOre} ore; Materials would add none. Recheck food before switching.`;
  }
  if (town.stocks.timber === 0 && town.stocks.ore > 0 && quote.timber > 0) {
    if (quote.guarded?.timber > 0) return `With ore already stored, Materials with meal reserve could gather ${quote.guarded.timber} timber.`;
    return `With ore already stored, Materials could gather ${quote.timber} timber. Recheck food before switching.`;
  }
  return null;
}

const STOCK_KEYS = ['food', 'timber', 'ore', 'tools'];

const FOCUS_META = [
  { id: 'food', label: 'Food', color: '#68b884' },
  { id: 'materials', label: 'Materials', color: '#d49552' },
  { id: 'craft', label: 'Craft', color: '#74b9e6' },
  { id: 'mine', label: 'Mine', color: '#c3b4cc' },
  { id: 'reserve-work', label: 'Materials with meal reserve', color: '#92b7a2' },
];

const WARNING_META = {
  hunger: { label: 'Low food reserve', severity: 'danger', hint: 'Stored food is below the next season’s household needs, before new supply.' },
  isolated: { label: 'Isolated', severity: 'warn', hint: 'No active trade route' },
  crowding: { label: 'Crowding', severity: 'warn', hint: 'Population exceeds housing' },
  'storage-full': { label: 'Storage Full', severity: 'warn', hint: 'Town reserves at cap' },
};

const TERRAIN_PALETTE = {
  water: { cold: '#1a425e', temperate: '#1d4d6d', dry: '#21566f' },
  plain: { cold: '#6d8267', temperate: '#6d8f58', dry: '#a79561' },
  forest: { cold: '#2f5446', temperate: '#366544', dry: '#5e6b44' },
  hill: { cold: '#73766f', temperate: '#877859', dry: '#9c7852' },
  mountain: { cold: '#6e7b88', temperate: '#68717a', dry: '#7e7064' },
};

const DEFAULT_TOWN_NAMES = [
  'Oakhaven',
  'Timberford',
  'Ironcrag',
  'Clearwater',
  'Highwatch',
  'Stonebridge',
  'Millbrook',
  'Redridge',
  'Aldervale',
  'Frostholm',
  'Ashford',
  'Pinecrest',
];

const CACHE_TILE_PX = 16;
const MIN_TILE_PX = 8;
const MAX_TILE_PX = 76;

function capitalize(word) {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : '';
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function townPop(town) {
  return town.youth + town.adults + town.elders;
}

// Graduated occupied-settlement footprints. Shape still identifies the realm.
// These are visual tiers, not a population estimate or a larger hit target.
// Information-era realm marker at the oldest occupied settlement: UI-only, no persisted state.
export function informationMapTown(era,towns){
 return era==='information' ? towns.find(t=>t.adults+t.youth+t.elders>0)?.id??null : null;
}
export function industrialMapTown(era,towns){
 return era==='industrial'||era==='information' ? towns.find(t=>t.adults+t.youth+t.elders>0)?.id??null : null;
}
export function paintIndustrialEraCollar(ctx,cx,cy,r){
 const outer=r+1.8,half=Math.max(1.6,Math.min(2.6,r*0.18));
 ctx.save();
 ctx.strokeStyle='#09131c';ctx.lineWidth=2.6;
 ctx.beginPath();ctx.arc(cx,cy,r+0.8,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle='#f5e3c6';ctx.lineWidth=1.2;
 ctx.beginPath();ctx.arc(cx,cy,r+0.8,0,Math.PI*2);ctx.stroke();
 ctx.fillStyle='#f5e3c6';ctx.strokeStyle='#09131c';ctx.lineWidth=1;
 ctx.beginPath();
 ctx.rect(cx-half,cy-outer,half*2,2.1);
 ctx.rect(cx-half,cy+outer-2.1,half*2,2.1);
 ctx.rect(cx-outer,cy-half,2.1,half*2);
 ctx.rect(cx+outer-2.1,cy-half,2.1,half*2);
 ctx.fill();ctx.stroke();
 ctx.restore();
}
export function paintInformationNetworkMark(ctx,x,y){
 ctx.save();ctx.strokeStyle='#f4ebfb';ctx.lineWidth=1.2;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(x-3.5,y+3);ctx.lineTo(x,y-3);ctx.lineTo(x+3.5,y+3);ctx.stroke();
 ctx.fillStyle='#f4ebfb';
 ctx.beginPath();
 for(const [dx,dy] of [[-3.5,3],[0,-3],[3.5,3]]){
  ctx.moveTo(x+dx+1.5,y+dy);ctx.arc(x+dx,y+dy,1.5,0,Math.PI*2);
 }
 ctx.fill();ctx.restore();
}
export function settlementShieldRadius(tilePx, town) {
  const residents = townPop(town);
  const scale = residents === 0 ? 0.76 : residents < 8 ? 0.88 :
    residents < 16 ? 1 : residents < 24 ? 1.13 : 1.26;
  return Math.max(7, Math.min(16, tilePx * 0.34)) * scale;
}

// An empty settlement still exists for selection and trade. Its sound foundations are not working homes.
export function paintEmptySettlement(ctx, cx, cy, r) {
  ctx.strokeStyle = '#c4c5c3';
  ctx.lineWidth = Math.max(1.2, r * 0.16);
  ctx.beginPath();
  ctx.moveTo(cx-r*.53,cy+r*.25);
  ctx.lineTo(cx-r*.53,cy-r*.09);
  ctx.lineTo(cx-r*.17,cy-r*.43);
  ctx.moveTo(cx+r*.10,cy-r*.32);
  ctx.lineTo(cx+r*.50,cy-r*.08);
  ctx.lineTo(cx+r*.50,cy+r*.25);
  ctx.moveTo(cx-r*.32,cy+r*.25);
  ctx.lineTo(cx+r*.27,cy+r*.25);
  ctx.stroke();
}

// Represent built housing separately from occupancy (already encoded by shield radius).
// One compound fill avoids a new layer, image, or fill call per additional roof.
export function paintSettlementFootprint(ctx, cx, cy, r, town, showDevelopment) {
  const hs = r * 0.48;
  const roof = (x, y, size, peak) => {
    ctx.moveTo(x, y - peak);
    ctx.lineTo(x + size, y - size * 0.1);
    ctx.lineTo(x + size * 0.72, y - size * 0.1);
    ctx.lineTo(x + size * 0.72, y + size * 0.85);
    ctx.lineTo(x - size * 0.72, y + size * 0.85);
    ctx.lineTo(x - size * 0.72, y - size * 0.1);
    ctx.lineTo(x - size, y - size * 0.1);
    ctx.closePath();
  };
  ctx.beginPath();
  if (showDevelopment && town.housing >= 16 && r >= 7) {
    roof(cx - r * 0.42, cy + r * 0.11, r * 0.28, r * 0.28);
    roof(cx, cy + r * 0.03, r * 0.28, r * 0.52);
    roof(cx + r * 0.42, cy + r * 0.11, r * 0.28, r * 0.28);
  } else if (showDevelopment && town.housing >= 10 && r >= 7) {
    roof(cx - r * 0.34, cy + r * 0.06, r * 0.32, r * 0.41);
    roof(cx + r * 0.34, cy + r * 0.09, r * 0.32, r * 0.31);
  } else {
    roof(cx, cy, hs, hs);
  }
  ctx.fill();
}

export const SETTLEMENT_EVOLUTION_MIN_TILE_PX = 16;

// Authoritative settlement evolution hierarchy from snapshot population, housing, stability,
// connected road infrastructure, and durable workbench asset (never inferred from stocks).
export function settlementEvolutionTier(town, connectedRoutes = 0) {
  if (!town) return 'empty';
  const pop = townPop(town);
  if (!Number.isSafeInteger(pop) || pop <= 0) return 'empty';
  const housing = Number.isSafeInteger(town.housing) ? town.housing : 0;
  const routes = Number.isSafeInteger(connectedRoutes) && connectedRoutes > 0 ? connectedRoutes : 0;
  const warnings = Array.isArray(town.warnings) ? town.warnings : [];
  const stable = !warnings.includes('hunger') && !warnings.includes('crowding');
  if (pop >= 16 && housing >= 16 && stable && routes >= 1 && (town.workbench === true || routes >= 2)) {
    return 'mature';
  }
  if (pop >= 10 && housing >= 10 && stable && routes >= 1) {
    return 'regional-center';
  }
  return 'growing';
}

function traceOctagon(ctx, cx, cy, apothem) {
  const k = apothem * (Math.SQRT2 - 1);
  ctx.moveTo(cx - k, cy - apothem);
  ctx.lineTo(cx + k, cy - apothem);
  ctx.lineTo(cx + apothem, cy - k);
  ctx.lineTo(cx + apothem, cy + k);
  ctx.lineTo(cx + k, cy + apothem);
  ctx.lineTo(cx - k, cy + apothem);
  ctx.lineTo(cx - apothem, cy + k);
  ctx.lineTo(cx - apothem, cy - k);
  ctx.closePath();
}

// Shield silhouette stays strictly within radius r so it clears workbench, work plan, warning pip, and name pill.
export function traceSettlementShieldPath(ctx, cx, cy, r, tier, tilePx, enabled) {
  ctx.beginPath();
  if (enabled && tilePx >= SETTLEMENT_EVOLUTION_MIN_TILE_PX && tier === 'mature') {
    traceOctagon(ctx, cx, cy, r);
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
}

// Static interior architectural hierarchy distinguishing growing towns (plain circle),
// stable regional centers (inner civic ring + plinth), and mature developed towns
// (octagonal civic bastion + inner octagon bezel + stepped 2-tier plinth).
export function paintSettlementEvolution(ctx, cx, cy, r, tilePx, town, connectedRoutes, enabled) {
  if (!enabled || tilePx < SETTLEMENT_EVOLUTION_MIN_TILE_PX || r < 7) return null;
  const tier = settlementEvolutionTier(town, connectedRoutes);
  if (tier === 'empty' || tier === 'growing') return tier;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (tier === 'regional-center') {
    ctx.strokeStyle = 'rgba(212, 226, 236, 0.72)';
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#d4e2ec';
    ctx.lineWidth = Math.max(1.1, r * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.46, cy + r * 0.52);
    ctx.lineTo(cx + r * 0.46, cy + r * 0.52);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#f2dfa8';
    ctx.lineWidth = Math.max(1.15, r * 0.11);
    ctx.beginPath();
    traceOctagon(ctx, cx, cy, r * 0.78);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - r * 0.50, cy + r * 0.48);
    ctx.lineTo(cx + r * 0.50, cy + r * 0.48);
    ctx.moveTo(cx - r * 0.34, cy + r * 0.62);
    ctx.lineTo(cx + r * 0.34, cy + r * 0.62);
    ctx.stroke();
  }
  ctx.restore();
  return tier;
}

// Assigned work beside a settlement, from state the map already holds: the town's declared
// focus and its working-age adults. This is a work plan, NOT measured output. Where the
// engine can quote guard work, show the local work the reserve currently permits. Shape
// (not colour) names the work: striped field, log pile, workshop with chimney, spoil heap.
export function settlementWorkTier(town, quote = null) {
  const adults = Number.isSafeInteger(town.adults) ? town.adults : 0;
  const patches = adults >= 16 ? 3 : adults >= 8 ? 2 : adults >= 1 ? 1 : 0;
  const kind = town.focus === 'food' ? 'field' : town.focus === 'materials' ? 'wood'
    : town.focus === 'reserve-work' ? (!quote || quote.guarded ? 'wood' : quote.farmFood > 0 ? 'field' : null)
    : town.focus === 'craft' ? 'workshop' : town.focus === 'mine' ? 'heap' : null;
  return kind && patches ? { kind, patches } : null;
}

// Left of the shield (warning pip is upper-right, name pill below): one path, one fill, one stroke.
export function settlementWorkRects(cx, cy, r, tier) {
  const w = r * 0.9;
  const h = r * 0.5;
  const x0 = cx - r * 1.14 - w;
  const rects = [];
  const tris = [];
  for (let k = 0; k < tier.patches; k++) {
    const y0 = cy - r * 0.85 + k * (h + r * 0.1);
    if (tier.kind === 'field') {
      for (const f of [0, 0.36, 0.72]) rects.push([x0, y0 + h * f, w, h * 0.28]);
    } else if (tier.kind === 'wood') {
      const d = h * 0.5;
      rects.push([x0, y0 + h - d, w * 0.47, d], [x0 + w * 0.53, y0 + h - d, w * 0.47, d], [x0 + w * 0.26, y0 + h - d * 2.1, w * 0.47, d]);
    } else if (tier.kind === 'workshop') {
      rects.push([x0, y0 + h * 0.4, w, h * 0.6], [x0 + w * 0.08, y0, w * 0.22, h * 0.4]);
    } else {
      tris.push([x0 + w / 2, y0, x0, y0 + h, x0 + w, y0 + h]);
    }
  }
  return { rects, tris };
}

export function paintSettlementWork(ctx, cx, cy, r, town, color, enabled, quote) {
  if (!enabled || r < 7) return;
  const tier = settlementWorkTier(town, quote);
  if (!tier) return;
  const { rects, tris } = settlementWorkRects(cx, cy, r, tier);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#09131c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [x, y, w, h] of rects) ctx.rect(x, y, w, h);
  for (const [ax, ay, bx, by, qx, qy] of tris) {
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(qx, qy);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
}

// Durable built-workbench asset only (saved town.workbench === true).
// Never inferred from Craft focus, generic tool stocks, or realm-wide output.
export function hasBuiltWorkbench(town) {
  return Boolean(town && town.workbench === true);
}

// One bounded canvas path (trestle workbench silhouette) at close zoom (>= 24 px/tile),
// placed above-left of shield apex so it clears the shield, warning pip, work plan, trade badge, and name pill.
export function paintBuiltWorkbench(ctx, cx, cy, r, tilePx, town, enabled) {
  if (!enabled || tilePx < 24 || !hasBuiltWorkbench(town)) return;
  const bx = cx - Math.max(3.4, r * 0.38);
  const by = cy - r - 4.5;
  ctx.save();
  ctx.fillStyle = '#e5cf9c';
  ctx.strokeStyle = '#09131c';
  ctx.lineWidth = 1.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx - 3.5, by - 2.25);
  ctx.lineTo(bx + 3.5, by - 2.25);
  ctx.lineTo(bx + 3.5, by - 0.45);
  ctx.lineTo(bx + 2.5, by - 0.45);
  ctx.lineTo(bx + 2.5, by + 2.25);
  ctx.lineTo(bx + 0.9, by + 2.25);
  ctx.lineTo(bx + 0.9, by - 0.45);
  ctx.lineTo(bx - 0.9, by - 0.45);
  ctx.lineTo(bx - 0.9, by + 2.25);
  ctx.lineTo(bx - 2.5, by + 2.25);
  ctx.lineTo(bx - 2.5, by - 0.45);
  ctx.lineTo(bx - 3.5, by - 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Authoritative Chebyshev radius-2 founding territory & its harvestable forest tiles
// (matches gameplay/depth.mts territory() + potentials(): only forest in radius 2 yields timber).
export function foundingTerritoryTimber(world, centreTileId) {
  if (!world || !Array.isArray(world.tiles) || !Number.isSafeInteger(centreTileId)) return null;
  const centre = world.tiles[centreTileId];
  if (!centre || centre.terrain === 'water') return null;
  const minX = Math.max(0, centre.x - 2);
  const maxX = Math.min(world.width - 1, centre.x + 2);
  const minY = Math.max(0, centre.y - 2);
  const maxY = Math.min(world.height - 1, centre.y + 2);
  const forestTiles = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t = world.tiles[y * world.width + x];
      if (t && t.terrain === 'forest') forestTiles.push(t);
    }
  }
  return { minX, maxX, minY, maxY, forestTiles };
}

// Shown only while inspecting an unsettled land tile at readable zoom (>= 16 px/tile).
// Distinguishes harvestable timber inside the 5x5 reach from nearby foliage outside it.
export function paintFoundingTimberFootprint(ctx, world, centreTileId, camera, w, h, enabled) {
  if (!enabled || camera.tilePx < 16) return;
  const foot = foundingTerritoryTimber(world, centreTileId);
  if (!foot) return;
  const tl = worldTileToScreen(foot.minX, foot.minY, camera, w, h);
  const bw = (foot.maxX - foot.minX + 1) * camera.tilePx;
  const bh = (foot.maxY - foot.minY + 1) * camera.tilePx;
  const hasTimber = foot.forestTiles.length > 0;
  ctx.save();
  ctx.strokeStyle = hasTimber ? '#d49552' : 'rgba(212, 232, 245, 0.72)';
  ctx.lineWidth = hasTimber ? 1.6 : 1.4;
  ctx.setLineDash(hasTimber ? [6, 3] : [4, 4]);
  ctx.strokeRect(tl.x + 1, tl.y + 1, Math.max(4, bw - 2), Math.max(4, bh - 2));
  ctx.setLineDash([]);
  if (hasTimber) {
    const pad = Math.max(2, camera.tilePx * 0.11);
    const sz = Math.max(4, camera.tilePx - pad * 2);
    ctx.fillStyle = 'rgba(212, 149, 82, 0.18)';
    ctx.strokeStyle = '#d49552';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const ft of foot.forestTiles) {
      const p = worldTileToScreen(ft.x, ft.y, camera, w, h);
      ctx.rect(p.x + pad, p.y + pad, sz, sz);
    }
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// Standard dispatch walks committed route order. A temporary relay may run a different road first.
export function foodRoadOrderNote(routes, route) {
  if (route.good !== 'food') return null;
  const peers = routes.filter(other => other.from === route.from && other.good === 'food');
  const position = peers.findIndex(other => other.id === route.id);
  return peers.length > 1 && position >= 0
    ? `Normally ${position + 1} of ${peers.length} food roads from this town. Earlier roads can use up its surplus.`
    : null;
}

// Surface the existing road-order rule where the player allocates workers, not only in Route Inspector.
export function sharedFoodRoadForWork(state,town) {
  if (townPop(town) <= 0 || !town.warnings.includes('hunger')) return null;
  for (const [i,route] of state.routes.entries()) {
    if (route.good !== 'food' || route.to !== town.id) continue;
    const source=state.towns.find(t=>t.id===route.from);
    if (!source || townPop(source) <= 0) continue;
    const earlier=state.routes.slice(0,i).find(r=>r.good==='food'&&r.from===route.from&&r.to!==town.id);
    const other=earlier && state.towns.find(t=>t.id===earlier.to);
    if (other) return {routeId:route.id,source:source.name,other:other.name};
  }
  return null;
}

export function formatSeasonClock(turn) {
  const safeTurn = Math.max(0, Math.floor(Number(turn) || 0));
  const season = safeTurn % 4;
  const year = Math.floor(safeTurn / 4) + 1;
  const meta = SEASONS[season] || SEASONS[0];
  return {
    season,
    seasonName: meta.name,
    seasonShort: meta.short,
    year,
    short: `Y${year} · ${meta.short}`,
    long: `Year ${year}, ${meta.name} (Turn ${safeTurn})`,
  };
}

export function computeDepthCameraFit(world, viewportW, viewportH) {
  const w = Math.max(1, world.width);
  const h = Math.max(1, world.height);
  const vw = Math.max(160, viewportW);
  const vh = Math.max(160, viewportH);
  const padW = Math.max(16, vw * 0.94);
  const padH = Math.max(16, vh * 0.9);
  const fitTile = Math.min(padW / w, padH / h);
  // On 64x40 phone viewports, zoom slightly into the active center so terrain & towns are legible right away
  const preferred = Math.max(fitTile, Math.min(20, Math.max(vw, vh) / 26));
  const tilePx = clamp(preferred, MIN_TILE_PX, MAX_TILE_PX);
  return clampDepthCamera({ cx: w / 2, cy: h / 2, tilePx }, world, vw, vh);
}

export function clampDepthCamera(camera, world, viewportW, viewportH) {
  const w = Math.max(1, world.width);
  const h = Math.max(1, world.height);
  const vw = Math.max(120, viewportW);
  const vh = Math.max(120, viewportH);
  const fitMin = Math.max(MIN_TILE_PX, Math.min((vw * 0.85) / w, (vh * 0.85) / h));
  const tilePx = clamp(camera.tilePx, Math.min(MIN_TILE_PX, fitMin), MAX_TILE_PX);
  const halfCols = vw / (2 * tilePx);
  const halfRows = vh / (2 * tilePx);
  const marginX = Math.min(w * 0.35, 3);
  const marginY = Math.min(h * 0.35, 3);
  const minX = halfCols >= w / 2 ? w / 2 : Math.max(-marginX, halfCols - marginX);
  const maxX = halfCols >= w / 2 ? w / 2 : Math.min(w + marginX, w - halfCols + marginX);
  const minY = halfRows >= h / 2 ? h / 2 : Math.max(-marginY, halfRows - marginY);
  const maxY = halfRows >= h / 2 ? h / 2 : Math.min(h + marginY, h - halfRows + marginY);
  return {
    cx: clamp(camera.cx, Math.min(minX, maxX), Math.max(minX, maxX)),
    cy: clamp(camera.cy, Math.min(minY, maxY), Math.max(minY, maxY)),
    tilePx,
  };
}

export function worldTileToScreen(tx, ty, camera, viewportW, viewportH) {
  const x = viewportW / 2 + (tx - camera.cx) * camera.tilePx;
  const y = viewportH / 2 + (ty - camera.cy) * camera.tilePx;
  return { x, y, size: camera.tilePx };
}

// Capture center coordinates and bounds together for repeated paints of immutable path/world.
export function routePaintGeometry(world, path) {
  const xy = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const id of path) {
    const tile = world.tiles[id];
    if (!tile) continue;
    const x = tile.x + 0.5, y = tile.y + 0.5;
    xy.push(x, y);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return xy.length >= 4 ? {xy, bounds: {left, right, top, bottom}} : null;
}

// Restrict route painting, not simulation or hit testing. Bounds include every bend.
export function routePaintBounds(world, path) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, count = 0;
  for (const id of path) {
    const tile = world.tiles[id];
    if (!tile) continue;
    const x = tile.x + 0.5, y = tile.y + 0.5;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
    count++;
  }
  return count >= 2 ? {left, right, top, bottom} : null;
}

export function routeIntersectsViewport(bounds, camera, width, height) {
  if (!bounds) return false;
  // A 16px skirt covers the largest selected casing, antialiasing and mid-route arrow.
  const x = (width / 2 + 16) / camera.tilePx, y = (height / 2 + 16) / camera.tilePx;
  return bounds.right >= camera.cx - x && bounds.left <= camera.cx + x &&
    bounds.bottom >= camera.cy - y && bounds.top <= camera.cy + y;
}

/** Static map encoding of completed-season freight; no forecast and no additional draw pass. */
export function routeCargoWidth(tilePx, lastShipped, capacity, selected = false) {
  const activeWidth = selected ? Math.max(3.5, tilePx * 0.13) : Math.max(2.2, tilePx * 0.09);
  const load = Number.isSafeInteger(lastShipped) && lastShipped > 0 &&
    Number.isSafeInteger(capacity) && capacity > 0 ? Math.min(1, lastShipped / capacity) : 0;
  // Full-load width retains the previous solid-route width; partial loads are thinner.
  return activeWidth * (0.50 + 0.50 * load);
}

export const ROUTE_FREIGHT_MIN_TILE_PX = 24;

// Non-color-only shape encoding for active committed route freight at detail zoom.
// Food (organic rounded grain bundle) is distinct from manufactured tools (braced square crate),
// raw timber (split plank bar), and mined ore (faceted diamond).
export function routeFreightShape(good) {
  if (good === 'tools') return 'crate-cross';
  if (good === 'timber') return 'plank-bar';
  if (good === 'ore') return 'ore-diamond';
  return 'grain-circle';
}

// Strict committed-receipt guard: only routes with positive lastShipped are active this season.
export function isActiveFreightRoute(route) {
  return Boolean(
    route &&
    Number.isSafeInteger(route.lastShipped) &&
    route.lastShipped > 0 &&
    Array.isArray(route.path) &&
    route.path.length >= 2
  );
}

export function routeFreightMarkerCount(lastShipped, capacity, totalPx) {
  if (!Number.isSafeInteger(lastShipped) || lastShipped <= 0 || !Number.isFinite(totalPx) || totalPx < 28) return 0;
  const load = Number.isSafeInteger(capacity) && capacity > 0 ? Math.min(1, lastShipped / capacity) : 1;
  const desired = load >= 0.75 && lastShipped >= 3 ? 3 : lastShipped >= 2 ? 2 : 1;
  const fit = Math.max(1, Math.min(3, Math.floor((totalPx - 16) / 22)));
  return Math.min(desired, fit);
}

function samplePolylineAt(xs, ys, cumLen, totalLen, frac) {
  const target = clamp(frac, 0, 1) * totalLen;
  let lo = 0;
  for (let i = 1; i < cumLen.length; i++) {
    if (cumLen[i] >= target) { lo = i - 1; break; }
    lo = i - 1;
  }
  const hi = Math.min(xs.length - 1, lo + 1);
  const segLen = cumLen[hi] - cumLen[lo];
  const t = segLen > 0.0001 ? clamp((target - cumLen[lo]) / segLen, 0, 1) : 0;
  return {
    x: xs[lo] + (xs[hi] - xs[lo]) * t,
    y: ys[lo] + (ys[hi] - ys[lo]) * t,
    angle: Math.atan2(ys[hi] - ys[lo], xs[hi] - xs[lo]),
  };
}

// Turn + viewport + camera + committed-receipt cache for detail-zoom active freight markers.
export function createRouteFreightCache() {
  let cachedKey = '';
  let cachedWorld = null;
  let cachedEntries = [];
  let hits = 0;
  let misses = 0;

  function get(state, camera, viewport, enabled, routeGeometryCache) {
    if (!enabled || !camera || camera.tilePx < ROUTE_FREIGHT_MIN_TILE_PX || !state?.routes?.length || !state.world) {
      cachedKey = '';
      cachedEntries = [];
      return cachedEntries;
    }
    let receiptSig = '';
    for (const r of state.routes) {
      if (isActiveFreightRoute(r)) {
        receiptSig += `;${r.id}:${r.good}:${r.lastShipped}:${r.capacity}:${r.path.join(',')}`;
      }
    }
    if (!receiptSig) {
      cachedKey = '';
      cachedEntries = [];
      return cachedEntries;
    }
    const key = `${state.turn}|${Math.round(camera.cx * 100)}|${Math.round(camera.cy * 100)}|${Math.round(camera.tilePx * 100)}|${viewport.width}x${viewport.height}${receiptSig}`;
    if (key === cachedKey && state.world === cachedWorld) {
      hits++;
      return cachedEntries;
    }
    misses++;
    const w = viewport.width;
    const h = viewport.height;
    const entries = [];
    for (const route of state.routes) {
      if (!isActiveFreightRoute(route)) continue;
      const pts = route.path;
      let geometry = routeGeometryCache?.get(pts) || null;
      if (!geometry) {
        geometry = routePaintGeometry(state.world, pts);
        if (geometry && routeGeometryCache) routeGeometryCache.set(pts, geometry);
      }
      if (!geometry || !routeIntersectsViewport(geometry.bounds, camera, w, h)) continue;
      const n = geometry.xy.length / 2;
      if (n < 2) continue;
      const xs = new Float64Array(n);
      const ys = new Float64Array(n);
      const cumLen = new Float64Array(n);
      let totalLen = 0;
      for (let i = 0; i < n; i++) {
        xs[i] = w / 2 + (geometry.xy[i * 2] - camera.cx) * camera.tilePx;
        ys[i] = h / 2 + (geometry.xy[i * 2 + 1] - camera.cy) * camera.tilePx;
        if (i > 0) {
          totalLen += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
          cumLen[i] = totalLen;
        }
      }
      const count = routeFreightMarkerCount(route.lastShipped, route.capacity, totalLen);
      if (count <= 0) continue;
      const meta = STOCK_META[route.good] || STOCK_META.food;
      entries.push({
        id: route.id,
        good: route.good,
        lastShipped: route.lastShipped,
        shape: routeFreightShape(route.good),
        color: meta.color,
        xs,
        ys,
        cumLen,
        totalLen,
        count,
      });
    }
    cachedKey = key;
    cachedWorld = state.world;
    cachedEntries = entries;
    return cachedEntries;
  }

  return {
    get,
    stats: () => ({ hits, misses, key: cachedKey, count: cachedEntries.length }),
  };
}

// Draws distinct non-color cargo markers on active roads (lastShipped > 0) at detail zoom.
// Static when phase === 0 (reduced motion); gently advances along the interior span otherwise.
export const ROUTE_FREIGHT_BURST_MS = 850;

// At most one brief burst per visible settled turn. Static receipt markers
// remain legible, and camera movement cannot restart an exhausted burst.
export function createRouteFreightBurst(durationMs = ROUTE_FREIGHT_BURST_MS) {
  let seen = null;
  let start = null;
  return (key, visible, allowed, now) => {
    if (!visible || !allowed || !Number.isFinite(now)) {
      if (key === seen) start = null;
      return { active: false, phase: 0 };
    }
    if (key !== seen) { seen = key; start = now; }
    if (start === null) return { active: false, phase: 0 };
    const age = Math.max(0, now - start);
    if (age >= durationMs) { start = null; return { active: false, phase: 0 }; }
    return { active: true, phase: age / durationMs };
  };
}

export function paintRouteFreightMarkers(ctx, entry, tilePx, phase = 0) {
  if (!entry || entry.count <= 0 || tilePx < ROUTE_FREIGHT_MIN_TILE_PX) return;
  const r = clamp(tilePx * 0.14, 3.6, 6.2);
  const normPhase = Number.isFinite(phase) ? ((phase % 1) + 1) % 1 : 0;
  const startFrac = 0.22;
  const spanFrac = 0.56;

  for (let i = 0; i < entry.count; i++) {
    const slot = ((i + 0.28 + normPhase) % entry.count) / entry.count;
    const pose = samplePolylineAt(entry.xs, entry.ys, entry.cumLen, entry.totalLen, startFrac + slot * spanFrac);
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.fillStyle = entry.color;
    ctx.strokeStyle = '#09131c';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (entry.shape === 'grain-circle') {
      // Food freight: rounded grain bundle + equatorial tie band
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, 0);
      ctx.lineTo(r * 0.72, 0);
      ctx.stroke();
    } else if (entry.shape === 'crate-cross') {
      // Manufactured tools: crisp square crate + diagonal X brace
      const s = r * 0.92;
      ctx.beginPath();
      ctx.rect(-s, -s, s * 2, s * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.65, -s * 0.65);
      ctx.lineTo(s * 0.65, s * 0.65);
      ctx.moveTo(s * 0.65, -s * 0.65);
      ctx.lineTo(-s * 0.65, s * 0.65);
      ctx.stroke();
    } else if (entry.shape === 'plank-bar') {
      // Raw timber: road-aligned twin-plank bar
      ctx.rotate(pose.angle);
      const hw = r * 1.15;
      const hh = r * 0.58;
      ctx.beginPath();
      ctx.rect(-hw, -hh, hw * 2, hh * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-hw * 0.82, 0);
      ctx.lineTo(hw * 0.82, 0);
      ctx.stroke();
    } else {
      // Mined ore: road-aligned faceted diamond
      ctx.rotate(pose.angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.05, 0);
      ctx.lineTo(0, -r * 0.85);
      ctx.lineTo(-r * 1.05, 0);
      ctx.lineTo(0, r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(0, r * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function screenToWorldTile(px, py, camera, world, viewportW, viewportH) {
  const tx = Math.floor(camera.cx + (px - viewportW / 2) / camera.tilePx);
  const ty = Math.floor(camera.cy + (py - viewportH / 2) / camera.tilePx);
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
  const id = ty * world.width + tx;
  return world.tiles[id] || null;
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

export function hitTestDepthRoute(px, py, state, camera, viewportW, viewportH, tolerancePx = 14, cachedGeometry) {
  const tolSq = tolerancePx * tolerancePx;
  let best = null;
  let bestDistSq = tolSq;
  for (const route of state.routes) {
    const pts = route.path;
    if (!pts || pts.length < 2) continue;
    const geometry = cachedGeometry?.get(pts);
    if (geometry?.xy.length === pts.length * 2 && geometry.bounds && camera.tilePx > 0) {
      const {left, right, top, bottom} = geometry.bounds;
      const x = tile => viewportW / 2 + (tile - camera.cx) * camera.tilePx;
      const y = tile => viewportH / 2 + (tile - camera.cy) * camera.tilePx;
      // Padding keeps off-canvas/near-edge hits and the original strict tie order.
      const margin = Math.abs(tolerancePx) + 0.01;
      if (px < x(left) - margin || px > x(right) + margin ||
          py < y(top) - margin || py > y(bottom) + margin) continue;
      const points = geometry.xy;
      for (let i = 0; i + 3 < points.length; i += 2) {
        const dSq = pointToSegmentDistSq(px, py, x(points[i]), y(points[i+1]), x(points[i+2]), y(points[i+3]));
        if (dSq < bestDistSq) { bestDistSq = dSq; best = route; }
      }
      continue;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const tA = state.world.tiles[pts[i]];
      const tB = state.world.tiles[pts[i + 1]];
      if (!tA || !tB) continue;
      const pA = worldTileToScreen(tA.x + 0.5, tA.y + 0.5, camera, viewportW, viewportH);
      const pB = worldTileToScreen(tB.x + 0.5, tB.y + 0.5, camera, viewportW, viewportH);
      const dSq = pointToSegmentDistSq(px, py, pA.x, pA.y, pB.x, pB.y);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = route;
      }
    }
  }
  return best;
}

export function findNearestTown(state, tile) {
  if (!tile || state.towns.length === 0) return null;
  let best = null;
  let bestDist = Infinity;
  for (const town of state.towns) {
    const tt = state.world.tiles[town.tile];
    if (!tt) continue;
    const d = Math.abs(tt.x - tile.x) + Math.abs(tt.y - tile.y);
    if (d < bestDist || (d === bestDist && best && town.id < best.town.id)) {
      bestDist = d;
      best = { town, distance: d };
    }
  }
  return best;
}

export function summarizeWarnings(state) {
  const items = [];
  for (const town of state.towns) {
    for (const w of town.warnings) {
      const meta = WARNING_META[w] || { label: capitalize(w), severity: 'warn', hint: w };
      items.push({ town, warning: w, ...meta });
    }
  }
  items.sort((a, b) => {
    const rankA = a.severity === 'danger' ? 0 : 1;
    const rankB = b.severity === 'danger' ? 0 : 1;
    if (rankA !== rankB) return rankA - rankB;
    return a.town.id - b.town.id;
  });
  return items;
}

export function summarizeLedgerTurn(state) {
  const l = state.ledger;
  const clock = formatSeasonClock(state.turn);
  const warnings = summarizeWarnings(state);
  const foodNet = l.produced.food - l.consumed.food - l.spoiled.food;
  const parts = [`${clock.short}`];
  if (l.produced.food > 0 || l.consumed.food > 0) {
    parts.push(`Food ${foodNet >= 0 ? '+' : ''}${foodNet}`);
  }
  if (l.spoiled.food > 0) parts.push(`Spoiled ${l.spoiled.food}`);
  if (l.births > 0 || l.deaths > 0) parts.push(`+${l.births}/−${l.deaths} pop`);
  if (warnings.length > 0) {
    const top = warnings[0];
    parts.push(
      warnings.length === 1
        ? `${top.label} (${top.town.name})`
        : `${top.label} +${warnings.length - 1} alerts`
    );
  }
  const tone = warnings.some((w) => w.severity === 'danger')
    ? 'danger'
    : warnings.length > 0 || clock.season === 3
      ? 'warn'
      : 'ok';
  return { text: parts.join(' · '), tone };
}

function totalRegionalStocks(state) {
  const totals = { food: 0, timber: 0, ore: 0, tools: 0 };
  for (const town of state.towns) {
    for (const k of STOCK_KEYS) totals[k] += town.stocks[k] || 0;
  }
  return totals;
}

function suggestTownName(state, tileId) {
  const used = new Set(state.towns.map((t) => t.name.toLowerCase()));
  const start = Math.abs(tileId) % DEFAULT_TOWN_NAMES.length;
  for (let i = 0; i < DEFAULT_TOWN_NAMES.length; i++) {
    const candidate = DEFAULT_TOWN_NAMES[(start + i) % DEFAULT_TOWN_NAMES.length];
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `Town ${state.nextTownId || state.towns.length + 1}`;
}

function buildTerrainCache(world, paintTerrainRelief) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, world.width * CACHE_TILE_PX);
  c.height = Math.max(1, world.height * CACHE_TILE_PX);
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  for (const tile of world.tiles) {
    const x = tile.x * CACHE_TILE_PX;
    const y = tile.y * CACHE_TILE_PX;
    const basePalette = TERRAIN_PALETTE[tile.terrain] || TERRAIN_PALETTE.plain;
    ctx.fillStyle = basePalette[tile.climate] || basePalette.temperate;
    ctx.fillRect(x, y, CACHE_TILE_PX, CACHE_TILE_PX);

    // Subtle elevation & terrain relief cues
    if (tile.terrain === 'water') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(x + 2, y + CACHE_TILE_PX * 0.45, CACHE_TILE_PX - 4, 1.5);
    } else if (tile.terrain === 'forest') {
      if (paintTerrainRelief) continue;
      ctx.fillStyle = 'rgba(13, 30, 19, 0.34)';
      ctx.beginPath();
      ctx.arc(x + 5, y + 6, 3.2, 0, Math.PI * 2);
      ctx.arc(x + 11, y + 10, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (tile.terrain === 'hill') {
      ctx.fillStyle = 'rgba(255, 245, 220, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 13);
      ctx.quadraticCurveTo(x + 8, y + 4, x + 14, y + 13);
      ctx.fill();
    } else if (tile.terrain === 'mountain') {
      if (paintTerrainRelief) continue;
      ctx.fillStyle = 'rgba(24, 30, 36, 0.38)';
      ctx.beginPath();
      ctx.moveTo(x + 1, y + 14);
      ctx.lineTo(x + 8, y + 2);
      ctx.lineTo(x + 15, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 244, 252, 0.48)';
      ctx.beginPath();
      ctx.moveTo(x + 5.5, y + 6.5);
      ctx.lineTo(x + 8, y + 2);
      ctx.lineTo(x + 10.5, y + 6.5);
      ctx.closePath();
      ctx.fill();
    } else if (tile.waterAccess) {
      // Subtle fertile/water-access riverbank sheen on plains
      ctx.fillStyle = 'rgba(110, 196, 232, 0.16)';
      ctx.fillRect(x, y + CACHE_TILE_PX - 2, CACHE_TILE_PX, 2);
    }

    // Subtle metallic glint when orePotential is notable (> 0)
    if (!paintTerrainRelief && tile.terrain !== 'water' && tile.orePotential >= 40) {
      ctx.fillStyle = 'rgba(235, 200, 118, 0.72)';
      ctx.fillRect(x + CACHE_TILE_PX - 4, y + 2, 2.2, 2.2);
    }
  }
  if (paintTerrainRelief) {
    paintTerrainRelief(ctx, world, CACHE_TILE_PX);
    for (const tile of world.tiles) {
      if (tile.terrain === 'water' || tile.orePotential < 40) continue;
      ctx.fillStyle = 'rgba(235, 200, 118, 0.72)';
      ctx.fillRect(tile.x * CACHE_TILE_PX + CACHE_TILE_PX - 4, tile.y * CACHE_TILE_PX + 2, 2.2, 2.2);
    }
  }
  return c;
}

function createEl(tag, attrs = {}, text = '') {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    el.setAttribute(k, String(v));
  }
  if (text) el.textContent = text;
  return el;
}

/**
 * Mount the AEON D1 Living Settlements & Regional Economy map-first shell onto a DOM container.
 * Returns a callable teardown function (`() => void`).
 *
 * @param {HTMLElement} root
 * @param {import('../depth-contracts.mts').DepthPort} port
 * @param {{ mode?: 'live' | 'preview', previewLabel?: string }} [options]
 */
export function mountDepthShell(root, port, options = {}) {
  if (!root) throw new Error('mountDepthShell requires a root element.');
  if (
    !port ||
    typeof port.snapshot !== 'function' ||
    typeof port.submit !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountDepthShell requires a valid DepthPort (snapshot, submit, subscribe).');
  }

  let state = port.snapshot();
  if (!state || state.version !== 5 || !state.world || !Array.isArray(state.world.tiles)) {
    throw new Error('mountDepthShell requires a DepthState (version === 5 with world.tiles).');
  }

  const mode = options.mode === 'preview' ? 'preview' : 'live';
  const previewLabel = options.previewLabel || 'Local fake DepthPort preview';
  const ext = options.extension || null;

  // Only quote visible guard-work towns at readable zoom, at most once per snapshot.
  const guardWorkBySnapshot = new WeakMap();
  function guardWorkQuote(town) {
    if (town.focus !== 'reserve-work' || typeof options.describeGuildWork !== 'function') return null;
    let quotes = guardWorkBySnapshot.get(state);
    if (!quotes) {
      quotes = new Map();
      guardWorkBySnapshot.set(state, quotes);
    }
    if (!quotes.has(town.id)) quotes.set(town.id, options.describeGuildWork(town.id));
    return quotes.get(town.id);
  }

  // UI-only transient state (zero gameplay state, zero persistence)
  let selectedTileId = state.towns.length > 0 ? state.towns[0].tile : Math.floor(state.world.tiles.length / 2);
  let selectedRouteId = null;
  let activeOverlay = 'none'; // 'none' | 'sheet' | 'ledger' | 'extension'
  let townTab = 'work'; // 'work' | 'routes'
  let inlineError = '';
  let toastState = null; // { text, tone }
  let toastTimer = null;
  let draftFoundTileId = null;
  let draftFoundName = '';
  let draftRouteDestId = null;
  let draftRouteGood = 'food';
  let draftRouteReserve = false;
  let routeRecommendation = null;
  let routeFreshChoice = null;
  let lastFocusReturnEl = null;

  let viewport = { width: 390, height: 640 };
  let camera = computeDepthCameraFit(state.world, viewport.width, viewport.height);
  let cachedWorldRef = null;
  let terrainCache = null;
  let routeGeometry = new WeakMap();
  const corridorLanesByRoutes = new WeakMap();
  function getCorridorLanes(routes) {
    let lanes = corridorLanesByRoutes.get(routes);
    if (lanes) return lanes;
    const groups = new Map();
    for (const r of routes) {
      if (!r.path || r.path.length < 2) continue;
      const fwd = r.path.join(',');
      const rev = [...r.path].reverse().join(',');
      const canonical = fwd <= rev;
      const key = canonical ? fwd : rev;
      let list = groups.get(key);
      if (!list) { list = []; groups.set(key, list); }
      list.push({ id: r.id, canonical });
    }
    lanes = new Map();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        lanes.set(list[i].id, {
          slot: i - (list.length - 1) / 2,
          count: list.length,
          canonSign: list[i].canonical ? 1 : -1,
        });
      }
    }
    corridorLanesByRoutes.set(routes, lanes);
    return lanes;
  }
  const showFreightActivity = Boolean(options.paintTerrainRelief);
  const freightCache = showFreightActivity ? createRouteFreightCache() : null;
  const freightBurst = showFreightActivity ? createRouteFreightBurst() : null;
  const motionQuery = showFreightActivity && typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let reducedMotion = Boolean(motionQuery?.matches);
  let rafId = null;
  let freightAnimId = null;
  let destroyed = false;
  const onMotionChange = (e) => {
    reducedMotion = Boolean(e.matches);
    if (reducedMotion && freightAnimId !== null) {
      cancelAnimationFrame(freightAnimId);
      freightAnimId = null;
    }
    requestRender();
  };
  motionQuery?.addEventListener?.('change', onMotionChange);
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      if (freightAnimId !== null) {
        cancelAnimationFrame(freightAnimId);
        freightAnimId = null;
      }
    } else {
      requestRender();
    }
  };
  if (showFreightActivity) document.addEventListener('visibilitychange', onVisibilityChange);

  // Build DOM skeleton
  root.innerHTML = '';
  const shell = createEl('div', {
    class: ext?.shellClass ? `aeon-d-shell ${ext.shellClass}` : 'aeon-d-shell',
    'data-testid': 'depth-shell',
    'data-mode': mode,
  });

  const politeLive = createEl('div', { class: 'aeon-d-sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const assertiveLive = createEl('div', { class: 'aeon-d-sr-only', 'aria-live': 'assertive', 'aria-atomic': 'true' });

  // Top HUD
  const hud = createEl('header', { class: 'aeon-d-hud', 'data-testid': 'depth-hud' });
  const hudLeft = createEl('div', { class: 'aeon-d-hud-left' });
  const clockEl = createEl('div', { class: 'aeon-d-clock', 'data-testid': 'hud-clock' });
  const seasonDot = createEl('span', { class: 'aeon-d-season-dot', 'aria-hidden': 'true' });
  const clockText = createEl('span', {});
  clockEl.append(seasonDot, clockText);

  const stocksEl = createEl('div', { class: 'aeon-d-stocks', 'aria-label': 'Regional reserves' });
  const stockPills = {};
  for (const k of STOCK_KEYS) {
    const meta = STOCK_META[k];
    const pill = createEl('span', { class: 'aeon-d-pill', 'data-good': k, 'data-testid': `hud-stock-${k}` });
    const dot = createEl('span', { class: 'aeon-d-pill-dot', 'data-good': k, 'aria-hidden': 'true' });
    const shortLbl = createEl('span', { class: 'aeon-d-pill-short' }, meta.short);
    const longLbl = createEl('span', { class: 'aeon-d-pill-long' }, meta.label);
    const val = createEl('strong', {}, '0');
    pill.append(dot, shortLbl, longLbl, val);
    stocksEl.appendChild(pill);
    stockPills[k] = { pill, val };
  }
  hudLeft.append(clockEl, stocksEl);

  const hudRight = createEl('div', { class: 'aeon-d-hud-right' });
  const ledgerBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-d-btn aeon-d-btn-icon aeon-d-ledger-trigger',
      'data-testid': 'open-ledger-btn',
      'aria-label': 'Open regional ledger and balances',
      'aria-expanded': 'false',
      title: 'Regional Ledger (L)',
    },
    '≡'
  );
  const ledgerDot = createEl('span', { class: 'aeon-d-ledger-dot', hidden: 'true', 'aria-hidden': 'true' });
  ledgerBtn.appendChild(ledgerDot);
  hudRight.appendChild(ledgerBtn);
  hud.append(hudLeft, hudRight);

  // Map Stage
  const mapStage = createEl('main', {
    class: 'aeon-d-map-stage',
    'data-testid': 'map-stage',
    tabindex: '0',
    role: 'application',
    'aria-label': 'AEON regional map. Drag or use arrow keys to pan, pinch or +/- to zoom, tap or press Enter to inspect. With the map focused, press N once to advance.',
  });
  const canvas = createEl('canvas', { class: 'aeon-d-map-canvas', 'data-testid': 'map-canvas' });
  mapStage.appendChild(canvas);

  // Floating sparse warning & season feedback
  const floatingTop = createEl('div', { class: 'aeon-d-floating-top' });
  const warningChipBtn = createEl('button', {
    type: 'button',
    class: 'aeon-d-btn aeon-d-warning-chip',
    'data-testid': 'warning-chip-btn',
    hidden: 'true',
  });
  const toastEl = createEl('p', {
    class: 'aeon-d-toast',
    'data-testid': 'season-toast',
    role: 'status',
    hidden: 'true',
  });
  floatingTop.append(warningChipBtn, toastEl);
  if (mode === 'preview') {
    floatingTop.appendChild(
      createEl('span', { class: 'aeon-d-preview-pill', 'data-testid': 'preview-badge' }, previewLabel)
    );
  }
  mapStage.appendChild(floatingTop);

  // Contextual bottom sheet
  const contextSheet = createEl('section', {
    class: 'aeon-d-sheet',
    'data-testid': 'context-sheet',
    role: 'dialog',
    'aria-modal': 'false',
    hidden: 'true',
  });
  mapStage.appendChild(contextSheet);

  // Secondary scrollable Ledger drawer
  const ledgerPanel = createEl('aside', {
    class: 'aeon-d-ledger',
    'data-testid': 'ledger-panel',
    role: 'region',
    'aria-label': 'Regional ledger and seasonal balances',
    hidden: 'true',
  });
  const ledgerHeader = createEl('div', { class: 'aeon-d-ledger-header' });
  ledgerHeader.appendChild(createEl('h2', { class: 'aeon-d-sheet-title' }, 'Regional Ledger'));
  const ledgerCloseBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-d-btn aeon-d-btn-icon',
      'data-testid': 'close-ledger-btn',
      'aria-label': 'Close regional ledger',
      title: 'Close (Escape)',
    },
    '×'
  );
  ledgerHeader.appendChild(ledgerCloseBtn);
  const ledgerBody = createEl('div', { class: 'aeon-d-ledger-body', 'data-testid': 'ledger-body' });
  ledgerPanel.append(ledgerHeader, ledgerBody);
  mapStage.appendChild(ledgerPanel);

  // Bottom Dock
  const dock = createEl('footer', { class: 'aeon-d-dock', 'data-testid': 'depth-dock' });
  const zoomGroup = createEl('div', { class: 'aeon-d-zoom-group', role: 'group', 'aria-label': 'Map zoom controls' });
  const zoomOutBtn = createEl(
    'button',
    { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'zoom-out-btn', 'aria-label': 'Zoom out', title: 'Zoom out (-)' },
    '−'
  );
  const zoomInBtn = createEl(
    'button',
    { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'zoom-in-btn', 'aria-label': 'Zoom in', title: 'Zoom in (+)' },
    '+'
  );
  const fitBtn = createEl(
    'button',
    { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'fit-view-btn', 'aria-label': 'Center and fit map', title: 'Fit map (0)' },
    '⌖'
  );
  zoomGroup.append(zoomOutBtn, zoomInBtn, fitBtn);

  const advanceBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-d-btn aeon-d-btn-primary aeon-d-advance-btn',
      'data-testid': 'advance-btn',
      'aria-label': 'Advance season',
      title: 'Advance season (N when map is focused)',
    },
    'Advance'
  );
  const extApi = {
    createEl,
    getState: () => state,
    getActiveOverlay: () => activeOverlay,
    setOverlay: (next, focusControl = false) => setOverlay(next, focusControl),
    closeOverlay: () => closeOverlayAndRestoreFocus(),
    selectTile: (tileId, opts) => selectTile(tileId, opts),
    selectRoute: (routeId, opts) => selectRoute(routeId, opts),
    showToast: (text, tone, ms) => showToast(text, tone, ms),
    announce: (text, assertive) => announce(text, assertive),
    getInlineError: () => inlineError,
    setInlineError: (msg) => {
      inlineError = msg || '';
    },
    clearInlineError: () => {
      inlineError = '';
    },
    syncAll: () => syncAll(),
  };

  if (ext?.mountHudExtras) ext.mountHudExtras(hudLeft, hudRight, extApi);
  if (ext?.mountFloatingExtras) ext.mountFloatingExtras(floatingTop, extApi);
  const extDockControl = ext?.mountDockControl ? ext.mountDockControl(extApi) : null;
  if (extDockControl) dock.append(zoomGroup, extDockControl, advanceBtn);
  else dock.append(zoomGroup, advanceBtn);

  shell.append(politeLive, assertiveLive, hud, mapStage, dock);
  root.appendChild(shell);

  function announce(text, assertive = false) {
    const target = assertive ? assertiveLive : politeLive;
    target.textContent = '';
    target.textContent = text;
  }

  function showToast(text, tone = 'info', durationMs = 4200) {
    if (toastTimer) clearTimeout(toastTimer);
    toastState = { text, tone };
    toastEl.textContent = text;
    toastEl.setAttribute('data-tone', tone);
    toastEl.hidden = false;
    announce(text, tone === 'danger');
    toastTimer = setTimeout(() => {
      toastTimer = null;
      toastState = null;
      toastEl.hidden = true;
    }, durationMs);
  }

  function rememberFocusTrigger(opener) {
    const active = opener ?? document.activeElement;
    if (active?.isConnected && shell.contains(active) && !contextSheet.contains(active) && !ledgerPanel.contains(active)) {
      lastFocusReturnEl = active;
    } else if (activeOverlay === 'none') {
      lastFocusReturnEl = mapStage;
    }
  }

  function closeOverlayAndRestoreFocus() {
    routeRecommendation = null;
    routeFreshChoice = null;
    activeOverlay = 'none';
    inlineError = '';
    contextSheet.hidden = true;
    contextSheet.innerHTML = '';
    ledgerPanel.hidden = true;
    ledgerBtn.setAttribute('aria-expanded', 'false');
    if (ext?.syncHud) ext.syncHud(state, extApi);
    requestRender();

    const target = lastFocusReturnEl;
    lastFocusReturnEl = null;
    if (target && target.isConnected && shell.contains(target) && typeof target.focus === 'function') {
      target.focus();
      if (document.activeElement === target) return;
    }
    if (mapStage.isConnected) mapStage.focus();
  }

  function setOverlay(next, focusControl = false, opener) {
    if (next === 'none') {
      closeOverlayAndRestoreFocus();
      return;
    }
    rememberFocusTrigger(opener);
    activeOverlay = next;
    inlineError = '';
    renderContextSheet((next === 'sheet' || next === 'extension') && focusControl);
    renderLedger(next === 'ledger' && focusControl);
    if (ext?.syncHud) ext.syncHud(state, extApi);
    requestRender();
  }

  function panToTile(tileId) {
    const tile = state.world.tiles[tileId];
    if (!tile) return;
    camera = clampDepthCamera({ cx: tile.x + 0.5, cy: tile.y + 0.5, tilePx: Math.max(camera.tilePx, 24) }, state.world, viewport.width, viewport.height);
    requestRender();
  }

  function selectTile(tileId, { openSheet = true, focusControl = false, pan = false, tab = null, routeDraft = null } = {}) {
    // Any navigation replaces the recommendation; only the food-road CTA supplies one.
    routeRecommendation = routeDraft && typeof routeDraft === 'object' ? {...routeDraft} : null;
    routeFreshChoice = null;
    if (tileId < 0 || tileId >= state.world.tiles.length) return;
    selectedTileId = tileId;
    selectedRouteId = null;
    inlineError = '';
    if (tab === 'work' || tab === 'routes') townTab = tab;
    if (pan) panToTile(tileId);
    if (openSheet) setOverlay('sheet', focusControl);
    else requestRender();
  }

  function selectRoute(routeId, { openSheet = true, focusControl = false, pan = false } = {}) {
    const route = state.routes.find((r) => r.id === routeId);
    if (!route) return;
    selectedRouteId = route.id;
    inlineError = '';
    if (pan && route.path.length > 0) {
      panToTile(route.path[Math.floor(route.path.length / 2)]);
    }
    if (openSheet) setOverlay('sheet', focusControl);
    else requestRender();
  }

  function submitCommand(command) {
    const prevTurn = state.turn;
    const prevTownCount = state.towns.length;
    const prevRouteCount = state.routes.length;
    const res = port.submit(command);
    if (!res || !res.ok) {
      inlineError = (res && res.reason) || 'Action could not be completed.';
      announce(inlineError, true);
      if (activeOverlay === 'sheet' || activeOverlay === 'extension') renderContextSheet(false);
      else showToast(inlineError, 'danger');
      return res;
    }
    inlineError = '';
    state = res.state;
    // Provide concise explainable feedback for the committed command
    if (command.type === 'advance' && state.turn !== prevTurn) {
      const summary = ext?.summarizeAdvance ? ext.summarizeAdvance(state) : summarizeLedgerTurn(state);
      showToast(summary.text, summary.tone);
    } else if ((command.type === 'found'||command.type==='found-expedition') && state.towns.length > prevTownCount) {
      const created = state.towns.find((t) => t.tile === command.tile);
      showToast(`Founded ${created ? created.name : command.name}.`, 'ok');
    } else if (command.type === 'set-focus') {
      const t = state.towns.find((x) => x.id === command.town);
      showToast(`${t ? t.name : 'Town'} focus: ${capitalize(command.focus)}.`, 'ok');
    } else if (command.type === 'build-housing' || command.type === 'build-tool-housing') {
      const t = state.towns.find((x) => x.id === command.town);
      showToast(`${t ? t.name : 'Town'} housing expanded (${t ? t.housing : ''}).`, 'ok');
    } else if (command.type === 'open-route' && state.routes.length > prevRouteCount) {
      const created = state.routes.find(
        (r) => r.from === command.from && r.to === command.to && r.good === command.good
      );
      showToast(`Opened ${STOCK_META[command.good].label} route.`, 'ok');
      if (created) {
        selectedRouteId = created.id;
      }
    } else if (command.type === 'resettle-town') {
      showToast('The settlers arrived and will begin farming.', 'ok');
    } else if (command.type === 'set-food-road-reserve') {
      showToast(command.load==='reserve'?'Food road now targets one season.':'Food road now targets two seasons.','ok');
    } else if (command.type === 'close-route') {
      selectedRouteId = null;
      showToast('Closed route.', 'info');
      closeOverlayAndRestoreFocus();
    }
    syncAll();
    if(command.type==='set-food-road-reserve')contextSheet.querySelector('[data-testid=food-road-reserve-btn]')?.focus();
    return res;
  }

  // Rendering: HUD
  function renderHud() {
    const clock = formatSeasonClock(state.turn);
    clockText.textContent = clock.short;
    clockEl.setAttribute('aria-label', clock.long);
    clockEl.setAttribute('title', clock.long);
    seasonDot.setAttribute('data-season', String(clock.season));

    const totals = totalRegionalStocks(state);
    const warnings = summarizeWarnings(state);
    const hasHunger = warnings.some((w) => w.warning === 'hunger');

    for (const k of STOCK_KEYS) {
      stockPills[k].val.textContent = String(totals[k]);
      stockPills[k].pill.setAttribute('aria-label', `${STOCK_META[k].label}: ${totals[k]}`);
      if (k === 'food' && hasHunger) stockPills[k].pill.setAttribute('data-alert', 'danger');
      else stockPills[k].pill.removeAttribute('data-alert');
    }

    if (ext?.hideBaseWarningChip) {
      warningChipBtn.hidden = true;
      warningChipBtn.removeAttribute('data-severity');
      if (warnings.length > 0) {
        ledgerDot.hidden = false;
        ledgerDot.setAttribute('data-severity', warnings[0].severity);
      } else {
        ledgerDot.hidden = true;
        ledgerDot.removeAttribute('data-severity');
      }
    } else if (warnings.length > 0) {
      const top = warnings[0];
      warningChipBtn.hidden = false;
      warningChipBtn.setAttribute('data-severity', top.severity);
      warningChipBtn.textContent =
        warnings.length === 1
          ? `⚠ ${top.label}: ${top.town.name}`
          : `⚠ ${top.label} (${top.town.name}) +${warnings.length - 1}`;
      warningChipBtn.setAttribute('aria-label', `Inspect warning: ${top.label} in ${top.town.name}`);
      ledgerDot.hidden = false;
      ledgerDot.setAttribute('data-severity', top.severity);
    } else {
      warningChipBtn.hidden = true;
      warningChipBtn.removeAttribute('data-severity');
      ledgerDot.hidden = true;
      ledgerDot.removeAttribute('data-severity');
    }

    const width = shell.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : viewport.width);
    advanceBtn.textContent = width < 460 ? 'Advance' : 'Advance Season';
    if (ext?.syncHud) ext.syncHud(state, extApi);
  }

  // Rendering: Contextual Sheet (Tile / Town / Route)
  function renderContextSheet(focusControl = false, keepTab = false) {
    const prevActive =
      typeof document !== 'undefined' && contextSheet.contains(document.activeElement)
        ? document.activeElement.getAttribute('data-testid')
        : null;

    const restoreInnerFocus = () => {
      if (focusControl || keepTab || !prevActive || contextSheet.hidden) return;
      const same = contextSheet.querySelector(`[data-testid="${prevActive}"]`);
      const fallback = same || contextSheet.querySelector('[data-testid="close-sheet-btn"]');
      if (fallback && typeof fallback.focus === 'function') fallback.focus();
    };

    if (activeOverlay === 'extension' && ext?.renderCustomSheet) {
      contextSheet.hidden = false;
      contextSheet.innerHTML = '';
      ext.renderCustomSheet(contextSheet, extApi, focusControl);
      restoreInnerFocus();
      return;
    }

    if (activeOverlay !== 'sheet') {
      contextSheet.hidden = true;
      contextSheet.innerHTML = '';
      return;
    }

    contextSheet.hidden = false;
    contextSheet.innerHTML = '';

    // 1. Route Inspector Sheet
    if (selectedRouteId !== null) {
      const route = state.routes.find((r) => r.id === selectedRouteId);
      if (!route) {
        selectedRouteId = null;
      } else {
        const fromTown = state.towns.find((t) => t.id === route.from);
        const toTown = state.towns.find((t) => t.id === route.to);
        const goodMeta = STOCK_META[route.good] || STOCK_META.food;
        contextSheet.setAttribute('aria-label', `Route ${fromTown ? fromTown.name : route.from} to ${toTown ? toTown.name : route.to}`);

        const header = createEl('div', { class: 'aeon-d-sheet-header' });
        const titles = createEl('div', { class: 'aeon-d-sheet-titles' });
        titles.append(
          createEl(
            'h2',
            { class: 'aeon-d-sheet-title', 'data-testid': 'route-sheet-title', tabindex: '-1' },
            `${fromTown ? fromTown.name : `#${route.from}`} → ${toTown ? toTown.name : `#${route.to}`}`
          ),
          createEl(
            'p',
            { class: 'aeon-d-sheet-sub', 'data-testid': 'route-sheet-sub' },
            `${goodMeta.label} · ${route.path.length} tiles · Terrain cost ${route.cost}`
          )
        );
        const closeBtn = createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'close-sheet-btn', 'aria-label': 'Close route panel' },
          '×'
        );
        closeBtn.addEventListener('click', closeOverlayAndRestoreFocus);
        header.append(titles, closeBtn);
        contextSheet.appendChild(header);

        const strip = createEl('div', { class: 'aeon-d-chip-strip' });
        strip.append(
          createEl('span', { class: 'aeon-d-chip', 'data-tone': route.lastShipped > 0 ? 'ok' : undefined }, `Last shipped ${route.lastShipped}/${route.capacity}`),
          createEl('span', { class: 'aeon-d-chip' }, `Good: ${goodMeta.label}`),
          createEl('span', { class: 'aeon-d-chip' }, route.lastShipped > 0
            ? (route.lastShipped >= route.capacity ? 'At capacity' : 'Partial load') : 'No delivery')
        );
        contextSheet.appendChild(strip);
        const coincident = state.routes.filter(other => other.id !== route.id &&
          other.path.length === route.path.length &&
          (other.path.every((tile, i) => tile === route.path[i]) ||
            other.path.every((tile, i) => tile === route.path[route.path.length - 1 - i])));
        if (coincident.length) {
          const alternatives = createEl('div', { class: 'aeon-d-chip-strip', role: 'group', 'aria-label': 'Other routes on this road' });
          for (const other of coincident) {
            const origin = state.towns.find(t => t.id === other.from)?.name ?? '#' + other.from;
            const target = state.towns.find(t => t.id === other.to)?.name ?? '#' + other.to;
            const choice = createEl('button', { type: 'button', class: 'aeon-d-btn',
              'data-testid': 'coincident-route-' + other.id, style: 'white-space:normal;max-width:100%;overflow-wrap:anywhere' },
              origin + ' → ' + target + ' · ' + STOCK_META[other.good].label + ' · Last shipped ' + other.lastShipped + '/' + other.capacity);
            choice.addEventListener('click', () => selectRoute(other.id, { openSheet: true, focusControl: true }));
            alternatives.appendChild(choice);
          }
          contextSheet.appendChild(alternatives);
        }
        const oreWork = route.good === 'ore' && route.lastShipped === 0 && fromTown && options.describeGuildWork
          ? idleOreRoadWork(route, fromTown, toTown, options.describeGuildWork(fromTown.id)) : null;
        if (oreWork) contextSheet.appendChild(createEl('p', {
          class: 'aeon-d-note', id: 'idle-ore-road-work', 'data-testid': 'idle-ore-road-work'
        }, oreWork));
        const foodOrder = foodRoadOrderNote(state.routes, route);
        if (foodOrder) contextSheet.appendChild(createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'food-road-order'
        }, foodOrder));
        const reserveDetails=options.allowFoodRoadReserve?.(route)
          ? options.describeFoodRoadReserve?.(route,toTown,state.turn) : null;
        if(route.load==='reserve'||route.load==='food-buffer')contextSheet.appendChild(createEl('p',
          {class:'aeon-d-note','data-testid':'route-load-rule'},reserveDetails ??
          (route.load==='reserve'?'This road tops up the next season’s meal reserve. Extra food stays at the origin.':
            'This road can stock food for two seasons, within storage and the sender’s surplus.')));
        if(route.load==='workshop-stock')contextSheet.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'route-load-rule'},'This road keeps two timber at its source and tops up one season of staffed toolmaking using ore already at the destination.'));
        if(route.load==='tools-buffer')contextSheet.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'route-load-rule'},'This road keeps two tools at the source and tops up to two at the destination.'));
        if(route.load==='tools-surplus')contextSheet.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'route-load-rule'},'This road ships only tools above two held at the origin.'));
        if(options.allowFoodRoadReserve?.(route)&&[fromTown,toTown].every(t=>t&&(t.adults+t.youth+t.elders)>0)){
          const load=route.load==='reserve'?'food-buffer':'reserve';
          const switchReserve=createEl('button',{type:'button',class:'aeon-d-btn','data-testid':'food-road-reserve-btn'},
            load==='reserve'?'Stock one season':'Stock two seasons');
          switchReserve.addEventListener('click',()=>submitCommand({type:'set-food-road-reserve',route:route.id,load}));
          contextSheet.append(switchReserve,createEl('p',{class:'aeon-d-note'},
            'Changes the next delivery target without rebuilding. Past shipments are unchanged.'));
        }
        const reuse=options.describeReuseRoad?.(route);
        if(reuse){
          const terms=createEl('p',{class:'aeon-d-note',id:'reuse-road-terms','data-testid':'reuse-road-terms'},reuse);
          const change=createEl('button',{type:'button',class:'aeon-d-btn','data-testid':'reuse-road-btn','aria-describedby':'reuse-road-terms'},'Retask idle road to timber');
          change.addEventListener('click',()=>submitCommand({type:'reuse-reserve-road',route:route.id}));
          contextSheet.append(terms,change);
        }

        const provision=options.describeWorkshopProvision?.(route);
        if(provision){
          const terms=createEl('p',{class:'aeon-d-note',id:'workshop-provision-terms','data-testid':'workshop-provision-terms'},provision);
          const change=createEl('button',{type:'button',class:'aeon-d-btn','data-testid':'workshop-provision-btn','aria-describedby':'workshop-provision-terms'},'Recommission for food');
          change.addEventListener('click',()=>submitCommand({type:'reuse-workshop-road',route:route.id}));
          contextSheet.append(terms,change);
        }

        const toolDispatchPanel=options.renderToolDispatch?.(route,state);
        if(toolDispatchPanel)contextSheet.appendChild(toolDispatchPanel);
        if (ext?.renderRouteExtras) {
          const extra = ext.renderRouteExtras(route, state, extApi);
          if (extra) contextSheet.appendChild(extra);
        }

        const actions = createEl('div', { class: 'aeon-d-row' });
        const closeRouteBtn = createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn aeon-d-btn-danger', 'data-testid': 'close-route-btn', style: 'flex:1' },
          'Close Route'
        );
        closeRouteBtn.addEventListener('click', () => {
          submitCommand({ type: 'close-route', route: route.id });
        });
        actions.appendChild(closeRouteBtn);
        if (fromTown) {
          const originBtn = createEl(
            'button',
            { type: 'button', class: 'aeon-d-btn', 'data-testid': 'inspect-route-origin-btn' },
            fromTown.name
          );
          if (oreWork) originBtn.setAttribute('aria-describedby', 'idle-ore-road-work');
          originBtn.addEventListener('click', () => selectTile(fromTown.tile, {
            openSheet: true, focusControl: true, pan: true, ...(oreWork ? { tab: 'work' } : {})
          }));
          actions.appendChild(originBtn);
        }
        contextSheet.appendChild(actions);

        if (inlineError) {
          contextSheet.appendChild(createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError));
        }
        if (focusControl) (contextSheet.querySelector('[data-testid="route-sheet-title"]') || closeRouteBtn).focus();
        else restoreInnerFocus();
        return;
      }
    }

    const tile = state.world.tiles[selectedTileId];
    if (!tile) {
      closeOverlayAndRestoreFocus();
      return;
    }

    const town = state.towns.find((t) => t.tile === tile.id) || null;

    // 2. Town Contextual Sheet (Work & Housing | Routes)
    if (town) {
      const pop = townPop(town);
      contextSheet.setAttribute('aria-label', `${town.name} town controls`);

      const header = createEl('div', { class: 'aeon-d-sheet-header' });
      const titles = createEl('div', { class: 'aeon-d-sheet-titles' });
      titles.append(
        createEl('h2', { class: 'aeon-d-sheet-title', 'data-testid': 'town-sheet-title', 'data-construction-town': String(town.id) }, town.name),
        createEl(
          'p',
          { class: 'aeon-d-sheet-sub', 'data-testid': 'town-sheet-sub' },
          `Pop ${pop} (Y${town.youth}/A${town.adults}/E${town.elders}) · Health ${town.health} · Housing ${pop}/${town.housing}`
        )
      );
      const closeBtn = createEl(
        'button',
        { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'close-sheet-btn', 'aria-label': 'Close town panel' },
        '×'
      );
      closeBtn.addEventListener('click', closeOverlayAndRestoreFocus);
      header.append(titles, closeBtn);
      contextSheet.appendChild(header);

      const role=options.industrialChainRole?.(town.id);
      if(role)titles.append(createEl('p',{class:'aeon-d-note','data-testid':'industrial-chain-town-role'},role.detail));
      const freight=options.industryFreightDescription?.(options.selectedIndustryFreight?.(state.routes,town.id));
      if(freight)titles.append(createEl('p',{class:'aeon-d-note','data-testid':'selected-industry-freight'},freight));
      const repair=options.describeWorkshopRecovery?.(town.id);
      if(repair)titles.append(createEl('p',{class:'aeon-d-note','data-testid':'workshop-recovery-note'},repair));
      const achievedEra=options.achievedInformationEra?.();
      if(town.id===informationMapTown(achievedEra,state.towns))titles.append(createEl('p',{class:'aeon-d-note','data-testid':'information-realm-marker-note'},'Information era reached by your realm. The network emblem marks its oldest occupied town.'));
      else if(achievedEra==='industrial'&&town.id===industrialMapTown(achievedEra,state.towns))titles.append(createEl('p',{class:'aeon-d-note','data-testid':'industrial-realm-marker-note'},'Industrial era reached by your realm. The notched shield collar marks its oldest occupied town.'));
      const replacement=pop===0?options.describeResettlement?.(town.id):null;
      if(replacement){
        contextSheet.appendChild(createEl('p',{class:'aeon-d-note',id:'resettle-terms','data-testid':'resettle-terms'},replacement.detail));
        if(replacement.sponsor){
          const resettle=createEl('button',{type:'button',class:'aeon-d-btn','data-testid':'resettle-town-btn','aria-describedby':'resettle-terms'},'Resettle empty town');
          resettle.addEventListener('click',()=>submitCommand({type:'resettle-town',town:town.id,sponsor:replacement.sponsor}));
          contextSheet.appendChild(resettle);
        }
      }
      const chipStrip = createEl('div', { class: 'aeon-d-chip-strip', 'data-testid': 'town-stock-strip' });
      for (const k of STOCK_KEYS) {
        chipStrip.appendChild(
          createEl(
            'span',
            {
              class: 'aeon-d-chip',
              'data-tone': k === 'food' && town.warnings.includes('hunger') ? 'danger' : undefined,
            },
            `${STOCK_META[k].label} ${town.stocks[k]}`
          )
        );
      }
      for (const w of town.warnings) {
        const wm = WARNING_META[w] || { label: capitalize(w), severity: 'warn', hint: w };
        chipStrip.appendChild(
          createEl(
            'span',
            {
              class: 'aeon-d-chip',
              'data-tone': wm.severity,
              'data-testid': `town-warning-${w}`,
              title: wm.hint,
            },
            `⚠ ${wm.label}`
          )
        );
      }
      contextSheet.appendChild(chipStrip);

      const fieldTools=options.renderFieldTools?.(town);
      if(fieldTools)contextSheet.appendChild(fieldTools);
      if (ext?.renderTownExtras) {
        const townExtra = ext.renderTownExtras(town, state, extApi);
        if (townExtra) contextSheet.appendChild(townExtra);
      }

      const townRoutes = state.routes.filter((r) => r.from === town.id || r.to === town.id);
      const otherTowns = state.towns.filter((t) => t.id !== town.id);

      if (options.paintTerrainRelief && townPop(town) === 0) {
        contextSheet.appendChild(createEl('p', {
          class: 'aeon-d-note', 'data-testid': 'town-occupancy-note',
        }, 'Uninhabited settlement · no workers. The tile and any stocks still exist.'));
      }
      const tabs = createEl('div', { class: 'aeon-d-tabs', role: 'tablist', 'aria-label': `${town.name} sections` });
      const workTabBtn = createEl(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'aeon-d-btn aeon-d-tab-btn',
          'data-testid': 'tab-work',
          id: 'aeon-town-tab-work',
          'aria-controls': 'aeon-town-panel-work',
          tabindex: townTab === 'work' ? '0' : '-1',
          'aria-selected': townTab === 'work' ? 'true' : 'false',
        },
        'Work & Housing'
      );
      const routesTabBtn = createEl(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'aeon-d-btn aeon-d-tab-btn',
          'data-testid': 'tab-routes',
          id: 'aeon-town-tab-routes',
          'aria-controls': 'aeon-town-panel-routes',
          tabindex: townTab === 'routes' ? '0' : '-1',
          'aria-selected': townTab === 'routes' ? 'true' : 'false',
        },
        townRoutes.length > 0 ? `Routes (${townRoutes.length})` : 'Routes'
      );
      function activateTownTab(nextTab) {
        if (townTab === nextTab) return;
        townTab = nextTab;
        inlineError = '';
        renderContextSheet(false, true);
        contextSheet.querySelector('[data-testid="tab-'+nextTab+'"]')?.focus({preventScroll:true});
      }
      workTabBtn.addEventListener('click', () => activateTownTab('work'));
      routesTabBtn.addEventListener('click', () => activateTownTab('routes'));
      tabs.addEventListener('keydown', e => {
        if (e.target !== workTabBtn && e.target !== routesTabBtn) return;
        if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
        const next = e.key === 'Home' ? 'work' : e.key === 'End' ? 'routes' :
          e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? (e.target === workTabBtn ? 'routes' : 'work') : null;
        if (!next) return;
        e.preventDefault();
        e.stopPropagation();
        activateTownTab(next);
      });
      tabs.append(workTabBtn, routesTabBtn);
      contextSheet.appendChild(tabs);
      const panels = Object.fromEntries(['work','routes'].map(key => {
        const piece = createEl('section', {
          class: 'aeon-d-town-panel', role: 'tabpanel', tabindex: '0',
          id: 'aeon-town-panel-'+key, 'aria-labelledby': 'aeon-town-tab-'+key,
          ...(key === townTab ? {} : {hidden:'true'}),
        });
        contextSheet.appendChild(piece);
        return [key,piece];
      }));
      const townPanel = panels[townTab];

      if (townTab === 'work') {
        const quote=typeof options.describeGuildWork==='function'?options.describeGuildWork(town.id):null;
        const showMine=Boolean(quote)||town.focus==='mine';
        const focusGrid = createEl('div', { class: 'aeon-d-focus-grid'+(showMine?' aeon-d-focus-grid-four':''), role: 'group', 'aria-label': `Labor focus for ${town.name}` });
        let activeFocusBtn = null;
        for (const f of FOCUS_META) {
          if(f.id==='mine'&&!showMine)continue;
          if(f.id==='reserve-work'&&!quote&&town.focus!==f.id)continue;
          const pressed = town.focus === f.id;
          const btn = createEl(
            'button',
            {
              type: 'button',
              class: 'aeon-d-btn'+(f.id==='reserve-work'?' aeon-d-focus-guarded':''),
              'data-testid': `focus-${f.id}`,
              'aria-pressed': pressed ? 'true' : 'false',
            },
            f.label
          );
          btn.addEventListener('click', () => {
            submitCommand({ type: 'set-focus', town: town.id, focus: f.id });
          });
          if (pressed) activeFocusBtn = btn;
          focusGrid.appendChild(btn);
        }
        townPanel.appendChild(focusGrid);
        if(quote){
          const section=createEl('section',{class:'aeon-d-note','aria-label':'Local work next season','data-testid':'local-work-next'});
          section.appendChild(createEl('p',{},`${quote.storedFood} food stored · ${quote.meals} needed. Roads and markets not included.`));
          section.appendChild(createEl('p',{},`Food: +${quote.farmFood} food. Materials: +${quote.timber} timber, +${quote.ore} ore. Mine: +${quote.mineOre} ore, no food or timber.`));
          section.appendChild(createEl('p',{},quote.tools
            ? `Craft: +${quote.tools} tools, spends ${quote.tools} timber and ${quote.tools} ore; spare workers grow ${quote.craftFood} food.`
            : quote.mealReserve?'Meal reserve: no tool batch projected; farm '+quote.craftFood+' local food.': describeWorkshopInputChoice(town,quote) ?? describeWorkshopChoice(town,quote) ?? 'Craft: no tool run with current workers, timber and ore.'));
          section.appendChild(createEl('p',{'data-testid':'guarded-work-quote'},quote.guarded
            ? `Meal reserve: gather ${quote.guarded.timber} timber and ${quote.guarded.ore} ore this season.`
            : `Meal reserve: farm ${quote.farmFood} food this season. Materials require two local meals in stock and room for materials.`));
          townPanel.appendChild(section);
        }

        const sharedFood=options.foodReserveRoutes ? sharedFoodRoadForWork(state,town) : null;
        if (sharedFood) {
          const detail=createEl('p',{class:'aeon-d-note',id:'work-shared-food-order','data-testid':'work-shared-food-order'},
            `Food road: ${sharedFood.source} can send its surplus to ${sharedFood.other} before this town. An open road is not a guaranteed delivery.`);
          const inspect=createEl('button',{type:'button',class:'aeon-d-btn','data-testid':'work-inspect-food-road',
            'aria-describedby':'work-shared-food-order'},'Inspect food road');
          inspect.addEventListener('click',()=>selectRoute(sharedFood.routeId,{openSheet:true,focusControl:true,pan:true}));
          townPanel.append(detail,inspect);
        }

        const housingRow = createEl('div', { class: 'aeon-d-row' });
        const buildHousingBtn = createEl(
          'button',
          {
            type: 'button',
            class: `aeon-d-btn${town.warnings.includes('crowding') ? ' aeon-d-btn-primary' : ''}`,
            'data-testid': 'build-housing-btn',
            style: 'flex:1',
          },
          `Build Housing (Timber ${town.stocks.timber} · Cap ${town.housing})`
        );
        buildHousingBtn.addEventListener('click', () => {
          submitCommand({ type: 'build-housing', town: town.id });
        });
        housingRow.appendChild(buildHousingBtn);
        townPanel.appendChild(housingRow);
        if(typeof options.renderToolHousing==='function'){
          const toolRow=createEl('div',{'data-testid':'adaptive-tool-housing'});
          townPanel.appendChild(toolRow);
          options.renderToolHousing(toolRow,town,()=>submitCommand({type:'build-tool-housing',town:town.id}));
        }


        if (inlineError) {
          townPanel.appendChild(createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError));
        }
        if (focusControl && activeFocusBtn) activeFocusBtn.focus();
        else restoreInnerFocus();
        return;
      }

      // Routes tab
      if (otherTowns.length === 0) {
        townPanel.appendChild(
          createEl('p', { class: 'aeon-d-note', 'data-testid': 'routes-empty-note' }, 'Found a second town on land to open a regional supply route.')
        );
        if (focusControl) closeBtn.focus();
        else restoreInnerFocus();
        return;
      }

      // Recommendation: valid only for this origin, a food reserve road, an inhabited destination with less food,
      // an offered destination, and no route already joining them. Anything else clears it and asks for a fresh choice.
      const rec = routeRecommendation;
      const peopleOf = (x) => x.youth + x.adults + x.elders;
      const recTo = rec ? otherTowns.find((t) => t.id === rec.to) : undefined;
      const recOk = Boolean(rec && rec.from === town.id && rec.good === 'food' && rec.reserve === true && recTo &&
        peopleOf(town) > 0 && peopleOf(recTo) > 0 && town.stocks.food > recTo.stocks.food &&
        !state.routes.some((r) => r.from === town.id && r.to === recTo.id));
      if (rec && !recOk) {
        routeRecommendation = null;
        routeFreshChoice = { origin: town.id };
        inlineError = 'The recommended route no longer applies. Choose a destination to continue.';
      }
      // A stale or invalid recommendation, or a Good/reserve change made while one was active, needs a deliberate destination.
      const needsFresh = Boolean(routeFreshChoice && routeFreshChoice.origin === town.id) && !recOk;
      if (!otherTowns.some((t) => t.id === draftRouteDestId)) {
        draftRouteDestId = otherTowns[0].id;
      }

      const form = createEl('form', { class: 'aeon-d-form', 'data-testid': 'open-route-form' });
      const selectRow = createEl('div', { class: 'aeon-d-row-grid' });

      const destSelect = createEl('select', {
        class: 'aeon-d-select',
        'data-testid': 'route-dest-select',
        'aria-label': `Destination town from ${town.name}`,
      });
      if (needsFresh) {
        const placeholder = createEl('option', { value: '' }, 'Choose a destination');
        placeholder.selected = true;
        destSelect.appendChild(placeholder);
      }
      for (const other of otherTowns) {
        const tOther = state.world.tiles[other.tile];
        const dist = tOther ? Math.abs(tOther.x - tile.x) + Math.abs(tOther.y - tile.y) : '?';
        const opt = createEl('option', { value: String(other.id) }, `→ ${other.name} (d${dist})`);
        if (!needsFresh && other.id === (recOk ? recTo.id : draftRouteDestId)) opt.selected = true;
        destSelect.appendChild(opt);
      }
      destSelect.addEventListener('change', () => {
        if (destSelect.value === '') { inlineError = ''; return; }
        if (routeRecommendation) { draftRouteGood = goodSelect.value; draftRouteReserve = Boolean(reserveCheck?.checked); }
        draftRouteDestId = Number(destSelect.value);
        routeRecommendation = null;
        routeFreshChoice = null;
        form.querySelector('[data-testid=sheet-error]')?.remove();
        inlineError = '';
      });

      const goodSelect = createEl('select', {
        class: 'aeon-d-select',
        'data-testid': 'route-good-select',
        'aria-label': 'Good to haul on route',
      });
      for (const k of STOCK_KEYS) {
        const opt = createEl('option', { value: k }, STOCK_META[k].label);
        if (k === (recOk ? 'food' : draftRouteGood)) opt.selected = true;
        goodSelect.appendChild(opt);
      }
      goodSelect.addEventListener('change', () => {
        draftRouteGood = goodSelect.value;
        if (routeRecommendation || routeFreshChoice) { routeRecommendation = null; routeFreshChoice = { origin: town.id }; syncAll(); }
        inlineError = '';
      });

      selectRow.append(destSelect, goodSelect);

      const actionRow = createEl('div', { class: 'aeon-d-row' });
      const openRouteBtn = createEl(
        'button',
        { type: 'submit', class: 'aeon-d-btn aeon-d-btn-primary', 'data-testid': 'open-route-btn', style: 'flex:1' },
        'Open Route'
      );
      actionRow.appendChild(openRouteBtn);
      if (townRoutes.length > 0) {
        const inspectBtn = createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn', 'data-testid': 'inspect-town-route-btn' },
          townRoutes.length === 1 ? 'Inspect Route' : `Routes (${townRoutes.length})`
        );
        inspectBtn.addEventListener('click', () => {
          selectRoute(townRoutes[0].id, { openSheet: true, focusControl: true, pan: true });
        });
        actionRow.appendChild(inspectBtn);
      }

      form.appendChild(selectRow);
      if (options.workshopStockRoutes && typeof options.describeGuildWork === 'function') {
        const note = createEl('p', { class: 'aeon-d-note', role: 'status', 'data-testid': 'ore-route-origin' });
        bindOreRouteOrigin(note, goodSelect, town, options.describeGuildWork);
        form.appendChild(note);
      }
      const reserveCheck=options.foodReserveRoutes?createEl('input',{type:'checkbox','data-testid':'route-reserve-check'}):null;
      if (reserveCheck) {
        reserveCheck.checked = recOk ? true : draftRouteReserve;
        reserveCheck.addEventListener('change', () => {
          draftRouteReserve = reserveCheck.checked;
          if (routeRecommendation || routeFreshChoice) { routeRecommendation = null; routeFreshChoice = { origin: town.id }; syncAll(); }
        });
      }
      const bufferCheck=reserveCheck?createEl('input',{type:'checkbox','data-testid':'route-food-buffer-check'}):null;
      if(reserveCheck){
        const label=createEl('label',{class:'aeon-d-note'});
        label.append(reserveCheck,reserveCheck.ownerDocument.createTextNode(' Top up the destination’s food reserve'));
        const bufferLabel=createEl('label',{class:'aeon-d-note'});
        bufferLabel.append(bufferCheck,bufferCheck.ownerDocument.createTextNode(' Stock two seasons instead of one'));
        const syncReserve=()=>{label.hidden=goodSelect.value!=='food';bufferLabel.hidden=label.hidden||!reserveCheck.checked;};
        reserveCheck.addEventListener('change',syncReserve);
        goodSelect.addEventListener('change',syncReserve);
        syncReserve();
        form.append(label,bufferLabel);
      }
      const toolCheck=options.toolReserveRoutes?createEl('input',{type:'checkbox','data-testid':'route-tools-surplus-check'}):null;
      const toolBuffer=toolCheck?createEl('input',{type:'checkbox','data-testid':'route-tools-buffer-check'}):null;
      if(toolCheck){
        const label=createEl('label',{class:'aeon-d-note'});
        label.append(toolCheck,toolCheck.ownerDocument.createTextNode(' Keep two tools off this route'));
        const capLabel=createEl('label',{class:'aeon-d-note'});
        capLabel.append(toolBuffer,toolBuffer.ownerDocument.createTextNode(' Top up to two tools at the destination'));
        const syncTools=()=>{label.hidden=goodSelect.value!=='tools';capLabel.hidden=label.hidden||!toolCheck.checked;};
        toolCheck.addEventListener('change',syncTools);
        goodSelect.addEventListener('change',syncTools);
        syncTools();
        form.append(label,capLabel);
      }
      const workshopCheck=options.workshopStockRoutes?createEl('input',{type:'checkbox','data-testid':'route-workshop-stock-check'}):null;
      if(workshopCheck){
        const label=createEl('label',{class:'aeon-d-note'});
        label.append(workshopCheck,workshopCheck.ownerDocument.createTextNode(' Supply one workshop season; keep two timber here'));
        const syncWorkshop=()=>{label.hidden=goodSelect.value!=='timber';};
        goodSelect.addEventListener('change',syncWorkshop);
        syncWorkshop();
        form.appendChild(label);
      }
      const oreProvision=options.quoteOreProvision?(()=>{
        const label=createEl('label',{class:'aeon-d-note'});
        const control=createEl('input',{type:'checkbox','data-testid':'route-ore-provision-check'});
        const status=createEl('span',{role:'status'});
        label.append(control,control.ownerDocument.createTextNode(' Timber for the return ore road. '),status);
        form.appendChild(label);
        return mountOreProvisionChoice({control,status,good:goodSelect,destination:destSelect,workshop:workshopCheck,from:town.id,quote:options.quoteOreProvision});
      })():()=>null;
      const cargo=()=>oreProvision()??(reserveCheck?.checked&&goodSelect.value==='food'?{load:bufferCheck?.checked?'food-buffer':'reserve'}:
        toolCheck?.checked&&goodSelect.value==='tools'?{load:toolBuffer?.checked?'tools-buffer':'tools-surplus'}:
        workshopCheck?.checked&&goodSelect.value==='timber'?{load:'workshop-stock'}:{});
      form.appendChild(actionRow);
      if(options.describeJointRoute){
        const terms=createEl('p',{class:'aeon-d-note',id:'joint-route-terms','data-testid':'joint-route-terms'});
        const share=createEl('button',{type:'button',class:'aeon-d-btn','data-testid':'joint-route-btn','aria-describedby':'joint-route-terms'},'Open with shared timber');
        function updateJoint(){
          const text=options.describeJointRoute(town.id,Number(destSelect.value));
          terms.textContent=text??'';
          terms.hidden=!text; share.hidden=!text;
          share.disabled = Boolean(routeFreshChoice && routeFreshChoice.origin === town.id);
        }
        destSelect.addEventListener('change',updateJoint);
        share.addEventListener('click',()=>{
          if (routeFreshChoice && routeFreshChoice.origin === town.id) { inlineError = 'The recommended route no longer applies. Choose a destination first.'; syncAll(); return; }
          submitCommand({type:'open-route',from:town.id,to:Number(destSelect.value),good:goodSelect.value,funding:'joint',...cargo()});
        });
        updateJoint();
        form.append(terms,share);
      }
      options.renderRoadForecast?.(form,()=>({
        from:town.id,to:Number(destSelect.value),good:goodSelect.value,
        ...(options.describeJointRoute?.(town.id,Number(destSelect.value))?{funding:'joint'}:{}),...cargo(),
      }));
      if (inlineError) {
        form.appendChild(createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError));
      }
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (routeFreshChoice && routeFreshChoice.origin === town.id) { inlineError = 'The recommended route no longer applies. Choose a destination first.'; syncAll(); return; }
        submitCommand({
          type: 'open-route',
          from: town.id,
          to: Number(destSelect.value),
          good: goodSelect.value,...cargo(),
        });
      });
      townPanel.appendChild(form);
      if (focusControl) destSelect.focus();
      else restoreInnerFocus();
      return;
    }

    // 3. Unsettled Tile Inspection Sheet (+ Found Town on land)
    const frontierClaimLabel=options.claimDescription?.(options.frontierClaims?.()??[],tile.id);
    if (ext?.interceptTileSheet && ext.interceptTileSheet(tile, state, contextSheet, extApi, focusControl)) {
      restoreInnerFocus();
      return;
    }

    contextSheet.setAttribute('aria-label', `${capitalize(tile.terrain)} tile at ${tile.x}, ${tile.y}`);
    const nearest = findNearestTown(state, tile);

    const header = createEl('div', { class: 'aeon-d-sheet-header' });
    const titles = createEl('div', { class: 'aeon-d-sheet-titles' });
    titles.append(
      createEl(
        'h2',
        { class: 'aeon-d-sheet-title', 'data-testid': 'tile-sheet-title' },
        `${capitalize(tile.terrain)} (${tile.x}, ${tile.y})`
      ),
      createEl(
        'p',
        { class: 'aeon-d-sheet-sub', 'data-testid': 'tile-sheet-sub' },
        `${capitalize(tile.climate)} · ${tile.waterAccess ? 'Water access' : 'Inland'}${nearest ? ` · Nearest: ${nearest.town.name} (d${nearest.distance})` : ''}`
      )
    );
    if(frontierClaimLabel)titles.append(createEl('p',{class:'aeon-d-note','data-testid':'frontier-claim-note'},frontierClaimLabel));
    const closeBtn = createEl(
      'button',
      { type: 'button', class: 'aeon-d-btn aeon-d-btn-icon', 'data-testid': 'close-sheet-btn', 'aria-label': 'Close tile panel' },
      '×'
    );
    closeBtn.addEventListener('click', closeOverlayAndRestoreFocus);
    header.append(titles, closeBtn);
    contextSheet.appendChild(header);

    const attrs = createEl('div', { class: 'aeon-d-chip-strip', 'data-testid': 'tile-attr-strip' });
    attrs.append(
      createEl('span', { class: 'aeon-d-chip' }, `Climate ${capitalize(tile.climate)}`),
      createEl('span', { class: 'aeon-d-chip' }, `Fertility ${tile.fertility}`),
      createEl('span', { class: 'aeon-d-chip' }, `Ore ${tile.orePotential}`),
      createEl('span', { class: 'aeon-d-chip' }, `Elev ${tile.elevation}`)
    );
    contextSheet.appendChild(attrs);

    if (tile.terrain === 'water') {
      contextSheet.appendChild(
        createEl('p', { class: 'aeon-d-note', 'data-testid': 'water-note' }, 'Water cannot be settled. Select plain, forest, hill, or mountain land.')
      );
      if (focusControl) closeBtn.focus();
      else restoreInnerFocus();
      return;
    }

    const land=options.describeFoundingLand?.(state.world,tile.id);
    if(land)contextSheet.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'founding-land-yields'},land));

    if (draftFoundTileId !== tile.id) {
      draftFoundTileId = tile.id;
      draftFoundName = suggestTownName(state, tile.id);
    }

    const form = createEl('form', { class: 'aeon-d-form', 'data-testid': 'found-form' });
    const row = createEl('div', { class: 'aeon-d-row' });
    const nameInput = createEl('input', {
      type: 'text',
      class: 'aeon-d-input',
      'data-testid': 'found-name-input',
      'aria-label': 'New town name',
      placeholder: 'Town name (1–28 chars)',
      maxlength: '28',
      autocomplete: 'off',
    });
    nameInput.value = draftFoundName;
    nameInput.addEventListener('input', () => {
      draftFoundName = nameInput.value;
      if (inlineError) {
        inlineError = '';
        const err = contextSheet.querySelector('[data-testid="sheet-error"]');
        if (err) err.remove();
      }
    });
    const frontier=options.describeFrontierPlan?.(tile.id);
    const foundBtn = createEl(
      'button',
      { type: 'submit', class: 'aeon-d-btn aeon-d-btn-primary', 'data-testid': 'found-submit-btn' },
      frontier?'Send expedition':'Found'
    );
    if(frontier&&(frontier.reason||!frontier.plan))foundBtn.disabled=true;
    row.append(nameInput, foundBtn);
    form.appendChild(row);
    if(frontier)form.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'frontier-expedition-plan'},frontier.reason??frontier.summary));
    if(frontier?.supply)form.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'frontier-ordinary-road-quote'},frontier.supply));
    if(frontier?.workshop){
      const caption=createEl('p',{class:'aeon-d-note',id:'frontier-workshop-terms','data-testid':'frontier-workshop-terms'},frontier.workshop.summary);
      const choice=createEl('button',{type:'button',class:'aeon-d-btn','aria-describedby':'frontier-workshop-terms','data-testid':'frontier-workshop-btn'},'Send workshop cargo');
      choice.addEventListener('click',()=>submitCommand({ type:'found-expedition',tile:tile.id,name:nameInput.value,sponsor:frontier.workshop.sponsor,cargo:'workshop' }));
      form.append(caption,choice);
      if(frontier.workshop.supply)form.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'frontier-workshop-road-quote'},frontier.workshop.supply));
    }else if(frontier?.workshopShortfall){
      form.appendChild(createEl('p',{class:'aeon-d-note','data-testid':'frontier-workshop-shortfall'},'Workshop cargo is not ready. '+frontier.workshopShortfall));
    }
    if (ext?.renderTileExtras) {
      const tileExtra = ext.renderTileExtras(tile, state, extApi);
      if (tileExtra) form.appendChild(tileExtra);
    }
    if (inlineError) {
      form.appendChild(createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError));
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitCommand({ type: 'found', tile: tile.id, name: nameInput.value });
    });
    contextSheet.appendChild(form);
    if (focusControl) nameInput.focus();
    else restoreInnerFocus();
  }

  // Rendering: Scrollable Secondary Ledger Drawer
  function renderLedger(focusControl = false) {
    if (activeOverlay !== 'ledger') {
      ledgerPanel.hidden = true;
      ledgerBtn.setAttribute('aria-expanded', 'false');
      return;
    }
    ledgerPanel.hidden = false;
    ledgerBtn.setAttribute('aria-expanded', 'true');
    ledgerBody.innerHTML = '';

    const clock = formatSeasonClock(state.turn);
    const l = state.ledger;

    if (mode === 'preview') {
      ledgerBody.appendChild(
        createEl(
          'p',
          { class: 'aeon-d-note', 'data-testid': 'ledger-preview-note' },
          ext?.previewNoteText
            ? ext.previewNoteText(previewLabel)
            : `${previewLabel}: local deterministic mock DepthPort for interface development only (not real depthEngine or depthRules).`
        )
      );
    }

    if (ext?.renderLedgerSection) {
      const extSec = ext.renderLedgerSection(state, extApi);
      if (extSec) ledgerBody.appendChild(extSec);
    }

    // Seasonal Balances (read-only from state.ledger)
    const balSec = createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-balance-section' });
    balSec.appendChild(createEl('h3', { class: 'aeon-d-section-title' }, `Season Balance · ${clock.short}`));
    const grid = createEl('div', { class: 'aeon-d-ledger-grid' });
    const cards = [
      ['World Seed / Size', `#${state.world.seed} · ${state.world.width}×${state.world.height}`],
      ['Population Flow', `+${l.births} births · −${l.deaths} deaths · ${l.migrated} mig`],
      ['Food (+ / − / spoil)', `+${l.produced.food} / −${l.consumed.food} / ${l.spoiled.food}`],
      ['Timber (+ / −)', `+${l.produced.timber} / −${l.consumed.timber}`],
      ['Ore (+ / −)', `+${l.produced.ore} / −${l.consumed.ore}`],
      ['Tools (+ / −)', `+${l.produced.tools} / −${l.consumed.tools}`],
    ];
    for (const [label, value] of cards) {
      const card = createEl('div', { class: 'aeon-d-stat-card' });
      card.append(createEl('span', {}, label), createEl('strong', {}, value));
      grid.appendChild(card);
    }
    balSec.appendChild(grid);
    ledgerBody.appendChild(balSec);

    // Towns
    const townSec = createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-towns-section' });
    townSec.appendChild(createEl('h3', { class: 'aeon-d-section-title' }, `Towns (${state.towns.length})`));
    if (state.towns.length === 0) {
      townSec.appendChild(createEl('p', { class: 'aeon-d-note' }, 'No towns founded yet. Tap any land tile to found your first settlement.'));
    } else {
      const ul = createEl('ul', { class: 'aeon-d-list' });
      for (const t of state.towns) {
        const pop = townPop(t);
        const warnText = t.warnings.length > 0 ? ` · ⚠ ${t.warnings.join(', ')}` : '';
        const li = createEl('li');
        const btn = createEl('button', {
          type: 'button',
          class: 'aeon-d-btn aeon-d-list-btn',
          'data-testid': `ledger-town-${t.id}`,
        });
        btn.append(
          createEl('span', {}, `${t.name} · ${capitalize(t.focus)}`),
          createEl('span', {}, `P${pop}/${t.housing} H${t.health}${warnText}`)
        );
        btn.addEventListener('click', () => {
          selectTile(t.tile, { openSheet: true, focusControl: true, pan: true, tab: 'work' });
        });
        li.appendChild(btn);
        ul.appendChild(li);
      }
      townSec.appendChild(ul);
    }
    ledgerBody.appendChild(townSec);

    // Routes
    const routeSec = createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-routes-section' });
    routeSec.appendChild(createEl('h3', { class: 'aeon-d-section-title' }, `Routes (${state.routes.length})`));
    if (state.routes.length === 0) {
      routeSec.appendChild(createEl('p', { class: 'aeon-d-note' }, 'No active trade routes. Open a route from a town’s Routes tab.'));
    } else {
      routeSec.appendChild(createEl('p', { class: 'aeon-d-note', 'data-testid': 'ledger-route-key' },
        'Last shipment and capacity. A road stays open even when nothing ships.'));
      const ul = createEl('ul', { class: 'aeon-d-list' });
      for (const r of state.routes) {
        const from = state.towns.find((t) => t.id === r.from);
        const to = state.towns.find((t) => t.id === r.to);
        const li = createEl('li');
        const btn = createEl('button', {
          type: 'button',
          class: 'aeon-d-btn aeon-d-list-btn aeon-d-route-list-btn',
          'data-testid': `ledger-route-${r.id}`,
        });
        btn.append(
          createEl('span', {}, `${from ? from.name : `#${r.from}`} → ${to ? to.name : `#${r.to}`}`),
          createEl('span', {}, r.lastShipped > 0
            ? `${STOCK_META[r.good].label} · Shipped ${r.lastShipped} of ${r.capacity}`
            : `${STOCK_META[r.good].label} · None shipped (capacity ${r.capacity})`)
        );
        btn.addEventListener('click', () => {
          selectRoute(r.id, { openSheet: true, focusControl: true, pan: true });
        });
        li.appendChild(btn);
        ul.appendChild(li);
      }
      routeSec.appendChild(ul);
    }
    ledgerBody.appendChild(routeSec);

    // Keyboard shortcuts
    const keySec = createEl('section', { class: 'aeon-d-section' });
    keySec.appendChild(createEl('h3', { class: 'aeon-d-section-title' }, 'Controls'));
    keySec.appendChild(
      createEl(
        'p',
        { class: 'aeon-d-note' },
        'Drag or Arrows: pan · Pinch or +/-: zoom · 0: fit map · Tap/Enter: inspect · N: advance season · L: ledger · Escape: close.'
      )
    );
    ledgerBody.appendChild(keySec);

    if (focusControl) ledgerCloseBtn.focus();
  }

  // Rendering: Canvas Map (single coalesced rAF, cached 64x40 terrain bitmap, zero idle redraw)
  function ensureTerrainCache() {
    if (cachedWorldRef !== state.world || !terrainCache) {
      cachedWorldRef = state.world;
      routeGeometry = new WeakMap();
      terrainCache = buildTerrainCache(state.world, options.paintTerrainRelief);
    }
  }

  function drawMap(now) {
    rafId = null;
    if (freightAnimId !== null) {
      cancelAnimationFrame(freightAnimId);
      freightAnimId = null;
    }
    if (destroyed) return;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const w = Math.max(1, Math.floor(viewport.width));
    const h = Math.max(1, Math.floor(viewport.height));
    const targetW = Math.floor(w * dpr);
    const targetH = Math.floor(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Ocean backdrop
    ctx.fillStyle = '#09131c';
    ctx.fillRect(0, 0, w, h);

    ensureTerrainCache();
    const origin = worldTileToScreen(0, 0, camera, w, h);
    const worldPxW = state.world.width * camera.tilePx;
    const worldPxH = state.world.height * camera.tilePx;

    ctx.imageSmoothingEnabled = camera.tilePx < 22;
    ctx.drawImage(terrainCache, origin.x, origin.y, worldPxW, worldPxH);

    // Subtle map frame
    ctx.strokeStyle = 'rgba(224, 171, 72, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(origin.x - 0.5, origin.y - 0.5, worldPxW + 1, worldPxH + 1);

    options.paintFrontierClaims?.(ctx,options.frontierClaims?.()??[],origin.x,origin.y,camera.tilePx,w,h);
    // Crisp visible tile grid hairlines when zoomed in
    if (camera.tilePx >= 18) {
      const startCol = Math.max(0, Math.floor(camera.cx - w / (2 * camera.tilePx)));
      const endCol = Math.min(state.world.width, Math.ceil(camera.cx + w / (2 * camera.tilePx)));
      const startRow = Math.max(0, Math.floor(camera.cy - h / (2 * camera.tilePx)));
      const endRow = Math.min(state.world.height, Math.ceil(camera.cy + h / (2 * camera.tilePx)));
      ctx.strokeStyle = 'rgba(11, 22, 32, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = startCol; c <= endCol; c++) {
        const x = Math.round(origin.x + c * camera.tilePx) + 0.5;
        ctx.moveTo(x, origin.y + startRow * camera.tilePx);
        ctx.lineTo(x, origin.y + endRow * camera.tilePx);
      }
      for (let r = startRow; r <= endRow; r++) {
        const y = Math.round(origin.y + r * camera.tilePx) + 0.5;
        ctx.moveTo(origin.x + startCol * camera.tilePx, y);
        ctx.lineTo(origin.x + endCol * camera.tilePx, y);
      }
      ctx.stroke();
    }

    // Seasonal winter frost wash
    if (state.turn % 4 === 3) {
      ctx.fillStyle = 'rgba(170, 215, 245, 0.09)';
      ctx.fillRect(origin.x, origin.y, worldPxW, worldPxH);
    }

    // Active weather terrain band: below roads and settlements; no animation or input effect.
    const dryBand = options.activeWeatherBand?.(state.world, state.turn);
    if (dryBand) {
      const left = Math.max(0, origin.x);
      const right = Math.min(w, origin.x + worldPxW);
      const top = Math.max(0, origin.y + dryBand.firstRow * camera.tilePx);
      const bottom = Math.min(h, origin.y + (dryBand.lastRow + 1) * camera.tilePx);
      if (bottom > top && right > left) {
        ctx.fillStyle = 'rgba(207, 126, 48, 0.16)';
        ctx.fillRect(left, top, right - left, bottom - top);
      }
    }

    // Directed Route Overlays following route.path tile coordinates
    const corridorLanes = options.paintTerrainRelief ? getCorridorLanes(state.routes) : null;
    for (const route of state.routes) {
      const pts = route.path;
      if (!pts || pts.length < 2) continue;
      let geometry = null;
      if (options.paintTerrainRelief) {
        if (!routeGeometry.has(pts)) routeGeometry.set(pts, routePaintGeometry(state.world, pts));
        geometry = routeGeometry.get(pts);
        if (!routeIntersectsViewport(geometry?.bounds, camera, w, h)) continue;
      }
      const isSelected = route.id === selectedRouteId;
      const meta = STOCK_META[route.good] || STOCK_META.food;
      const screenPts = geometry ? null : [];
      if (screenPts) for (const tid of pts) {
        const t = state.world.tiles[tid];
        if (!t) continue;
        screenPts.push(worldTileToScreen(t.x + 0.5, t.y + 0.5, camera, w, h));
      }
      const count = geometry ? geometry.xy.length / 2 : screenPts.length;
      if (count < 2) continue;
      const screenX = geometry
        ? i => w / 2 + (geometry.xy[i * 2] - camera.cx) * camera.tilePx
        : i => screenPts[i].x;
      const screenY = geometry
        ? i => h / 2 + (geometry.xy[i * 2 + 1] - camera.cy) * camera.tilePx
        : i => screenPts[i].y;
      const lane = corridorLanes ? corridorLanes.get(route.id) : null;
      const useLane = Boolean(lane) && camera.tilePx >= 16;
      const laneOffset = useLane ? lane.slot * Math.min(7, Math.max(4.5, camera.tilePx * 0.24)) : 0;
      const lanePt = i => {
        const x = screenX(i), y = screenY(i);
        if (!useLane) return [x, y];
        const i0 = Math.max(0, i - 1), i1 = Math.min(count - 1, i + 1);
        const tx = screenX(i1) - screenX(i0), ty = screenY(i1) - screenY(i0);
        const len = Math.hypot(tx, ty) || 1;
        return [x + (-ty / len) * lane.canonSign * laneOffset, y + (tx / len) * lane.canonSign * laneOffset];
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Dark casing for readability over any terrain
      ctx.strokeStyle = isSelected ? 'rgba(246, 201, 108, 0.92)' : 'rgba(9, 19, 28, 0.85)';
      ctx.lineWidth = useLane
        ? (isSelected ? Math.max(5, camera.tilePx * 0.19) : Math.max(3.4, camera.tilePx * 0.13))
        : (isSelected ? Math.max(6, camera.tilePx * 0.24) : Math.max(4, camera.tilePx * 0.16));
      ctx.beginPath();
      const [sx0, sy0] = lanePt(0);
      ctx.moveTo(sx0, sy0);
      for (let i = 1; i < count; i++) {
        const [sxi, syi] = lanePt(i);
        ctx.lineTo(sxi, syi);
      }
      ctx.stroke();

      // Commodity stroke (inactive co-located lanes stay visibly dashed & dimmed)
      if (useLane && route.lastShipped <= 0) ctx.globalAlpha = 0.68;
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = routeCargoWidth(camera.tilePx, route.lastShipped, route.capacity, isSelected);
      if (route.lastShipped <= 0) ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional chevron at midpoint (shifted onto its own lane & nudged along corridor when co-located)
      const midIdx = Math.floor((count - 1) / 2);
      const nextIdx = Math.min(count - 1, midIdx + 1);
      const [ax, ay] = lanePt(midIdx);
      const [bx, by] = lanePt(nextIdx);
      const segLen = Math.hypot(bx - ax, by - ay) || 1;
      const along = useLane ? lane.slot * Math.min(8, camera.tilePx * 0.28) * lane.canonSign : 0;
      const mx = (ax + bx) * 0.5 + ((bx - ax) / segLen) * along;
      const my = (ay + by) * 0.5 + ((by - ay) / segLen) * along;
      const angle = Math.atan2(by - ay, bx - ax);
      const arrowLen = useLane ? Math.max(5, Math.min(9.5, camera.tilePx * 0.24)) : Math.max(6, Math.min(11, camera.tilePx * 0.28));
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.fillStyle = meta.color;
      ctx.strokeStyle = '#09131c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(arrowLen * 0.65, 0);
      ctx.lineTo(-arrowLen * 0.5, -arrowLen * 0.5);
      ctx.lineTo(-arrowLen * 0.25, 0);
      ctx.lineTo(-arrowLen * 0.5, arrowLen * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Active committed-receipt freight markers at detail zoom (shape-differentiated, zero on dormant roads)
    const freightEntries = freightCache?.get(
      state,
      camera,
      { width: w, height: h },
      Boolean(options.paintTerrainRelief),
      routeGeometry
    ) ?? [];
    const freightMotion = freightBurst?.(
      state.world.seed + ':' + state.turn,
      freightEntries.length > 0,
      !reducedMotion && document.visibilityState !== 'hidden',
      typeof now === 'number' ? now : performance.now()
    ) ?? { active: false, phase: 0 };
    for (const entry of freightEntries) {
      paintRouteFreightMarkers(ctx, entry, camera.tilePx, freightMotion.phase);
    }

    // Towns
    const routeCountByTown = state.routes.length > 0 ? new Map() : null;
    if (routeCountByTown) {
      for (const route of state.routes) {
        routeCountByTown.set(route.from, (routeCountByTown.get(route.from) || 0) + 1);
        if (route.to !== route.from) {
          routeCountByTown.set(route.to, (routeCountByTown.get(route.to) || 0) + 1);
        }
      }
    }
    const informationTownId=camera.tilePx>=24?informationMapTown(options.achievedInformationEra?.(),state.towns):null;
    const industrialTownId=camera.tilePx>=24?industrialMapTown(options.achievedInformationEra?.(),state.towns):null;
    for (const town of state.towns) {
      const tile = state.world.tiles[town.tile];
      if (!tile) continue;
      const pos = worldTileToScreen(tile.x, tile.y, camera, w, h);
      const s = pos.size;
      if (pos.x + s < -24 || pos.y + s < -24 || pos.x > w + 24 || pos.y > h + 24) continue;
      const cx = pos.x + s * 0.5;
      const cy = pos.y + s * 0.5;
      const r = settlementShieldRadius(s, town);
      const focusColor = (FOCUS_META.find((f) => f.id === town.focus) || FOCUS_META[0]).color;
      const hasDanger = town.warnings.includes('hunger');
      const hasWarn = town.warnings.length > 0;
      const empty = Boolean(options.paintTerrainRelief) && townPop(town) === 0;
      const connectedRoutes = routeCountByTown ? (routeCountByTown.get(town.id) || 0) : 0;
      const evoTier = settlementEvolutionTier(town, connectedRoutes);

      ctx.save();
      // Town shield (circular for growing/regional center, chamfered octagon for mature developed town)
      ctx.fillStyle = '#122230';
      ctx.strokeStyle = empty ? '#a1aeb2' : hasDanger ? '#e45b4d' : focusColor;
      ctx.lineWidth = Math.max(2, s * 0.08);
      if (empty) ctx.setLineDash([r*.36,r*.29]);
      traceSettlementShieldPath(ctx, cx, cy, r, evoTier, s, Boolean(options.paintTerrainRelief));
      ctx.fill();
      ctx.stroke();

      if (empty) {
        ctx.setLineDash([]);
        paintEmptySettlement(ctx, cx, cy, r);
      } else {
        ctx.fillStyle = '#f3efe4';
        paintSettlementFootprint(ctx, cx, cy, r, town, Boolean(options.paintTerrainRelief));
        paintSettlementEvolution(ctx, cx, cy, r, s, town, connectedRoutes, Boolean(options.paintTerrainRelief));
        // At world zoom the fixed-size shields can be too close for an external work mark.
        const showWork = s >= 16 && Boolean(options.paintTerrainRelief);
        paintSettlementWork(ctx, cx, cy, r, town, focusColor, showWork, showWork ? guardWorkQuote(town) : null);
        paintBuiltWorkbench(ctx, cx, cy, r, s, town, Boolean(options.paintTerrainRelief));
        if(town.id===industrialTownId)paintIndustrialEraCollar(ctx,cx,cy,r);
      }

      if(!empty&&s>=24)options.paintChainRole?.(ctx,options.industrialChainRole?.(town.id),cx,cy,r,s);
      if(!empty&&s>=14&&selectedRouteId===null&&activeOverlay==='sheet'&&selectedTileId===town.tile)options.paintSelectedIndustryFreight?.(ctx,options.selectedIndustryFreight?.(state.routes,town.id),cx,cy,r,s);
      // Warning pip if town has active warnings
      if (hasWarn) {
        const pipR = Math.max(4.5, r * 0.38);
        ctx.fillStyle = hasDanger ? '#e45b4d' : '#e6923c';
        ctx.strokeStyle = '#09131c';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx + r * 0.78, cy - r * 0.78, pipR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Name pill when legible
      if (s >= 18) {
        const informationMark=town.id===informationTownId;
        const label = town.name.length > 13 ? `${town.name.slice(0, 12)}…` : town.name;
        const fontSize = Math.max(10, Math.min(12, Math.round(s * 0.34)));
        ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        const tw = ctx.measureText(label).width;
        const pw = tw + (informationMark ? 25 : 10);
        const ph = fontSize + 5;
        const px = cx - pw / 2;
        const py = cy + r + 3;
        ctx.fillStyle = 'rgba(10, 21, 31, 0.92)';
        ctx.strokeStyle = hasDanger ? '#e45b4d' : 'rgba(212, 232, 245, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f3efe4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if(informationMark)paintInformationNetworkMark(ctx,px+9,py+ph/2);
        ctx.fillText(label, cx+(informationMark?7.5:0), py + ph / 2 + 0.5);
      }
      ctx.restore();
    }

    if (ext?.drawMapOverlay) {
      ext.drawMapOverlay(ctx, state, camera, { width: w, height: h }, selectedTileId);
    }

    // Selected tile reticle (plus 5x5 harvestable-timber reach while inspecting an unsettled site)
    if (selectedRouteId === null && selectedTileId !== null) {
      const sel = state.world.tiles[selectedTileId];
      if (sel) {
        if (
          activeOverlay === 'sheet' &&
          Boolean(options.paintTerrainRelief) &&
          !state.towns.some((t) => t.tile === sel.id)
        ) {
          paintFoundingTimberFootprint(ctx, state.world, sel.id, camera, w, h, true);
        }
        const pos = worldTileToScreen(sel.x, sel.y, camera, w, h);
        ctx.save();
        ctx.strokeStyle = '#f6c96c';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(pos.x + 1, pos.y + 1, Math.max(4, pos.size - 2), Math.max(4, pos.size - 2));
        ctx.restore();
      }
    }

    ctx.restore();

    if (
      !destroyed &&
      freightMotion.active &&
      document.visibilityState !== 'hidden' &&
      rafId === null &&
      freightAnimId === null
    ) {
      freightAnimId = requestAnimationFrame(drawMap);
    }
  }

  function requestRender() {
    if (destroyed || rafId !== null) return;
    rafId = requestAnimationFrame(drawMap);
  }

  function syncAll() {
    renderHud();
    renderContextSheet(false);
    renderLedger(false);
    requestRender();
  }

  // Resize & live orientation handling
  let lastAspectLandscape = null;
  function updateViewportSize() {
    const rect = mapStage.getBoundingClientRect();
    const w = Math.max(160, Math.round(rect.width || window.innerWidth));
    const h = Math.max(160, Math.round(rect.height || window.innerHeight - 112));
    const changed = w !== viewport.width || h !== viewport.height;
    viewport = { width: w, height: h };
    const isLandscape = window.innerWidth > window.innerHeight;
    if (lastAspectLandscape !== null && isLandscape !== lastAspectLandscape) {
      resetMapPointers();
      if (selectedTileId !== null && state.world.tiles[selectedTileId]) {
        const st = state.world.tiles[selectedTileId];
        camera = clampDepthCamera({ cx: st.x + 0.5, cy: st.y + 0.5, tilePx: camera.tilePx }, state.world, w, h);
      } else {
        camera = computeDepthCameraFit(state.world, w, h);
      }
    } else if (changed) {
      resetMapPointers();
      camera = clampDepthCamera(camera, state.world, w, h);
    }
    lastAspectLandscape = isLandscape;
    renderHud();
    requestRender();
  }

  // Pointer & 2-finger pinch interaction (zero accidental tap after pinch or pan)
  const pointers = new Map();
  let dragStart = null;
  let dragged = false;
  let pinchStart = null;
  let pinchOccurred = false;

  function resetMapPointers() {
    const captured = [...pointers.keys()];
    pointers.clear();
    dragStart = null;
    dragged = false;
    pinchStart = null;
    pinchOccurred = false;
    for (const id of captured) {
      try { canvas.releasePointerCapture?.(id); } catch {}
    }
  }

  function zoomAround(factor, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const worldX = camera.cx + (px - viewport.width / 2) / camera.tilePx;
    const worldY = camera.cy + (py - viewport.height / 2) / camera.tilePx;
    const nextTilePx = clamp(camera.tilePx * factor, MIN_TILE_PX, MAX_TILE_PX);
    const nextCx = worldX - (px - viewport.width / 2) / nextTilePx;
    const nextCy = worldY - (py - viewport.height / 2) / nextTilePx;
    camera = clampDepthCamera({ cx: nextCx, cy: nextCy, tilePx: nextTilePx }, state.world, viewport.width, viewport.height);
    requestRender();
  }

  function onPointerDown(e) {
    if (e.button && e.button !== 0) return;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragStart = { x: e.clientX, y: e.clientY, cx: camera.cx, cy: camera.cy };
      dragged = false;
      pinchStart = null;
      pinchOccurred = false;
    } else if (pointers.size === 2) {
      const [p1, p2] = Array.from(pointers.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const rect = canvas.getBoundingClientRect();
      const x = (p1.x + p2.x) * 0.5 - rect.left - viewport.width / 2;
      const y = (p1.y + p2.y) * 0.5 - rect.top - viewport.height / 2;
      pinchStart = {
        dist: Math.max(10, dist),
        tilePx: camera.tilePx,
        worldX: camera.cx + x / camera.tilePx,
        worldY: camera.cy + y / camera.tilePx,
      };
      pinchOccurred = true;
      dragged = true;
      dragStart = null;
    }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchStart) {
      const [p1, p2] = Array.from(pointers.values());
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const scale = dist / pinchStart.dist;
      const desiredTilePx = clamp(pinchStart.tilePx * scale, MIN_TILE_PX, MAX_TILE_PX);
      const rect = canvas.getBoundingClientRect();
      const x = (p1.x + p2.x) * 0.5 - rect.left - viewport.width / 2;
      const y = (p1.y + p2.y) * 0.5 - rect.top - viewport.height / 2;
      camera = clampDepthCamera({
        cx: pinchStart.worldX - x / desiredTilePx,
        cy: pinchStart.worldY - y / desiredTilePx,
        tilePx: desiredTilePx,
      }, state.world, viewport.width, viewport.height);
      requestRender();
      return;
    }
    if (pointers.size === 1 && dragStart) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 7) dragged = true;
      if (dragged) {
        camera = clampDepthCamera(
          { cx: dragStart.cx - dx / camera.tilePx, cy: dragStart.cy - dy / camera.tilePx, tilePx: camera.tilePx },
          state.world,
          viewport.width,
          viewport.height
        );
        requestRender();
      }
    }
  }

  function onPointerUpOrCancel(e) {
    if (!pointers.has(e.pointerId)) return;
    const wasPinch = pinchOccurred;
    const wasDrag = dragged;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (wasPinch && pointers.size === 1) {
      // A pinch can hand off to a pan without moving the map or admitting a tap.
      const [remaining]=pointers.values();
      dragStart={x:remaining.x,y:remaining.y,cx:camera.cx,cy:camera.cy};
      dragged=false;
    }
    if (pointers.size === 0) {
      dragStart = null;
      dragged = false;
      pinchOccurred = false;
    }
    if (e.type !== 'pointerup' || wasPinch || wasDrag || pointers.size > 0) return;

    // Clean single tap on map canvas
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // If a ledger or unrelated overlay is open, tap dismisses it cleanly unless tapping a specific tile/town
    if (activeOverlay === 'ledger') {
      closeOverlayAndRestoreFocus();
      return;
    }

    const tile = screenToWorldTile(px, py, camera, state.world, viewport.width, viewport.height);
    const townOnTile = tile ? state.towns.find((t) => t.tile === tile.id) : null;
    if (townOnTile) {
      selectTile(townOnTile.tile, { openSheet: true, focusControl: false });
      return;
    }

    const hitRoute = hitTestDepthRoute(px, py, state, camera, viewport.width, viewport.height, 14,
      options.paintTerrainRelief && cachedWorldRef === state.world ? routeGeometry : undefined);
    if (hitRoute) {
      selectRoute(hitRoute.id, { openSheet: true, focusControl: false });
      return;
    }

    if (tile) {
      selectTile(tile.id, { openSheet: true, focusControl: false });
    } else if (activeOverlay === 'sheet' || activeOverlay === 'extension') {
      closeOverlayAndRestoreFocus();
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    zoomAround(factor, e.clientX, e.clientY);
  }

  // Keyboard navigation & shortcuts
  function onKeyDown(e) {
    const active = document.activeElement;
    if (active && active !== document.body && !shell.contains(active)) return;
    const inTextField = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');

    if (e.key === 'Escape') {
      if (activeOverlay !== 'none') {
        e.preventDefault();
        closeOverlayAndRestoreFocus();
      }
      return;
    }

    if (inTextField) return;

    if (ext?.onKeyDown && ext.onKeyDown(e, extApi)) return;

    if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      if (activeOverlay === 'ledger') closeOverlayAndRestoreFocus();
      else setOverlay('ledger', true);
      return;
    }

    if (e.key === 'n' || e.key === 'N') {
      // Only a deliberate keypress on the map may advance the simulation.
      if (active !== mapStage || activeOverlay !== 'none' || e.defaultPrevented || e.repeat ||
          e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      submitCommand({ type: 'advance' });
      return;
    }

    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      zoomAround(1.25, rect.left + viewport.width / 2, rect.top + viewport.height / 2);
      return;
    }

    if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      zoomAround(1 / 1.25, rect.left + viewport.width / 2, rect.top + viewport.height / 2);
      return;
    }

    if (e.key === '0') {
      e.preventDefault();
      camera = computeDepthCameraFit(state.world, viewport.width, viewport.height);
      requestRender();
      return;
    }

    if (activeOverlay === 'none' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const cur = state.world.tiles[selectedTileId] || state.world.tiles[0];
      const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      const nx = clamp(cur.x + dx, 0, state.world.width - 1);
      const ny = clamp(cur.y + dy, 0, state.world.height - 1);
      selectedTileId = ny * state.world.width + nx;
      selectedRouteId = null;
      camera = clampDepthCamera({ cx: nx + 0.5, cy: ny + 0.5, tilePx: camera.tilePx }, state.world, viewport.width, viewport.height);
      requestRender();
      return;
    }

    if (e.key === 'Enter' && active === mapStage && activeOverlay === 'none') {
      e.preventDefault();
      const tile = state.world.tiles[selectedTileId];
      // Match a clean map tap at the keyboard cursor. A settlement still takes priority.
      if (tile && !state.towns.some(t => t.tile === tile.id)) {
        const p = worldTileToScreen(tile.x + 0.5, tile.y + 0.5, camera, viewport.width, viewport.height);
        if (p.x >= 0 && p.x < viewport.width && p.y >= 0 && p.y < viewport.height) {
          const route = hitTestDepthRoute(p.x, p.y, state, camera, viewport.width, viewport.height, 14,
            options.paintTerrainRelief && cachedWorldRef === state.world ? routeGeometry : undefined);
          if (route) {
            selectRoute(route.id, { openSheet: true, focusControl: true });
            return;
          }
        }
      }
      selectTile(selectedTileId, { openSheet: true, focusControl: true });
    }
  }

  // Control event bindings
  ledgerBtn.addEventListener('click', () => {
    if (activeOverlay === 'ledger') closeOverlayAndRestoreFocus();
    else setOverlay('ledger', true, ledgerBtn);
  });
  ledgerCloseBtn.addEventListener('click', closeOverlayAndRestoreFocus);
  warningChipBtn.addEventListener('click', () => {
    const warnings = summarizeWarnings(state);
    if (warnings.length > 0) {
      selectTile(warnings[0].town.tile, { openSheet: true, focusControl: true, pan: true, tab: 'work' });
    }
  });
  zoomInBtn.addEventListener('click', () => {
    const rect = canvas.getBoundingClientRect();
    zoomAround(1.28, rect.left + viewport.width / 2, rect.top + viewport.height / 2);
  });
  zoomOutBtn.addEventListener('click', () => {
    const rect = canvas.getBoundingClientRect();
    zoomAround(1 / 1.28, rect.left + viewport.width / 2, rect.top + viewport.height / 2);
  });
  fitBtn.addEventListener('click', () => {
    camera = computeDepthCameraFit(state.world, viewport.width, viewport.height);
    requestRender();
  });
  advanceBtn.addEventListener('click', () => {
    submitCommand({ type: 'advance' });
  });

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUpOrCancel);
  canvas.addEventListener('pointercancel', onPointerUpOrCancel);
  canvas.addEventListener('lostpointercapture', onPointerUpOrCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', updateViewportSize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', updateViewportSize);
  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => updateViewportSize());
    resizeObserver.observe(shell);
  }

  const unsubscribe = port.subscribe((nextState) => {
    if (destroyed || !nextState) return;
    state = nextState;
    if (selectedRouteId !== null && !state.routes.some((r) => r.id === selectedRouteId)) {
      selectedRouteId = null;
    }
    syncAll();
  });

  // Initial layout & center on first town if present
  updateViewportSize();
  if (state.towns.length > 0) {
    panToTile(state.towns[0].tile);
  } else {
    camera = computeDepthCameraFit(state.world, viewport.width, viewport.height);
  }
  syncAll();

  function teardown() {
    if (destroyed) return;
    destroyed = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (freightAnimId !== null) cancelAnimationFrame(freightAnimId);
    motionQuery?.removeEventListener?.('change', onMotionChange);
    if (showFreightActivity) document.removeEventListener('visibilitychange', onVisibilityChange);
    if (toastTimer) clearTimeout(toastTimer);
    if (resizeObserver) resizeObserver.disconnect();
    unsubscribe();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUpOrCancel);
    canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
    canvas.removeEventListener('lostpointercapture', onPointerUpOrCancel);
    canvas.removeEventListener('wheel', onWheel);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', updateViewportSize);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', updateViewportSize);
    root.innerHTML = '';
  }

  // Attach read-only inspection helpers onto the callable teardown function
  teardown.destroy = teardown;
  teardown.getState = () => state;
  teardown.getCamera = () => ({ ...camera });
  teardown.getUiState = () => ({
    activeOverlay,
    selectedTileId,
    selectedRouteId,
    townTab,
  });
  teardown.selectTile = selectTile;
  teardown.selectRoute = selectRoute;

  return teardown;
}
