// Read-only reconciliation: immutable approval manifests and application audits
// are retained. No proposal is approved and no production link is changed.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const source = await read('src/data/person-link-enrichment.json');
const sets = ['people-enrichment-review', 'people-enrichment-next-200-review'];
const server = await createServer({ configFile:false, logLevel:'error', server:{middlewareMode:true,hmr:false,ws:false} });
try {
  const { peopleById } = await server.ssrLoadModule('/src/lib/entities.ts');
  const { resolveEntityLinks } = await server.ssrLoadModule('/src/lib/entity-links.ts');
  const canonical = url => resolveEntityLinks([{url}])[0]?.url ?? url;
  const batches = [];
  for (const prefix of sets) {
    const index = await read(`reports/${prefix}.json`);
    for (const summary of index.batches) {
      const manifestPath = `reports/${prefix}/${summary.id}.json`;
      const manifest = await read(manifestPath);
      const { contentHash, ...payload } = manifest;
      if (hash(payload)!==contentHash) throw Error(`Changed manifest: ${manifestPath}`);
      const auditPath = `reports/${summary.applicationReport}`;
      const audit = await read(auditPath);
      if (audit.contentHash!==contentHash || !audit.approval) throw Error(`Approval mismatch: ${auditPath}`);
      const accounts = audit.applied.map(account => ({ ...account,
        recorded: (source[account.personId]?.links ?? []).some(link => canonical(link.url)===canonical(account.url)),
        resolved: (peopleById.get(account.personId)?.links ?? []).some(link => canonical(link.url)===canonical(account.url)) }));
      batches.push({ id:summary.id, manifest:manifestPath, audit:auditPath, contentHash,
        status:'applied', applied:accounts.length, excluded:audit.excluded.length, exclusions:audit.excluded.map(account => ({...account, resolved:(peopleById.get(account.personId)?.links ?? []).some(link=>canonical(link.url)===canonical(account.url))})), accounts });
    }
  }
  if (batches.some(batch=>batch.exclusions.some(account=>account.resolved))) throw Error('An excluded account is currently resolved; review its subsequent approval history');
  const exceptions = await read('reports/people-enrichment-exceptions/ledger.json');
  for (const batch of exceptions.reviewBatches) {
    const { contentHash, ...payload } = await read(`reports/people-enrichment-exceptions/${batch.id}.json`);
    if (hash(payload)!==contentHash || contentHash!==batch.contentHash) throw Error(`Changed exception manifest: ${batch.id}`);
  }
  const report = { reconciledOn:'2026-12-04', productionChanges:0, batches,
    totals:{ approvedBatches:batches.length, appliedAccounts:batches.reduce((n,b)=>n+b.applied,0), excludedAccounts:batches.reduce((n,b)=>n+b.excluded,0),
      recordedAccounts:batches.flatMap(b=>b.accounts).filter(a=>a.recorded).length,
      resolvedAccounts:batches.flatMap(b=>b.accounts).filter(a=>a.resolved).length },
    exceptions:{ total:exceptions.total, counts:exceptions.counts, batches:exceptions.reviewBatches.map(batch=>({...batch,status:'pending_explicit_batch_approval',manifest:`reports/people-enrichment-exceptions/${batch.id}.json`})) },
    caveat:'Older pending status text is a discovery snapshot, not a new approval request. Applied batches are reconciled against their immutable hashes and explicit application audits. Editorial clears and exclusions are preserved; unresolved accounts are not reapplied.' };
  await writeFile('reports/enrichment-reconciliation-2026-12-04.json', JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report.totals));
  console.log('Recorded/resolved exceptions:', JSON.stringify(batches.flatMap(b=>b.accounts).filter(a=>!a.recorded||!a.resolved)));
} finally { await server.close(); }
