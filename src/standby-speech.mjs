// A setup screen may reserve one silent socket. Capture owns it only after claim.
export function createSpeechStandby(connect, options, ttl = 25000, onReady = () => {}) {
  const controller = new AbortController();
  let handlers, claimed = false, failed = false;
  const callbacks = Object.fromEntries(['onUpdate','onFinal','onDiscard','onReview','earlyEndpoint','onTurnComplete','onStatus','onError'].map(name => [name, (...args) => {
    if (!handlers && name === 'onError') { failed = true; controller.abort(); }
    return handlers?.[name]?.(...args);
  }]));
  const promise = connect({...options, ...callbacks, signal:controller.signal});
  promise.then(()=>{
    if(!claimed && !controller.signal.aborted)onReady(true);
  },()=>{failed=true;});
  const timer = setTimeout(dispose, ttl);
  function dispose() {
    clearTimeout(timer);
    if (!claimed) { controller.abort(); onReady(false); }
  }
  return { dispose, claim(options) {
    if (claimed || failed || controller.signal.aborted || options.signal.aborted) return null;
    claimed=true; clearTimeout(timer); handlers=options;
    const abort=()=>controller.abort();
    options.signal.addEventListener('abort',abort,{once:true});
    return promise.then(live=>({...live, async stop(settings){
      try {await live.stop(settings);} finally {options.signal.removeEventListener('abort',abort);}
    }}),error=>{options.signal.removeEventListener('abort',abort);throw error;});
  }};
}
