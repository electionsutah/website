"""Apply reviewed, hash-pinned 2026 certification evidence after source deduplication.

Stable API contest/option IDs and source URLs remain intact for filing matching.
Certification URLs are additional, claim-specific evidence. Preserve pre-overlay
publication fields so API labels/counts and certified document claims coexist.
"""
import copy
import json
from pathlib import Path
import re
from result_contract import validate_contest

ROOT=Path(__file__).resolve().parents[1]
LEDGER=ROOT/'src/data/2026-certified-results.json'


def key(value):return re.sub(r'[^a-z0-9]', '', value.lower())


def office_key(value):
    value=re.sub(r'^(?:REP|DEM)\s+', '', value, flags=re.I)
    value=re.sub(r'^(?:Republican|Democratic)(?: Candidate)? [Ff]or (Senate|House)', r'State \1', value, flags=re.I)
    value=re.sub(r'\s*\((?:REP|DEM|Multi-County)\)', '', value, flags=re.I)
    value=re.sub(r'Utah (Senate|House)', r'State \1', value, flags=re.I)
    value=re.sub(r'State Board of Education', 'State School Board', value, flags=re.I)
    return key(value)


def matches(row, contest, numeric=True):
    if numeric and contest.get('county'):return False
    heading=row['heading']
    if 'Court' in heading:
        judge=re.split(r' (?:Supreme Court|Court of Appeals|\d+(?:st|nd|rd|th) District)',heading)[0]
        return not contest.get('county') and key(judge) in key(contest.get('rawName',contest['name']))
    return office_key(heading)==office_key(contest['name']) and (not row.get('party') or key(row['party'])==key(contest.get('party','')))


def evidence(doc,row,scope):
    return dict(source=doc['source'],sourceSha256=doc['sourceSha256'],sourcePage=row['page'],
                certifiedOn=doc['certifiedOn'],scope=scope,sourceHeading=row['heading'])


def apply_certifications(contests,stage):
    """Return fresh copies; fail closed on ambiguous contests or ballot options."""
    doc=next(d for d in json.loads(LEDGER.read_text())['documents'] if d['stage']==stage)
    output=copy.deepcopy(contests)
    for contest in output:
        if contest.get('year',2026)!=2026:continue
        if 'uncertifiedPublication' in contest:
            contest.update(copy.deepcopy(contest.pop('uncertifiedPublication')))
        for name in ['certification','outcomeEvidence']:contest.pop(name,None)
    def retain(contest):
        if 'uncertifiedPublication' not in contest:
            contest['uncertifiedPublication']={k:copy.deepcopy(contest.get(k)) for k in ['options','total','counties','official']}
            contest['uncertifiedPublication'].update(source=contest['source'],asOf=contest.get('asOf',''))
    for row in doc['contests']:
        candidates=[c for c in output if c.get('year',2026)==2026 and matches(row,c)]
        assert len(candidates)==1,(stage,row['heading'],'ambiguous/missing certified contest')
        contest=candidates[0];retain(contest)
        options={key(o['name']):o for o in contest['options']}
        assert len(options)==len(contest['options'])
        assert set(options)=={key(o['name']) for o in row['options']},(stage,row['heading'],'ballot options differ')
        for option in row['options']:
            target=options[key(option['name'])]
            target['votes']=option['votes']
            # Preserve imported name and named affiliation; ledger retains document spelling.
        contest['total']=row['total'];contest['official']=True
        contest['certification']=evidence(doc,row,'State-certified vote totals and county breakdowns; no winner inferred.')
        assert len({tuple(sorted(o['counties'])) for o in row['options']})==1, (stage,row['heading'],'incomplete county cells')
        counties=sorted({county for o in row['options'] for county in o['counties']})
        contest['counties']=[]
        for county in counties:
            opts=[dict(id=options[key(o['name'])]['id'],name=options[key(o['name'])]['name'],party=options[key(o['name'])].get('party',''),
                       votes=o['counties'][county]['votes'],winner=None) for o in row['options']]
            contest['counties'].append(dict(id=re.sub(r'[^a-z0-9]+','-',county.lower()).strip('-')+'-ut',
                total=sum(o['votes'] for o in opts),options=opts,reporting=None))
        contest['options'].sort(key=lambda o:-o['votes'])
        validate_contest(contest)
    for row in doc['winnerSummaries']:
        lookup=dict(row)
        if stage=='general':lookup.pop('party',None)
        candidates=[c for c in output if c.get('year',2026)==2026 and matches(lookup,c,False)]
        assert len(candidates)==1,(stage,row,'ambiguous/missing winner contest')
        contest=candidates[0]
        winners=[o for o in contest['options'] if key(o['name'])==key(row['name'])]
        assert len(winners)==1,(row,'ambiguous/missing winner option')
        assert key(winners[0].get('party',''))==key(row['party']),(row,'conflicting affiliation')
        retain(contest)
        # Explicit winner in the document, not inferred from vote rank or certification.
        for option in contest['options']:option['winner']=option['id']==winners[0]['id']
        contest['outcomeEvidence']=dict(evidence(doc,row,row['scope']),sourceName=row['name'],sourceParty=row['party'])
    return output
