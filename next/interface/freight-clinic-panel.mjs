// Reuses the game's existing cancellable, read-only forecast worker panel.
export function renderFreightClinicForecast(root,document,state,render){
 if(state.world.era.progress.objective!=='achieved')return;
 if(!state.world.era.world.realms[0].state.base.towns.some(t=>t.youth+t.adults+t.elders>0))return;
 const details=document.createElement('details'),summary=document.createElement('summary');
 summary.textContent='Clinic budget forecast';details.append(summary);root.append(details);
 const health=state.world.era.progress.technologies.includes('public-health');
 render(details,{
  id:'freight-clinic',regionLabel:'Clinic budget forecast',button:'Compare four seasons',
  intro:'Compare Clinic on and off without other orders. Adding Clinic puts it last; an active Clinic keeps its priority.'+
    (health?'':' Town health recovery also requires Public Health.'),
  timeout:24000,done:'Nothing was changed or saved.',
  request:anchor=>({kind:'freight-clinic',anchor}),
  heading:rows=>'Seasons '+rows[0].turn+'–'+rows[0].end+' with no new orders. ',
  line:row=>(row.clinic?'Clinic on':'Clinic off')+(row.current?' (current)':'')+': '+
   row.funded+'/4 Clinic funding closes, '+row.spent+' credits on services, '+row.imports+' on imports, '+row.exports+
   ' from exports, '+row.credits+' left. Stability '+row.stability+'; '+row.missed+' missed meals. '+
   row.towns.map(t=>t.name+': '+(t.endPopulation===0?'no residents remain.':
     'health '+t.health+' to '+t.endHealth+', residents '+t.population+' to '+t.endPopulation+'.')).join(' ')
 });
}
