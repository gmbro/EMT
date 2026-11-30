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

export async function verifyTurnAudio(connect,pcm,options){
  const controller=new AbortController();
  const signal=AbortSignal.any([options.signal,controller.signal,AbortSignal.timeout(11000)]);
  const finals=[];
  let live,failed=false;
  try{
    live=await connect({...options,signal,onUpdate:()=>{},onStatus:()=>{},
      onError:()=>{failed=true;controller.abort();},
      onFinal:row=>{if(!row.sourcePending)finals.push(row.original);}});
    // Send bounded batches and yield between them to avoid socket backpressure.
    for(let i=0;i<pcm.length;i+=3200){
      signal.throwIfAborted();live.push(pcm.subarray(i,i+3200));
      await new Promise(resolve=>setTimeout(resolve,55));
    }
    await live.stop();signal.throwIfAborted();
    return failed?'':finals.join(' ');
  }finally{await live?.stop({flush:false});controller.abort();}
}
