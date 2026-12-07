#!/usr/bin/env python3
"""Extract ruled PDF tables (not OCR) into a hash-pinned review ledger.
Run with uv run --with pdfplumber python scripts/extract-2026-certifications.py.
PDFs must already exist in .firecrawl/certified-2026/. No production writes.
"""
import hashlib
import json
from pathlib import Path
import re
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT/'.firecrawl/certified-2026'
URLS = {
    'general': 'https://vote.utah.gov/wp-content/uploads/2026/11/2026-General-Election-State-Canvass-Certification.pdf',
    'primary': 'https://vote.utah.gov/wp-content/uploads/2026/11/2026-Primary-Election-Results-Certification.pdf',
}

def clean(x): return re.sub(r'\s+', ' ', x or '').strip()
def number(x):
    assert re.fullmatch(r'[\d,]+', x or ''), x
    return int(x.replace(',', ''))

def extract(stage):
    pdf_path = CACHE/f'{stage}.pdf'
    document = dict(stage=stage, source=URLS[stage], sourceSha256=hashlib.sha256(pdf_path.read_bytes()).hexdigest(),
                    certifiedOn='2026-11-23' if stage=='general' else '2026-07-20', contests=[], winnerSummaries=[])
    with pdfplumber.open(pdf_path) as pdf:
        if stage=='general':
            table=pdf.pages[3].extract_tables()[0]
            rows={}
            for name,active,ballots,turnout in table[1:-1]:
                row=dict(activeRegistered=number(active),ballotsCast=number(ballots),turnoutPercent=float(turnout.rstrip('%')))
                assert abs(row['ballotsCast']/row['activeRegistered']*100-row['turnoutPercent'])<.011
                rows[name.rstrip('*').lower().replace(' ','-')]=row
            state=rows.pop('total')
            assert len(rows)==29
            for field in ['activeRegistered','ballotsCast']:assert sum(r[field] for r in rows.values())==state[field]
            document['turnout']=dict(election='2026 General Election',electionDate='2026-11-03',certifiedOn=document['certifiedOn'],
                sourceUrl=document['source'],sourceSha256=document['sourceSha256'],sourcePage=4,
                denominator='Active registered voters as of October 30, 2026, in the certified canvass',
                notes=[clean(table[-1][0]),'The auditor letter on page 32 explains that Wasatch County used 21,953 active voters as of November 1; the statewide canvass uses 21,985 as of October 30.'],
                state=state,counties=rows)
        for index in range(4 if stage=='general' else 3, 28 if stage=='general' else 7):
            tables=pdf.pages[index].extract_tables()
            assert len(tables)==1, (stage,index+1)
            table=tables[0]
            first_county=next(i for i,r in enumerate(table) if r[0]=='Beaver County')
            total_index=next(i for i,r in enumerate(table) if clean(r[0])=='Total Votes Cast Per Candidate')
            totals=table[total_index]
            final=table[-1]
            assert clean(final[0])=='Total Votes Cast in Contest'
            county_rows=table[first_county:total_index]
            assert len(county_rows)==29
            heading=''
            for col in range(1,len(totals)):
                if table[0][col]:
                    heading=clean(table[0][col])
                    document['contests'].append(dict(heading=heading,page=index+1,options=[],total=None))
                contest=document['contests'][-1]
                if stage=='primary':
                    name=clean(table[2][col]);party=clean(table[1][col]) or contest.get('party','')
                    contest['party']=party
                elif index<19:
                    label=table[1][col].split('\n');party=label[-1];name=clean(' '.join(label[:-1]))
                else:
                    name=clean(table[1][col]);party=''
                option=dict(name=name,party=party,sourceColumn=col,sourceValue=totals[col],votes=number(totals[col]),
                            counties={r[0]:dict(sourceValue=r[col],votes=number(r[col])) for r in county_rows if r[col] not in ['',None]})
                assert sum(r['votes'] for r in option['counties'].values())==option['votes'], (stage,index+1,name)
                contest['options'].append(option)
                if final[col] is not None:
                    assert contest['total'] is None
                    contest['total']=number(final[col])
            for contest in (c for c in document['contests'] if c['page']==index+1):
                assert sum(o['votes'] for o in contest['options'])==contest['total'],contest
        for index in (range(28,31) if stage=='general' else [7]):
            for table in pdf.pages[index].extract_tables():
                for row in table:
                    if len(row)==3 and re.match(r'^(?:U.S. House|Utah (?:House|Senate)|State Board of Education) District \d',row[0] or '') and row[1] and row[2]:
                        document['winnerSummaries'].append(dict(heading=clean(row[0]),party=clean(row[1]),name=clean(row[2]),page=index+1,
                            scope='County-certified winner reported for information only; vote counts are not supplied.'))
    return document

if __name__=='__main__':
    data=dict(version=1,reviewedOn='2026-12-07',documents=[extract(s) for s in ['general','primary']])
    output=CACHE/'extracted.json';output.write_text(json.dumps(data,indent=2)+'\n')
    for d in data['documents']:print(d['stage'],len(d['contests']),'numeric contests;',sum(len(c['options']) for c in d['contests']),'options;',len(d['winnerSummaries']),'winner summaries')
