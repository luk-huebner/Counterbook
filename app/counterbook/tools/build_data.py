"""Turns the organisers' Excel table and two open datasets into the JSON files the app uses.

usage: python3 -I tools/build_data.py <pack folder> <open-data folder>

Nothing is invented here: every value is copied from the source cell.
"""
import collections, csv, io, json, math, pathlib, re, sys, zipfile
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'src' / 'data' / 'generated'
M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'


def sheets(path):
    z = zipfile.ZipFile(path)
    ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(M + 'si'):
            ss.append(''.join(t.text or '' for t in si.iter(M + 't')))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    out = {}
    for s in ET.fromstring(z.read('xl/workbook.xml')).iter(M + 'sheet'):
        target = rels[s.get(R + 'id')].lstrip('/')
        target = target if target.startswith('xl/') else 'xl/' + target
        rows = []
        for row in ET.fromstring(z.read(target)).iter(M + 'row'):
            cells = {}
            for c in row.iter(M + 'c'):
                col = re.match(r'[A-Z]+', c.get('r')).group()
                v, t = c.find(M + 'v'), c.get('t')
                if t == 's' and v is not None:
                    val = ss[int(v.text)]
                elif t == 'inlineStr':
                    val = ''.join(x.text or '' for x in c.iter(M + 't'))
                else:
                    val = v.text if v is not None else ''
                cells[col] = (val or '').strip()
            rows.append(cells)
        out[s.get('name')] = rows
    return out


GROUP = {
    'Influenza': 'flu', 'COVID-19': 'covid', 'TBE (FSME)': 'tbe', 'Herpes zoster (shingles)': 'zoster',
    'Diphtheria-tetanus-pertussis booster (± polio)': 'dtp', 'Pneumococcal': 'pneumo', 'Meningococcal': 'mening', 'RSV': 'rsv',
}
ALLOWED = {'Allowed': 'yes', 'Not in cantonal list': 'no', 'Follow-up doses only': 'followup'}


def cantons(pack):
    x = sheets(pack / '02_Cantonal_table.xlsx')
    out = {}
    for r in x['Cantons'][1:]:
        if not r.get('A'):
            continue
        out[r['A']] = {'name': r['B'], 'conditions': r['C'], 'source': r['D'], 'url': r['E'], 'date': r['F'], 'check': r.get('G', ''), 'status': r['H'], 'rules': {}}
    n = 0
    for i, r in enumerate(x['Rules'][1:], start=2):
        if not r.get('B'):
            continue
        g = GROUP[r['D']]
        out[r['B']]['rules'][g] = {
            'allowed': ALLOWED[r['E']], 'minAge': int(float(r['F'])) if r.get('F') else None, 'prescription': r.get('G', ''), 'note': r.get('H', ''),
            'pharmasuisse': ALLOWED[r['I']], 'status': r['J'], 'source': r['K'], 'url': r['L'], 'date': r['M'], 'row': i,
        }
        n += 1
    assert n == 208 and len(out) == 26 and all(len(c['rules']) == 8 for c in out.values())
    return out


def places(zpath):
    z = zipfile.ZipFile(zpath)
    name = [n for n in z.namelist() if n.endswith('.csv')][0]
    rows = list(csv.DictReader(io.StringIO(z.read(name).decode('utf-8-sig')), delimiter=';'))
    out, seen = [], set()
    for r in rows:
        key = (r['PLZ4'], r['Ortschaftsname'], r['Kantonskürzel'])
        if key in seen or not r['Kantonskürzel']:
            continue
        seen.add(key)
        out.append([r['PLZ4'], r['Ortschaftsname'], r['Kantonskürzel'], round(float(r['N']), 4), round(float(r['E']), 4)])
    out.sort()
    return out


def pharmacies(osm, plc):
    data = json.load(open(osm / 'pharmacies.json'))
    by = {}
    f = osm / 'by_canton.json'
    if f.exists():
        try:
            cur = None
            for e in json.load(open(f))['elements']:
                if e['type'] == 'canton':
                    cur = e['tags']['code'][3:]
                else:
                    by[(e['type'], e['id'])] = cur
        except ValueError:
            pass
    plz = collections.defaultdict(set)
    for p in plc:
        plz[p[0]].add(p[2])

    def near(lat, lon):
        k = math.cos(math.radians(lat))
        return min(plc, key=lambda p: (p[3] - lat) ** 2 + ((p[4] - lon) * k) ** 2)

    out, how = [], collections.Counter()
    for e in data['elements']:
        t = e['tags']
        lat, lon = (e['lat'], e['lon']) if e['type'] == 'node' else (e['center']['lat'], e['center']['lon'])
        pl = near(lat, lon)
        zipc = t.get('addr:postcode', '')
        if (e['type'], e['id']) in by:
            ct = by[(e['type'], e['id'])]; how['boundary'] += 1
        elif len(plz.get(zipc, ())) == 1:
            ct = next(iter(plz[zipc])); how['postcode'] += 1
        else:
            ct = pl[2]; how['nearest place'] += 1
        name = t.get('name') or t.get('brand') or t.get('operator') or 'Apotheke'
        if t.get('branch') and t['branch'] not in name:
            name = f"{name} {t['branch']}"
        street = ' '.join(x for x in [t.get('addr:street') or t.get('addr:place', ''), t.get('addr:housenumber', '')] if x)
        city = ' '.join(x for x in [zipc or pl[0], t.get('addr:city') or pl[1]] if x)
        row = {'id': f"{e['type'][0]}{e['id']}", 'n': name, 'lat': round(lat, 5), 'lon': round(lon, 5), 'c': ct}
        if street: row['s'] = street
        row['p'] = city
        if not zipc: row['approx'] = 1
        for k, ks in (('h', ['opening_hours']), ('t', ['phone', 'contact:phone']), ('w', ['website', 'contact:website'])):
            v = next((t[x] for x in ks if t.get(x)), None)
            if v: row[k] = v
        if t.get('wheelchair') == 'yes': row['wc'] = 1
        out.append(row)
    out.sort(key=lambda r: (r['c'], r['p'], r['n']))
    print('pharmacies', len(out), dict(how))
    return {'source': 'OpenStreetMap contributors, ODbL', 'date': data['osm3s']['timestamp_osm_base'][:10], 'items': out}


if __name__ == '__main__':
    pack, raw = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    OUT.mkdir(parents=True, exist_ok=True)
    dump = lambda n, d: (OUT / n).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    c = cantons(pack); dump('cantons.json', c); print('canton rules', sum(len(v['rules']) for v in c.values()))
    p = places(raw / 'plz' / 'plz.csv.zip'); dump('places.json', p); print('places', len(p))
    dump('pharmacies.json', pharmacies(raw / 'osm', p))
