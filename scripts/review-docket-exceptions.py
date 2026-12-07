#!/usr/bin/env python3
"""Review the frozen exception proposals against hashed cached primary pages. Never apply."""
import hashlib, html, json, re, sys
from collections import Counter
from pathlib import Path
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from enrichment_pipeline import account

class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.skip = 0; self.text = []; self.hrefs = []
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'): self.skip += 1
        if tag == 'a':
            self.hrefs.extend(v for k,v in attrs if k == 'href' and v)
    def handle_endtag(self, tag):
        if tag in ('script', 'style'): self.skip = max(0, self.skip - 1)
    def handle_data(self, data):
        if not self.skip: self.text.append(data)

def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    cache = []
    for path in (ROOT / '.firecrawl/enrichment/cache').glob('*.json'):
        data = json.loads(path.read_text())
        if data.get('bodyFile'): cache.append((path,data))
    reasons = {
      'sara-snow': 'Primary campaign page names Sara Snow and Utah HD29; matching account links appear on that page.',
      'walt-brooks': 'Primary page names Walt Brooks, describes his service as a state representative and publishes his legislative contact; linked account names State Rep 75.',
      'gay-lynn-bennion': 'Primary page names Gay Lynn Bennion, her five years in the legislature and Cottonwood Heights mayoral campaign. HD41 handles are retained as distinct historical campaign accounts.',
      'brad-r-wilson': 'Primary campaign page names Brad Wilson for U.S. Senate; navigation and sameAs links support distinct campaign handles. No inference that the two X handles are interchangeable.',
      'karen-mayne': 'Primary campaign page names Karen Mayne and Utah State Senator District 12, matching the historical candidacy. Retain as historical source endorsement; no claim of current office or activity.',
      'david-c-atkin': 'Primary page identifies David C Atkin and Utah House 21, matching the recorded candidacy.',
      'john-curtis': 'Primary campaign page identifies John Curtis and his U.S. Senate campaign, matching the recorded candidacy.',
      'jordan-daniel-teuscher': 'Primary page identifies Jordan Teuscher and Utah House District 44. Only explicit account links are recommended; embedded feed items are excluded.',
      'miles-pomeroy': 'Primary page names Miles Pomeroy for State Treasurer and Utah Forward Party, matching an existing recorded office.',
      'oran-stainbrook': 'Primary page names Oran Stainbrook and District 26 State Senate 2024, matching the recorded candidacy.',
      'daniel-craig-friend': 'Primary campaign page identifies Daniel Friend and Utah House District 62, matching the recorded candidacy.'
    }
    holds = {
      'stephen-l-whyte': 'Page names Stephen Whyte and calls him a representative, but the reviewed homepage lacks district context. Corroborate HD63 before approval.',
      'stephen-otterstrom': 'Page names Stephen Otterstrom and SLC but the reviewed homepage does not establish House District 21. Corroborate office and identity before approval.',
      'travis-hysell': 'Campaign page identity and House District 55 match, but the anchor says TikTok while the destination is YouTube. Independently corroborate destination ownership.',
      'kyle-w-erb': 'Current professional page identifies Kyle Erb in Salt Lake County, without Senate District 10 or a political biography. Historical identity continuity remains unproven.',
      'cheryl-nunn': 'Cached page mixes political material with unrelated spam. Its six social links require an archived clean campaign page or independent primary corroboration.'
    }
    rows=[]; batches=[]
    for number in (1,2,3):
        path=ROOT / f'reports/people-enrichment-exceptions/exception-batch-{number:02}.json'
        batch=json.loads(path.read_text()); batches.append({'path':str(path.relative_to(ROOT)), 'sha256':digest(path), 'contentHash':batch['contentHash']})
        for proposal in batch['proposals']:
            candidates=[(p,d) for p,d in cache if proposal['sourceUrl'] in (d.get('url'),d.get('finalUrl'))]
            assert candidates, proposal['sourceUrl']
            metadata_path,meta=candidates[0]; body=ROOT / meta['bodyFile']; assert digest(body)==meta['contentHash']
            raw=body.read_text(); page=Page(); page.feed(raw); text=re.sub(r'\s+',' ',' '.join(page.text)).strip()
            links=[]
            for href in page.hrefs:
                a=account(href)
                if a and a['url'].lower()==proposal['url'].lower(): links.append(href)
            # sameAs may be represented in JSON-LD rather than an anchor.
            jsonld=[]
            for block in re.findall(r'<script\b[^>]*type=[\"\']application/ld\+json[\"\'][^>]*>(.*?)</script>',raw,re.S|re.I):
                try:
                    def walk(value):
                        if isinstance(value,dict):
                            for k,v in value.items():
                                if k=='sameAs':
                                    for u in (v if isinstance(v,list) else [v]):
                                        a=account(u) if isinstance(u,str) else None
                                        if a and a['url'].lower()==proposal['url'].lower():jsonld.append(u)
                                else:walk(v)
                        elif isinstance(value,list):
                            for item in value:walk(item)
                    walk(json.loads(block))
                except (ValueError,TypeError): pass
            pid=proposal['personId']; decision='recommend_for_approval'; reason=reasons.get(pid)
            if pid in holds: decision='hold'; reason=holds[pid]
            if pid=='jordan-daniel-teuscher' and re.fullmatch(r'https://facebook.com/\d+',proposal['url']):
                decision='exclude'; reason='Numeric Facebook link occurs in an embedded feed, not the explicit social-account controls; one anchor names Luke Searle. Treat as a feed item, not an owned account.'
            assert reason,pid
            if decision=='recommend_for_approval' and not (links or jsonld):
                decision='hold'; reason='Canonical destination could not be reproduced from a cached anchor or JSON-LD sameAs; inspect raw evidence before approval.'
            pattern={'sara-snow':r"I'm Sara Snow.{0,90}",'jordan-daniel-teuscher':r'Jordan Teuscher.{0,75}','john-curtis':r'.{0,35}Senat.{0,100}'}.get(pid,r'.{0,35}(?:District|Senate|Treasurer|Mayor|representative).{0,110}')
            snippets=[m.group() for m in re.finditer(pattern,text,re.I)][:3]
            rows.append({**proposal,'originalBatch':batch['id'],'reviewedOn':'2026-12-04','recommendation':decision,'reviewReason':reason,'cachedEvidence':{'metadata':str(metadata_path.relative_to(ROOT)),'body':meta['bodyFile'],'sha256':meta['contentHash'],'finalUrl':meta['finalUrl'],'fetchedAt':meta['fetchedAt'],'matchingAnchors':sorted(set(links)),'matchingSameAs':sorted(set(jsonld)),'context':snippets or [text[:450]]},'approvalStatus':'not_approved','applied':False})
    counts=dict(Counter(r['recommendation'] for r in rows)); assert len(rows)==47
    result={'reviewedOn':'2026-12-04','scope':'All 47 frozen person-account exception proposals. Cached source endorsement only; no assertion of live account availability or activity. Historical group means earlier filing year, not inactive person.','originalBatches':batches,'counts':counts,'networkRequests':0,'productionChanges':0,'proposals':rows}
    approval={'id':'account-proposals-recommended-2026-12-04','status':'pending_user_approval','proposals':[r for r in rows if r['recommendation']=='recommend_for_approval']}
    approval['contentHash']=hashlib.sha256(json.dumps(approval,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
    (ROOT/'reports/account-proposals-recommended-2026-12-04.json').write_text(json.dumps(approval,indent=2)+'\n')
    result['recommendedManifest']={'path':'reports/account-proposals-recommended-2026-12-04.json','contentHash':approval['contentHash']}
    target=ROOT/'reports/account-proposal-review-2026-12-04.json'; target.write_text(json.dumps(result,indent=2)+'\n')
    esc=lambda x:html.escape(str(x),quote=True)
    link=lambda u,t:f'<a href="{esc(u)}">{esc(t)}</a>'
    cards=[]
    for r in rows:
        cards.append(f'<article><h3>{link(r["entityUrl"],r["name"])} · {esc(r["platform"])}</h3><p><strong>{esc(r["recommendation"].replace("_"," "))}</strong> — {esc(r["reviewReason"])}</p><p>{link(r["url"],r["url"])} · {link(r["sourceUrl"],"Primary evidence")} · {esc(r["originalBatch"])}, {esc(r["reviewId"])}</p><p>Source retrieved {esc(r["cachedEvidence"]["fetchedAt"])}. {esc(" / ".join(r["cachedEvidence"]["context"]))}</p></article>')
    report='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Account proposal review — December 4, 2026</title><style>body{margin:3rem;font:16px/1.5 system-ui;color:#182b32;max-width:75rem}article{border-top:1px solid #bbb;padding:1rem 0}a{overflow-wrap:anywhere}h3{margin-bottom:.3rem}</style><body><h1>Review of all 47 account proposals</h1><p>'+esc(f'{counts.get("recommend_for_approval",0)} recommended for approval · {counts.get("hold",0)} held · {counts.get("exclude",0)} excluded')+'</p><p>Recommendations are pending your explicit approval of the exact accounts. No production changes. Original batches remain unchanged. Source endorsement is distinct from current account activity or live availability.</p><p>'+link(target.name,'Machine-readable review with cached evidence hashes')+' · '+link('account-proposals-recommended-2026-12-04.json','Exact 31-account approval manifest')+'</p>'+''.join(cards)+'</body></html>'
    (ROOT/'reports/account-proposal-review-2026-12-04.html').write_text(report)
    print(json.dumps(counts))
if __name__=='__main__': main()
