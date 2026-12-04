"""Normalize explicitly reviewed document cells; never derive votes from OCR.

The committed cell ledger pins each source PDF hash, original numeric value,
page, column, office and name. Totals are sums of published candidate cells,
not turnout or independently published contest totals. No winners are inferred.
"""
from collections import defaultdict
import json
from pathlib import Path
import re

from result_contract import validate_contest
ROOT = Path(__file__).resolve().parents[1]


def reviewed_document_sources():
    cells = json.loads((ROOT/'src/data/history/reviewed-general-vote-cells.json').read_text())
    groups = defaultdict(list)
    locations = set()
    for cell in cells:
        location = (cell['year'], cell['page'], cell['sourceColumn'])
        assert location not in locations, location
        locations.add(location)
        assert len(cell['sourceSha256']) == 64 and cell['page'] > 0
        assert re.fullmatch(r'[\d,]+', cell['sourceValue'])
        assert cell['votes'] == int(cell['sourceValue'].replace(',', ''))
        groups[cell['year'], cell['office']].append(cell)
    output = []
    for (year, office), rows in groups.items():
        cid = f'{year}-general-reviewed-'+re.sub(r'[^a-z0-9]+', '-', office.lower()).strip('-')
        total = sum(row['votes'] for row in rows)
        options = [dict(id=f'{cid}-{i}', name=r['name'], party=r['party'], votes=r['votes'], winner=None,
                        sourceName=r['name'], sourcePage=r['page'], sourceColumn=r['sourceColumn'],
                        sourceValue=r['sourceValue'], **({'sourcePercent': r['sourcePercent']} if 'sourcePercent' in r else {}))
                   for i, r in enumerate(rows)]
        discrepancies = [dict(name=r['name'], sourcePercent=r['sourcePercent'], votes=r['votes'])
                         for r in rows if total and 'sourcePercent' in r
                         and abs(100*r['votes']/total-float(r['sourcePercent'].rstrip('%'))) > .16]
        contest = dict(id=cid, name=office, year=year, electionType='general',
                       electionDate={2000:'2000-11-07',2002:'2002-11-05',2004:'2004-11-02',2006:'2006-11-07'}[year],
                       category='School board' if office.startswith('State School Board') else 'State Senate' if office.startswith('State Senate') else 'State House',
                       kind='candidate', county=None, city='', seats=1, party='', total=total,
                       totalBasis='sum of published candidate totals', options=options, counties=[], reporting=None,
                       source=rows[0]['source'], sourcePage=min(r['page'] for r in rows),
                       sourcePages=sorted({r['page'] for r in rows}), sourceSha256=rows[0]['sourceSha256'],
                       reviewedSelection=True, reviewedOn='2026-12-04', official=True, asOf='',
                       coverage='Complete candidate columns for this named contest; remaining document coverage is partial.')
        if discrepancies:
            contest['sourcePercentDiscrepancies'] = discrepancies
        output.append(validate_contest(contest))
    return output
