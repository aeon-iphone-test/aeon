// Active claims are reservations for specific tiles, never territorial borders.
import {CLAIM_LIFETIME} from './polity-contracts.mjs';
const colors={1:'#f3d378',2:'#7dd9ef',3:'#e5a6e8'};
export function activeFrontierClaims(world){
 if(!world||!Number.isSafeInteger(world.turn))return [];
 const map=world.realms[0]?.state.base.world;
 if(!map)return [];
 const occupied=new Set(world.realms.flatMap(r=>r.state.base.towns.map(t=>t.tile)));
 return world.claims.flatMap(c=>{
   const left=c.established+CLAIM_LIFETIME-world.turn,tile=map.tiles[c.tile],realm=world.realms.find(r=>r.id===c.realm);
   return left>0&&left<=CLAIM_LIFETIME&&tile?.terrain!=='water'&&tile&&realm?.name&&!occupied.has(c.tile)?
     [{tile:c.tile,x:tile.x,y:tile.y,realm:c.realm,name:realm.name,left}]:[];
 });
}
export function claimDescription(claims,tile){
 const c=claims.find(r=>r.tile===tile);
 return c?c.name+' frontier claim · expires in '+c.left+' '+(c.left===1?'season':'seasons')+' unless settled.':null;
}
export function paintFrontierClaims(ctx,claims,x,y,tilePx,w,h){
 if(tilePx<9||!claims.length)return;
 ctx.save();ctx.lineJoin='round';
 for(const claim of claims){
   const px=x+claim.x*tilePx,py=y+claim.y*tilePx;
   if(px+tilePx<0||py+tilePx<0||px>=w||py>=h)continue;
   const inset=Math.min(3,tilePx*.18);
   ctx.beginPath();ctx.rect(px+inset,py+inset,tilePx-inset*2,tilePx-inset*2);
   ctx.strokeStyle='#17212a';ctx.lineWidth=3.5;ctx.setLineDash([]);ctx.stroke();
   ctx.strokeStyle=colors[claim.realm]??'#fff4d0';ctx.lineWidth=1.4;ctx.setLineDash([2.5,2]);ctx.stroke();
 }
 ctx.restore();
}
