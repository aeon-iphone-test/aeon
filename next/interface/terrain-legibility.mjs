import {depthStreamCenterX} from '../engine/depth-geography.mjs';

// AEON terrain legibility: coast, forest and mountain relief for the cached world bitmap.
// Pure drawing from tile.terrain and 4-neighbour adjacency already in the simulated world.
// No state writes, no persistence, no randomness/clock, no animation, no network.

// Small shared palette (8 colours beyond the per-climate base fills).
export const RELIEF_COLORS = Object.freeze({
  foam: 'rgba(222, 241, 250, 0.82)',
  shallows: 'rgba(130, 196, 222, 0.24)',
  shore: '#d8c88c',
  canopyDark: '#1c4429',
  canopyLit: '#58935f',
  ridgeDark: '#39434d',
  ridgeLit: '#a9b5c1',
  snow: '#f4f8fc',
  outline: 'rgba(12, 20, 26, 0.85)',
});

export const EDGE = Object.freeze({ N: 1, E: 2, S: 4, W: 8 });

/** Index tiles by x,y so adjacency never depends on array order. Out-of-bounds stays null. */
export function indexWorldTiles(world) {
  const grid = new Array(world.width * world.height).fill(null);
  for (const tile of world.tiles) {
    if (tile.x >= 0 && tile.y >= 0 && tile.x < world.width && tile.y < world.height) {
      grid[tile.y * world.width + tile.x] = tile;
    }
  }
  return grid;
}

const NEIGHBOURS = [
  [0, -1, EDGE.N],
  [1, 0, EDGE.E],
  [0, 1, EDGE.S],
  [-1, 0, EDGE.W],
];

/**
 * Bitmask per tile of 4-neighbour sides that touch the opposite medium:
 * land tiles flag water sides, water tiles flag land sides. The map border is not a coast.
 */
export function coastMasks(world, grid = indexWorldTiles(world)) {
  const masks = new Uint8Array(world.width * world.height);
  for (const tile of world.tiles) {
    const isWater = tile.terrain === 'water';
    let mask = 0;
    for (const [dx, dy, bit] of NEIGHBOURS) {
      const nx = tile.x + dx;
      const ny = tile.y + dy;
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) continue;
      const n = grid[ny * world.width + nx];
      if (n && (n.terrain === 'water') !== isWater) mask |= bit;
    }
    masks[tile.y * world.width + tile.x] = mask;
  }
  return masks;
}

function rectsForEdges(ctx, x, y, T, mask, thick, inset) {
  // inset 0 hugs the tile edge; used for both shoreline strips and foam lines.
  if (mask & EDGE.N) ctx.rect(x, y + inset, T, thick);
  if (mask & EDGE.S) ctx.rect(x, y + T - thick - inset, T, thick);
  if (mask & EDGE.W) ctx.rect(x + inset, y, thick, T);
  if (mask & EDGE.E) ctx.rect(x + T - thick - inset, y, thick, T);
}

/** Connect only shared columns in the real seeded freshwater corridor. */
export function seededStreamSegments(world, grid = indexWorldTiles(world)) {
  const segments = [];
  const width=world.width;
  const land=(x,y)=>{
    const t=grid[y*width+x];
    return x>=0&&x<width&&t?.waterAccess&&t.terrain!=='water'&&t.terrain!=='mountain';
  };
  let previous;
  for(let y=0;y<world.height;y++){
    const center=depthStreamCenterX(world.seed,y);
    const row=[center,center-1,center+1].filter(x=>land(x,y));
    if(previous?.row.length&&row.length){
      const both=row.find(x=>previous.row.includes(x));
      // Keep the route inside a continuous same-row corridor; never cross a rock gap.
      const clear=(from,to,line)=>Math.abs(from-to)<=1||line.includes((from+to)/2);
      if(both!==undefined&&clear(previous.row[0],both,previous.row)&&clear(row[0],both,row)){
        segments.push([previous.row[0]+.5,y-.5,both+.5,y-.5,both+.5,y+.5,row[0]+.5,y+.5]);
      }
    }
    previous={row};
  }
  return segments;
}

// Two shape cues for permanent climate, not seasonal drought or snow status.
const CLIMATE_INK=Object.freeze({cold:'rgba(231, 244, 252, 0.45)',dry:'rgba(57, 43, 25, 0.35)'});
export function climateGlyphs(world,grid=indexWorldTiles(world)){
  const glyphs=[];
  for(const t of grid){
    // Relief, rivers and forests take priority. No claim about humidity on water-access land.
    if(!t||t.terrain!=='plain'||t.waterAccess||(t.climate!=='cold'&&t.climate!=='dry'))continue;
    // Positions are inside their terrain cell, away from the ore mark and tile edges.
    const x=t.x*16,y=t.y*16;
    const segments=t.climate==='cold'
      ? [[x+5,y+7,x+11,y+7],[x+8,y+4,x+8,y+10]]
      : [[x+4,y+10,x+7,y+7],[x+9,y+10,x+12,y+7]];
    glyphs.push({tile:t.id,climate:t.climate,segments});
  }
  return glyphs;
}
function paintClimateGlyphs(ctx,glyphs,s){
  ctx.save();
  ctx.lineWidth=Math.max(.8,1.05*s);
  ctx.lineCap='round';
  for(const climate of ['cold','dry']){
    ctx.beginPath();
    let count=0;
    for(const glyph of glyphs){
      if(glyph.climate!==climate)continue;
      for(const [a,b,c,d] of glyph.segments){ctx.moveTo(a*s,b*s);ctx.lineTo(c*s,d*s);count++;}
    }
    if(count){ctx.strokeStyle=CLIMATE_INK[climate];ctx.stroke();}
  }
  ctx.restore();
}

/**
 * Paint coast, forest and mountain relief onto ctx (a world bitmap with T px per tile).
 * Calls are batched per style, so the call count scales with a handful of styles
 * plus one geometry call per feature rather than a path/fill/stroke per tile.
 */
export function paintTerrainRelief(ctx, world, T) {
  const s = T / 16;
  const grid = indexWorldTiles(world);
  const masks = coastMasks(world, grid);
  const W = world.width;
  paintClimateGlyphs(ctx,climateGlyphs(world,grid),s);

  // 1. Coast: shallows + foam line on the water side, sand strip on the land side.
  ctx.fillStyle = RELIEF_COLORS.shallows;
  ctx.beginPath();
  for (const t of world.tiles) {
    if (t.terrain === 'water' && masks[t.y * W + t.x]) {
      rectsForEdges(ctx, t.x * T, t.y * T, T, masks[t.y * W + t.x], 3 * s, 0);
    }
  }
  ctx.fill();

  ctx.fillStyle = RELIEF_COLORS.foam;
  ctx.beginPath();
  for (const t of world.tiles) {
    if (t.terrain === 'water' && masks[t.y * W + t.x]) {
      rectsForEdges(ctx, t.x * T, t.y * T, T, masks[t.y * W + t.x], 1.5 * s, 0.5 * s);
    }
  }
  ctx.fill();

  ctx.fillStyle = RELIEF_COLORS.shore;
  ctx.beginPath();
  for (const t of world.tiles) {
    if (t.terrain !== 'water' && masks[t.y * W + t.x]) {
      rectsForEdges(ctx, t.x * T, t.y * T, T, masks[t.y * W + t.x], 2.5 * s, 0);
    }
  }
  ctx.fill();

  // 2. Forest: three pointed conifers per tile, dark body with a lit left face.
  const forest = world.tiles.filter((t) => t.terrain === 'forest');
  if (forest.length) {
    const trees = (t) => {
      const j = ((t.x * 7 + t.y * 13) % 3) - 1; // deterministic from coordinates only
      return [
        [4 + j * 0.6, 7],
        [11 - j * 0.6, 6.5],
        [7.5 + j * 0.8, 13],
      ];
    };
    ctx.fillStyle = RELIEF_COLORS.canopyDark;
    ctx.beginPath();
    for (const t of forest) {
      for (const [cx, cy] of trees(t)) {
        const X = t.x * T + cx * s;
        const Y = t.y * T + cy * s;
        ctx.moveTo(X, Y - 5.5 * s);
        ctx.lineTo(X - 3.4 * s, Y + 1.5 * s);
        ctx.lineTo(X + 3.4 * s, Y + 1.5 * s);
        ctx.closePath();
      }
    }
    ctx.fill();
    ctx.fillStyle = RELIEF_COLORS.canopyLit;
    ctx.beginPath();
    for (const t of forest) {
      for (const [cx, cy] of trees(t)) {
        const X = t.x * T + cx * s;
        const Y = t.y * T + cy * s;
        ctx.moveTo(X, Y - 5.5 * s);
        ctx.lineTo(X - 3.4 * s, Y + 1.5 * s);
        ctx.lineTo(X, Y + 1.5 * s);
        ctx.closePath();
      }
    }
    ctx.fill();
  }

  // 3. Mountain: two overlapping peaks, lit left face, dark right face, snow cap, outline.
  const mountains = world.tiles.filter((t) => t.terrain === 'mountain');
  if (mountains.length) {
    const peaks = [
      [6, 3, 5.6],
      [11.2, 6, 4.8],
    ];
    const baseY = 14.5;
    const tri = (t, px, py, hw, from) => {
      const X = t.x * T + px * s;
      const Y = t.y * T + py * s;
      ctx.moveTo(X, Y);
      ctx.lineTo(X - hw * s, t.y * T + baseY * s);
      ctx.lineTo(from === 'left' ? X : X + hw * s, t.y * T + baseY * s);
      ctx.closePath();
    };
    ctx.fillStyle = RELIEF_COLORS.ridgeDark;
    ctx.beginPath();
    for (const t of mountains) {
      for (const [px, py, hw] of peaks) {
        const X = t.x * T + px * s;
        const Y = t.y * T + py * s;
        ctx.moveTo(X, Y);
        ctx.lineTo(X - hw * s, t.y * T + baseY * s);
        ctx.lineTo(X + hw * s, t.y * T + baseY * s);
        ctx.closePath();
      }
    }
    ctx.fill();
    ctx.fillStyle = RELIEF_COLORS.ridgeLit;
    ctx.beginPath();
    for (const t of mountains) {
      for (const [px, py, hw] of peaks) tri(t, px, py, hw, 'left');
    }
    ctx.fill();
    ctx.fillStyle = RELIEF_COLORS.snow;
    ctx.beginPath();
    for (const t of mountains) {
      for (const [px, py, hw] of peaks) {
        const X = t.x * T + px * s;
        const Y = t.y * T + py * s;
        const capH = (baseY - py) * 0.3;
        const capW = hw * 0.3;
        ctx.moveTo(X, Y);
        ctx.lineTo(X - capW * s, Y + capH * s);
        ctx.lineTo(X + capW * s, Y + capH * s);
        ctx.closePath();
      }
    }
    ctx.fill();
    ctx.strokeStyle = RELIEF_COLORS.outline;
    ctx.lineWidth = Math.max(0.75, 0.8 * s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const t of mountains) {
      for (const [px, py, hw] of peaks) {
        const X = t.x * T + px * s;
        const Y = t.y * T + py * s;
        ctx.moveTo(X - hw * s, t.y * T + baseY * s);
        ctx.lineTo(X, Y);
        ctx.lineTo(X + hw * s, t.y * T + baseY * s);
      }
    }
    ctx.stroke();
  }
  const streams = seededStreamSegments(world, grid);
  if (streams.length) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [ax,ay,bx,by,cx,cy,dx,dy] of streams) {
      ctx.moveTo(ax*T,ay*T);
      ctx.lineTo(bx*T,by*T);
      ctx.lineTo(cx*T,cy*T);
      ctx.lineTo(dx*T,dy*T);
    }
    ctx.lineWidth = 3.6 * s;
    ctx.strokeStyle = '#173e53';
    ctx.stroke();
    ctx.lineWidth = 1.55 * s;
    ctx.strokeStyle = '#78c5d3';
    ctx.stroke();
    ctx.restore();
  }
}
