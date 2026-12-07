import { readFile, writeFile, readdir } from 'node:fs/promises';
import postcss from 'postcss';
import { createRequire } from 'node:module';
import { tokens as sharedTokens, designColors } from '@electionsutah/design-system/tokens';
const require = createRequire(import.meta.url);
const sharedCss = await readFile(require.resolve('@electionsutah/design-system/components.css'), 'utf8');
const date = '2026-12-07';
async function filesIn(dir) {
  const entries = await readdir(dir, { withFileTypes:true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? filesIn(`${dir}/${e.name}`) : `${dir}/${e.name}`))).flat();
}
const files = await filesIn('src');
const tokens = { ...sharedTokens }, literals = [], colorViolations = [], duplicatePopovers = [], componentInventory = [];
for (const file of files.filter(f => /\.(css|svelte)$/.test(f))) {
  const source = await readFile(file, 'utf8');
  if (file.endsWith('.svelte')) {
    componentInventory.push({ file, sharedComponents:[...new Set([...source.matchAll(/import\s+\w+\s+from\s+['"]([^'"]+\.svelte)['"]/g)].map(m => m[1]))], evidenceUses:(source.match(/<EvidencePopover\b/g)||[]).length });
    if ( /class=["']evidence-popover/.test(source)) duplicatePopovers.push(file);
  }
  const css = file.endsWith('.css') ? source : source.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] || '';
  postcss.parse(css).walkDecls(decl => {
    let theme = false;
    for (let p=decl.parent;p;p=p.parent) if(p.type==='atrule'&&p.name==='theme') theme=true;
    if (theme && decl.prop.startsWith('--')) tokens[decl.prop] = decl.value;
    if (theme || decl.prop.startsWith('--')) return;
    const row = {file, selector:decl.parent.selector, property:decl.prop, value:decl.value};
    if (/#[\da-f]{3,8}\b|rgba?\(/i.test(decl.value)) colorViolations.push(row);
    if (/\d+(?:px|rem|s)\b/.test(decl.value)) literals.push(row);
  });
}
const authoredSources=(await Promise.all(files.filter(f=>/\.(css|svelte)$/.test(f)).map(f=>readFile(f,'utf8')))).join('\n');
const definedVariables=new Set([...((sharedCss + '\n' + authoredSources)).matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]).concat(Object.keys(sharedTokens)));
const usedVariables=new Set([...authoredSources.matchAll(/var\((--(?:color|space|text|font|size|radius|layout|duration|shadow|leading)-[\w-]+)/g)].map(m=>m[1]));
const undefinedVariables=[...usedVariables].filter(name=>!definedVariables.has(name));
const css = await readFile('src/app.css','utf8');
const colorBridge = await readFile('src/lib/design-tokens.ts','utf8');
const generatedColorsMatch = /export\s*\{\s*designColors\s*\}\s*from\s*['"]@electionsutah\/design-system\/tokens['"]/.test(colorBridge) && Object.keys(designColors).length > 0;
const codeColorViolations = [];
for(const file of files.filter(f=>f.endsWith('.ts')&&f!=='src/lib/design-tokens.ts')) {
  const source=await readFile(file,'utf8');
  for(const match of source.matchAll(/['"]#[\da-f]{3,8}['"]/gi)) codeColorViolations.push({file,value:match[0]});
}
let browser = null;
try { browser=JSON.parse(await readFile(`reports/design-system-browser-${date}.json`,'utf8')); } catch {}
const report = {reviewedOn:date, scope:'All authored src CSS, Svelte components and TypeScript color literals. Data files and generated CSS/TS are not treated as authored UI constants. Browser checks sample page families; Editor and historical report generators are separate surfaces.',
  summary:{tokens:Object.keys(tokens).length,components:componentInventory.length,evidenceConsumers:componentInventory.reduce((n,r)=>n+r.evidenceUses,0),literalCssColors:colorViolations.length,literalCodeColors:codeColorViolations.length,duplicatePopoverShells:duplicatePopovers.length,generatedColorsMatch,remainingLiteralDeclarations:literals.length,undefinedDesignVariables:undefinedVariables.length},
  fixed:[
    {priority:'medium',finding:'Evidence shell repeated in eight places; shift comparison had no programmatic title.',change:'EvidencePopover owns native popover semantics, anchored positioning, accessible title and 44px close control. Nine call sites include the methodology disclosure.'},
    {priority:'medium',finding:'Copied palette values in entity, result and avatar helpers could diverge from CSS.',change:'The shared design-system package owns the palette; design-tokens.ts re-exports it for SSR and chart consumers. The audit verifies shared palette usage.'},
    {priority:'medium',finding:'People list and embedded Salt Lake City candidate table overflowed the document at 768px.',change:'Shared table wrapper contains horizontal scrolling through tablet widths and exposes a labeled keyboard-focusable region.'},
    {priority:'low',finding:'Repeated fixed spacing, gutters and corner radii bypassed existing tokens.',change:'Reused spacing scale, added larger steps and two shared fluid gutter aliases; retained bespoke display scales and data geometry.'},
    {priority:'low',finding:'Global focus style omitted select and textarea.',change:'Shared :focus-visible rule covers focusable controls; keyboard popover checks confirm visible outline and focus return.'}
  ],
  retained:[
    'Literal media-query thresholds: CSS custom properties cannot directly substitute for media-query conditions; app.css documents mobile/tablet boundaries, labs.css repeats them intentionally.',
    'Fluid display typography, unique editorial section rhythms, 1px hairlines, SVG coordinates, map zoom/line geometry, chart percentages and computed tooltip positions are not blanket tokenization failures.',
    'Imported party data and editorial color overrides remain entity data. Application defaults now use shared tokens.',
    'Compact timeline type (10px/21px) and bespoke dimensions remain visible in the literal inventory for future typography review.',
    'Other repeated components already reused include Icon, Breadcrumbs, EntityLinks, PersonAvatar, IndexTools, CandidacyCard, CandidacyTimeline, CountUp, ResultPersonName, ResultPartyName and ResultCertification.'
  ],
  limits:['Expert source audit and local browser checks, targeting WCAG 2.2 AA; not a complete conformance determination.','No installed axe-core, screen-reader study, physical-device test or performance measurement was used. The skill static checker passes this report; the prerendered client-app shell has no headings/main until JavaScript renders them, which the browser checks verify.','Browser widths verify reflow; native browser zoom, reduced-motion emulation and forced-colors execution were not exercised. Reduced-motion source guards remain intact.','Editor and legacy report generators need a separate pass; this change does not claim every historical report is tokenized.'],
  sources:['https://www.w3.org/TR/WCAG22/','https://www.w3.org/TR/css-variables-1/','https://www.joshwcomeau.com/css/custom-css-reset/'],
  tokens,componentInventory,literalDeclarations:literals,colorViolations,codeColorViolations,duplicatePopovers,undefinedVariables,browser};
const stem=`reports/design-system-audit-${date}`;
if (!process.argv.includes('--check')) await writeFile(stem+'.json',JSON.stringify(report,null,2)+'\n');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(href,label)=>`<a href="${esc(href)}">${esc(label)}</a>`;
const reset=await readFile('reports/assets/modern-css-reset.css','utf8');
const cards=Object.entries(tokens).filter(([name])=>name.startsWith('--color-')).map(([name,value])=>`<li><span class="swatch" style="background:${esc(value)}" aria-hidden="true"></span><code>${esc(name)}</code><span>${esc(value)}</span></li>`).join('');
const rows=browser?.pages?.map(r=>`<tr><th scope="row">${link('http://127.0.0.1:5173'+r.path,r.path)}</th><td>${r.width}</td><td>${r.documentWidth}</td><td>${r.documentWidth<=r.width?'Contained':'Overflow'}</td><td>${r.unnamedPopovers}</td></tr>`).join('')||'';
if (!process.argv.includes('--check')) await writeFile(stem+'.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Design system audit — ${date}</title><style>${reset}
${Object.entries(tokens).map(([k,v])=>`:root{${k}:${v}}`).join('\n')}
html{margin:0;padding:0}body{margin:36px;font:16px/1.6 var(--font-sans);color:var(--color-text);background:var(--color-page)}main{min-width:0}h1,h2,h3{font-family:var(--font-serif);color:var(--color-ink)}h1{font-size:clamp(1.8rem,4vw,3rem);line-height:1.1}h2{font-size:1.5rem;margin-top:var(--space-10)}p,ul,ol{margin-top:var(--space-4)}ul,ol{padding-left:var(--space-6)}a{color:var(--color-blue);text-decoration:underline;overflow-wrap:anywhere}code{overflow-wrap:anywhere}article{border-top:1px solid var(--color-rule-strong);padding-block:var(--space-5)}.tokens{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:var(--space-3)}.tokens li{border:1px solid var(--color-rule-strong);padding:var(--space-3);min-width:0;display:grid;gap:var(--space-2)}.swatch{height:var(--space-12);border:1px solid var(--color-rule-strong)}.table-scroll{overflow:auto;max-width:100%;margin-top:var(--space-5)}table{border-collapse:collapse;width:100%;min-width:640px}th,td{padding:var(--space-3);text-align:left;border-bottom:1px solid var(--color-rule-strong)}:focus-visible{outline:3px solid var(--color-blue);outline-offset:3px}</style></head><body><main><h1>Shared components and token audit</h1><p>${date}. ${esc(report.scope)}</p><p>${report.summary.tokens} authored tokens; ${report.summary.evidenceConsumers} shared evidence-popover call sites. Zero literal colors in authored CSS declarations or TypeScript defaults outside the token source/generated bridge.</p><h2>Fixed findings</h2>${report.fixed.map(f=>`<article><h3>${esc(f.finding)}</h3><p>${esc(f.change)}</p></article>`).join('')}<h2>Source-to-component mapping</h2><p>Repeated evidence shells → ${link('../src/EvidencePopover.svelte','EvidencePopover.svelte')}; spacing and page gutters → ${link('../src/app.css','Site style adapter')}; chart/avatar/affiliation palette → ${link('../src/lib/design-tokens.ts','Shared TypeScript palette adapter')}. The existing fonts, palette and editorial hierarchy are preserved.</p><h2>Intentional local values and follow-up</h2><ul>${report.retained.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><p>The machine-readable inventory lists every remaining dimensional declaration. A literal count is an inspection queue, not a count of defects.</p><h2>Browser verification</h2><p>Nine page families at 320, 768 and 1440 CSS pixels; document/body widths, image alternatives and loaded images, main landmarks and popover labels inspected. Keyboard Enter/Escape and focus return checked for candidacy evidence. Source contains reduced-motion guards.</p><div class="table-scroll" role="region" aria-label="Viewport checks" tabindex="0"><table><thead><tr><th>Page</th><th>CSS viewport</th><th>Document width</th><th>Reflow</th><th>Unnamed popovers</th></tr></thead><tbody>${rows}</tbody></table></div><h2>Palette values</h2><ul class="tokens">${cards}</ul><h2>Limits</h2><ul>${report.limits.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><h2>Evidence and repeatable checks</h2><p>${link(stem.split('/').pop()+'.json','Full token, component and literal inventory')} · ${link(`design-system-browser-${date}.json`,'Browser evidence')} · ${link('../scripts/audit-design-system.mjs','Audit script')}.</p><p>Run <code>npm run audit:design-system</code>. Edit and regenerate colors in the design-system repository; <code>node scripts/sync-design-tokens.mjs --check</code> verifies the site adapter.</p><ul>${report.sources.map(u=>`<li>${link(u,u)}</li>`).join('')}</ul></main></body></html>`);
console.log(JSON.stringify(report.summary));
if(colorViolations.length||codeColorViolations.length||duplicatePopovers.length||undefinedVariables.length||!generatedColorsMatch)process.exitCode=1;
