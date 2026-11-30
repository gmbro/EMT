import {sentenceBoundary} from './streaming-transcript.mjs';

// Keep only one inference in flight per meeting. No PCM is written to disk.
export function createOverlapSeparator(){
  let worker,idle,active=false,finish;
  function close(){
    clearTimeout(idle);worker?.terminate();worker=null;
    finish?.([]);
  }
  async function separate(pcm,signal){
    if(active || signal.aborted || typeof Worker==='undefined')return [];
    clearTimeout(idle);
    worker ||= new Worker('/separation/worker.mjs',{type:'module'});
    active=true;
    return new Promise(resolve=>{
      const timer=setTimeout(close,35000);
      finish=stems=>{
        if(!active)return;
        active=false;finish=null;clearTimeout(timer);
        signal.removeEventListener('abort',close);
        idle=setTimeout(close,45000);
        resolve(stems);
      };
      signal.addEventListener('abort',close,{once:true});
      worker.onmessage=event=>finish?.(event.data.stems || []);
      worker.onerror=close;
      worker.postMessage(pcm);
    });
  }
  return {separate,close};
}

const key=text=>text.trim().toLowerCase().replace(/[.!?]+$/u,'').replace(/\s+/gu,' ');
export function separatedInsertion(original,voices,check){
  if(voices.length!==2 || !original)return null;
  const index=voices.findIndex(v=>key(v)===key(original));
  if(index<0)return null;
  const extra=voices[1-index];
  if(!extra || key(extra)===key(original) || key(extra)!==key(check) ||
     sentenceBoundary(extra.trim())!==extra.trim().length || extra.trim().split(/\s+/).length<2)return null;
  return index===0?{before:[],after:[extra]}:{before:[extra],after:[]};
}
export function missingVoiceIndex(original,voices){
  if(voices.length!==2)return -1;
  const matches=voices.map(text=>key(text)===key(original));
  return matches[0]===matches[1]?-1:(matches[0]?1:0);
}

// A separator can assign the last, unaccompanied word to the other voice.
// Recheck that acoustic tail from the mixture up to its first sustained pause.
export function sharedTail(pcm,stem,seconds){
  const energy=[];
  let peak=0;
  for(let i=0;i<pcm.length;i+=320){
    let sum=0;
    for(let j=i;j<Math.min(i+320,pcm.length);j++){
      sum+=pcm[j]*pcm[j];peak=Math.max(peak,Math.abs(pcm[j]));
    }
    energy.push(Math.sqrt(sum/320));
  }
  const quiet=Math.max(...energy)*.018;
  const start=energy.findIndex(e=>e>quiet);
  let silent=0,end=0;
  for(let i=start+1;i<energy.length;i++){
    silent=energy[i]<=quiet?silent+1:0;
    if(silent===12 && i-11-start>=40){end=(i-11)*320;break;}
  }
  if(!end || peak<.001)return null;
  const audio=stem.slice(0,Math.min(end+2240,pcm.length));
  const gain=Math.min(4,.85/peak);
  for(let i=Math.max(0,Math.floor(end-seconds*16000));i<audio.length;i++){
    const mix=Math.min(1,(i-end+seconds*16000)/2400);
    audio[i]=audio[i]*(1-mix)+pcm[i]*gain*mix;
  }
  return audio;
}
const amountKey=text=>key(text).replace(/\$\s*([\d,.]+)/gu,'$1 dollars').replace(/(\d),(?=\d{3}\b)/gu,'$1').replace(/\.(?= dollars)/gu,'');
export function checkedDollarAmount(base,first,second){
  const supplied=amountKey(first);
  if(!/\d dollars\b/u.test(supplied) || supplied!==amountKey(second))return '';
  return supplied.replace(/ dollars\b/u,'')===amountKey(base)?first:'';
}
export function speechOnset(samples){
  let peak=0;const energy=[];
  for(let i=0;i<samples.length;i+=320){
    let sum=0;for(let j=i;j<Math.min(i+320,samples.length);j++)sum+=samples[j]*samples[j];
    peak=Math.max(sum,peak);energy.push(sum);
  }
  return energy.findIndex((e,i)=>e>peak*.011 && energy[i+1]>peak*.011 && energy[i+2]>peak*.011)*.02;
}

// Only substitute a single amount in an otherwise identical sentence.
// Preserve the authoritative currency, sign, wording and date/number context.
function pricePhrase(text){
  const normalized=amountKey(text);
  const values=[...normalized.matchAll(/\d+(?:\.\d+)?/g)];
  if(values.length!==1)return null;
  const value=values[0][0];
  return {value,dollars:/\d dollars\b/.test(normalized),
    frame:normalized.replace(value,'#').replace('# dollars','#')};
}
export function moneyCorrection(original,hypothesis,first,second){
  const base=pricePhrase(original),a=pricePhrase(first),b=pricePhrase(second);
  if(!base?.dollars || !a || !b || base.frame!==a.frame || a.frame!==b.frame ||
    a.value!==b.value || base.value===a.value)return '';
  if(!a.dollars && !b.dollars && !amountKey(hypothesis).includes(a.value+' dollars'))return '';
  return original.replace(/\d[\d,]*(?:\.\d+)?/,()=>first.match(/\d[\d,]*(?:\.\d+)?/)[0]);
}

function sentences(text){
  const rows=[];let rest=text.trim();
  while(rest){
    const end=sentenceBoundary(rest);
    if(!end)break;
    rows.push(rest.slice(0,end).trim());rest=rest.slice(end).trim();
  }
  return rows;
}
export function reviewedMoneyRow(row,first,second){
  const a=sentences(first),b=sentences(second);
  for(let i=0;i<a.length;i++){
    const candidate=a[i];
    const checked=b.findIndex(s=>amountKey(s)===amountKey(candidate));
    if(checked<0)continue;
    const correction=moneyCorrection(row.original,row.interimReview || '',candidate,b[checked]);
    if(correction)return {original:correction};
    // The provider can join the prefix of a price to the following sentence.
    // Split only when both independent passes recover that exact succession.
    const amount=pricePhrase(candidate),suffix=a[i+1];
    if(!row.numberUncertain || !amount?.dollars || !suffix ||
       !b[checked+1] || key(b[checked+1])!==key(suffix))continue;
    const raw=key(row.original),tail=key(suffix);
    if(!raw.endsWith(' '+tail))continue;
    const prefix=raw.slice(0,-tail.length).trim();
    if(prefix.split(/\s+/u).length<2 || !key(candidate).startsWith(prefix+' ') ||
       !amountKey(row.interimReview || '').includes(amount.value+' dollars'))continue;
    return {original:candidate,suffix};
  }
  return null;
}

export function repeatedOpening(rows, voices, confirmation){
  if(rows.length!==2 || voices.length!==2)return '';
  const [anchor,ending]=rows;
  if(key(anchor)===key(ending))return '';
  const twice=sentences(voices[0]);
  if(twice.length!==2 || twice.some(s=>key(s)!==key(ending)) ||
     key(voices[0])!==key(confirmation))return '';
  // The other stem must corroborate the existing row. A dropped currency
  // word can match a known amount here because that row is never edited.
  const other=pricePhrase(voices[1]),known=pricePhrase(anchor);
  const same=key(voices[1])===key(anchor) || (other && known && known.dollars &&
    !other.dollars && known.frame===other.frame && known.value===other.value &&
    !/[€£¥]|euros?|pounds?|yen|won/i.test(voices[1]));
  return same?twice[0]:'';
}
