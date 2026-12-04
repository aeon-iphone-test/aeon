import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {depthRules,oreRoadTimberTarget} from '../gameplay/depth.mjs';

/** Read-only quote for a single explicit timber policy; the normal route command is authoritative. */
export function quoteOreProvision(era, from, to) {
 const base=era?.world?.realms?.[0]?.state?.base;
 if(!base||!era.progress.technologies.includes('industrial-logistics'))return null;
 const command={type:'open-route',from,to,good:'timber',load:'ore-road-timber'};
 const target=oreRoadTimberTarget(base,geo,command),site=base.towns.find(t=>t.id===to);
 if(!site||target<=site.stocks.timber)return null;
 const own=depthRules.step(base,command,geo);
 const actual=own.ok?own:depthRules.step(base,{...command,funding:'joint'},geo);
 if(!actual.ok)return null;
 return Object.freeze({shortfall:target-site.stocks.timber,needShared:!own.ok});
}

/** The choice never submits; switching town/cargo invalidates the previous selection. */
export function mountOreProvisionChoice({control,status,good,destination,workshop,from,quote}) {
 const refresh=()=>{
  control.checked=false;
  const bound=good.value==='timber'?quote(from,Number(destination.value)):null;
  control.disabled=!bound;control.parentElement.hidden=!bound;
  status.textContent=bound?`Deliver at most ${bound.shortfall} timber toward the ore road. Hauling stops when it opens.`:'';
 };
 good.addEventListener('change',refresh);destination.addEventListener('change',refresh);
 control.addEventListener('change',()=>{if(control.checked&&workshop)workshop.checked=false;});
 workshop?.addEventListener('change',()=>{if(workshop.checked)control.checked=false;});
 refresh();
 return ()=>control.checked&&!control.disabled&&good.value==='timber'&&quote(from,Number(destination.value))
  ?{load:'ore-road-timber'}:null;
}
