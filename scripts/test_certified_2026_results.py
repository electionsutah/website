"""Offline coverage, identity and authority regression checks for 2026 canvasses."""
import copy
import json
from pathlib import Path
import unittest
from certified_2026_results import apply_certifications, LEDGER, ROOT


class CertificationTests(unittest.TestCase):
    def test_turnout_preserves_prior_cycle_and_source_denominator(self):
        turnout=json.loads((ROOT/'src/data/voter-participation.json').read_text())
        prior=json.loads((ROOT/'src/data/history/2024-voter-participation.json').read_text())
        self.assertEqual(prior['electionDate'],'2024-11-05')
        self.assertEqual(turnout['electionDate'],'2026-11-03')
        self.assertEqual(turnout['sourcePage'],4)
        self.assertEqual(len(turnout['counties']),29)
        for field in ['activeRegistered','ballotsCast']:
            self.assertEqual(sum(c[field] for c in turnout['counties'].values()),turnout['state'][field])
        self.assertEqual(turnout['state']['ballotsCast'],1058813)
        self.assertEqual(turnout['counties']['wasatch']['activeRegistered'],21985)
        self.assertIn('21,953',' '.join(turnout['notes']))

    def snapshot(self,stage):
        return json.loads((ROOT/f'public/data/results/2026-{stage}.json').read_text())

    def test_complete_document_cells_reconcile(self):
        documents=json.loads(LEDGER.read_text())['documents']
        self.assertEqual([(d['stage'],len(d['contests']),sum(len(c['options']) for c in d['contests']),len(d['winnerSummaries'])) for d in documents],
                         [('general',62,140,73),('primary',11,23,16)])
        for doc in documents:
            self.assertEqual(len(doc['sourceSha256']),64)
            for c in doc['contests']:
                self.assertEqual(c['total'],sum(o['votes'] for o in c['options']))
                for o in c['options']:
                    self.assertEqual(o['votes'],int(o['sourceValue'].replace(',','')))
                    self.assertEqual(o['votes'],sum(r['votes'] for r in o['counties'].values()))

    def test_replay_is_idempotent_and_preserves_ids_and_publications(self):
        for stage,numeric,winners in [('general',62,73),('primary',11,16)]:
            before=self.snapshot(stage)['contests']
            after=apply_certifications(before,stage)
            self.assertEqual(after,apply_certifications(after,stage))
            self.assertEqual([c['id'] for c in before],[c['id'] for c in after])
            self.assertEqual(sum('certification' in c for c in after),numeric)
            self.assertEqual(sum('outcomeEvidence' in c for c in after),winners)
            for c in after:
                if 'certification' in c:
                    self.assertTrue(c['official'])
                    self.assertTrue(c['countyTotalsReconcile'])
                if 'outcomeEvidence' in c:
                    self.assertEqual(c['official'],c['uncertifiedPublication']['official'])
                    self.assertEqual([o['votes'] for o in c['options']],[o['votes'] for o in c['uncertifiedPublication']['options']])
                    self.assertEqual(sum(o['winner'] is True for o in c['options']),1)
            self.assertFalse(self.snapshot(stage)['official'],'Mixed-authority datasets must not be blanket certified')

    def test_certified_counts_survive_stale_api_and_preserve_original_value(self):
        contests=self.snapshot('primary')['contests']
        target=next(c for c in contests if 'certification' in c)
        raw=target.pop('uncertifiedPublication');target.update(copy.deepcopy(raw));target.pop('certification')
        target['options'][0]['votes']+=7;target['total']+=7
        option_id=target['options'][0]['id'];bad=target['options'][0]['votes']
        after=next(c for c in apply_certifications(contests,'primary') if c['id']==target['id'])
        self.assertEqual(next(o['votes'] for o in after['options'] if o['id']==option_id),bad-7)
        self.assertEqual(next(o['votes'] for o in after['uncertifiedPublication']['options'] if o['id']==option_id),bad)

    def test_ambiguous_or_incomplete_ballot_fails_closed(self):
        for mutation in ['duplicate','missing-option']:
            contests=self.snapshot('primary')['contests']
            target=next(c for c in contests if 'certification' in c)
            if mutation=='duplicate':contests.append(copy.deepcopy(target))
            else:target['uncertifiedPublication']['options'].pop()
            with self.assertRaises(AssertionError):apply_certifications(contests,'primary')


if __name__=='__main__':unittest.main()
