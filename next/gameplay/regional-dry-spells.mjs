// Disposable design: same seed + turn + world height is canonical. All values are fictional and unitless.
const amplitude=3,period=20,duration=4,zone=4;
function mix(x){x=(x^x>>>16)>>>0;x=Math.imul(x,0x7feb352d)>>>0;x=(x^x>>>15)>>>0;x=Math.imul(x,0x846ca68b)>>>0;return (x^x>>>16)>>>0;}
export function eventForBlock(seed,height,index){
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isSafeInteger(height)||height<zone||height>1000||
 !Number.isSafeInteger(index)||index<0||index>100_000)throw RangeError('Invalid drought calendar identity.');
 const a=mix(seed^Math.imul(index+1,0x9e3779b1));
 // Neither endpoints nor next event overlap. A lower block index is simply earlier in the world timeline.
 const y=(a>>>6)%(height-zone+1),from=index*period+4+(a%8);
 return Object.freeze({from,until:from+duration,firstRow:y,lastRow:y+zone-1,numerator:1,denominator:amplitude});
}
export function drySpellAt(seed,height,turn,row){
 if(!Number.isSafeInteger(turn)||turn<0||!Number.isSafeInteger(row)||row<0||row>=height)throw RangeError('Unknown season or row.');
 const e=eventForBlock(seed,height,Math.floor(turn/period));
 return turn>=e.from&&turn<e.until&&row>=e.firstRow&&row<=e.lastRow?e:null;
}
export function cropCap(normal,spell){
 if(!Number.isSafeInteger(normal)||normal<0)throw RangeError('Invalid crop cap.');
 return spell?Math.floor(normal/3):normal;
}
export function drySpellForecast(seed,height,turn,activation){
 if(activation===undefined)return null;
 const start=Math.floor(turn/period);
 for(const block of [start,start+1]){
  const e=eventForBlock(seed,height,block);
  // Do not turn a partly elapsed event on when restoring into a later policy epoch.
  if(e.from>=activation&&e.until>turn&&e.from<=turn+4)return e;
 }
 return null;
}
export function cycleCropLimit(normal,seed,height,turn,row,activation){
 if(activation===undefined||turn<activation||!Number.isInteger(row))return normal;
 const e=drySpellAt(seed,height,turn,row);
 return cropCap(normal,e&&e.from>=activation?e:null);
}
