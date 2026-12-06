"""
Builds src/data/generated/travel.json: per destination, what healthytravel.ch lists.

healthytravel.ch is the site of the Swiss Expert Committee for Travel Medicine (EKRM); the vaccination plan sends
travellers there (Impfplan 2026, p. 38). Its content may not be used commercially and reprints need the society's
permission (healthytravel.ch, Impressum). So only facts are kept, no text: which vaccinations a country's page lists
for all travellers and for some, which only for parts of the country, the yellow fever rules as categories,
the WHO's temporary polio recommendation, and the malaria levels. The app words them itself and links the page.

  python3 -I tools/healthytravel.py fetch PAGES_DIR     one polite pass: find each country's page with the site's
                                                         search, keep each page gzipped (local/, not in git)
  python3 -I tools/healthytravel.py build PAGES_DIR     read the kept pages, write the JSON; prints what it could not place

Needs curl (macOS Python has no certificates for urllib).
"""
import gzip, html, json, os, re, subprocess, sys, time, urllib.parse

SITE = 'https://www.healthytravel.ch'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'data', 'generated', 'travel.json')

# Site titles where the browser's German name differs; the site's own search finds the rest.
TITLES = {
    'BL': 'Saint-Barthélemy', 'BN': 'Brunei', 'BQ': 'Bonaire-Eustatius-Saba', 'BW': 'Botswana', 'BY': 'Weißrussland',
    'CD': 'Kongo (Demokratische Republik)', 'CG': 'Kongo (Brazzaville)', 'CI': "Côte d'Ivoire (Elfenbeinküste)", 'CV': 'Kap Verde',
    'HK': 'Hongkong (China)', 'MD': 'Moldawien', 'MF': 'Saint-Martin', 'MO': 'Macau (China)', 'PS': 'Palästina', 'RE': 'La Réunion',
    'SH': 'St. Helena, Ascension und Tristan da Cunha', 'TC': 'Turks-und Caicosinseln', 'TL': 'Osttimor',
}


def get(url):
    r = subprocess.run(['curl', '-s', '-m', '60', '--compressed', '-A', 'Mozilla/5.0', '-w', '\n%{http_code}', url], capture_output=True)
    body, _, code = r.stdout.rpartition(b'\n')
    return code.decode(), body.decode('utf-8', 'replace')


def find(title):
    """The page id the site's search gives for exactly this title."""
    _, s = get(f'{SITE}/de/search-page?title={urllib.parse.quote(title)}')
    for gid, t in re.findall(r'page/?\?id=([0-9A-Fa-f-]{36})&(?:amp;)?t=([^"&\']+)', s):
        if html.unescape(urllib.parse.unquote(t)).casefold() == title.casefold():
            return gid, html.unescape(urllib.parse.unquote(t))


def fetch(pages, names):
    """names: ISO code -> German name. One request at a time, with a pause."""
    os.makedirs(pages, exist_ok=True)
    found = {}
    for code, name in names.items():
        hit = find(TITLES.get(code, name)); time.sleep(0.8)
        if not hit:
            print(code, 'no page'); continue
        found[code] = {'id': hit[0], 't': hit[1]}
        status, body = get(f'{SITE}/de/page?id={hit[0]}&t={urllib.parse.quote(hit[1])}'); time.sleep(0.8)
        if status != '200':
            print(code, 'HTTP', status); continue
        with gzip.open(os.path.join(pages, f'{code}.html.gz'), 'wt', encoding='utf-8') as f:
            f.write(body)
    with open(os.path.join(pages, 'map.json'), 'w') as f:
        json.dump(found, f, ensure_ascii=False, indent=0)


def clean(x):
    x = re.sub(r'<br\s*/?>|</p>|</li>', ' \n', x); x = re.sub(r'<[^>]+>', ' ', x)
    x = html.unescape(x); x = re.sub(r'[ \t ]+', ' ', x); x = re.sub(r'\s*\n\s*', '\n', x)
    return x.strip()


def rows(page):
    """Each row of the page: its section, its name, its area, and the short notes under it (not the factsheets)."""
    s = re.sub(r'<svg.*?</svg>', '', page, flags=re.S)
    heads = [(m.start(), html.unescape(m.group(1)).split('*|*')) for m in re.finditer(r'<span data-heading="([^"]+)"', s)]
    tops = [(p, h) for p, h in heads if len(h) == 2 and not h[0].startswith('Aktuelle News')]
    out = []
    for k, (p, h) in enumerate(tops):
        seg = s[p:tops[k + 1][0] if k + 1 < len(tops) else len(s)]
        cut = seg.find('id="collapseOne_'); head = seg if cut < 0 else seg[:cut]
        area = re.search(r'<span class="risk-area">(.*?)</span>', head, flags=re.S)
        notes = [(clean(a), clean(b)) for a, b in re.findall(r'hn-title">(.*?)</div>\s*<div class="col-md-8[^"]*hn-content[^"]*">(.*?)</div>\s*</div>', head, flags=re.S)]
        out.append({'section': h[0].strip(), 'name': h[1].strip(), 'area': clean(area.group(1)) if area else '', 'notes': notes})
    return out


VAX = {
    'Gelbfieber': 'yf', 'Hepatitis A': 'hepa', 'Tollwut': 'rabies', 'Poliomyelitis (Kinderlähmung)': 'polio', 'Abdominaltyphus': 'typhoid',
    'Meningokokken Meningitis (Hirnhautentzündung)': 'men', 'Japanische Enzephalitis': 'je', 'Früh-Sommer-Meningo-Enzephalitis (FSME)': 'tbe',
    'Cholera': 'cholera', 'Hepatitis B': 'hepb', 'Dengue': 'dengue', 'Chikungunya': 'chik', 'Grippe (Influenza)': 'flu', 'COVID-19': 'covid',
    'Diphtherie-Tetanus-Pertussis': 'dtp', 'Masern-Mumps-Röteln': 'mmr', 'Varizellen (Windpocken)': 'vzv',
}
MALARIA = {'Hohes Risiko': 'high', 'Mittleres Risiko': 'medium', 'Geringes Risiko': 'low', 'Minimales Risiko': 'minimal', 'Kein Risiko': 'none'}


def flat(x):
    return re.sub(r'\s+', ' ', x.replace('\n', ' ')).strip()


def yf_rec(text):
    t = flat(text).lower().replace('empfohle n', 'empfohlen')
    if not t:
        return None
    if re.search(r'impfung wird nicht empfohlen\s*\.?$', t) or re.fullmatch(r'.*: (eine )?impfung (wird )?nicht empfohlen\.?', t):
        return 'no'
    if re.search(r'impfung (wird )?empfohlen für alle reisende', t) and not re.search(r'nicht (generell )?empfohlen|empfohlen für (alle )?reisen in', t):
        return 'all'
    if re.search(r'(generell|im allgemeinen) nicht empfohlen|nicht generell empfohlen', t) and not re.search(r'impfung (wird )?empfohlen für', t):
        return 'generally'
    if re.search(r'empfohlen für (reisen|reisende) (in|nach|ins|in die|in den)', t) or re.search(r'impfung empfohlen für', t):
        return 'part'
    return 'other'


def yf_entry(text):
    t = flat(text).lower()
    t = re.sub(r'^aus administrativen gründen besteht folgende einreisebestimmung des landes:\s*', '', t)
    if not t:
        return None
    if re.match(r'keine(\.|\s|$)', t):
        return 'none'
    rule = t.split('ausgenommen')[0]
    if re.search(r'obligatorisch bei reisen in|bei reisen in (die|den) folgenden', rule):
        return 'area'
    risk = re.search(r'(aus|durch|von|nach (dem )?verlassen (von|oder)?|in) (ländern|einem land|gebieten)[^.]{0,40}(gelbfieber|übertragungsrisiko)|länder(n)? mit gelbfieber|innerhalb von \d+ tagen|einreise aus:|transit ist aus:|aus folgenden ländern|ausreise aus oder (der )?(durchreise|transit) durch|durchreise durch|einreise aus [a-zäöü]|die aus .{0,160} (ankommen|einreisen|kommen)', rule)
    if risk:
        return 'risk'
    if re.search(r'obligatorisch|erforderlich|verlangt|benötigen|ohne nachweis einer gelbfieberimpfung müssen|müssen (sich )?.{0,40}impf|bei der ankunft geimpft', rule):
        return 'all'
    return 'other'


def yf_age(text):
    t = flat(text).lower()
    m = re.search(r'kinder (jünger als|unter) (\d+) (monat|jahr)', t)
    if not m:
        return None
    n, unit = int(m.group(2)), m.group(3)
    return f'{n}m' if unit == 'monat' else f'{n}y'


def build(pages):
    with open(os.path.join(pages, 'map.json')) as f:
        found = json.load(f)
    items, odd = {}, []
    for code in sorted(found):
        path = os.path.join(pages, f'{code}.html.gz')
        if not os.path.exists(path):
            continue
        with gzip.open(path, 'rt', encoding='utf-8') as f:
            rs = rows(f.read())
        all_, some, part, malaria = [], [], [], []
        yf = None; polio_ihr = False; entry_rules = []
        for r in rs:
            sec = r['section']
            if sec == 'Malaria':
                malaria += [MALARIA[a] for a, _ in r['notes'] if a in MALARIA]
                continue
            if not sec.startswith('Impfungen für'):
                continue
            # the site's own spelling varies now and then ("Hinrhautentzündung"): the disease's first word decides
            v = VAX.get(r['name']) or next((x for k, x in VAX.items() if r['name'].split(' ')[0] == k.split(' ')[0] and k.split(' ')[0] in ('Meningokokken', 'Gelbfieber', 'Tollwut', 'Cholera', 'Dengue', 'Chikungunya')), None)
            if not v:
                odd.append(f'{code}: unknown row {r["name"]!r}'); continue
            notes = dict(r['notes'])
            # an entry rule of the country for this vaccination (yellow fever has its own categories below)
            if v != 'yf' and any(a.startswith('Einreisebestimmung') for a, _ in r['notes']):
                entry_rules.append(v)
            if v == 'polio':
                polio_ihr = any(a.startswith('Temporäre Empfehlungen der WHO') for a, _ in r['notes'])
                # listed everywhere; a booster only where the note says so
                if 'Auffrisch' not in notes.get('Empfehlung', '') and not polio_ihr:
                    v = None
            if v:
                (all_ if 'alle Reisende' in sec else some).append(v)
                a = r['area'].split('\n')[0].strip()
                if a and a not in ('Landesweit', 'Weltweit'):
                    part.append(v)
            if r['name'] == 'Gelbfieber':
                # the recommendation is the WHO's, or the Swiss committee's own where it differs (titled EKRM or ECTM)
                rec_title, rec_text = next(((a, b) for a, b in r['notes'] if 'empfehlung' in a.lower()), ('', ''))
                entry_text = next((b for a, b in r['notes'] if a.startswith('Einreisebestimmung')), '')
                entry = yf_entry(entry_text) or 'other'
                yf = {'rec': yf_rec(rec_text) or 'other', 'by': 'who' if rec_title.startswith('WHO') else 'ekrm', 'entry': entry}
                if entry in ('all', 'area') and yf_age(entry_text):
                    yf['age'] = yf_age(entry_text)
                if 'other' in (yf['rec'], yf['entry']):
                    odd.append(f'{code}: yellow fever {yf} | {rec_title}: {flat(rec_text)[:200]} | entry: {flat(entry_text)[:260]}')
        x = {'id': found[code]['id'], 't': found[code]['t'], 'all': all_, 'some': some, 'part': sorted(set(part)), 'malaria': sorted(set(malaria), key=list(MALARIA.values()).index)}
        if yf:
            x['yf'] = yf
        if polio_ihr:
            x['polioIhr'] = 1
        if entry_rules:
            x['entry'] = entry_rules
        items[code] = x
    data = {
        'source': SITE, 'publisher': 'Schweizerisches Expertenkomitee für Reisemedizin (EKRM)',
        'date': time.strftime('%Y-%m-%d', time.localtime(max(os.path.getmtime(os.path.join(pages, f)) for f in os.listdir(pages) if f.endswith('.gz')))),
        'terms': 'Content of healthytravel.ch may not be used commercially; reprints need the permission of the Swiss Society for Tropical and Travel Medicine. Facts only, for the hackathon prototype.',
        'items': items,
    }
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(len(items), 'destinations written to', os.path.relpath(OUT, ROOT))
    for o in odd:
        print(' ', o)


if __name__ == '__main__':
    if len(sys.argv) != 3 or sys.argv[1] not in ('fetch', 'build'):
        sys.exit(__doc__)
    if sys.argv[1] == 'fetch':
        names = json.loads(subprocess.run(['node', '-e', '''
const src = require("fs").readFileSync("src/ui/trip.ts", "utf8");
const codes = eval(src.match(/const CODES = \\(([\\s\\S]*?)\\)\\.split/)[1]).split(" ");
const de = new Intl.DisplayNames(["de"], { type: "region" });
console.log(JSON.stringify(Object.fromEntries(codes.map(c => [c, de.of(c)]))));'''], capture_output=True, cwd=ROOT, text=True).stdout)
        fetch(sys.argv[2], names)
    else:
        build(sys.argv[2])
