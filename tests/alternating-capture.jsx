import React,{useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useMeeting} from '../src/useMeeting.js';
const scenario=new URLSearchParams(location.search).get('scenario');
const events=[];
let socketCount=0;

class ObservedSocket extends WebSocket {
 constructor(...args){
   super(...args);this.primary=++socketCount===1;
   this.addEventListener('message',async event=>{
     const msg=JSON.parse(typeof event.data==='string'?event.data:await event.data.text());
     const content=msg.serverContent;
     if(content?.interimInputTranscription?.text)events.push('~'+content.interimInputTranscription.text);
     if(content?.inputTranscription?.text)events.push(content.inputTranscription.text);
   });
 }
 // Simulate the observed provider failure on the primary connection only.
 // Verification receives unmodified provider responses for the real PCM.
 send(raw){
   if(scenario==='recover' && this.primary && !this.skipped && JSON.parse(raw).realtimeInput?.audioStreamEnd){this.skipped=true;return;}
   super.send(raw);
 }
 set onmessage(listener){
   super.onmessage=async event=>{
     if(['blind','recover'].includes(scenario) && this.primary){
       const msg=JSON.parse(typeof event.data==='string'?event.data:await event.data.text());
       const input=msg.serverContent?.inputTranscription;
       if(scenario==='blind' && msg.serverContent) delete msg.serverContent.interimInputTranscription;
       if(input?.text && /budget/i.test(input.text)){
         const middle=input.text.match(/The budget is [^.]+\./i)?.[0];
         if(middle)input.text=middle;
       }
       return listener({data:JSON.stringify(msg)});
     }
     return listener(event);
   };
 }

}
window.WebSocket=ObservedSocket;
const fixture=scenario==='concurrent'?'concurrent':['overlap','blind'].includes(scenario)?'overlap':['rapid','recover'].includes(scenario)?'rapid':scenario==='budget'?'budget-first':'alternating';
let requestedAt;
const fetchReal=window.fetch.bind(window);
window.fetch=(url,...args)=>{
 if(url==='/api/translate' && args[0]?.method==='POST')requestedAt??=performance.now();
 return fetchReal(url==='/samples/en.wav'?('/tests/fixtures/'+fixture+'-voices.wav'):url,...args);
};
function Check(){
 const m=useMeeting({guidesEnabled:false}),first=useRef(null),[,publishMetrics]=useState(0),[running,setRunning]=useState(false),[ready,setReady]=useState(false);
 useLayoutEffect(()=>{const row=m.records.find(r=>r.translation);if(row&&first.current===null)first.current={firstText:row.translation,source:Math.round(row.captureStartedAt+row.firstSourceAfterCaptureMs-row.firstVoiceAt),request:Math.round((row.previewStartedAt??requestedAt??row.translationRequestAt)-row.firstVoiceAt),engine:row.previewEngine,capture:Math.round(performance.now()-row.captureStartedAt),voice:row.firstVoiceAt==null?null:Math.round(performance.now()-row.firstVoiceAt)};const final=m.records[0]?.status==='complete' && m.records[0]?.translation ? m.records[0] : null;if(first.current && final)first.current.finalMs??=Math.round(performance.now()-final.firstVoiceAt);if(first.current && first.current.allFinalMs==null && final && m.records.length>=3 && m.records.every(r=>r.status==='complete' && r.translation)){first.current.allFinalMs=Math.round(performance.now()-final.firstVoiceAt);publishMetrics(value=>value+1);}},[m.records]);
 return <main><button disabled={running||m.speechProvider!=='google'} onClick={async()=>{m.changeTranslationPacing('realtime');let connected;const warm=new Promise(resolve=>connected=resolve);m.reserveSpeech(value=>{if(value)connected();});await m.prepare();if(!new URLSearchParams(location.search).has('cold'))await warm;setReady(true);}}>연결 준비</button><button disabled={!ready||running} onClick={async()=>{setRunning(true);await m.testSample('en-US');setRunning(false);}}>교대 발화 재생</button><p>{running?'재생 중':'대기'} {m.error}</p><output>{JSON.stringify(first.current)} ms</output>{m.records.map(r=><article key={r.id}>{r.original} / {r.translation} / {r.status}{r.recovered && " · 복구"}{r.interimReview && <p>확인 필요 · {r.interimReview}</p>}</article>)}<details><summary>확정 원문 패킷</summary>{JSON.stringify(events)}</details></main>;
}
createRoot(document.getElementById('root')).render(<Check/>);
