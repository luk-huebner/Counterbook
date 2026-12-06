/**
 * Understands a short question in German, French or English without any model:
 * "Kundin, 55, Diabetes, fragt nach Grippe und Gürtelrose".
 * Everything it found is shown to the pharmacist, and so is everything it did not recognise.
 */
import { addDays, addYears, iso, parts, validDate, type Iso } from '../engine/dates.ts'
import { ANTIGENS } from '../engine/groups.ts'
import { CANTON_NAMES } from '../i18n/cantons.ts'
import { CANTONS, GROUPS, type Canton, type Facts, type GroupId } from '../engine/types.ts'
import { NAMES, plain as key } from '../data/products.ts'
import { FACT } from '../engine/facts.ts'

export interface Asked {
  birth?: Iso
  approx?: boolean
  sex?: 'f' | 'm'
  residence?: Canton
  pharmacy?: Canton
  facts: Facts
  /** Illnesses that were named without the stage the rules need. */
  mentioned: string[]
  /** Questions a word points to without answering them: "Grossmutter" may look after a baby. */
  unsure: string[]
  healthy: boolean
  focus: GroupId[]
  outside: ('travel' | 'brand')[]
  /** Words nobody has explained to the app. */
  rest: string[]
}

/** Lower case without accents. A comma becomes "|", so that a "no" does not reach into the next part; every other sign becomes a space. */
const flat = (s: string) => ' ' + s.toLowerCase().replace(/(hba1c\D{0,8}\d{1,2}),(\d)/g, '$1.$2').replace(/[–—]/g, '-').replace(/ß/g, 'ss').replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`]/g, ' ').replace(/[,;!?()]+/g, ' | ').replace(/[^a-z0-9.+%|-]/g, ' ').replace(/([a-z])-(?=(?:impf|booster|auffrisch|vaccin|rappel|schutz|spritze|shot|dos[ei])\w*)/g, '$1 ').replace(/\s+/g, ' ').trim() + ' '

const TOPICS: [GroupId, RegExp][] = [
  ['flu', / (grippe\w*|influenza\w*|flu)(?= )/g],
  ['covid', / (covid\w*(-?19)?|corona\w*|sars-?cov-?2)(?= )/g],
  ['rsv', / (rsv\w*|vrs|rs-virus)(?= )/g],
  ['zoster', / (gurtelrose\w*|herpes zoster|zoster\w*|zona|shingles)(?= )/g],
  ['pneumo', / (pneumokokk\w*|pneumocoque\w*|pneumococc\w*|lungenentzundung\w*|pneumon\w*)(?= )/g],
  ['dtp', / (tetanus\w*|tetanos|wundstarrkrampf|starrkrampf\w*|diphth?er\w*|keuchhusten\w*|pertussis|coqueluche|whooping cough|polio\w*|dtpa?\S*|lockjaw)(?= )/g],
  ['tbe', / (fsme\S*|zecken\w*|(meningo-)?encephalite (a tiques|verno-estivale)|meve|tick-borne( encephalitis)?|tiques?|ticks?|tbe|hirnhautentzundung durch zecken)(?= )/g],
  ['mening', / (meningokokk\w*|meningocoque\w*|meningococc\w*|meningit\w*|hirnhautentzundung)(?= )/g],
]
/**
 * Word → fact. "id=value" is a complete answer, "id" asks for the stage, "id?" asks whether it applies at all.
 * Several facts are separated by a space. The first match takes the word, so the exact expressions come first.
 * An empty id only removes the words. The `true` at the end: whoever denies the word denies the whole question ("kein Diabetes", but not "kein Crohn").
 */
const ILLNESS: [string, RegExp, true?][] = [
  ['spleen=missing', / ((hat )?keine milz( mehr)?|ohne milz|milz (wurde )?(operativ )?entfernt|milz entfernt|(n a )?plus de rate|rate (enlevee|retiree)|ablation de la rate|spleen (was )?removed|no longer has a spleen|milzentfernung|splenekt\w*|asplen\w*|sans rate|splenectom\w*|without (a )?spleen|no spleen)(?= )/g],
  ['spleen=sickle', / (sichelzell\w*|drepanocyt\w*|sickle[- ]cell\w*)(?= )/g],
  ['spleen', / (milz|la rate|spleen)(?= )/g],
  ['autoimmune=yes drugs', / (autoimmun\w*|auto-immun\w*)( (disease|krankheit))?(?= )/g, true],
  ['autoimmune=yes drugs', / (rheumatoide arthritis|polyarthrit\w*( rhumatoide)?|arthrite rhumatoide|rheumatoid arthritis|(morbus )?bechterew|spondyl\w*|(morbus |maladie de )?crohn|colitis( ulcerosa)?|colite( ulcereuse)?|ulcerative colitis|psoria\w*|schuppenflechte|lupus|vaskulitis|vascularite|vasculitis)(?= )/g],
  ['autoimmune? drugs?', / (rheuma\w*|rhumat\w*|arthrit\w*)(?= )/g],
  ['drugs=jak', / (jak|jak-\w*|jakhemmer|inhibiteurs? de jak|tofacitinib|baricitinib|upadacitinib|filgotinib)( (hemmer|inhibitor\w*))?(?= )/g],
  ['drugs=low', / (methotrexat\w*|mtx|azathioprin\w*|biologi(kum|ka|que|ques|c|cs)|adalimumab|infliximab|etanercept)(?= )/g],
  ['drugs', / (immunsupp\w*|immunosupp\w*|immungeschwacht|immunschwach\w*|immundefi\w*|immunodefi\w*|immunodepri\w*)(?= )/g, true],
  ['drugs', / (kortison\w*|cortison\w*|corticoid\w*|kortikoid\w*|prednison\w*|prednisolon\w*)(?= )/g],
  ['cancer', / (\w*krebs|krebs(?!vorsorge)\w*|tumor\w*|tumeur|cancer)(?= )/g, true],
  ['cancer', / (lymphom\w*|leuk\w*|leuc\w*|myelom\w*|chemo\w*|chimio\w*|radiotherap\w*|strahlentherap\w*|bestrahl\w*)(?= )/g],
  ['transplant=stem', / (stammzell\w*|knochenmark\w*|greffe de (cellules souches|moelle)|(stem cell|bone marrow) transplant\w*)(?= )/g],
  ['transplant', / ((?:(?:kidney|renal|liver|lung|heart|organ) )?\w*transplant\w*|greffe\w*(?: (?:de|du|d) (?:rein|foie|poumons?|coeur|organe)| renale| hepatique| cardiaque| pulmonaire)?)(?= )/g, true],
  ['hiv', / (hiv\S*|vih|aids|sida)(?= )/g, true],
  ['complement=yes', / (komplement\w*|complement (defect|deficiency)|deficit (du|en) complement)(?= )/g],
  ['diabetes', / (diabet\w*|zuckerkrank\w*)( mellitus)?(?= )/g, true],
  ['copd', / (copd|bpco)(?= )/g, true],
  ['asthma', / (asthma\w*|asthm\w*)(?= )/g, true],
  ['lungOther=fibrosis', / (lungenfibrose|fibrose pulmonaire|pulmonary fibrosis|mucoviscidose|zystische fibrose|cystic fibrosis)(?= )/g],
  ['lungOther=bronchi', / (bronchiektas\w*|bronchectasi\w*|bronchiectasis)(?= )/g],
  ['lungOther', / (lungenemphysem|emphysem\w*|lungenhochdruck|pulmonal\w* hypertonie|hypertension (arterielle )?pulmonaire|pulmonary (arterial )?hypertension|sarkoidose|sarcoidose|sarcoidosis)(?= )/g],
  ['asthma? copd? lungOther?', / (lungenkrank\w*|lungenleiden|maladie pulmonaire|lung (disease|condition))(?= )/g],
  ['hf', / (herzschwach\w*|herzinsuff\w*|insuffisance cardiaque|heart failure|nyha)(?= )/g, true],
  ['cad', / (herzinfarkt|infarkt|infarctus|heart attack|koronar\w*|coronar\w*|angina pectoris|stents?|bypass)(?= )/g],
  ['stroke=yes', / (schlaganfall|hirnschlag|streifung|avc|stroke)(?= )/g],
  ['stroke=legs', / (pavk|schaufensterkrankheit|aomi|peripheral artery disease)(?= )/g],
  ['af', / (vorhofflimmern|fibrillation( auriculaire)?|atrial fibrillation|afib)(?= )/g, true],
  ['heartOther=valve', / (herzklappe\w*|klappenersatz|valve\w*|valvul\w*|heart valves?)(?= )/g],
  ['heartOther=muscle', / (kardiomyopath\w*|cardiomyopath\w*|herzmuskel\w*)(?= )/g],
  ['chd=yes', / (angeborene[nr]? herzfehler|herzfehler|cardiopathie congenitale|malformation cardiaque|congenital heart (disease|defect))(?= )/g],
  ['hf? cad? af?', / (herzkrank\w*|herzleiden|herzproblem\w*|maladie (cardiaque|du coeur)|problemes? cardiaques?|heart (disease|condition|problems?))(?= )/g],
  ['htn', / (bluthochdruck|hypertonie|hypertonus|hypertension|hoher blutdruck|high blood pressure)(?= )/g, true],
  ['kidney=dialysis', / (\w*dialys\w*)(?= )/g],
  ['kidney=nephrotic', / (nephrotisch\w*( syndrom)?|syndrome nephrotique|nephrotic syndrome)(?= )/g],
  ['kidney', / (niere(?!nstein)\w*|insuffisance renale|maladie (renale|des reins)|reins?|kidneys?( disease| failure)?|renal (disease|failure))(?= )/g, true],
  ['liver=cirrhosis', / (leberzirrhose|zirrhose|cirrhose|cirrhosis)(?= )/g],
  ['liver=chronic', / (leber(?!fleck|tran)\w*|maladie (chronique )?du foie|hepatite chronique|chronische hepatitis|(chronic )?liver disease)(?= )/g, true],
  ['bmi', / (ubergewicht\w*|adipos\w*|obes\w*|overweight)(?= )/g, true],
  ['neuro=chronic', / (parkinson\w*|multiple sklerose|sclerose en plaques|multiple sclerosis|epilep\w*)(?= )/g],
  ['coeliac=yes', / (zoliakie|coeliaqu\w*|coeliac|celiac)(?= )/g, true],
  ['ear=yes', / (cochlea\S*|implant cochleaire|cochlear implant)(?= )/g],
  ['t21=yes', / (trisomie( 21)?|down[- ]syndrom\w*)(?= )/g, true],
  ['contact=work', / (pflegefach\w*|krankenschwester|pflegerin|pfleger|spitex|arbeite[tn]? (im|in einem) (spital|pflegeheim)|infirmi\w*|travaille (a l hopital|dans un ems)|nurse|works (in|at) a (hospital|nursing home)|health ?care worker)(?= )/g],
  ['home=nursing', / (pflegeheim|altersheim|altersresidenz|ems|nursing home|care home)(?= )/g],
  ['home=frail', / (gebrechlich\w*|frail)(?= )/g],
  ['baby=yes', / (neugeboren\w*|nouveau-nee?|newborn)(?= )/g],
  ['baby?', / (babys?|bebes?|saugling\w*|nourrisson|infants?|enkel\w*|grossmutter|grossvater|grosseltern|grand-mere|grand-pere|grands-parents|grandmother|grandfather|grandparents|petit-fils|petite-fille|petits-enfants|grandchild\w*)(?= )/g],
  ['postpartum? baby?', / (stillt|stillend\w*|wochenbett|entbunden|entbindung|allait\w*|accouch\w*|breast-?feed\w*|gave birth)(?= )/g],
  ['contact?', / (kita\w*|creche)(?= )/g],
  ['contact=birds', / (geflugel\w*|huhner\w*|volaille|poultry)(?= )/g],
  ['menExposure=recruit', / (rekrut\w*|rs|militar\w*|ecole de recrues|recruit school|recruit)(?= )/g],
  ['', / (raucht nicht|nichtraucher\w*|(ne )?fume pas|non-fumeu\w*|non-smoker|does not smoke|doesn t smoke)(?= )/g],
  ['cvrisk=yes', / (raucht|raucher\w*|fume|fumeu\w*|smok\w*|cholesterin\w*|cholesterol)(?= )/g],
  ['ticks=yes', / (wald|walder|wandert?|wandern|garten|gartnert?|jogg\w*|pfadi|jager\w*|foret\w*|randonn\w*|jardin\w*|scout\w*|woods?|forest|hik\w*|garden\w*)(?= )/g, true],
  ['bleeding=yes', / (blutverdunn\w*|antikoagul\w*|anticoagul\w*|marcoumar|xarelto|eliquis|blood thinners?)(?= )/g],
  ['acute=yes', / (hohes fieber|fieber|fievre|fever)(?= )/g],
  ['allergy=yes', / (anaphyla\w*|impfallergie)(?= )/g],
]
/** "kein Diabetes", "pas de BPCO", "geht nie in den Wald": small words may stand in between. */
const NOT = ' (?:kein|keine|keinen|keinerlei|ohne|nicht|nie|pas|sans|aucune?|jamais|ni|no|not|without|never|neither|nor|doesn t|hasn t)(?: (?:bekannte[rsn]?|chronische[rsn]?|schwere[rsn]?|an|am|im|in|den|die|der|das|mit|kontakt|en|dans|la|le|les|de|d|du|au|avec|contact|the|a|any|have|has|with|known|chronic|severe))*'
/** A stage or a value that was typed along with the illness. */
const GRADE = '(iii-iv|3-4|iv|iii|ii|i|[1-4])(?= )', grade = (x: string) => ({ i: '1', 1: '1', ii: '2', 2: '2' })[x] ?? '34'
const STAGES: [string, RegExp, (x: string) => string][] = [
  ['copd', new RegExp(` (?:(?:copd|bpco)(?: \\|)? )?(?:(?:stadium|stade|stage|grad) )?gold ${GRADE}`), x => `gold${grade(x)}`],
  ['copd', new RegExp(` (?:copd|bpco) (?:stadium|stade|stage|grad) ${GRADE}`), x => `gold${grade(x)}`],
  ['hf', new RegExp(` nyha(?: (?:stadium|stade|klasse|classe|class))? ${GRADE}`), x => `nyha${grade(x)}`],
  ['kidney', / e?(?:gfr|dfg)(?: von| de| of)? (\d{1,3})(?= )/, x => (+x >= 60 ? 's12' : +x >= 30 ? 's3' : +x >= 15 ? 's4' : 'dialysis')],
  ['bmi', / (?:bmi|imc)(?: von| de| of)? (\d{2})(?:\.\d+)?(?= )/, x => (+x >= 40 ? '40' : +x >= 35 ? '35' : 'no')],
  ['hiv', / (?:(?:hiv|vih) )?cd4(?: von| de| of)? (\d{1,4})(?= )/, x => (+x >= 200 ? 'ok' : 'low')],
]
const SEX: ['f' | 'm', RegExp][] = [
  ['f', / (kundin|patientin|frau|dame|weiblich|seniorin|rentnerin|schulerin|residente|studentin|tochter|madchen|etudiante|fille|girl|daughter|mutter|grossmutter|cliente|patiente|femme|madame|mme|retraitee|grand-mere|woman|female|lady|mother|grandmother|she)(?= )/g],
  ['m', / (kunde|mann|herr|jugendlicher|mannlich|senior|rentner|schuler|student|sohn|junge|etudiant|fils|garcon|boy|son|vater|grossvater|client|homme|monsieur|retraite|grand-pere|man|male|gentleman|father|grandfather|he)(?= )/g],
]
const OUTSIDE: ['travel' | 'brand', RegExp][] = [
  ['travel', / (reise\w*|reist|verreist|(?:fahrt|fahren|fliegt|fliegen|flug) nach|(?:part|partent) (?:au|en|pour)|(?:flies|flying|fly|trip) to|ferien\w*|sprachaufenthalt\w*|auslandaufenthalt\w*|sejour linguistique|study abroad|tropen\w*|gelbfieber\w*|tollwut\w*|typhus|cholera|malaria|dengue\w*|chikungunya|voyag\w*|vacances|fievre jaune|rage|typhoide|travel\w*|yellow fever|rabies|typhoid|hepatitis a|hepatite a|japanisch\w*|afrika|thailand\w*|indien|afrique|inde|africa|india)(?= )/g],
  ['brand', / (besser\w*|beste[rnsm]?|meilleur\w*|better|best)(?= )/g],
]
const FILLER = new Set(('ago betreut besoin babysits catch-up check combine combiner contre controle dem empfohlen garde gleichen had hutet il impfstatus jeune kontrolle lassen looks morgen nachholen offen oft often ouvert part possible prufen pruefen quel quelle quels rappels rattrapage recommande recommandee recommandes recommended regelmassig regularly regulierement shot sinnvoll souvent sous status statut uberprufen ueberpruefen unter useful utile vaccines verifier wegen y aufgefrischt a ab about aber ai al alle als alt alter am an and apotheke apres are arztin arzt as asks au auch auf aus avant avec avoir bei beim bekommen bin bis bitte braucht brauche bruche but can ce cela chronisch chronique client comme combien consultation d da dans darf das de demande der des deutlich die dies diese diesem dieser do does dois doit dose dosen du ein eine einem einen einer el elle en er es est et etwas evtl faut fragt frage for from fur gegen gehen geimpft gern gerne gibt go good habe haben hat have heute hier i ich ihr ihre il im immer impfausweis impfbuch impfbuchlein impfen impfschutz impft impfung impfungen in is ist it j ja jahr jahre jahren jahrig jahrige jahriger je kann kanton kantons kein keine keinen kommt kosten kostet krank krankheit l la le les leidet letzte lives long m ma mais man mehr mein meine meiner mit mochte moglich muss my n nach ne need needs new nicht no noch not now nur ob oder of old on or ou pas personne person pharmacie pharmacy pour primo quoi s sa sans schon se sehr sein seit seine sich sie sind so soll sollte son sonst souhaite sur there this to und une un uns vaccin vaccination vaccinations vaccine vaccins vaccinee vaccine veut viel von vor wants war was welche welchen wer wie will wird wo wohnt wohnhaft habite hab zu zum zur year years yo y ans an age neu neue neuen nie never jamais depuis since letzten jetzt maintenant aujourd hui today leicht schwer gesund leben lebt vit moi mir mich person seit spricht parle speaks franzosisch deutsch booster auffrischung auffrischen auffrischimpfung rappel fallig due which what when quand should combinaison kombination kombinieren together gleichzeitig zusammen ensemble meme temps same time tag jour day kasse krankenkasse assurance insurance zahlt paie pays bezahlt does doesn t c qu que qui sont y-a-t-il ohne without carnet booklet ausweis unbekannt inconnu unknown savoir wissen know want knows interessiert interesse interessee interested infos info information informationen informations nachfragen erkundigt renseigne wunscht nimmt prend takes hatte gehabt hohe hoher hohes gut eingestellt bekannte bekannten bekannter bekannt sowie etwa circa stadium stade stage grad gold nyha hba1c bmi imc mois monat monate monaten months fois mal times einmal zweimal medikament medikamente medicament medicaments medicine medicines').split(' '))

/** How people name a canton at the counter: by its main town. */
const TOWNS: Partial<Record<Canton, string[]>> = {
  BS: ['Basel', 'Bâle', 'Basle'], BL: ['Baselland', 'Basel-Land', 'Baselbiet', 'Liestal'], BE: ['Biel', 'Bienne', 'Thun'], ZH: ['Winterthur'], VD: ['Lausanne', 'Montreux', 'Yverdon'],
  TI: ['Lugano', 'Bellinzona', 'Locarno'], VS: ['Sion', 'Sitten', 'Brig'], GR: ['Chur', 'Coire', 'Davos'], LU: ['Luzern'], SG: ['St.Gallen', 'Sankt Gallen'], NE: ['La Chaux-de-Fonds'], SO: ['Olten'], AG: ['Aarau'],
}

const weeks = (n: number) => (n <= 12 ? 'w12' : n < 32 ? 'w13' : n <= 36 ? 'w32' : 'w37')

export function understand(text: string, visit: Iso): Asked {
  let s = flat(text)
  const out: Asked = { facts: {}, mentioned: [], unsure: [], healthy: false, focus: [], outside: [], rest: [] }
  const take = (re: RegExp) => { let hit = false; s = s.replace(re, () => { hit = true; return ' ' }).replace(/\s+/g, ' '); return hit }
  const first = (re: RegExp) => { const m = s.match(re); if (m) s = s.replace(m[0], ' ').replace(/\s+/g, ' '); return m }

  if (/ weder /.test(s)) s = s.replace(/ (weder|noch)(?= )/g, ' kein')

  // stages and laboratory values first, or "BMI 36" would become an age
  for (const [id, re, stage] of STAGES) { const m = first(re); if (m) out.facts[id] ??= stage(m[1]) }
  const type = first(/ (?:diabetes(?: mellitus)? |diabete(?: de)? |diabetic )?typ[e]? ?(1|2|ii|i)(?= )/), sugar = first(/ hba1c(?: von| bei| de| a| of)? (\d{1,3}(?:\.\d+)?) ?%?(?: mmol mol)?(?= )/)
  if (type || sugar) {
    const high = !!sugar && (+sugar[1] < 20 ? +sugar[1] >= 8 : +sugar[1] >= 64) // 8 % are 64 mmol/mol
    out.facts.diabetes = high && type ? (/^(1|i)$/.test(type[1]) ? 'type1' : 'high') : 'unknown'
    if (out.facts.diabetes === 'unknown') out.mentioned.push('diabetes')
  }

  // date of birth, year of birth, age
  const [vy] = parts(visit)
  const full = first(/ (\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}) /)
  if (full && validDate(+full[3], +full[2], +full[1]) && iso(+full[3], +full[2], +full[1]) <= visit) out.birth = iso(+full[3], +full[2], +full[1])
  // "3 weeks ago" is not a pregnancy: a plain week counts only next to a word for pregnancy
  const expecting = / (schwanger\w*|ssw|enceinte|grossesse|pregnan\w*)(?= )/.test(s)
  const pregnantWeek = first(/ (\d{1,2})\.? ?(?:ssw|schwangerschaftswoche|sa)(?= )/) ?? first(/ ssw (\d{1,2})(?= )/) ?? (expecting ? first(/ (\d{1,2})\.? ?(?:woche|e semaine|eme semaine|semaines?|weeks?)(?= )/) ?? first(/ (?:semaine|week|woche|sa) (\d{1,2})(?= )/) : null)
  if (!out.birth) {
    const year = first(/ (?:jahrgang |jg\.? ?|geboren |geb\.? ?|nee? en |born in |born )((?:19|20)\d\d)(?= )/)
    if (year && +year[1] <= vy) { out.birth = `${year[1]}-07-01`; out.approx = true }
  }
  // "Tetanus vor etwa 10 Jahren": vaccinated before, without proof (the rules use it only when there is no booklet)
  if (/ (?:tetanus\w*|starrkrampf\w*|wundstarrkrampf\w*|tetanos|td|dt) (?:(?:impfung|spritze|vaccin|vaccine|shot|vaccination) )?(?:(?:vor|il y a)(?: (?:etwa|ca|circa|ungefahr|rund|knapp|uber|environ|plus de))? \d{1,2} (?:jahre?n?|ans?)|(?:(?:about|around|some|over) )?\d{1,2} years? ago)(?= )/.test(s)) out.facts.tetanusSaid ??= 'yes'
  // a time, not an age: "vor 10 Jahren", "il y a 10 ans", "10 years ago", "seit 5 Jahren", "alle 10 Jahre"
  s = s.replace(/ (?:vor|seit|alle|nach|innert|il y a|depuis|tous les|apres|for|every|since|after|within)(?: (?:etwa|ca|circa|ungefahr|rund|knapp|uber|mehr als|weniger als|environ|plus de|moins de|about|around|over|more than|less than))? \d{1,3} (?:jahre?n?|monate?n?|wochen?|tage?n?|ans?|mois|semaines?|jours?|years?|months?|weeks?|days?)(?= )/g, ' ')
    .replace(/(?: (?:about|around|some|over))? \d{1,3} (?:years?|months?|weeks?|days?) ago(?= )/g, ' ').replace(/\s+/g, ' ')
  if (/ \d{1,3}-?jahriger(?= )/.test(s)) out.sex = 'm'
  if (!out.birth) {
    const age = first(/ (\d{1,3})(?:[- ]?(?:jahrige?[rnms]?|jahre?n?|j\.?|ans|years? old|years?|yo|y))(?= )/) ?? first(/ (\d{2,3})(?= )/)
    if (age && +age[1] <= 112) { out.birth = addDays(addYears(visit, -age[1]), -182); out.approx = true }
  }

  // cantons: "Apotheke in Genf", "wohnt in Luzern", "ZH"
  const code: string[] = text.match(/\b[A-Z]{2}\b/g) ?? []
  for (const c of CANTONS) {
    const names = [...new Set([...CANTON_NAMES[c], ...(TOWNS[c] ?? [])].map(n => flat(n).trim()))]
    for (const n of [...names, ...(code.includes(c) ? [c.toLowerCase()] : [])]) {
      const re = new RegExp(` ((?:[a-z]+ ){0,4})${n.replace(/[.]/g, '\\.')}(?= )`)
      for (let m = s.match(re); m; m = s.match(re)) {
        const before = m[1]
        const cue = [...before.matchAll(/apothek|pharmac|wohn|habit|lives|domicil/g)].at(-1)?.[0] ?? ''
        if (/apothek|pharmac/.test(cue)) out.pharmacy ??= c
        else out.residence ??= c
        s = s.replace(m[0], ' ' + before).replace(/\s+/g, ' ')
      }
    }
  }

  // pregnancy
  const EXPECTING = / (schwanger\w*|ssw|enceinte|grossesse|pregnan\w*)(?= )/g
  if (take(new RegExp(NOT + EXPECTING.source, 'g'))) out.facts.pregnancy = 'no'
  else if (take(EXPECTING) || pregnantWeek) {
    out.sex = 'f'
    if (pregnantWeek && +pregnantWeek[1] >= 1 && +pregnantWeek[1] <= 42) out.facts.pregnancy = weeks(+pregnantWeek[1])
    else out.mentioned.push('pregnancy')
  }

  // "keine Krankheiten", "sonst gesund"
  if (take(/ ((sonst |ansonsten |vollig |ganz )?gesunde?[rn]?|keine (bekannten )?(chronischen )?(krankheiten|erkrankungen|vorerkrankungen)|en bonne sante|(pas de|sans|aucune) (maladies?|antecedents?)( chroniques?)?|aucun antecedent( medical)?|(otherwise )?healthy|no (known )?(chronic |pre-?existing |underlying )?(illness(es)?|conditions|diseases?))(?= )/g)) out.healthy = true

  // product names point to a disease
  const squashed = key(text)
  for (const n of NAMES) if (n.brand && n.key.length >= 6 && squashed.includes(n.key)) {
    for (const g of GROUPS) if (!out.focus.includes(g) && n.antigens.some(a => ANTIGENS[g].includes(a))) out.focus.push(g)
    s = s.replace(new RegExp(` ${flat(n.label).trim().split(' ')[0].replace(/[.+]/g, '\\$&')}\\S*(?= )`, 'g'), ' ')
  }
  for (const [g, re] of TOPICS) if (take(re) && !out.focus.includes(g)) out.focus.push(g)
  for (const [x, re] of SEX) if (s.search(re) >= 0) out.sex ??= x // some of these words also point to a baby
  if (take(/ ((keine|keinerlei) medikamente|aucun medicament|pas de medicaments|no (medicines|medication|drugs))(?= )/g)) out.facts.drugs = 'no'
  for (const [list, re, whole] of ILLNESS) {
    const facts = list.split(' ').map(f => ({ id: f.split(/[=?]/)[0], value: f.split('=')[1], ask: f.endsWith('?') })), id0 = facts[0].id
    const denied = take(new RegExp(NOT + re.source, 'g')) || take(new RegExp(re.source.replace('(?= )', ' (?:nein|non|negativ)(?= )'), 'g'))
    if (denied && whole && !out.facts[id0] && !out.mentioned.includes(id0)) out.facts[id0] = 'no'
    if (!take(re) || !id0) continue
    for (const { id, value, ask } of facts) {
      if ((out.facts[id] && out.facts[id] !== 'no') || out.mentioned.includes(id)) continue
      if (ask) { out.unsure.push(id); continue }
      const only = FACT[id].options.length === 1 ? FACT[id].options[0].id : undefined
      delete out.facts[id]
      if (value ?? only) { out.facts[id] = value ?? only; continue }
      out.mentioned.push(id)
      // the illness alone already decides something, its stage the rest
      if (FACT[id].options.some(o => o.id === 'unknown')) out.facts[id] = 'unknown'
    }
  }
  if (out.unsure.includes('postpartum')) out.sex = 'f'
  out.unsure = [...new Set(out.unsure)].filter(id => !out.facts[id] && !out.mentioned.includes(id))
  for (const [x, re] of SEX) if (take(re)) out.sex ??= x
  for (const [x, re] of OUTSIDE) if (take(re)) out.outside.push(x)

  out.rest = [...new Set(s.split(' ').map(w => w.replace(/^[.+%-]+|[.+%-]+$/g, '')).filter(w => w.length > 2 && !/^\d+$/.test(w) && !FILLER.has(w)))]
  return out
}
