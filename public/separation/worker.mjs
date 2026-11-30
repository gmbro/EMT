import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('.',import.meta.url).href;
let session;

function profile(samples){
  const energy=[];
  let peak=0,total=0;
  for(let i=0;i<samples.length;i+=320){
    let sum=0;
    for(let j=i;j<Math.min(i+320,samples.length);j++){
      const value=samples[j];
      peak=Math.max(peak,Math.abs(value));sum+=value*value;
    }
    total+=sum;energy.push(Math.sqrt(sum/320));
  }
  const threshold=Math.max(...energy)*.105;
  const active=energy.map(e=>e>threshold);
  const onset=active.findIndex((v,i)=>v && active[i+1] && active[i+2]);
  return {active,onset,peak,total};
}

self.onmessage=async({data:pcm})=>{
  try{
    session ||= ort.InferenceSession.create('/separation/convtasnet.onnx',{executionProviders:['wasm']});
    const model=await session;
    const feed=new ort.Tensor('float32',pcm,[1,pcm.length]);
    const {sources}=await model.run({mixture:feed});
    const size=sources.dims[2],data=sources.data;
    const stems=[data.slice(0,size),data.slice(size,2*size)];
    sources.dispose();feed.dispose();
    const profiles=stems.map(profile),[a,b]=profiles;
    const overlap=a.active.filter((v,i)=>v && b.active[i]).length;
    let dot=0;
    for(let i=0;i<size;i++)dot+=stems[0][i]*stems[1][i];
    const similarity=Math.abs(dot)/Math.sqrt(a.total*b.total);
    if(overlap<15 || Math.min(a.total,b.total)<.06*Math.max(a.total,b.total) ||
       !Number.isFinite(similarity) || similarity>.65 || Math.min(a.onset,b.onset)<0 || Math.abs(a.onset-b.onset)<2){
      self.postMessage({stems:[]});return;
    }
    stems.forEach((s,i)=>{const gain=.85/profiles[i].peak;for(let j=0;j<size;j++)s[j]*=gain;});
    if(a.onset>b.onset)stems.reverse();
    self.postMessage({stems},stems.map(s=>s.buffer));
  }catch{session=null;self.postMessage({error:true});}
};
