import React,{useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useMeeting} from '../src/useMeeting.js';
const fetchReal=window.fetch.bind(window);
window.fetch=(url,...args)=>fetchReal(url==='/samples/en.wav'?'/tests/fixtures/alternating-voices.wav':url,...args);
function Check(){
 const m=useMeeting({guidesEnabled:false}),first=useRef(null),[running,setRunning]=useState(false),[ready,setReady]=useState(false);
 useLayoutEffect(()=>{const row=m.records.find(r=>r.translation);if(row&&first.current===null)first.current={capture:Math.round(performance.now()-row.captureStartedAt),voice:row.firstVoiceAt==null?null:Math.round(performance.now()-row.firstVoiceAt)};},[m.records]);
 return <main><button disabled={running||m.speechProvider!=='google'} onClick={async()=>{m.changeTranslationPacing('realtime');m.reserveSpeech();await m.prepare();setReady(true);}}>연결 준비</button><button disabled={!ready||running} onClick={async()=>{setRunning(true);await m.testSample('en-US');setRunning(false);}}>교대 발화 재생</button><p>{running?'재생 중':'대기'} {m.error}</p><output>{JSON.stringify(first.current)} ms</output>{m.records.map(r=><article key={r.id}>{r.original} / {r.translation} / {r.status}</article>)}</main>;
}
createRoot(document.getElementById('root')).render(<Check/>);
