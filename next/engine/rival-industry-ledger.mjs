import {committedYearRow} from '../gameplay/era-year-evidence.mjs';
import {industrialProblem} from '../gameplay/industrial-admission.mjs';
import {TOOL_HOUSING} from '../depth-contracts.mjs';
import {integer,record,requireValid,array} from './validation.mjs';
const view=(w,id)=>({...w,realms:[w.realms[id-1]]});

export function verifiedHousing(before,after,realm,town){
 const find=w=>w.realms[realm-1]?.state.base.towns.find(t=>t.id===town);
 const a=find(before),b=find(after);
 requireValid(a&&b&&b.housing-a.housing===TOOL_HOUSING.beds&&
  a.stocks.tools-b.stocks.tools===TOOL_HOUSING.tools&&a.stocks.timber-b.stocks.timber===TOOL_HOUSING.timber,
  'Rival construction receipt does not match paid stocks and beds.');
 return town;
}
export function appendRivalLedger(before,after,rival,observed,paid,backhaul){
 const id=rival.id,b={era:{world:view(before,id)}};
 const a={era:{world:view(after,id),progress:observed}};
 const {turn,needed,actual,roads,oreHaul,oreFreight,liveExtraction,liveCraft,toolTowns,toolFreight,timberFreight,healthyTowns,commonwealth}
  =committedYearRow(b,a,paid.length,paid);
 const shipments=backhaul?[...oreFreight,backhaul]:oreFreight;
 if(backhaul)requireValid(roads&&Number.isSafeInteger(backhaul.units)&&backhaul.units>=1&&backhaul.units<=2&&backhaul.from!==backhaul.to,'Invalid simultaneous ore freight receipt.');
 return [...rival.industryCloses.slice(-3),{realm:id,seed:after.seed,turn,needed,actual,roads,oreHaul:oreHaul+(backhaul?.units??0),oreFreight:shipments,liveExtraction,liveCraft,toolTowns,toolFreight,timberFreight,healthyTowns,commonwealth}];
}
const keys=['realm','seed','turn','needed','actual','roads','oreHaul','oreFreight','liveExtraction','liveCraft','toolTowns','toolFreight','timberFreight','healthyTowns','commonwealth'];
const townId=n=>integer(n,1,10000);
const route=(rows)=>{
 array(rows,64);
 for(const r of rows){record(r,['from','to','units']);requireValid(townId(r.from)&&townId(r.to)&&r.from!==r.to&&integer(r.units,1,10000),'Invalid industrial route ledger.');}
};
const townSet=(a)=>{
 array(a,64);
 requireValid(a.every(townId)&&new Set(a).size===a.length,'Invalid industrial town ledger.');
};
export function validateIndustryCloses(closes,origin,turn,realm,seed){
 array(closes,4);
 requireValid(closes.length===Math.min(4,turn-origin),'Incomplete rival industrial ledger.');
 for(const [i,x] of closes.entries()){
  record(x,keys);
  requireValid(x.realm===realm&&x.seed===seed&&x.turn===turn-closes.length+i+1&&integer(x.needed,0,10000)&&integer(x.actual,0,x.needed)&&
   integer(x.oreHaul,0,10000)&&typeof x.roads==='boolean'&&typeof x.commonwealth==='boolean','Invalid rival industrial season.');
  route(x.oreFreight);route(x.toolFreight);route(x.timberFreight);townSet(x.toolTowns);townSet(x.healthyTowns);
  requireValid(x.oreHaul===x.oreFreight.reduce((n,r)=>n+r.units,0),'Rival ore freight totals disagree.');
  for(const [rows,fields] of [[x.liveExtraction,['town','units']],[x.liveCraft,['town','tools','ore']]]){
   array(rows,64);
   for(const row of rows){record(row,fields);requireValid(townId(row.town)&&fields.slice(1).every(k=>integer(row[k],1,10000)),'Invalid rival industrial work.');}
  }
 }
}
/** The shared gate is inspected, never executed by this evidence-only profile. */
export function rivalIndustryReadiness(world,rival){
 return industrialProblem({world,progress:rival.progress},rival.industryCloses)??null;
}
