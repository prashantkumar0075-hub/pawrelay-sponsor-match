export const FEATURE_NAMES=['cat','log_age','log_quantity','health','vaccinated_yes','dewormed_yes','sterilized_yes','log_fee','log_photos','log_videos','maturity_size','fur_length'];
const validNumber=(x,min,max,integer=false)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max&&(!integer||Number.isInteger(x));
const enumIn=(x,values)=>values.includes(x);
export function validateProfile(p){
  if(!p||!enumIn(p.type,[1,2])||!validNumber(p.age,0,360,true)||!validNumber(p.quantity,1,100,true)||
  !enumIn(p.health,[1,2,3])||!enumIn(p.vaccinated,[1,2,3])||!enumIn(p.dewormed,[1,2,3])||
  !enumIn(p.sterilized,[1,2,3])||!validNumber(p.fee,0,100000)||!validNumber(p.photos,0,100,true)||
  !validNumber(p.videos,0,100,true)||!enumIn(p.size,[1,2,3,4])||!enumIn(p.fur,[1,2,3])) throw Error('Check animal profile values.');
  return p;
}
export function features(p){
  validateProfile(p);
  return [p.type===2?1:0,Math.log1p(p.age),Math.log1p(p.quantity),p.health,
    Number(p.vaccinated===1),Number(p.dewormed===1),Number(p.sterilized===1),Math.log1p(p.fee),
    Math.log1p(p.photos),Math.log1p(p.videos),p.size,p.fur];
}
export function assertModel(m){
  if(!m||m.schema_version!==1||JSON.stringify(m.feature_names)!==JSON.stringify(FEATURE_NAMES)) throw Error('Validated model unavailable.');
  for(const k of ['medians','means','scales','coefficients']) if(!Array.isArray(m[k])||m[k].length!==12||!m[k].every(Number.isFinite)) throw Error('Model vector is invalid.');
  if(m.scales.some(x=>x<=0)||!Number.isFinite(m.intercept)||!m.metrics||!validNumber(m.metrics.holdout_auc,.5,1)||!validNumber(m.metrics.holdout_brier,0,1)||!(m.metrics.holdout_brier<m.metrics.baseline_brier))throw Error('Model did not pass evidence gate.');
  return m;
}
export function riskFor(p,m){
  assertModel(m);const xs=features(p);const z=xs.reduce((acc,x,i)=>acc+((x-m.means[i])/m.scales[i])*m.coefficients[i],m.intercept);
  return z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));
}
export function plan(donation,gap,pool,risk,cap=5000){
  if(![donation,gap,pool,cap].every(x=>validNumber(x,0,100000000,true))||!validNumber(risk,0,1)) throw Error('Enter valid positive MYR amounts and a probability.');
  const direct=Math.min(donation,gap),basisPoints=2500+Math.floor(7500*risk);
  const sponsor=Math.min(Math.floor(direct*basisPoints/10000),cap,pool,gap-direct);
  return {direct,sponsor,total:direct+sponsor,unallocated_donor:donation-direct,pool_after:pool-sponsor,gap_after:gap-direct-sponsor,basisPoints};
}
export function cents(value){
  if(typeof value==='number') value=String(value);
  if(typeof value!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) throw Error('Use a nonnegative MYR amount with up to two decimals.');
  const [r,s='']=value.trim().split('.');const n=100*Number(r)+Number(s.padEnd(2,'0'));
  if(!validNumber(n,0,100000000,true)) throw Error('Amount exceeds RM 1,000,000.');
  return n;
}
export function commit(ledger,quote,id){
  if(!Array.isArray(ledger)||!quote||typeof id!=='string'||!id||ledger.some(x=>x.id===id))throw Error('Duplicate or invalid simulation.');
  if(quote.total<=0)throw Error('Nothing to fund.');
  return [...ledger,{id,...quote}];
}
