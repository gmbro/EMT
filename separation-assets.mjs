import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';

const dist=path.dirname(createRequire(import.meta.url).resolve('onnxruntime-web/wasm'));
const names=['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'];
export function separationAssets(){
  return {
    name:'separation-runtime',
    generateBundle(){
      for(const name of names)this.emitFile({type:'asset',fileName:'separation/'+name,source:readFileSync(path.join(dist,name))});
    },
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const name=(req.url || '').split('?')[0].replace(/^\/separation\//,'');
        if(!names.includes(name))return next();
        res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript');
        res.end(readFileSync(path.join(dist,name)));
      });
    }
  };
}
