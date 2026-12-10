import assert from 'node:assert/strict';
import { test } from 'node:test';
import { updatePeopleIdentity, validatePeopleIdentity } from './people-identity.mjs';

const first = 'b83d9a2c-4caa-4f24-8cee-69580ecc1c3c';
const second = 'f060aab9-76eb-4687-9e69-f34e6e285f34';
const people = (...ids) => ids.map(id => ({ id }));

test('assigns a UUID once and preserves existing IDs on rerun', () => {
  const current = people('alice', 'bob');
  const original = { alice: { id: first } };
  const assigned = updatePeopleIdentity(original, current, 'add');
  assert.equal(assigned.alice.id, first);
  assert.notEqual(assigned.bob.id, first);
  assert.deepEqual(updatePeopleIdentity(assigned, current, 'add'), assigned);
  assert.deepEqual(validatePeopleIdentity(assigned, current), []);
  assert.deepEqual(original, { alice: { id: first } });
});

test('requires explicit rename when a registered slug disappears', () => {
  const original = { alice: { id: first, previousSlugs: ['alice-jones'] } };
  const current = people('alice-smith');
  assert.throws(() => updatePeopleIdentity(original, current, 'add'), /no longer present/);
  assert.deepEqual(updatePeopleIdentity(original, current, 'rename', ['alice', 'alice-smith']), {
    'alice-smith': { id: first, previousSlugs: ['alice-jones', 'alice'] }
  });
});

test('preserves retired IDs, slugs, and source mappings through a merge', () => {
  const current = people('alice');
  const mapping = { source: 'utah-filings', id: '123', evidence: 'https://example.org/record/123' };
  const original = {
    alice: { id: first },
    duplicate: { id: second, previousSlugs: ['prior-duplicate'], sourceIds: [mapping] }
  };
  assert.throws(() => updatePeopleIdentity(original, people('alice', 'duplicate'), 'merge', ['duplicate', 'alice']), /conflicting previous slug/);
  const merged = updatePeopleIdentity(original, current, 'merge', ['duplicate', 'alice']);
  assert.deepEqual(merged.alice, {
    id: first, retiredIds: [second], previousSlugs: ['duplicate', 'prior-duplicate'], sourceIds: [mapping]
  });
  assert.throws(() => validatePeopleIdentity({ ...merged, bob: { id: second } }, people('alice', 'bob')), /duplicate UUID/);
});

test('rejects duplicate external mappings and missing IDs', () => {
  const current = people('alice', 'bob');
  const original = { alice: { id: first }, bob: { id: second } };
  const evidence = 'https://example.org/record/123';
  const linked = updatePeopleIdentity(original, current, 'link-source', ['alice', 'utah-filings', '123', evidence]);
  assert.throws(() => updatePeopleIdentity(linked, current, 'link-source', ['bob', 'utah-filings', '123', evidence]), /conflicting source ID/);
  assert.throws(() => updatePeopleIdentity({ alice: { id: first } }, current, 'check'), /Missing permanent IDs/);
});
