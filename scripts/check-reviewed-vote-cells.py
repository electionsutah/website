#!/usr/bin/env python3
"""Verify reviewed numeric cells against cached hash-pinned PDF text positions.

sourceColumn counts the nonempty numeric cells in the printed total row from
left to right (including turnout cells), rather than physical blank columns.
No network requests or production writes are made.
"""
import hashlib
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
rows = json.loads((ROOT/'src/data/history/reviewed-general-vote-cells.json').read_text())
checked = 0
for year in sorted({r['year'] for r in rows}):
    pdf = ROOT/f'.firecrawl/pre2017/{year}Gen.pdf'
    assert pdf.exists(), f'Missing source PDF: {pdf}'
    digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
    pages = ET.parse(pdf.with_suffix('.bbox.html')).getroot().findall('.//{*}page')
    for row in (r for r in rows if r['year']==year):
        assert row['sourceSha256']==digest, (year, 'source PDF changed')
        words = pages[row['page']-1].findall('.//{*}word')
        cells = sorted((w for w in words if abs(float(w.attrib['yMin'])-row['sourceTotalY'])<1
                        and re.fullmatch(r'[\d,]+(?:\.\d+)?%?', w.text or '')),
                       key=lambda w: float(w.attrib['xMin']))
        value = cells[row['sourceColumn']-1].text
        assert value==row['sourceValue'], (row, value)
        assert row['votes']==int(value.replace(',', ''))
        checked += 1
print(f'{checked} reviewed numeric cells match cached PDF hashes, pages and total-row positions.')
