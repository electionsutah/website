import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
const server=await createServer({configFile:false,plugins:[svelte()],logLevel:'error',cacheDir:'.firecrawl/check-result-authority-vite',server:{middlewareMode:true,hmr:false,ws:false}});
try {
  const {hasOfficialResults,resultSource,resultSourceIsOfficial,snapshotSource}=await server.ssrLoadModule('/src/lib/results.ts');
  const {filings}=await server.ssrLoadModule('/src/lib/entities.ts');
  const {candidacyEvents}=await server.ssrLoadModule('/src/lib/candidacy-history.ts');
  const {render}=await server.ssrLoadModule('svelte/server');
  const {default:Certification}=await server.ssrLoadModule('/src/ResultCertification.svelte');
  for(const stage of ['general','primary']) {
    const snapshot=JSON.parse(await readFile(`public/data/results/2026-${stage}.json`,'utf8'));
    assert(hasOfficialResults(snapshot));
    assert.match(snapshotSource(snapshot),/vote\.utah\.gov\/.*Certification\.pdf$/);
    assert(snapshot.contests.every(c=>resultSourceIsOfficial(c,snapshot)),'All current state/county publications have Official source labels');
    const certified=snapshot.contests.find(c=>c.certification);
    assert.match(resultSource(certified),/#page=\d+$/);
    const {body}=render(Certification,{props:{contest:certified,context:'check'}});
    assert(body.includes('Certified vote totals'));
    assert.equal((body.match(/arrow_outward/g)||[]).length,2,'Both evidence links have the standard external icon');
    const local=snapshot.contests.find(c=>!c.certification&&!c.outcomeEvidence);
    assert.equal(resultSource(local),local.source,'Uncovered contests link to their official publication, not an unrelated PDF');
    assert.equal(local.official,false,'Source labels must not rewrite certification metadata');
    if(stage==='general') {
      const contest=snapshot.contests.find(c=>c.name==='U.S. House District 2');
      const filing=filings.find(f=>f.year===2026&&f.name==='Carlton E. Bowen'&&f.officeName==='U.S. House District 2');
      assert(filing);
      const event=candidacyEvents({filing,records:[filing]},{contest,snapshot}).find(e=>e.title==='General Election');
      assert.equal(event.sourceLabel,'Official results');
      assert.equal(event.source,resultSource(contest));
      assert.match(event.source,/#page=5$/);
    }
  }
  const historic={source:'https://example.org',official:false,electionDate:'2023-11-21',contests:[]};
  assert.equal(hasOfficialResults(historic),false);
  assert.equal(resultSourceIsOfficial({source:'https://electionresults.utah.gov/example',official:false},historic),false,'Uncertified historical results retain their status');
  console.log('Official labels, document-page links, original local sources, external icons and Carlton Bowen timeline passed.');
} finally {await server.close();}
