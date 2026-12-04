import {drySpellForecast} from '../gameplay/regional-dry-spells.mjs';
// The map and its text use one authoritative visibility and activation test.
const weatherView=new WeakMap();
function computeWeather(snapshot){
 const base=snapshot?.world?.era?.world?.realms?.[0]?.state?.base;
 if(!base)return null;
 const event=drySpellForecast(base.world.seed,base.world.height,base.turn,snapshot.chronicle?.weatherFrom);
 if(!event)return null;
 const towns=base.towns.filter(t=>t.youth+t.adults+t.elders>0).filter(t=>{
  const row=base.world.tiles[t.tile]?.y;return row>=event.firstRow&&row<=event.lastRow;
 });
 return towns.length?{base,event,towns}:null;
}
function weatherForPlayer(snapshot){
 if(!snapshot||typeof snapshot!=='object')return null;
 if(!weatherView.has(snapshot))weatherView.set(snapshot,computeWeather(snapshot));
 return weatherView.get(snapshot);
}
export function activeWeatherBand(snapshot, world, turn){
 const info=weatherForPlayer(snapshot);
 if(!info||info.base.world!==world||info.base.turn!==turn||turn<info.event.from)return null;
 return info.event;
}
export function renderRegionalWeather(section,document,snapshot){
 const info=weatherForPlayer(snapshot);
 if(!info)return null;
 const {base,event,towns:at}=info;
 const line=document.createElement('p');line.className='aeon-d-note';line.dataset.testid='regional-weather-forecast';
 line.textContent=(base.turn>=event.from?'Dry spell now (amber band on map)':'Dry spell forecast')+' · '+at.map(t=>t.name).join(', ')+
  ' · closes '+(event.from+1)+' to '+event.until+'. Land can supply one-third of its usual food. Check reserves and food roads in unaffected towns.';
 section.appendChild(line);return line;
}
