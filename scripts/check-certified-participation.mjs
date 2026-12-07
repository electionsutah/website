import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
const server=await createServer({configFile:false,plugins:[svelte()],logLevel:'error',cacheDir:'.firecrawl/certified-participation-vite',server:{middlewareMode:true,hmr:false,ws:false}});
const before={window:globalThis.window,history:globalThis.history};
globalThis.window={location:{pathname:'/places/',search:'',hash:''}};
globalThis.history={state:null,replaceState(){}};
try {
  const {default:View}=await server.ssrLoadModule('/src/EntityViews.svelte');
  const {render}=await server.ssrLoadModule('svelte/server');
  for(const id of ['wasatch','salt-lake','salt-lake/holladay']) {
    const {body}=render(View,{props:{section:'places',id,navigate(){}}});
    assert(body.includes('2026 turnout'),id);
    assert(body.includes('2026 General Election turnout'),id);
    assert(body.includes('Certified 2026-11-23'),id);
    assert(body.includes('2026-General-Election-State-Canvass-Certification.pdf'),id);
    assert(body.includes('21,953')&&body.includes('21,985'),'Wasatch denominator evidence retained');
    if(id.includes('/'))assert(body.includes('Countywide context, not city turnout.'),id);
  }
  console.log('Certified 2026 turnout renders on county and city pages with certification, source and denominator context.');
} finally {
  for(const [key,value] of Object.entries(before)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  await server.close();
}
