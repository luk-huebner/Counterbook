/**
 * Draws invented vaccination booklets, so that the app has samples of its own and can be tried with booklets it has never seen.
 * Usage: node tools/make-samples.mjs [output folder] [people file] (needs Google Chrome; people and entries: samples/people.json)
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const out = resolve(process.argv[2] ?? 'samples'), people = JSON.parse(readFileSync(process.argv[3] ?? new URL('../samples/people.json', import.meta.url), 'utf8'))
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const tmp = mkdtempSync(join(tmpdir(), 'booklet-'))
mkdirSync(out, { recursive: true })

// the same small irregularities on every run
let seed = 1
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + ((seed % 1000) / 1000) * (b - a) }
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])

const TEXT = {
  de: { booklet: 'Impfausweis · Certificat de vaccination', person: 'Persönliche Angaben', fields: ['Name', 'Vorname', 'Geburtsdatum', 'Geschlecht', 'Adresse', ''], head: ['Datum', 'Impfstoff / Handelsname / Ch.-B.', 'Stempel und Unterschrift'] },
  fr: { booklet: 'Certificat de vaccination · Impfausweis', person: 'Données personnelles', fields: ['Nom', 'Prénom', 'Date de naissance', 'Sexe', 'Adresse', ''], head: ['Date', 'Vaccin / nom commercial / lot', 'Timbre et signature'] },
}
const TITLES = {
  dtp: { de: ['Diphtherie · Tetanus · Pertussis · Poliomyelitis', 'Diphtérie · Tétanos · Coqueluche · Poliomyélite'], fr: ['Diphtérie · Tétanos · Coqueluche · Poliomyélite', 'Diphtherie · Tetanus · Pertussis · Poliomyelitis'] },
  mmr: { de: ['Masern · Mumps · Röteln', 'Rougeole · Oreillons · Rubéole'], fr: ['Rougeole · Oreillons · Rubéole', 'Masern · Mumps · Röteln'] },
  tbe: { de: ['Frühsommer-Meningoenzephalitis (FSME)', 'Encéphalite à tiques (FSME)'], fr: ['Encéphalite à tiques (FSME)', 'Frühsommer-Meningoenzephalitis (FSME)'] },
  other: { de: ['Andere Impfungen', 'Autres vaccinations'], fr: ['Autres vaccinations', 'Andere Impfungen'] },
}
const bars = () => Array.from({ length: 18 }, () => `<i style="width:${Math.round(rnd(1, 4))}px;margin-right:${Math.round(rnd(1, 4))}px"></i>`).join('')
const pen = (p, s, more = '') => `<span class="pen" style="font-family:'${p.font}';font-size:${p.size}px;color:${p.ink};transform:rotate(${rnd(-1.5, 1.5).toFixed(2)}deg) translate(${rnd(-3, 5).toFixed(1)}px,${rnd(-5, 5).toFixed(1)}px);${more}">${esc(s)}</span>`

function cell(p, e) {
  if (e.sticker) return `<div class="sticker" style="border-left-color:${e.colour ?? '#c0392b'};transform:rotate(${rnd(-2, 2).toFixed(2)}deg)"><div><b>${esc(e.sticker)}®</b><br>${esc(e.what)}<br>Lot: ${esc(e.lot)}<br>EXP: ${esc(e.exp)}</div><div class="bars">${bars()}</div></div>`
  return pen(p, e.name) + (e.note ? pen(p, e.note, `display:block;margin-left:60px;font-size:${p.size * 0.7}px;line-height:1`) : '')
}
const sign = (p, e) => (e.stamp ? `<div class="stamp" style="transform:rotate(${rnd(-4, 4).toFixed(2)}deg)"><b>${esc(e.stamp[0])}</b><br>${esc(e.stamp[1])}<br>${esc(e.stamp[2])}<span class="sig">${esc(e.stamp[3])}</span></div>` : e.sig ? `<span class="sig" style="position:static">${esc(e.sig)}</span>` : '')
function page(p, pg, n) {
  const t = TEXT[p.lang], foot = `<div class="foot"><span>ERFUNDEN · INVENTÉ: kein echtes Dokument</span><b>${n}</b></div>`
  if (pg.person) {
    const v = pg.person
    return `<h1>${t.booklet}</h1><p class="sub">Muster mit erfundenen Angaben</p><h2>${t.person}</h2>${t.fields.map((f, i) => `<div class="field"><label>${f}</label><div>${pen(p, v[i])}</div></div>`).join('')}<div class="box"><label>Allergien / Allergies / Allergie</label><div>${v[6] ? pen(p, v[6]) : ''}</div></div><div class="box"><label>Bemerkungen / Remarques / Osservazioni</label><div>${v[7] ? pen(p, v[7]) : ''}</div></div>${foot}`
  }
  const [a, b] = TITLES[pg.section][p.lang], rows = Array.from({ length: 8 }, (_, i) => pg.entries[i])
  return `<h1>${a}</h1><p class="sub">${b}</p><table><tr>${t.head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(e => `<tr><td>${e ? pen(p, e.date) : ''}</td><td>${e ? cell(p, e) : ''}</td><td>${e ? sign(p, e) : ''}</td></tr>`).join('')}</table>${foot}`
}
const html = (p, left, right, n) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}body{width:1920px;height:1404px;overflow:hidden;background:${p.table};font-family:'Helvetica Neue',Arial;color:#23304f}
.book{position:absolute;left:140px;top:120px;width:1640px;height:1150px;background:${p.cover};padding:14px;display:flex;box-shadow:0 18px 50px #0007;transform:perspective(3200px) rotateX(${p.tilt[0]}deg) rotateY(${p.tilt[1]}deg) rotate(${p.tilt[2]}deg)}
.page{flex:1;min-width:0;background:#f7f3e6;padding:52px 44px 30px 58px;position:relative}
.page:first-child{box-shadow:inset -46px 0 46px -32px #0005}.page:last-child{box-shadow:inset 46px 0 46px -32px #0005}
h1{font:600 23px Georgia;white-space:nowrap}.sub{font-size:15px;margin:4px 0 12px;padding-bottom:10px;border-bottom:2px solid #55608a}h2{font:600 24px Georgia;margin:22px 0}
.field{display:flex;align-items:flex-end;height:74px;font-size:15px}.field label{width:200px;align-self:center}.field div{flex:1;border-bottom:1px solid #9aa3bd;height:60px;display:flex;align-items:flex-end}
.box{margin-top:30px;font-size:15px}.box div{border:1px solid #9aa3bd;height:100px;margin-top:6px;padding:14px}
table{border-collapse:collapse;width:100%;table-layout:fixed;border:2px solid #55608a}th{background:#dfe6f3;font:500 15px 'Helvetica Neue';text-align:left;padding:8px 10px;height:40px;border:1px solid #b9c0d4}th:nth-child(1){width:176px}th:nth-child(3){width:258px}
td{height:113px;border:1px solid #c5cada;padding:0 8px;overflow:visible;vertical-align:middle;position:relative}.pen{display:inline-block;white-space:nowrap;line-height:1.1}
.sticker{background:#fff;border-left:8px solid;box-shadow:0 1px 5px #0005;width:270px;height:88px;padding:7px 8px 7px 10px;font-size:13.5px;line-height:17px;color:#111;display:flex;justify-content:space-between;white-space:nowrap;margin-left:-4px}.sticker b{font-size:19px;line-height:21px}.bars{display:flex;height:52px;margin-top:14px;max-width:88px;overflow:hidden}.bars i{background:#111}
.stamp{border:2px solid #5b63a8;color:#5b63a8;width:240px;height:88px;text-align:center;font-size:14px;line-height:20px;padding-top:10px;opacity:.75;position:relative;border-radius:4px}.stamp b{font-size:17px}.sig{position:absolute;left:70px;top:26px;font:36px 'Savoye LET';color:#23307a}
.foot{position:absolute;left:58px;right:44px;bottom:16px;display:flex;justify-content:space-between;font-size:13px;color:#a33}.foot b{color:#333}
.light{position:absolute;inset:0;background:radial-gradient(ellipse at ${p.light},#fff3,#0000 45%,#0003)}
</style><div class="book"><div class="page">${page(p, left, n)}</div><div class="page">${page(p, right, n + 1)}</div></div><div class="light"></div>`

for (const p of people) {
  for (let i = 0; i < p.pages.length; i += 2) {
    const name = `${p.file}_p${i + 1}-${i + 2}`, file = join(tmp, `${name}.html`), png = join(tmp, `${name}.png`)
    writeFileSync(file, html(p, p.pages[i], p.pages[i + 1] ?? { section: 'other', entries: [] }, i + 1))
    execFileSync(CHROME, ['--headless=new', '--hide-scrollbars', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(tmp, 'profile')}`, '--window-size=1920,1404', `--screenshot=${png}`, `file://${file}`], { stdio: 'ignore', timeout: 60_000 })
    execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', png, '--out', join(out, `${name}.jpg`)], { stdio: 'ignore' })
    console.log(join(out, `${name}.jpg`))
  }
}
rmSync(tmp, { recursive: true, force: true })
