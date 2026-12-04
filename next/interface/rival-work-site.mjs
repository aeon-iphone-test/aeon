const positive=n=>Number.isSafeInteger(n)&&n>0;
const occupied=town=>town&&town.adults+town.youth+town.elders>0;

/** Only actual extraction and tooling receipts at an occupied town on the last saved close. */
export function createRivalWorkSiteLookup(game,isSaved){
 let prior,bySite;
 return (realmId,townId,turn)=>{
  if(realmId!==2&&realmId!==3)return null;
  const snapshot=game.snapshot(),world=snapshot?.world?.era?.world;
  if(!world||world.turn!==turn||!isSaved(snapshot))return null;
  if(snapshot!==prior){
   bySite=new Map();
   for(const rival of snapshot.world.rivals){
    if(rival.id!==2&&rival.id!==3)continue;
    const row=rival.industryCloses?.at(-1);
    if(row?.turn!==world.turn||row.realm!==rival.id||row.seed!==world.seed)continue;
    const towns=world.realms.find(realm=>realm.id===rival.id)?.state.base.towns??[];
    for(const town of towns){
     if(!occupied(town))continue;
     const mined=row.liveExtraction.find(entry=>entry.town===town.id&&positive(entry.units));
     const crafted=row.liveCraft.find(entry=>entry.town===town.id&&positive(entry.tools)&&positive(entry.ore));
     if(!mined&&!crafted)continue;
     bySite.set(rival.id+':'+town.id,Object.freeze({turn,oreMined:mined?.units??0,
       toolsMade:crafted?.tools??0,oreSpent:crafted?.ore??0}));
    }
   }
   prior=snapshot;
  }
  return bySite.get(realmId+':'+townId)??null;
 };
}

export function workSiteText(receipt){
 if(!receipt)return null;
 const entries=[];
 if(receipt.oreMined)entries.push('mined '+receipt.oreMined+' ore');
 if(receipt.toolsMade)entries.push('made '+receipt.toolsMade+(receipt.toolsMade===1?' tool':' tools')+' using '+receipt.oreSpent+' ore');
 return entries.length?'Last season (S'+receipt.turn+'): '+entries.join('; ')+'.':null;
}

// Lower-left of the shield, opposite wellbeing. Static cues do not animate the camera or imply a permanent building.
export function paintRivalWorkSite(ctx,receipt,cx,cy,r,tilePx){
 if(!receipt||tilePx<32||(!receipt.oreMined&&!receipt.toolsMade))return false;
 const x=cx-r*1.2-4,y=cy+Math.min(5,r*.35);
 ctx.save();ctx.fillStyle='#101b25';ctx.strokeStyle='#f2d9a4';ctx.lineWidth=1.25;
 ctx.beginPath();ctx.roundRect(x-5,y-5,10,10,2);ctx.fill();ctx.stroke();
 ctx.beginPath();
 if(receipt.oreMined){
  if(receipt.toolsMade){ctx.moveTo(x-3.5,y);ctx.lineTo(x-2,y-2);ctx.lineTo(x-.5,y);ctx.lineTo(x-2,y+2);ctx.closePath();}
  else{ctx.moveTo(x,y-3);ctx.lineTo(x+3,y);ctx.lineTo(x,y+3);ctx.lineTo(x-3,y);ctx.closePath();}
 }
 if(receipt.toolsMade){
  const h=receipt.oreMined?x+1.6:x;
  ctx.moveTo(h-1.5,y-1.5);ctx.lineTo(h+2,y-1.5);
  ctx.moveTo(h,y-1.5);ctx.lineTo(h,y+2.6);
 }
 ctx.stroke();ctx.restore();return true;
}
