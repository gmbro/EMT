import {LOCAL_QWEN} from './qwen-live.mjs';
import {useLocalQwenReady} from './useLocalQwenReady.js';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Pause, Square, Maximize2, ArrowDown, ArrowRight, Check, ChevronDown, Copy, Download, FileText, Languages, LoaderCircle, Mic, MicOff, Pencil, Play, Send, Settings2, ShieldCheck, Sparkles, Trash2, Plus, CalendarDays, X } from 'lucide-react';
import { useMeeting } from './useMeeting.js';
import './styles.css';
import './maestra.css';
import {meetingSummary} from './meeting-summary.mjs';
import {createTranscriptView,transcriptMountWindow,prependTranscriptWindow} from './transcript-view.mjs';


const languageName = language => language === 'ko-KR' ? '한국어' : 'English';
const targetName = language => language === 'ko-KR' ? 'English' : '한국어';
const formatTime = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

// Rebase the default to the middle size without reinterpreting old preferences.
const READING_KEY='meeting-screen-size-v3';
const SCREEN_SIZES=[{label:'−',value:2,name:'화면 축소'},{label:'기본',value:1,name:'기본 화면 크기'},{label:'+',value:0,name:'화면 확대'}];
function ReadingSizeControl({value,onChange}){
  return <div className="reading-controls" role="group" aria-label="화면 크기"><span>화면 크기</span><div>{SCREEN_SIZES.map(option=><button type="button" key={option.value} aria-label={option.name} aria-pressed={value===option.value} onClick={()=>onChange(option.value)}>{option.label}</button>)}</div></div>;
}

function Dialog({ title, onClose, children, className = '', actions, required=false }) {
  const dialog = useRef(null),titleId=useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')?.focus();
    const onKey = event => {
      if (event.key === 'Escape' && dialog.current?.contains(document.activeElement)) { event.preventDefault(); close.current(); }
      if(event.key !== 'Tab' || !dialog.current?.contains(document.activeElement))return;
      const elements = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')];
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, []);
  return <div className={`modal-backdrop ${className==='meeting-room'?'meeting-backdrop':''}`} onClick={event=>{if(event.target===event.currentTarget&&className!=='meeting-room')onClose();}}><section ref={dialog} className={`dialog ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={event => event.stopPropagation()}><div className="dialog-head"><h2 id={titleId}>{title}</h2><div className="dialog-head-actions">{actions}{!required&&<button className="icon-button" onClick={onClose} aria-label="닫기"><X size={21}/></button>}</div></div>{children}</section></div>;
}

const workingRecord=record=>record.status==='recognizing'||record.status==='translating'||record.status==='recovering';
function SpeechComposer({ meeting, copy, active, readingSize, text,setText,editingSpeech,setEditingSpeech }) {
  const item = meeting.speeches.at(-1);
  const resultArea = useRef(null), follow = useRef(true);

  useLayoutEffect(()=>{if(follow.current && resultArea.current)resultArea.current.scrollTop=resultArea.current.scrollHeight;},[meeting.speeches, active, readingSize]);
  useLayoutEffect(()=>{const element=resultArea.current;if(!element||!window.ResizeObserver)return;const observer=new ResizeObserver(()=>{if(follow.current)element.scrollTop=element.scrollHeight;});observer.observe(element);return()=>observer.disconnect();},[]);
  const submit = event => { event.preventDefault(); if(!meeting.ready || meeting.composeBusy || !text.trim())return; const value=text; setText(''); void meeting.composeReply(value,editingSpeech);setEditingSpeech(null); };
  return <section className="speech-pane" aria-label="한국어를 입력해 영어 발언 만들기"><div className="pane-heading"><h2><Send size={14}/>내 발언 만들기</h2><span>한국어 <ArrowRight size={12}/> 영어</span></div>
    <div className="speech-results" ref={resultArea} role="region" aria-label="최근 직접 입력한 영어 발언" tabIndex={0} onScroll={()=>{const el=resultArea.current;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<64;}}>
      {!meeting.speeches.length && <div className="composer-empty">한국어를 입력하면 영어로 변환됩니다</div>}
      {item && <article className="speech-result" key={item.id}><div className="speech-result-meta"><span role="status">{item.status === 'draft' ? '저장한 초안' : item.status === 'recognizing' ? '내 발언 인식 중' : item.status === 'recovering' ? '다시 연결 중' : item.status === 'writing' ? '영어 작성 중' : item.status === 'error' ? '작성 미완료' : ''}</span><button className="icon-button" onClick={()=>copy(item.en)} disabled={!item.en || item.status!=='complete'} aria-label="영어 발언 복사"><Copy size={13}/></button></div><p className="speech-korean" lang="ko">{item.ko}</p>{!['recognizing','writing','recovering'].includes(item.status) && <button type="button" className="text-button speech-edit" disabled={meeting.composeBusy} onClick={()=>{setText(item.ko);setEditingSpeech(item.id);document.getElementById('speech-input')?.focus();}}>원문 수정</button>}<p className="speech-english" lang="en">{item.en || (item.status==='draft'?'':'작성 중…')}</p>{item.status === 'error' && <div className="row-error" role="alert">{item.error}<button disabled={!meeting.ready || meeting.composeBusy} onClick={()=>meeting.composeReply(item.ko,item.id)}>다시 변환</button></div>}</article>}
    </div>
    <form className="speech-form" onSubmit={submit}><label htmlFor="speech-input">{editingSpeech?'원문 수정 · Enter로 다시 변환':'한국어 입력 · Enter로 변환'}</label><textarea id="speech-input" value={text} maxLength={1800} rows={3} onChange={event=>setText(event.target.value)} placeholder="예: 제안은 이해했지만, 내부 검토를 마친 후 확답드리겠습니다." onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing)submit(event);}}/><div className="speech-form-actions"><span>{text.length.toLocaleString()} / 1,800</span><button className="primary-button" disabled={!meeting.ready || meeting.composeBusy || !text.trim() || meeting.sessionBusy}>{meeting.composeBusy ? <LoaderCircle size={14} className="spin"/> : <ArrowRight size={14}/>}영어로 변환</button></div></form>
  </section>;
}

function MeetingHistory({ meeting, locked, onDelete }) {
  const groups = React.useMemo(()=>{
  const groups = new Map();
  for (const session of meeting.sessions) {
    const date = new Date(session.createdAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(session);
  }
  return groups;
  },[meeting.sessions]);
  return <section className="meeting-history" aria-labelledby="history-heading"><div className="section-heading"><div><CalendarDays size={19}/><h2 id="history-heading">회의 기록</h2><span>{meeting.sessions.length}개</span></div></div>
    {meeting.storageError && <p className="session-error" role="alert">{meeting.storageError}</p>}
    {meeting.archiveLoading && <p role="status">회의 기록을 불러오는 중…</p>}
    {!meeting.archiveLoading && !groups.size && <p className="history-empty">아직 회의가 없어요</p>}
    {[...groups].map(([date, sessions]) => <div className="history-date-group" key={date}><h3>{date}</h3><div className="history-list">{sessions.map(session => <article className={`history-item ${session.id === meeting.activeSessionId ? 'current' : ''}`} key={session.id}><button className="history-open" disabled={locked} onClick={() => meeting.openMeeting(session.id)} aria-label={`${new Date(session.createdAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 회의 열기`}><time dateTime={session.createdAt}>{new Date(session.createdAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</time><span><strong>{session.records[0]?.original || session.speeches?.[0]?.ko || '회의'}</strong><small>{session.records.length}개 발화 · {session.id === meeting.activeSessionId ? '현재 보는 회의' : '열기'}</small></span><ArrowRight size={17}/></button><button className="icon-button history-delete" aria-label="이 회의 기록 삭제" disabled={locked} onClick={() => onDelete(session.id)}><Trash2 size={16}/></button></article>)}</div></div>)}

  </section>;
}

function SpeakerSelect({value,onChange,label,automatic=false}){
 return <select aria-label={label} value={value||''} onChange={event=>onChange(event.target.value)}>
 <option value="">{automatic?'자동 구분':'화자 미확인'}</option>
 {Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',id=><option value={id} key={id}>화자 {id}</option>)}
 </select>;
}

function SpeakerEditor({rows,meeting,onClose}){
 const [start,setStart]=useState(0),[speaker,setSpeaker]=useState(rows[0].speakerId||'');
 return <Dialog title="화자 지정" onClose={onClose}><form className="export-form" onSubmit={event=>{
   event.preventDefault();meeting.assignSpeaker(rows.slice(start).map(row=>row.id),speaker);onClose();
 }}>
 <label>이 발언부터 블록 끝까지<select value={start} onChange={e=>setStart(Number(e.target.value))}>
 {rows.map((row,index)=><option value={index} key={row.id}>{index+1}. {row.original.slice(0,65)}</option>)}
 </select></label>
 <label>화자<SpeakerSelect label="기록의 화자" value={speaker} onChange={setSpeaker}/></label>
 <button className="primary-button">적용</button></form></Dialog>;
}

const TranscriptTurn=React.memo(function TranscriptTurn({speaker,rows,detected,focused,ready,onEdit,onRetry,onSpeakerRows,onFocus}){
 return <article className="turn" data-language={rows[0].language} data-transcript-id={rows[0].id}>
 {detected&&<><small>{speaker && '화자 '+speaker+' · '} {new Date(rows[0].createdAt).toLocaleTimeString('ko-KR')}</small> <button className="speaker-edit" onClick={()=>onSpeakerRows(rows)}>화자 수정</button> {speaker&&focused!==speaker&&<button className="speaker-edit" onClick={()=>onFocus(speaker)}>이 화자만 보기</button>}</>}
 <small>{rows[0].language==='ko-KR'?'한국어 직접 전사 · 새 발언':'영어 원문'}</small>
 <p lang={rows[0].language}>{rows.map(r=><span key={r.id} className={r.sourcePending?'pending-text':''} onDoubleClick={()=>{if(!workingRecord(r)&&ready)onEdit({...r});}}>{r.original} {r.recovered&&' [복구됨]'}{r.incomplete&&' [인식 미완료]'}{r.userEdited&&' [원문 수정됨]'}</span>)}</p>
 {rows[0].language!=='ko-KR'&&rows.some(r=>r.translation||r.status==='error')&&<><small className="turn-translation">한국어 번역</small><p lang="ko" className="turn-translation">{rows.map(r=><span key={r.id} className={r.status==='complete'?'':'pending-text'}>{r.translation} {r.status==='error'&&<button onClick={()=>onRetry(r.id)}>다시 번역</button>}</span>)}</p></>}
 {rows.filter(r=>r.interimReview).map(r=><details key={r.id} className="interim-review"><summary>{r.numberUncertain?'금액 확인 · 음성 인식 결과가 달라요':'확정 기록과 다른 임시 원문 확인'}</summary><p lang="en">{r.interimReview}</p></details>)}
 </article>;
});

const pacingOptions = [['realtime','실시간'],['paragraph','문단 나누기'],['after-speech','다 말하고 번역하기']];
const mobileViews = [['record','회의록'],['speech','내 발언'],['guide','답변 가이드'],['summary','요약']];

const LiveTranscript=React.memo(function LiveTranscript({meeting,mode,size,copy,edit,search,onEnableTranslation}){
 const area=useRef(null), [follow,setFollow]=useState(true), baseline=useRef(null),followFrame=useRef(null),userScrolling=useRef(0);
 const [speakerRows,setSpeakerRows]=useState(null);
 const [focused,setFocused]=useState('');
 const detected=meeting.speechProvider==='deepgram' && meeting.separateSpeakers;
 const speakers=React.useMemo(()=>Array.from(new Set(meeting.records.map(row=>row.speakerId).filter(Boolean))),[meeting.records]);
 const visible=React.useMemo(()=>focused?meeting.records.filter(row=>row.speakerId===focused):meeting.records,[meeting.records,focused]);
 const focusSpeaker=React.useCallback(id=>{
   setFocused(id);
   setFollow(true);
 },[]);
 const latestTranslation=visible.findLast(row=>row.translation?.trim())?.translation;
 const view=useRef(null);
 if(!view.current)view.current=createTranscriptView();
 const deferredSearch=React.useDeferredValue(search);
 const groups=React.useMemo(()=>view.current(visible,{detected,search:deferredSearch}),[visible,deferredSearch,detected]);
 const viewKey=JSON.stringify([focused,deferredSearch,detected]);
 const [mounted,setMounted]=useState(null),mountAnchor=useRef(null),followRef=useRef(follow);
 followRef.current=follow;
 const queueFollow=React.useCallback(()=>{
   if(followFrame.current!==null)return;
   followFrame.current=requestAnimationFrame(()=>{
     followFrame.current=null;
     const element=area.current;
     if(followRef.current&&element)element.scrollTop=element.scrollHeight;
   });
 },[]);
 useEffect(()=>{
   if(!area.current||!window.ResizeObserver)return;
   const observer=new ResizeObserver(()=>{if(followRef.current)queueFollow();});
   observer.observe(area.current);
   return ()=>observer.disconnect();
 },[queueFollow]);
 const markUserScroll=()=>{
   mountAnchor.current=null;userScrolling.current=performance.now()+600;
   if(followFrame.current!==null){cancelAnimationFrame(followFrame.current);followFrame.current=null;}
 };
 const mountWindow=React.useMemo(()=>transcriptMountWindow(groups,mounted,viewKey),[groups,mounted,viewKey]);
 const mountedGroups=React.useMemo(()=>groups.slice(mountWindow.start),[groups,mountWindow.start]);
 useLayoutEffect(()=>{
   if(mounted?.viewKey!==viewKey||mounted?.firstId!==mountWindow.firstId||mounted?.complete!==mountWindow.complete)setMounted(mountWindow);
   const anchor=mountAnchor.current;mountAnchor.current=null;
   const element=area.current;
   if(!anchor||anchor.viewKey!==viewKey||followRef.current||!element)return;
   if(anchor.node?.isConnected){
     const offset=anchor.node.getBoundingClientRect().top-element.getBoundingClientRect().top;
     element.scrollTop+=offset-anchor.offset;
   }else element.scrollTop=anchor.top+element.scrollHeight-anchor.height;
 },[mounted,mountWindow,viewKey]);
 useEffect(()=>{
   if(mountWindow.start===0)return;
   let cancelled=false;
   const reveal=()=>{
     if(cancelled)return;
     const element=area.current;
     if(element&&!followRef.current){
       const rect=element.getBoundingClientRect();
       let node=null;
       for(const offset of [12,32,64]){
         const hit=document.elementFromPoint(rect.left+Math.min(36,rect.width/2),rect.top+Math.min(offset,rect.height/2));
         const candidate=hit?.closest('[data-transcript-id]');
         if(candidate&&element.contains(candidate)){node=candidate;break;}
       }
       mountAnchor.current={viewKey,node,offset:node?node.getBoundingClientRect().top-rect.top:0,top:element.scrollTop,height:element.scrollHeight};
     }
     setMounted(prependTranscriptWindow(groups,mountWindow));
   };
   const idle=window.requestIdleCallback?.(reveal,{timeout:100});
   const timer=idle==null?setTimeout(reveal,0):null;
   return()=>{cancelled=true;if(idle!=null)window.cancelIdleCallback?.(idle);if(timer!=null)clearTimeout(timer);};
 },[groups,mountWindow.start,viewKey]);
 useLayoutEffect(()=>{
   if(!follow)return;
   queueFollow();
   return()=>{if(followFrame.current!==null){cancelAnimationFrame(followFrame.current);followFrame.current=null;}};
 },[groups,follow,size,mountWindow.start,queueFollow]);
 return <section className="live-sheet turn-sheet" aria-label="실시간 회의 기록">
 <header className="turn-heading"><strong>실시간 회의 기록</strong><div className="translation-pacing" role="group" aria-label="번역 단위">
 {pacingOptions.map(([value,label])=><button type="button" key={value} aria-pressed={meeting.translationPacing===value} onClick={()=>meeting.changeTranslationPacing(value)}>{label}</button>)}
 <select className="mobile-pacing" aria-label="번역 단위" value={meeting.translationPacing} onChange={event=>meeting.changeTranslationPacing(event.target.value)}>{pacingOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
 <small role="status">{mode==='transcript'?'번역을 켜면 적용됩니다':meeting.translationPacing==='realtime'?'말하는 동안 번역':meeting.translationPacing==='after-speech'?'3초간 말이 없으면 번역':detected?'화자별 1문장 · 25초 기준':'기본 3문장 · 25초 기준'}</small></div>{(detected||speakers.length>0)&&<label>표시할 화자 <select aria-label="표시할 화자" value={focused} onChange={e=>focusSpeaker(e.target.value)}><option value="">전체 화자</option>{Array.from(new Set([...speakers,...(focused?[focused]:[])])).map(id=><option key={id} value={id}>화자 {id}만</option>)}</select></label>}<div>{mode==='transcript'&&<button onClick={onEnableTranslation}>번역 켜기</button>}<button onClick={()=>copy(visible.map(r=>r.original).join('\n'))}>원문 복사</button><button onClick={()=>copy(visible.map(r=>r.translation).filter(Boolean).join('\n'))}>번역 복사</button></div></header>
 <div className="turn-scroll" ref={area} role="region" aria-label="누적 원문과 번역" tabIndex={0} onWheel={markUserScroll} onTouchMove={markUserScroll} onPointerDown={markUserScroll} onKeyDown={markUserScroll} onScroll={e=>{
   const el=e.currentTarget, near=el.scrollHeight-el.scrollTop-el.clientHeight<32;
   // Progressive insertion and content-visibility can emit delayed scrolls
   // after the follow frame. Only a recent user gesture may pause following.
   if(follow&&!near&&performance.now()>userScrolling.current){queueFollow();return;}
   if(follow&&!near){baseline.current=meeting.records;if(followFrame.current!==null){cancelAnimationFrame(followFrame.current);followFrame.current=null;}}
   userScrolling.current=0;followRef.current=near;
   if(near!==follow)setFollow(near);
 }}>
 {!groups.length&&<p>{search?'일치하는 기록이 없습니다':'첫 발언을 기다리고 있습니다.'}</p>}
 {mountedGroups.map(({speaker,rows})=><TranscriptTurn key={rows[0].id} speaker={speaker} rows={rows} detected={detected} focused={focused} ready={meeting.ready} onEdit={edit} onRetry={meeting.retryRecord} onSpeakerRows={setSpeakerRows} onFocus={focusSpeaker}/>) }</div>
 {mode==='translate'&&latestTranslation&&<div className="pinned-translation" data-following={follow}><small>최근 번역</small><p lang="ko">{latestTranslation}</p></div>}
 {speakerRows&&<SpeakerEditor rows={speakerRows} meeting={meeting} onClose={()=>setSpeakerRows(null)}/>}
 {!follow&&<button className="follow-button" onClick={()=>setFollow(true)}>{baseline.current!==meeting.records?'새 발언 있음 · ':''}실시간으로 이동</button>}</section>;
});

function App(){
 const localModel=useLocalQwenReady(LOCAL_QWEN);
 const [mode,setMode]=useState(LOCAL_QWEN?'transcript':'translate'),[guideVisible,setGuideVisible]=useState(true),[speechVisible,setSpeechVisible]=useState(true),[autoGuides,setAutoGuides]=useState(!LOCAL_QWEN);
 const [draft,setDraft]=useState(''),[editingSpeech,setEditingSpeech]=useState(null);
 const meeting=useMeeting({transcribeOnly:mode==='transcript',guidesEnabled:autoGuides&&guideVisible,typedDraft:draft,editingSpeech});
 const [screen,setScreen]=useState('history'),[settings,setSettings]=useState(false),[editing,setEditing]=useState(null),[deleting,setDeleting]=useState(null),[notice,setNotice]=useState(''),[pendingStart,setPendingStart]=useState(false),[ended,setEnded]=useState(false),[search,setSearch]=useState('');

 const [homePrompt,setHomePrompt]=useState(false),[leaving,setLeaving]=useState(false),[homeError,setHomeError]=useState('');
 const [openingHistory,setOpeningHistory]=useState(null),openingHistoryRef=useRef(false);

 useEffect(()=>{setDraft('');setEditingSpeech(null);},[meeting.activeSessionId]);
 const [size,setSize]=useState(()=>{try{const value=Number(localStorage.getItem('maestra-density-v4') || Math.round(Number(localStorage.getItem('maestra-density-v3'))*1.2));return [11,12,13,14,15,16,17,18,19,20].includes(value)?value:17;}catch{return 17;}});
 const [exportOpen,setExportOpen]=useState(false),[exportBusy,setExportBusy]=useState(false),[exportOptions,setExportOptions]=useState({format:'txt',content:'both',timestamps:true,guides:false,speeches:false});
 const busy=meeting.preparing||meeting.starting||meeting.stopping||meeting.sessionBusy||openingHistory!==null;
 const locked=busy||meeting.listening||meeting.voiceSpeaking||meeting.composeBusy||meeting.pending>0;
 const notify=React.useCallback(text=>setNotice(text),[]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(t);},[notice]);
 useEffect(()=>{try{localStorage.setItem('maestra-density-v4',String(size));}catch{}},[size]);
 useEffect(()=>{if(pendingStart&&meeting.ready&&!busy){setPendingStart(false);void meeting.start();}else if(pendingStart&&meeting.error&&!meeting.preparing)setPendingStart(false);},[pendingStart,meeting.ready,busy,meeting.error]);
 const [summaryOpen,setSummaryOpen]=useState(false),[finishing,setFinishing]=useState(false);
 const [toolTab,setToolTab]=useState('speech');
 const [mobileView,setMobileView]=useState('record');
 useEffect(()=>setMobileView('record'),[meeting.activeSessionId,screen]);
 const selectMobileView=value=>{
   setMobileView(value);
   if(value==='record')return;
   if(value==='speech')setSpeechVisible(true);
   if(value==='guide')setGuideVisible(true);
   setToolTab(value);
 };
 const summary=React.useMemo(()=>ended?meetingSummary(meeting.records):'',[ended,meeting.records]);
 const copy=React.useCallback(async text=>{try{await navigator.clipboard.writeText(text);notify('복사했습니다');}catch{notify('복사 권한을 확인해 주세요');}},[notify]);
 const meetingActions=useRef(meeting);meetingActions.current=meeting;
 const transcriptActions=React.useMemo(()=>Object.fromEntries(['retryRecord','assignSpeaker','changeTranslationPacing'].map(name=>[name,(...args)=>meetingActions.current[name](...args)])),[]);
 const transcriptMeeting=React.useMemo(()=>({...transcriptActions,records:meeting.records,ready:meeting.ready,speechProvider:meeting.speechProvider,separateSpeakers:meeting.separateSpeakers,translationPacing:meeting.translationPacing}),[transcriptActions,meeting.records,meeting.ready,meeting.speechProvider,meeting.separateSpeakers,meeting.translationPacing]);
 const enableTranslation=React.useCallback(()=>{setMode('translate');notify('이후 영어 발화부터 한국어로 번역합니다');},[notify]);
 const homeBusy=meeting.archiveLoading||busy||meeting.voiceStarting||meeting.composeBusy||leaving||finishing;
 const goHome=async(discard=false)=>{
   if(homeBusy)return;
   setLeaving(true);setPendingStart(false);setHomeError('');
   try{
     const saved=await meeting.newMeeting({discard});
     if(!saved){setHomePrompt(true);setHomeError('회의 기록에 보관하지 못했습니다. 다시 저장해 주세요.');return;}
     setHomePrompt(false);setEnded(false);setSearch('');setScreen('history');
     if(history.state?.emtLive)history.back();
     if(homePrompt)notify('홈으로 이동했습니다.');
   }catch{setHomePrompt(true);setHomeError('저장을 마치지 못했습니다. 다시 시도해 주세요.');}
   finally{setLeaving(false);}
 };
 const requestHome=()=>{
   if(screen==='history'||homeBusy)return;
   if(screen==='setup'){setScreen('history');return;}
   if(draft.trim()||meeting.hasUnsaved()||meeting.listening||meeting.voiceSpeaking||meeting.pending){
     setHomeError('');setHomePrompt(true);
   }else void goHome();
 };
 const [speechConnected,setSpeechConnected]=useState(false);
 const startingFromSetup=useRef(false);
 useEffect(()=>{
   if(screen!=='setup')return;
   setSpeechConnected(false);
   const release=meeting.reserveSpeech(setSpeechConnected);
   return ()=>{if(!startingFromSetup.current)release?.();startingFromSetup.current=false;};
 },[screen,meeting.language,meeting.speechProvider,meeting.glossary]);
 const newNote=()=>{
   setMode('translate');
   meeting.changeLanguage('en-US');
   setScreen('setup');
 };
 const begin=()=>{if(locked)return;startingFromSetup.current=true;setScreen('live');setEnded(false);setSearch('');void meeting.start({fromRecordButton:true});};
 useEffect(()=>{
   if(screen!=='live')return;
   const guard=()=>{if(!history.state?.emtLive)history.pushState({emtLive:true},'');};
   const onBack=()=>{guard();setSummaryOpen(false);setSettings(false);setExportOpen(false);setEditing(null);setHomeError('');setHomePrompt(true);};
   guard();window.addEventListener('popstate',onBack);
   return ()=>window.removeEventListener('popstate',onBack);
 },[screen]);
 const resume=()=>{setEnded(false);if(meeting.ready)void meeting.start();else{setPendingStart(true);void meeting.prepare();}};
 const finish=async()=>{
   if(finishing)return;
   setFinishing(true);setPendingStart(false);
   try{const rows=await meeting.finishRecording();setEnded(true);if(meetingSummary(rows)){setSummaryOpen(true);notify('요약본이 정리되었습니다.');}else notify('요약할 주요 안건이 없습니다.');}
   finally{setFinishing(false);}
 };
 const openHistory=async id=>{
   if(openingHistoryRef.current)return;
   openingHistoryRef.current=true;setOpeningHistory(id);
   try{
     const saved=meeting.sessions.find(s=>s.id===id);
     setMode(saved?.records.length&&saved.records.every(r=>r.transcriptOnly||r.language==='ko-KR')?'transcript':'translate');
     await meeting.openMeeting(id);setScreen('live');setEnded(true);setSearch('');
     if(!meeting.ready)void meeting.prepare();
   }catch{notify('회의 기록을 열지 못했습니다. 다시 시도해 주세요.');}
   finally{openingHistoryRef.current=false;setOpeningHistory(null);}
 };
 const download=async()=>{setExportBusy(true);try{const {meetingExport}=await import('./meeting-export.mjs');const blob=await meetingExport(meeting,exportOptions),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`미팅-${new Date(meeting.activeSessionDate).toLocaleDateString('sv-SE')}.${exportOptions.format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('파일을 내보냈습니다');setExportOpen(false);}catch{notify('파일 생성에 실패했습니다. 다시 시도해 주세요.');}finally{setExportBusy(false);}};
 return <div className={`maestra-app ${screen==='setup'?'setup-view':''}`} style={{'--caption-size':`${size}px`}}>
 {screen==='history'?<main className="archive-home">
   <div className="archive-content">
     <button type="button" className="primary-button new-note" disabled={busy||leaving||!!meeting.recovery} onClick={newNote}>새 노트</button>
     {openingHistory!==null&&<p role="status">회의 기록을 여는 중…</p>}
     <MeetingHistory meeting={{...meeting,openMeeting:openHistory}} locked={locked||meeting.archiveLoading} onDelete={setDeleting}/>
   </div>
 </main>:screen==='setup'?<main className="setup-main"><div className="setup-box"><h1>오늘 어떤 회의를 시작할까요?</h1><div className="mode-switch"><button aria-pressed={mode==='translate'} onClick={()=>setMode('translate')}><Languages size={14}/>받아쓰기 + 번역</button><button aria-pressed={mode==='transcript'} onClick={()=>setMode('transcript')}><FileText size={14}/>받아쓰기만</button></div><div className="language-pair"><select aria-label="발화 언어" value={meeting.language} onChange={e=>meeting.changeLanguage(e.target.value)}><option value="auto">언어 감지 · 영어 / 한국어</option><option value="en-US">English</option><option value="ko-KR">한국어</option></select><ArrowRight size={16}/><span>{mode==='translate'?'한국어':'원문 그대로'}</span></div><div className="setup-options">{meeting.availableProvider==='deepgram'&&<select aria-label="받아쓰기 모델" value={meeting.speechProvider} disabled={locked} onChange={event=>meeting.chooseSpeechProvider(event.target.value)}><option value="deepgram">Deepgram</option><option value="google">Gemini · 수동 화자 지정</option></select>}{meeting.speechProvider==='deepgram'&&<label><input type="checkbox" checked={meeting.separateSpeakers} disabled={locked} onChange={event=>meeting.setSeparateSpeakers(event.target.checked)}/>자동 화자 분리</label>}<select aria-label="음성 입력" value={meeting.source} onChange={e=>meeting.changeSource(e.target.value)}><option value="microphone">마이크</option><option value="meeting-tab" disabled={!navigator.mediaDevices?.getDisplayMedia}>회의 탭 오디오</option></select><label><input type="checkbox" checked={autoGuides} onChange={e=>setAutoGuides(e.target.checked)}/>추천 답변</label></div><div className="start-area"><span>{speechConnected?'음성 연결 완료 · 눌러서 시작':'누르고 말하기 시작'}</span><button className="record-button" aria-label="새 회의 시작" disabled={locked||meeting.speechProvider==='pending'||!localModel.ready} onClick={begin}><Mic size={30}/></button></div><button className="workspace-preview" onClick={()=>{setScreen('live');if(!meeting.ready)void meeting.prepare();}}>마이크 없이 작업 화면 열기</button>{LOCAL_QWEN&&<p className="privacy-mini" role="status">{localModel.message}</p>}<p className="privacy-mini">{LOCAL_QWEN?'음성은 이 컴퓨터의 Qwen에서, 번역·추천 답변은 Google에서 처리합니다.':meeting.speechProvider==='deepgram'?'회의 음성은 Deepgram에서 받아쓰고, 번역과 내 발언은 Google에서 처리합니다.':'음성과 텍스트를 Google로 전송해 처리합니다.'}</p></div></main>:<main className="live-main">
 {(pendingStart||meeting.starting)&&<div className="recording-loading" role="status"><LoaderCircle className="spin" size={20}/><strong>받아쓰기 연결 중</strong><span>마이크 또는 탭 오디오 권한을 확인해 주세요.</span></div>}
 <header className="live-top"><span>{new Date(meeting.activeSessionDate).toLocaleDateString('ko-KR')} · {meeting.records.length}개 발화</span><span role="status">{meeting.preparing||meeting.starting?'연결 중':meeting.stopping?'마무리 중':meeting.listening?(meeting.level>0.01?'음성 입력 중':'음성 입력 대기 중'):ended?'회의 종료됨':'일시정지'} {meeting.elapsed>0&&formatTime(meeting.elapsed)} {meeting.pending>0&&`· ${meeting.pending}건 처리 중`}</span><input aria-label="회의 기록 검색" placeholder="기록 검색" value={search} onChange={e=>setSearch(e.target.value)}/></header>
 {(meeting.error||meeting.storageError)&&<div role="alert" className="live-error">{meeting.error||meeting.storageError}<button onClick={resume} disabled={busy}>다시 연결</button></div>}
 <nav className="mobile-views" aria-label="회의 화면 선택">
 {mobileViews.map(([value,label])=><button key={value} aria-pressed={mobileView===value} onClick={()=>selectMobileView(value)}>{label}</button>)}
 </nav>
 <div className="meeting-workspace" data-view={mobileView}>
 <LiveTranscript key={meeting.activeSessionId} meeting={transcriptMeeting} mode={mode} size={size} copy={copy} edit={setEditing} search={search} onEnableTranslation={enableTranslation}/>

 <aside aria-label="회의 발언 도구" className="meeting-tools" data-tab={toolTab==='speech'&&!speechVisible?(guideVisible?'guide':'summary'):toolTab==='guide'&&!guideVisible?(speechVisible?'speech':'summary'):toolTab}>
 <nav className="tool-tabs" aria-label="회의 도구 선택">{speechVisible&&<button onClick={()=>setToolTab('speech')}>내 발언</button>}{guideVisible&&<button onClick={()=>setToolTab('guide')}>추천 답변</button>}<button onClick={()=>setToolTab('summary')}>회의 요약</button></nav>
 {speechVisible&&<section className="compact-speech"><header><strong>내 발언 만들기</strong><button onClick={()=>{setSpeechVisible(false);setMobileView('record');}} aria-label="내 발언 만들기 숨기기">숨기기 <X size={12}/></button></header><SpeechComposer text={draft} setText={setDraft} editingSpeech={editingSpeech} setEditingSpeech={setEditingSpeech} meeting={meeting} copy={copy} active={speechVisible} readingSize={size}/></section>}
 {guideVisible&&<section className="compact-guide" aria-label="추천 답변 가이드"><header><strong><Sparkles size={12}/>추천 답변 가이드</strong><div>{meeting.newReplies&&<button onClick={meeting.acceptNewReplies}>새 가이드 보기</button>}<button disabled={!meeting.canSuggest||meeting.replyBusy} onClick={()=>meeting.suggestReplies('비즈니스')}>{meeting.replyBusy?'작성 중…':'새로 제안'}</button><button disabled={!meeting.canSuggest||meeting.replyBusy||!meeting.replies.length} onClick={()=>meeting.suggestReplies('비즈니스',{count:2,alternatives:true})}>대안 보기</button><button aria-pressed={!autoGuides} onClick={()=>setAutoGuides(v=>!v)}>{autoGuides?'자동 갱신 멈춤':'자동 갱신 켜기'}</button><button onClick={()=>{setGuideVisible(false);setMobileView('record');}} aria-label="답변 가이드 숨기기">숨기기 <X size={12}/></button></div></header>{meeting.replyError&&<p role="alert">{meeting.replyError}</p>}<div className="compact-replies">{meeting.replies.length?meeting.replies.slice(0,2).map((r,i)=><button className="compact-reply" key={`${i}-${r.en}`} aria-label={`${i+1}번 영어 답변 복사`} onClick={()=>copy(r.en)}><small>{r.sourceAt&&`${new Date(r.sourceAt).toLocaleTimeString('ko-KR')} 발화 기준`}{r.fallback?' · 기본 확인 질문':''}</small><span lang="ko">{r.ko}</span><strong lang="en">{r.en}</strong><Copy size={11}/></button>):<p className="dock-empty">{!autoGuides?'자동 갱신이 꺼져 있어요. 새로 제안을 누르거나 자동 갱신을 켜 주세요.':meeting.replyBusy?'답변 가이드를 작성하고 있어요.':'영어 질문이 확정되면 한국어·영어 답변을 준비합니다.'}</p>}</div></section>}

 <section className="compact-guide meeting-summary"><header><strong>회의 요약</strong>{summary&&<button onClick={()=>setSummaryOpen(true)}>전체 보기</button>}<button disabled={!summary} onClick={()=>copy(summary)}><Copy size={14}/>요약 복사</button></header>
 {summary?<div className="summary-text">{summary}</div>:<p className="dock-empty">{ended?'요약할 주요 안건이 없습니다.':'회의를 종료하면 요약본이 정리됩니다.'}</p>}</section>
 </aside>
 </div>
 {(!speechVisible||!guideVisible)&&<nav className="restore-panels" aria-label="숨긴 영역 다시 열기">
   {!speechVisible&&<button type="button" onClick={()=>setSpeechVisible(true)}><Plus size={14}/>내 발언 열기</button>}
   {!guideVisible&&<button type="button" onClick={()=>setGuideVisible(true)}><Plus size={14}/>답변 가이드 열기</button>}
 </nav>}
 </main>}
 <footer className="fixed-controls"><div className="footer-left"><button type="button" className="mini-brand" aria-label="석변의 미팅 뿌시기 홈" title="홈으로 이동" disabled={screen!=='setup'&&homeBusy} onClick={requestHome}><Languages size={15}/><span>석변의 미팅 뿌시기</span></button>{screen!=='history'&&<button disabled={homeBusy} onClick={requestHome}><FileText size={12}/>회의 기록</button>}</div><div className="footer-center">{screen==='live'&&<>{ended?<><button disabled={busy||meeting.voiceSpeaking} onClick={resume} aria-label="회의 이어하기"><Play size={12}/>이어하기</button><span className="saved-state">{meeting.storageError?'저장 실패':meeting.saving?'저장 중':'회의 종료됨'}</span><button onClick={()=>setExportOpen(true)} disabled={!meeting.records.length&&!meeting.speeches.length}><Download size={13}/>내보내기</button></>:<><button aria-label={meeting.listening?'일시정지':'재개'} disabled={busy||finishing} onClick={()=>meeting.listening?meeting.stop():resume()}>{meeting.listening?<Pause size={14}/>:<Play size={14}/>}<span>{meeting.listening?'일시정지':'재개'}</span></button><button className="stop-button" disabled={busy||finishing} onClick={finish}><Square size={12}/>종료</button></>}</>}</div><div className="footer-right">{screen==='live'&&<><button aria-pressed={guideVisible} onClick={()=>setGuideVisible(v=>!v)}>답변 가이드</button><button aria-pressed={speechVisible} onClick={()=>setSpeechVisible(v=>!v)}>내 발언</button></>}<button aria-label="설정" onClick={()=>setSettings(true)}><Settings2 size={14}/></button>{screen==='live'&&<button aria-label="전체 화면" onClick={()=>document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.().catch(()=>notify('이 브라우저에서는 전체 화면을 사용할 수 없습니다'))}><Maximize2 size={14}/></button>}</div></footer>
 {summaryOpen&&<Dialog title="요약본이 정리되었습니다" onClose={()=>setSummaryOpen(false)}><div className="final-summary">{summary}</div><button className="primary-button" onClick={()=>copy(summary)}>요약 복사</button></Dialog>}
 {meeting.recovery&&<Dialog title="새로고침 전 회의를 저장할까요?" onClose={()=>{}} required>
   <p>마지막으로 받아쓴 원문과 번역, 입력 중이던 내 발언을 회의 기록에 보관할 수 있습니다. 기존 회의를 열었다면 이번 변경분에만 적용됩니다.</p>
   {homeError&&<p role="alert">{homeError}</p>}
   <div className="home-actions"><button disabled={homeBusy} onClick={async()=>{
     try{await meeting.resolveRecovery('resume');setScreen('live');setMode('translate');setEnded(false);setPendingStart(true);if(!meeting.ready)void meeting.prepare();}
     catch{setHomeError('회의를 복원하지 못했습니다. 다시 시도해 주세요.');}
   }}>현재 회의에서 이어서 번역</button>{[false,true].map(save=><button key={String(save)} className={save?'primary-button':''} disabled={homeBusy} onClick={async()=>{
     setHomeError('');
     try{await meeting.resolveRecovery(save);notify(save?'회의 기록에 저장했습니다.':'홈으로 이동했습니다.');}
     catch{setHomeError('임시 기록을 처리하지 못했습니다. 다시 시도해 주세요.');}
   }}>{save?'저장하고 홈으로':'기록하지 않고 홈으로'}</button>)}</div>
 </Dialog>}
 {homePrompt&&<Dialog title="회의를 저장하고 홈으로 갈까요?" onClose={()=>{if(!leaving)setHomePrompt(false);}}>
   <p>진행 중인 받아쓰기를 마치고 원문, 번역, 내 발언을 이 브라우저의 회의 기록에 보관합니다.</p>
   {homeError&&<p role="alert">{homeError}</p>}
   <div className="home-actions"><button disabled={homeBusy} onClick={()=>{setHomePrompt(false);if(!meeting.listening&&!pendingStart)resume();}}>현재 회의에서 이어서 번역</button><button disabled={homeBusy} onClick={()=>goHome(true)}>기록하지 않고 홈으로</button><button className="primary-button" disabled={homeBusy} onClick={()=>goHome()}>{leaving?'저장 중…':'저장하고 홈으로'}</button></div>
 </Dialog>}
 {notice&&<div className="toast" role="status">{notice}</div>}
 {exportOpen&&<Dialog title="회의 내보내기" onClose={()=>setExportOpen(false)}><div className="export-form"><label>파일 형식<select aria-label="파일 형식" value={exportOptions.format} onChange={e=>setExportOptions({...exportOptions,format:e.target.value})}><option value="txt">TXT</option><option value="docx">DOCX</option><option value="json">JSON</option></select></label><label>내용<select aria-label="내보낼 내용" value={exportOptions.content} onChange={e=>setExportOptions({...exportOptions,content:e.target.value})}><option value="both">원문 + 번역</option><option value="original">원문</option><option value="translation">번역</option></select></label>{[['timestamps','시각 포함'],['guides','추천 답변 포함'],['speeches','내 발언 초안 포함']].map(([key,label])=><label key={key}><input type="checkbox" checked={exportOptions[key]} onChange={e=>setExportOptions({...exportOptions,[key]:e.target.checked})}/>{label}</label>)}{meeting.records.some(r=>r.status!=='complete')&&<p>진행 중이거나 미완료인 문장이 포함됩니다.</p>}<button className="primary-button" disabled={exportBusy} onClick={download}>{exportBusy?'파일 만드는 중…':'다운로드'}</button></div></Dialog>}
 {editing&&<Dialog title="원문 수정" onClose={()=>setEditing(null)}><form className="edit-source" onSubmit={e=>{e.preventDefault();if(meeting.editRecord(editing.id,editing.original,editing.language))setEditing(null);}}><textarea aria-label="수정할 원문" value={editing.original} onChange={e=>setEditing({...editing,original:e.target.value})}/><button className="primary-button" disabled={!editing.original.trim()}>저장 · 다시 번역</button></form></Dialog>}
 {deleting&&<Dialog title="이 회의를 삭제할까요?" onClose={()=>setDeleting(null)}><p>삭제 후에는 복구할 수 없습니다.</p><button className="primary-button" onClick={()=>{meeting.deleteMeeting(deleting);setDeleting(null);}}>삭제</button></Dialog>}
 {settings&&<Dialog title="회의 설정" onClose={()=>setSettings(false)}><div className="export-form"><label>글자 크기<select aria-label="글자 크기" value={size} onChange={e=>setSize(Number(e.target.value))}>{[11,12,13,14,15,16,17,18,19,20].map(value=><option key={value} value={value}>{value===17 ? '기본 · 17px' : `${value}px`}</option>)}</select></label><label><input type="checkbox" checked={mode==='translate'} onChange={e=>setMode(e.target.checked?'translate':'transcript')}/>한국어 번역 · 이후 발화부터 적용</label><label><input type="checkbox" checked={autoGuides} onChange={e=>setAutoGuides(e.target.checked)}/>추천 답변 자동 생성</label><label>회의 용어 · 이름<textarea aria-label="회의 용어" value={meeting.glossary} maxLength={2000} onChange={e=>meeting.changeGlossary(e.target.value)}/></label><label>회의 목적 · 내 입장<textarea aria-label="회의 목적과 내 입장" value={meeting.meetingPurpose} maxLength={300} onChange={e=>meeting.changeMeetingPurpose(e.target.value)}/></label><p>{LOCAL_QWEN?'Qwen3-ASR 1.7B · 이 컴퓨터에서 음성 처리. 번역·추천 답변 텍스트는 Google로 전송합니다. 녹음 파일은 저장하지 않습니다.':meeting.speechProvider==='deepgram'?'회의 음성은 Deepgram, 번역·내 발언은 Google에서 처리합니다. 회의 기록은 브라우저에 저장됩니다.':'음성과 텍스트는 Google에서 처리하며 회의 기록은 이 브라우저에 저장됩니다. 녹음 파일은 저장하지 않습니다.'}</p><small>BUILD {__BUILD_ID__}</small></div></Dialog>}
 </div>;
}

const initialUrl=new URL(location.href);
if(initialUrl.searchParams.has('emt-startup-retry')){
  initialUrl.searchParams.delete('emt-startup-retry');
  history.replaceState(history.state,'',initialUrl);
}
const root = import.meta.hot?.data.root || createRoot(document.getElementById('root'));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(<App/>);
