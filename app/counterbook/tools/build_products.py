"""Turns tools/products_viavac.txt into src/data/generated/products.json: [name, antigens, sold now, deliverable, from age, until age]."""
import json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
CODE = {'D': ['D'], 'T': ['T'], 'P': ['P'], 'Polio': ['IPV'], 'Hib': ['Hib'], 'HBV': ['HBV'], 'HAV': ['HAV'], 'Va': ['VZV'], 'HPV': ['HPV'], 'FSME': ['TBE'], 'Influenza': ['FLU'], 'Covid': ['COV'],
        'MCV-B': ['MenB'], 'MCV-C': ['MenC'], 'PCV23': ['PPV23'], 'PCV': ['PCV'], 'RSV': ['RSV'], 'Herpes Zoster': ['ZOS']}
# Whole combinations that cannot be split at the hyphen, and products that need a closer look than their disease code.
WHOLE = {'M-M-R': ['M', 'Mu', 'R'], 'M-Va-M-R': ['M', 'Mu', 'R', 'VZV'], 'M-M': ['M', 'Mu'], 'M-R': ['M', 'R'], 'M': ['M'], 'R': ['R'], 'Covid-19': ['COV'], 'MCV-B': ['MenB'], 'MCV-C': ['MenC'],
         'Men-ACWY-MCV-C': ['MenACWY'], 'Men-ACWY': ['MenPS'], 'Herpes Zoster': ['ZOS'], 'Influenza A(H1N1)09': ['other']}
NAME = {'Mencevax ACWY': ['MenPS'], 'Zostavax': ['ZOSlive'], 'Efluelda': ['FLU', 'FLUhd'], 'Prevenar-7': ['PCV7'], 'Prevenar-13': ['PCV13'], 'Prevenar-20': ['PCV20'], 'Vaxneuvance': ['PCV15'],
        # viavac gives both the code M, but they are mumps vaccines
        'Mumaten': ['Mu'], 'Mumpsvax': ['Mu'],
        # viavac gives M-R, but Triviraten Berna is measles (Edmonston-Zagreb), mumps (Rubini) and rubella
        'Triviraten': ['M', 'Mu', 'R'],
        # antibodies for infants, not vaccines
        'Beyfortus (nirsevimab)': ['other'], 'Enflonsia': ['other']}

def antigens(name, code):
    if name in NAME: return NAME[name]
    if code in WHOLE: return WHOLE[code]
    out = []
    for c in code.split('-'):
        out += CODE.get(c, ['other'])
    return list(dict.fromkeys(out))

# BAG bulletin on RSV of 29.09.2026, table 5: all three adult vaccines are licensed from 18.
FROM = {'Arexvy': 18}
rows = []
for line in (ROOT / 'tools/products_viavac.txt').read_text(encoding='utf8').splitlines():
    if not line or line.startswith('#'): continue
    name, code, sold, supply, lo, hi = (line.split('|') + [''] * 6)[:6]
    age = lambda s: 0 if s == 'Geburt' else (int(re.match(r'\d+', s)[0]) / (12 if 'Monat' in s else 365 if 'Tag' in s and 'Geburtstag' not in s else 1) if re.match(r'\d+', s) else None)
    rows.append([name, antigens(name, code), int(sold), 1 if supply == 'v' else 0, FROM.get(name, round(age(lo) or 0, 2)), age(hi)])
(ROOT / 'src/data/generated/products.json').write_text(json.dumps({'date': '2026-12-04', 'source': 'https://www.viavac-services.ch/vaccine-service/search', 'items': rows}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
print(len(rows), 'products')
for r in rows:
    if r[2]: print(r)
