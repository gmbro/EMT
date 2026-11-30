import {sentenceBoundary} from './streaming-transcript.mjs';

function split(text) {
  const rows=[];
  let rest=text.trim(),end;
  while((end=sentenceBoundary(rest))){
    rows.push(rest.slice(0,end).trim());
    rest=rest.slice(end).trim();
  }
  if(rest)rows.push(rest);
  return rows;
}
const key=s=>s.toLowerCase().replace(/[.!?]+$/u,'').replace(/\s+/gu,' ').trim();
function locate(haystack,needle){
  const hits=[];
  for(let i=0;i+needle.length<=haystack.length;i++){
    if(needle.every((s,j)=>key(s)===key(haystack[i+j])))hits.push(i);
  }
  return hits.length===1?hits[0]:-1;
}
// Only restore a sentence at a known position when an independent pass
// confirms both its wording and its position relative to the saved transcript.
export function verifiedInsertions(candidate, authoritative, replay) {
  const expected=split(candidate),anchor=split(authoritative),heard=split(replay);
  if(!anchor.length||expected.length<=anchor.length)return null;
  const at=locate(expected,anchor),match=locate(heard,anchor);
  if(at<0||match<0)return null;
  const before=[],after=[];
  for(let i=1;i<=at && i<=match;i++){
    if(key(expected[at-i])!==key(heard[match-i]))break;
    before.unshift(expected[at-i]);
  }
  for(let i=anchor.length;at+i<expected.length && match+i<heard.length;i++){
    if(key(expected[at+i])!==key(heard[match+i]))break;
    after.push(expected[at+i]);
  }
  return before.length||after.length?{before,after}:null;
}

// Voiced duration excludes silence. A sparse transcript is a reason to
// listen again, never evidence that a particular phrase was spoken.
export function sparseEnglishTurn(text, voicedSamples) {
  const words=text.trim().split(/\s+/u).length;
  return /[a-z]/iu.test(text) && !/[가-힣]/u.test(text) &&
    voicedSamples>=32000 && voicedSamples/16000>words*0.55;
}

export async function verifyTurnAudio(connect,pcm,options){
  const controller=new AbortController();
  const signal=AbortSignal.any([options.signal,controller.signal,AbortSignal.timeout(18000)]);
  const finals=[];
  let live,failed=false,repeated;
  try{
    live=await connect({...options,signal,onReview:note=>{if(note)repeated=note;},onUpdate:()=>{},onStatus:()=>{},
      onError:()=>{failed=true;controller.abort();},
      onFinal:row=>{if(!row.sourcePending)finals.push(row.original);}});
    // Send bounded batches and yield between them to avoid socket backpressure.
    const batch=options.compareHypotheses?640:3200;
    const interval=options.compareHypotheses?40:55;
    for(let i=0;i<pcm.length;i+=batch){
      signal.throwIfAborted();live.push(pcm.subarray(i,i+batch));
      await new Promise(resolve=>setTimeout(resolve,interval));
    }
    await live.stop();signal.throwIfAborted();
    const final=finals.join(' ');
    if(failed)return '';
    return options.compareHypotheses && repeated && verifiedInsertions(repeated,final,repeated) ? repeated : final;
  }finally{await live?.stop({flush:false});controller.abort();}
}
