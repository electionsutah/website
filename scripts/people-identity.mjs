import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const registryFile = new URL('../src/data/identity/people.json', import.meta.url);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function validatePeopleIdentity(registry, people, { allowNew = false } = {}) {
  const slugs = new Set(people.map(person => person.id));
  if (slugs.size !== people.length) throw new Error('Duplicate person slugs');
  const ids = new Set();
  const previousSlugs = new Set();
  const sourceIds = new Set();
  for (const [slug, entry] of Object.entries(registry)) {
    if (!slugs.has(slug)) throw new Error(`Registry slug is no longer present: ${slug}. Review the identity mapping before assigning new IDs.`);
    if (!uuid.test(entry.id) || ids.has(entry.id)) throw new Error(`Invalid or duplicate UUID for ${slug}`);
    ids.add(entry.id);
    for (const retiredId of entry.retiredIds ?? []) {
      if (!uuid.test(retiredId) || ids.has(retiredId)) throw new Error(`Invalid or duplicate retired UUID for ${slug}`);
      ids.add(retiredId);
    }
    for (const mapping of entry.sourceIds ?? []) {
      const { source, id, evidence } = mapping;
      const key = JSON.stringify([source, id]);
      if (!source?.trim() || !id?.trim() || !/^https?:\/\/[^\s]+$/i.test(evidence) || sourceIds.has(key)) {
        throw new Error(`Invalid or conflicting source ID for ${slug}`);
      }
      sourceIds.add(key);
    }
    for (const previousSlug of entry.previousSlugs ?? []) {
      if (!/^[a-z0-9-]+$/.test(previousSlug) || slugs.has(previousSlug) || previousSlugs.has(previousSlug)) {
        throw new Error(`Invalid or conflicting previous slug: ${previousSlug}`);
      }
      previousSlugs.add(previousSlug);
    }
  }
  const missing = [...slugs].filter(slug => !Object.hasOwn(registry, slug));
  if (missing.length && !allowNew) throw new Error(`Missing permanent IDs for ${missing.join(', ')}. Review and run npm run identity:people:add.`);
  return missing;
}

export function updatePeopleIdentity(registry, people, command, args = []) {
  const [first, second, third, fourth] = args;
  const entries = structuredClone(registry);
  const currentSlugs = new Set(people.map(person => person.id));
  if (command === 'add' && args.length <= 1) {
    const missing = validatePeopleIdentity(entries, people, { allowNew: true });
    if (first && !missing.includes(first)) throw new Error(`Not an unregistered current person: ${first}`);
    for (const slug of first ? [first] : missing) entries[slug] = { id: randomUUID() };
  } else if (command === 'rename' && args.length === 2) {
    if (!Object.hasOwn(entries, first) || Object.hasOwn(entries, second) || !currentSlugs.has(second)) {
      throw new Error('Rename requires a registered old slug and an unregistered current slug');
    }
    const entry = entries[first];
    entries[second] = {
      ...entry,
      previousSlugs: [...(entry.previousSlugs ?? []).filter(slug => slug !== second), first]
    };
    delete entries[first];
  } else if (command === 'merge' && args.length === 2) {
    if (first === second || !Object.hasOwn(entries, first) || !Object.hasOwn(entries, second)) {
      throw new Error('Merge requires distinct registered slugs');
    }
    const retired = entries[first];
    const survivor = entries[second];
    entries[second] = {
      ...survivor,
      previousSlugs: [...(survivor.previousSlugs ?? []), first, ...(retired.previousSlugs ?? [])],
      retiredIds: [...(survivor.retiredIds ?? []), retired.id, ...(retired.retiredIds ?? [])],
      sourceIds: [...(survivor.sourceIds ?? []), ...(retired.sourceIds ?? [])]
    };
    delete entries[first];
  } else if (command === 'link-source' && args.length === 4 && Object.hasOwn(entries, first)) {
    const entry = entries[first];
    entry.sourceIds = [...(entry.sourceIds ?? []), { source: second, id: third, evidence: fourth }];
  } else if (command !== 'check' || args.length) {
    throw new Error('Usage: check | add [slug] | rename OLD NEW | merge RETIRED SURVIVOR | link-source SLUG SOURCE ID EVIDENCE_URL');
  }
  validatePeopleIdentity(entries, people, { allowNew: command !== 'check' });
  return entries;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command = 'add', ...args] = process.argv.slice(2);
  const server = await createServer({ configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false, ws: false } });
  const lockFile = new URL('./people.json.lock', registryFile);
  try {
    const { people } = await server.ssrLoadModule('/src/lib/entities.ts');
    await writeFile(lockFile, '', { flag: 'wx' });
    try {
      const registry = JSON.parse(await readFile(registryFile, 'utf8'));
      const entries = updatePeopleIdentity(registry, people, command, args);
      if (JSON.stringify(entries) !== JSON.stringify(registry)) {
        const rows = Object.keys(entries).sort().map(slug => `  ${JSON.stringify(slug)}: ${JSON.stringify(entries[slug])}`);
        await writeFile(lockFile, `{\n${rows.join(',\n')}\n}\n`);
        await rename(lockFile, registryFile);
      } else {
        await rm(lockFile);
      }
    } catch (error) {
      await rm(lockFile, { force: true });
      throw error;
    }
    console.log(`People identity registry: ${command} complete`);
  } finally {
    await server.close();
  }
}
