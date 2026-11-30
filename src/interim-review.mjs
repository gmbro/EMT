import {sentenceBoundary} from './streaming-transcript.mjs';

function sentences(text) {
  const result=[];
  let end;
  while ((end=sentenceBoundary(text))) {
    result.push(text.slice(0,end).trim());
    text=text.slice(end).trim();
  }
  return result;
}
const key=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// Keep only repeated complete interim sentences. A correction inside a sentence
// must never be reconstructed from an older hypothesis.
export function createInterimReview() {
  let previous=[],candidate=[],confirmed='',disabled=false;
  return {
    observe(content) {
      if(disabled)return;
      const partial=content.interimInputTranscription?.text;
      if(partial){
        if(partial.length+confirmed.length>6000){disabled=true;return;}
        const next=sentences((confirmed+' '+partial).trim());
        let shared=0;
        while(shared<next.length && key(next[shared])===key(previous[shared]||''))shared++;
        if(shared>candidate.length)candidate=next.slice(0,shared);
        previous=next;
      }
      if(content.inputTranscription?.text)confirmed+=' '+content.inputTranscription.text;
      if(confirmed.length>6000)disabled=true;
    },
    finish() {
      const final=confirmed.trim(),rows=sentences(final),keys=candidate.map(key);
      let match=-1;
      if(!disabled && rows.length && rows.length<candidate.length && key(rows.join(' '))===key(final)){
        for(let i=0;i<=keys.length-rows.length;i++){
          if(rows.every((row,j)=>key(row)===keys[i+j])){
            if(match>=0){match=-1;break;}
            match=i;
          }
        }
      }
      const note=match<0?'':candidate.join(' ');
      previous=[];candidate=[];confirmed='';disabled=false;
      return note;
    },
  };
}
