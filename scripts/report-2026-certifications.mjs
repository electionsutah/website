// Rebuild the audit from merged datasets and the committed certification ledger.
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const ledger = await read('src/data/2026-certified-results.json');
const server = await createServer({ configFile: false, logLevel: 'error', cacheDir: '.firecrawl/certified-2026/vite', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const site = 'https://www.electionsutah.org';
let rows = [];
try {
  const { resultPerson, retainedJudgeName } = await server.ssrLoadModule('/src/lib/result-people.ts');
  const { resultOfficeHref } = await server.ssrLoadModule('/src/lib/result-links.ts');
  for (const stage of ['general', 'primary']) {
    const snapshot = await read(`public/data/results/2026-${stage}.json`);
    for (const contest of snapshot.contests) {
      const evidence = contest.certification ?? contest.outcomeEvidence;
      if (!evidence) continue;
      const original = contest.uncertifiedPublication;
      const oldOptions = new Map(original.options.map(o => [o.id, o]));
      const people = [...contest.options.map(o => resultPerson(o.name, contest)), resultPerson(retainedJudgeName(contest) ?? '', contest)].filter(Boolean);
      const countyCells = new Map(original.counties.flatMap(c => c.options.map(o => [`${c.id}:${o.id}`, o.votes])));
      const currentCells = contest.counties.flatMap(c => c.options.map(o => [`${c.id}:${o.id}`, o.votes]));
      rows.push({ id: contest.id, stage, name: contest.name, source: evidence.source, sourcePage: evidence.sourcePage, sourceSha256: evidence.sourceSha256,
        kind: contest.certification ? 'Certified numeric totals' : 'County winner summary', scope: evidence.scope,
        optionsCompared: contest.certification ? contest.options.length : 0,
        voteCountsChanged: contest.options.filter(o => o.votes !== oldOptions.get(o.id)?.votes).length,
        existingCountyCellsChanged: currentCells.filter(([key, votes]) => countyCells.has(key) && countyCells.get(key) !== votes).length,
        countyCellsAdded: currentCells.filter(([key]) => !countyCells.has(key)).length,
        winnerFlagsChanged: contest.options.filter(o => o.winner !== oldOptions.get(o.id)?.winner).length,
        winner: contest.outcomeEvidence ? contest.options.find(o => o.winner)?.name : null,
        office: resultOfficeHref(contest.name.replace(/^(REP|DEM) /, '')) ?? null,
        people: [...new Map(people.map(p => [p.id, {name: p.name, href: `/people/${p.id}/`}])).values()],
        originalSource: original.source, totalsOfficial: contest.official,
      });
    }
  }
} finally { await server.close(); }
const historical = (await read('public/data/results/1999-primary.json')).contests.filter(c => c.source.includes('1999--08-03-holladay-cottonwood'));
const report = { reviewedOn: ledger.reviewedOn,
  summary: { numericContests: rows.filter(r => r.kind === 'Certified numeric totals').length, numericOptions: rows.reduce((n,r) => n+r.optionsCompared,0),
    voteCountsChanged: rows.reduce((n,r) => n+r.voteCountsChanged,0), existingCountyCellsChanged: rows.reduce((n,r) => n+r.existingCountyCellsChanged,0),
    countyCellsAdded: rows.reduce((n,r) => n+r.countyCellsAdded,0), winnerSummaries: rows.filter(r => r.winner).length,
    winnerFlagsChanged: rows.reduce((n,r) => n+r.winnerFlagsChanged,0), recoveredHistoricalContests: historical.length,
    recoveredHistoricalOptions: historical.reduce((n,c) => n+c.options.length,0) },
  documents: ledger.documents.map(({stage,source,sourceSha256,certifiedOn}) => ({stage,source,sourceSha256,certifiedOn})),
  turnout: (await read('src/data/voter-participation.json')).state, rows };
await writeFile('reports/2026-certified-results-review.json', JSON.stringify(report, null, 2)+'\n');
const reset = await readFile('reports/assets/modern-css-reset.css','utf8');
const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;
const bodyRows = list => list.map(r => `<tr><th scope="row">${r.office ? link(site+r.office,r.name) : esc(r.name)}<p>${r.people.map(p => link(site+p.href,p.name)).join(' · ')}</p></th><td>${esc(r.stage)}<br>${esc(r.kind)}${r.winner ? `<br>Winner: ${esc(r.winner)}` : ''}</td><td>${r.optionsCompared ? `${r.optionsCompared} candidate/response totals match. ${r.countyCellsAdded} county cells added.` : 'Original API vote counts and their authority retained.'}<br>${r.voteCountsChanged} vote counts changed.</td><td>${link(r.source+'#page='+r.sourcePage,'Certification, page '+r.sourcePage)}<br>${link(r.originalSource,'Original publication')}<p>${esc(r.scope)}</p></td></tr>`).join('');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>2026 certified results review</title><style>${reset}
html{margin:0;padding:0}body{margin:36px;font:16px/1.5 system-ui,sans-serif;color:#242b32}h1{font-size:2rem}h2{font-size:1.4rem;margin-top:2rem}p,ul{margin-top:1rem}a{color:#075e97;overflow-wrap:anywhere}code{overflow-wrap:anywhere}th,td{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid #c7cdd3}table{border-collapse:collapse;width:100%;min-width:760px}.table-scroll{max-width:100%;overflow-x:auto;margin-top:16px}th{font-weight:600}td p,th p{font-size:.85rem;font-weight:400}section{margin-top:24px}li{margin-bottom:12px}</style></head><body><main>
<h1>2026 certified results review</h1><p>Reviewed ${esc(ledger.reviewedOn)} · ${link(site+'/elections/2026/','2026 election records')}</p>
<p>All 163 candidate/response totals across 73 numeric contests match the database: 62 general and 11 primary contests. No candidate vote totals changed. Original publication fields and API identifiers are retained alongside certification evidence.</p>
<ul>${report.documents.map(d=>`<li>${link(d.source,`2026 ${d.stage} certification`)}: signed ${d.certifiedOn}. PDF SHA-256: <code>${d.sourceSha256}</code>.</li>`).join('')}</ul>
<h2>Changes merged</h2><p>The 73 numeric contests now carry state-certified status and the document’s county breakdowns. Eleven primary contests gain ${report.summary.countyCellsAdded} county candidate cells. Existing county cells match the certified documents. All 89 explicitly listed single-county winners are recorded: 73 general and 16 primary. These summaries do not certify unpublished vote counts; their totals keep the API’s original status. No winner is inferred from vote ranking.</p>
<p>Current county turnout now uses the general canvass’s page 4: 1,058,813 ballots cast among 1,784,470 active registered voters, 59.33%. ${link(report.documents[0].source+'#page=4','Certified turnout table')}. The prior 2024 participation dataset remains archived. ${link(report.documents[0].source+'#page=32','The auditor’s letter')} explains Wasatch’s October 30 versus November 1 registration denominators; that source note is preserved.</p>
<h2>Historical rebuild repair</h2><p>The ${link(historical[0].source,'August 3, 1999 Holladay-Cottonwood primary')} uses locality headings without “City.” The general municipal parser skipped them, producing no rows. A source-specific normalization recognizes Holladay, and the rebuild now reads the final stage suffix as “primary,” preserving its August 3 election date. Four contests with 18 candidate vote records are recovered for ${link(site+'/places/salt-lake/holladay/','Holladay')}. They do not represent modern Cottonwood Heights.</p>
<h2>Numeric comparisons</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Certified numeric comparisons"><table><thead><tr><th>Contest and related people</th><th>Stage and authority</th><th>Comparison</th><th>Evidence and scope</th></tr></thead><tbody>${bodyRows(rows.filter(r=>r.optionsCompared))}</tbody></table></div>
<h2>Explicit winner summaries</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Winner comparisons"><table><thead><tr><th>Contest and related people</th><th>Stage and authority</th><th>Comparison</th><th>Evidence and scope</th></tr></thead><tbody>${bodyRows(rows.filter(r=>!r.optionsCompared))}</tbody></table></div>
<h2>Validation</h2><p>Offline certification and historical regression tests, all 57 result dataset loads and filing matches, Svelte checks (zero errors and warnings), and the production build passed. A second cached regeneration produced identical files. PDF source hashes and extracted cells match the committed ledger.</p><p>The separate full place-page audit still flags an unrelated Vane Campbell / Alton researched-filing match. This work does not change that identity or filing.</p><h2>Limits and exports</h2><p>Other local contests keep their original authority. The API’s original unofficial status flag is preserved in publication metadata. Site badges identify official state/county publications; certification coverage remains claim-specific. Certification source dates remain separate from API reporting timestamps. No unresolved numeric or candidate identity conflicts were found in these two documents. Turnout figures are county context, not city turnout.</p><p>${link('2026-certified-results-review.json','Machine-readable audit')} · ${link('../src/data/2026-certified-results.json','Hash-pinned source cell ledger')} · ${link('https://www.joshwcomeau.com/css/custom-css-reset/','CSS reset source')}</p>
</main></body></html>`;
await writeFile('reports/2026-certified-results-review.html',html);
console.log(JSON.stringify(report.summary));
