/**
 * The questions a pharmacist may ask, and what each reply means in the official documents.
 * `line` is the wording on the cited page that names the condition (checked in tests/passages.test.ts).
 */
import type { PassageId } from '../data/passages.ts'
import type { Cite, Facts } from './types.ts'

/**
 * fluWide: the plan names the illness as an example, the insurance asks for more.
 * covidTable, z50Table: marked in the plan's overview (table 5), but not in its detailed list.
 */
export type Risk = 'flu' | 'fluWide' | 'covid' | 'covidTable' | 'pneumo' | 'pneumoPay' | 'rsv65' | 'rsv18' | 'z50' | 'z50Table' | 'z18' | 'men' | 'hbv'
type Line = [PassageId, string]
type Lines = Line | Line[]
export const lines = (x: Lines): Line[] => (Array.isArray(x[0]) ? (x as Line[]) : [x as Line])
export interface Option {
  id: string
  risk?: Partial<Record<Risk, Lines>>
  /** The document leaves it to a doctor or needs a detail that is unknown. */
  maybe?: Partial<Record<Risk, Lines>>
  /** 1 = weakened immune system, 2 = severely weakened. */
  immuno?: 1 | 2
}
export type FactGroup = 'immune' | 'heart' | 'lung' | 'organs' | 'life' | 'safety'
export interface Fact {
  id: string
  group: FactGroup
  options: Option[]
  /** Long-term illness: some cantons let pharmacists vaccinate healthy people only. */
  illness?: boolean
  from?: number
  to?: number
  sex?: 'f'
}

const FLU_LUNG: Line = ['fluPayRisk', 'Chronische Lungenerkrankung (z.B. Lungenfibrose, Lungenemphysem, Asthma bronchiale)']
const FLU_HEART: Line = ['fluPayRisk', 'Chronische Herzerkrankung']
const FLU_DRUGS: Line = ['fluPayRisk2', 'Medikamentöse immunsuppressive Therapie (inkl. systemische Langzeitkortikoidtherapie und Radiotherapie)']
const FLU_AUTO: Line = ['fluPayRisk2', 'Autoimmunkrankheit, welche eine Immunsuppression erfordert']
const FLU_COPD: Line = ['fluPayRisk', 'Chronisch obstruktive Pneumopathie']
const FLU_NEURO: Line = ['fluPayRisk', 'Neurologische Erkrankung (z.B. Morbus Parkinson, zerebrovaskuläre Erkrankungen)']
const FLU_KIDNEY: Line = ['fluPayRisk', 'Chronische Niereninsuffizienz']
const FLU_DM: Line = ['fluMetabolic', 'wie zum Beispiel Diabetes']
const FLU_SPLEEN: Line = ['fluPayRisk', 'Asplenie oder Funktionsstörung der Milz (inklusive Hämoglobinopathien)']
const COV_HF: Line = ['covidRisk', 'Herzinsuffizienz: Dyspnoe funktionelle Klasse NYHA II–IV und NT-Pro BNP > 125 pg / ml oder Kardiomyopathie jeglicher Ursache']
const COV_COPD: Line = ['covidRisk', 'Chronisch Obstruktive Lungenerkrankungen GOLD Stadium II–IV']
const COV_VASC: Line = ['covidRisk', 'Vorgängiger Schlaganfall und / oder symptomatische Vaskulopathie']
const COV_DM: Line = ['covidRisk', 'Diabetes mellitus, mit Spätkomplikationen oder HbA1c von 8 % oder mehr']
const COV_KIDNEY: Line = ['covidRisk', 'Chronische Niereninsuffizienz ab GFR < 60 ml / min']
const COV_CANCER: Line = ['covidRisk', 'Krebs unter medizinischer Behandlung (inklusive Lymphome, Leukämien, multiples Myelom)']
const COV_DRUGS: Line = ['covidRisk', 'Einnahme von Medikamenten, die die Immunabwehr unterdrücken']
const COV_TX: Line = ['covidRisk', 'Empfänger einer Blut-Stammzelltransplantation oder soliden Organtransplantation']
const RSV_HF2: Line = ['rsvRisk7', 'chronische Herz-Insuffizienz ab NYHA II']
const RSV_HF3: Line = ['rsvRisk7', 'chronische Herz-Insuffizienz ab NYHA III']
const RSV_CAD: Line = ['rsvRisk7', 'Symptomatische chron. ischämische Kardiopathie trotz adäquater Therapie']
const RSV_MI: Line = ['rsvRisk7', 'Status nach Myokardinfarkt']
const RSV_ASTHMA: Line = ['rsvRisk7', 'Asthma unter kontinuierlicher Behandlung (Steroide oder Biologika) oder mit Exazerbationen in der Vorgeschichte']
const RSV_COPD2: Line = ['rsvRisk7', 'Chronisch obstruktive Lungenerkrankung (COPD) GOLD 2 sowie ab GOLD 1 bei häufigen Exazerbationen']
const RSV_COPD3: Line = ['rsvRisk7', 'Chronisch obstruktive Lungenerkrankung (COPD) GOLD 3 sowie ab GOLD 1 bei häufigen Exazerbationen']
const RSV_KIDNEY: Line = ['rsvRisk8', 'ab Stadium 4 (GFR von < 30 ml / min / 1,73m²)']
const RSV_EMPHYSEMA: Line = ['rsvRisk7', 'schweres Lungenemphysem']
const RSV_LUNG: Line = ['rsvRisk8', 'Krankheiten mit einer schwer verminderten Lungenkapazität']
const RSV_DM: Line = ['rsvRisk8', 'Diabetes mellitus mit Endorganschäden']
const RSV_STEROID: Line = ['rsvRisk9', 'hochdosierten Corticosteroiden (Prednisolon-Äquivalent >20 mg/Tag)']
const RSV_STEM: Line = ['rsvRisk9', 'Blut-Stammzell-Transplantation: Kandidatinnen / Kandidaten und/oder Empfängerinnen / Empfänger nach Transplantation']
const RSV_BLOOD: Line = ['rsvRisk8', 'Leukämien, Lymphome, Myelome']
const PCV_DRUGS: Line = ['pneumoRiskList', 'Medikamentöse Immunsuppression (inkl. systemische Langzeitkortikoidtherapie und Radiotherapie): ab Diagnose / während geringstmöglicher Immunsuppression']
const PCV_ORGAN: Line = ['pneumoRiskList', 'Solide Organtransplantation: bei Listung und nach Transplantation (total 2 Dosen)']
const PCV_KIDNEY: Line = ['pneumoRiskList', 'Niereninsuffizienz ab Stadium 4 (GFR < 30 ml / min)']
const PCV_DM: Line = ['pneumoRiskList', 'Diabetes mellitus mit Auswirkung auf die Funktion von Herz, Lungen oder Nieren: ab Diagnose']
const PCV_SPLEEN: Line = ['pneumoRiskList', 'Asplenie (anatomisch oder funktionell), darunter auch Sichelzellanämie: ab Diagnose']
const Z50_DRUGS: Line = ['zoster50', 'Personen unter Biologika, Azathioprin, niedrig dosiertem Methotrexat oder niedrig dosierter Kortikosteroid-Erhaltungstherapie']
const Z50_KIDNEY: Line = ['zoster50', 'Personen mit einer Nierenerkrankung im Endstadium bzw. bei Dialyse']
const Z50_DM1: Line = ['zoster50', 'ungenügend eingestelltem Diabetes mellitus Typ 1']
const Z50_TABLE: Line = ['table5', 'Diabetes mit Auswirkung auf die Funktion von Herz, Lungen oder Nieren']
const Z50_LUNG: Line = ['zoster50', 'schwerem Asthma / COPD']
const Z18_CANCER: Line = ['zoster18', 'Personen vor einer geplanten und / oder während einer aktiven zytotoxischen onkologischen Therapie']
const Z18_TX: Line = ['zoster18', 'Empfängerinnen und Empfänger von hämatopoetischen Stammzellen und Organtransplantaten']
const Z18_DRUGS: Line = ['zoster18', 'JAK-Inhibitoren oder intensiver Immunsuppression (z. B. Kombinationen von Immunsuppressiva, hochdosierten Kortikosteroiden)']
const HBV_DRUGS: Line = ['hepbRisk', 'Medikamentöse Immunsuppression']
const MEN_SPLEEN: Line = ['menRisk', 'funktioneller oder anatomischer Asplenie']

export const FACTS: Fact[] = [
  // ---- immune system
  { id: 'drugs', group: 'immune', illness: true, options: [
    { id: 'low', immuno: 1, risk: { flu: FLU_DRUGS, covid: COV_DRUGS, pneumo: PCV_DRUGS, rsv65: ['rsvRisk9', 'steroidsparenden Therapien'], z50: Z50_DRUGS, hbv: HBV_DRUGS } },
    { id: 'cortisone', immuno: 1, risk: { flu: FLU_DRUGS, pneumo: PCV_DRUGS, z50: Z50_DRUGS, hbv: HBV_DRUGS,
      covidTable: ['table5b', 'Medikamentöse Immunsuppression (inkl. systemische Langzeitkortikoidtherapie und Radiotherapie)'] } },
    { id: 'jak', immuno: 2, risk: { flu: FLU_DRUGS, covid: COV_DRUGS, pneumo: PCV_DRUGS, rsv65: ['rsvRisk9', 'steroidsparenden Therapien'], z50: Z18_DRUGS, z18: Z18_DRUGS, hbv: HBV_DRUGS } },
    { id: 'high', immuno: 2, risk: { flu: FLU_DRUGS, covid: COV_DRUGS, pneumo: PCV_DRUGS, rsv65: RSV_STEROID, rsv18: RSV_STEROID, z50: Z18_DRUGS, z18: Z18_DRUGS, hbv: HBV_DRUGS } },
    { id: 'planned', immuno: 1, risk: { flu: FLU_AUTO,
      pneumo: ['pneumoRiskList', 'Autoimmunkrankheit, welche eine Immunsuppression erfordert: vor Beginn der immunsuppressiven Behandlung'],
      z50: ['zoster50', 'mit einer aktuellen oder zukünftigen (insbesondere zellulären) Immunschwäche'],
      hbv: ['hepbRisk', 'Autoimmunkrankheit, welche eine Immunsuppression erfordert'],
      covidTable: ['table5b', 'Autoimmunkrankheit, welche eine Immunsuppression erfordert'] },
      maybe: { z18: ['zoster18', 'in absehbarer Zeit eine stark immunsuppressive Behandlung erhalten'] } },
  ] },
  { id: 'cancer', group: 'immune', illness: true, options: [
    { id: 'solid', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'Solider maligner Tumor unter aktiver zytotoxischer Chemotherapie'], covid: COV_CANCER,
      pneumo: ['pneumoRiskList', 'Solider maligner Tumor unter aktiver zytotoxischer Chemotherapie während Erhaltungstherapie'],
      rsv65: ['rsvRisk8', 'Neoplasien / Krebs-Erkrankungen unter aktiver Therapie'], z50: Z18_CANCER, z18: Z18_CANCER } },
    { id: 'blood', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'Lymphom, Leukämie, Myelom'], covid: COV_CANCER,
      pneumo: ['pneumoRiskList', 'Lymphom, Leukämie, Myelom: während Erhaltungstherapie'],
      rsv65: RSV_BLOOD, rsv18: RSV_BLOOD, z50: Z18_CANCER, z18: Z18_CANCER } },
    { id: 'other', risk: {
      flu: [['fluRisk', 'Immundefizienz (wie zum Beispiel HIV-Infektion, Krebs, immunsuppressive Therapie)'], ['fluPayRisk2', 'Immundefizienz bei Krebs']],
      covid: COV_CANCER, rsv65: ['rsvRisk8', 'Neoplasien / Krebs-Erkrankungen unter aktiver Therapie'] } },
    { id: 'past' },
  ] },
  { id: 'transplant', group: 'immune', illness: true, options: [
    { id: 'waiting', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'Kandidaten/-innen für eine Solidorgantransplantation'],
      covid: ['covidRisk', 'Personen auf Warteliste für Transplantationen'], pneumo: PCV_ORGAN,
      rsv65: ['rsvRisk8', 'Kandidatinnen / Kandidaten: ab Aufnahme in die Warteliste'], rsv18: ['rsvRisk8', 'Kandidatinnen / Kandidaten: ab Aufnahme in die Warteliste'],
      z50: Z18_TX, z18: Z18_TX, hbv: ['hepbRisk', 'Kandidaten/-innen für Solidorgantransplantation'] } },
    { id: 'done', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'Empfänger/-innen einer Solidorgantransplantation'], covid: COV_TX, pneumo: PCV_ORGAN,
      rsv65: ['rsvRisk8', 'Empfängerinnen / Empfänger nach Transplantation'], rsv18: ['rsvRisk8', 'Empfängerinnen / Empfänger nach Transplantation'],
      z50: Z18_TX, z18: Z18_TX, hbv: ['hepbRisk', 'Empfänger/-innen einer Solidorgantransplantation'] } },
    { id: 'stem', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'Empfänger/-innen einer Blutstammzelltransplantation'], covid: COV_TX,
      pneumo: ['pneumoRiskList', 'Empfänger einer Blutstammzelltransplantation: ab 3 Monate nach Transplantation (total 4 Dosen)'],
      rsv65: RSV_STEM, rsv18: RSV_STEM, z50: Z18_TX, z18: Z18_TX } },
  ] },
  { id: 'hiv', group: 'immune', illness: true, options: [
    { id: 'ok', immuno: 1, risk: {
      flu: ['fluPayRisk2', 'HIV-Infektion'], pneumo: ['pneumoRiskList', 'HIV-Infektion mit CD4+-Zellen ≥ 15 % (Erwachsene: ≥ 200 / µl) ab Diagnose'],
      z50: ['zoster50', 'HIV-positive Personen'], hbv: ['hepbRisk', 'HIV-Infektion'] } },
    { id: 'low', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'HIV-Infektion'], covid: ['covidRisk', 'Schwere Immunsuppression (inkl. HIV-Infektion mit einer CD4+ T-Zellzahl < 200 / µl)'],
      pneumo: ['pneumoRiskList', 'HIV-Infektion mit CD4+-Zellen < 15 % (Erwachsene: < 200 / µl) ab Diagnose und nach Wiederherstellung der Immunität (2 Dosen)'],
      rsv65: ['rsvRisk9', 'HIV-Infektion ab CD4+ T Zellzahl < 200 / µL'], rsv18: ['rsvRisk9', 'HIV-Infektion ab CD4+ T Zellzahl < 200 / µL'],
      z50: ['zoster50', 'HIV-positive Personen'], z18: ['zoster18', 'HIV-positive Personen mit < 200 CD4+ T-Zellen / μl oder < 15 % Lymphozytenanteil'],
      hbv: ['hepbRisk', 'HIV-Infektion'] } },
  ] },
  { id: 'inborn', group: 'immune', illness: true, options: [
    { id: 'yes', immuno: 2, risk: {
      flu: ['fluPayRisk2', 'Angeborene Immunschwäche'], covid: ['covidRisk', 'Hereditäre Immundefekte'],
      pneumo: ['pneumoRiskList', 'Angeborene Immundefizienz, variables Immundefektsyndrom: ab Diagnose'],
      rsv65: ['rsvRisk9', 'Angeborene schwere Immundefekte (z.B. CVID)'], rsv18: ['rsvRisk9', 'Angeborene schwere Immundefekte (z.B. CVID)'],
      z50: ['zoster50', 'mit einer aktuellen oder zukünftigen (insbesondere zellulären) Immunschwäche'], hbv: ['hepbRisk', 'Immundefizienz'] },
      maybe: { z18: ['zoster18', 'die derzeit an einer schweren Immunschwäche leiden'], men: ['menRisk', 'mangelnder Immunantwort auf Polysaccharide'] } },
  ] },
  { id: 'complement', group: 'immune', illness: true, options: [
    { id: 'yes', immuno: 1, risk: {
      men: [['menRisk', 'Defiziten der Terminalfaktoren des Komplementsystems'], ['menRisk', 'Mangel an Mannose-bindendem Lektin']],
      covid: [['covidRisk', 'Hereditäre Immundefekte'], ['table5b', 'Mangel im klassischen oder alternativen Weg der Komplementaktivierung']],
      pneumo: ['pneumoRiskList', 'Mangel im klassischen oder alternativen Weg der Komplementaktivierung ab Diagnose'],
      flu: ['fluPayRisk2', 'Mangel im klassischen oder alternativen Weg der Komplementaktivierung'] } },
  ] },
  { id: 'autoimmune', group: 'immune', illness: true, options: [
    { id: 'yes', risk: { z50: ['zoster50', 'weiteren Autoimmunerkrankungen'] } },
  ] },
  { id: 'spleen', group: 'immune', illness: true, options: [
    { id: 'missing', risk: { flu: FLU_SPLEEN, pneumo: PCV_SPLEEN, men: MEN_SPLEEN } },
    { id: 'sickle', risk: { flu: FLU_SPLEEN, pneumo: PCV_SPLEEN, men: MEN_SPLEEN, covid: ['covidRisk', 'Sichelzellkrankheit (funktionelle Asplenie)'] } },
  ] },

  // ---- heart and circulation
  { id: 'hf', group: 'heart', illness: true, options: [
    { id: 'nyha1', risk: { flu: ['fluPayRisk', 'Herzinsuffizienz'] } },
    { id: 'nyha2', risk: { flu: ['fluPayRisk', 'Herzinsuffizienz'], covid: COV_HF, rsv65: RSV_HF2 } },
    { id: 'nyha34', risk: { flu: ['fluPayRisk', 'Herzinsuffizienz'], covid: COV_HF, rsv65: RSV_HF2, rsv18: RSV_HF3, pneumo: ['pneumoRiskList', 'Herzinsuffizienz ab NYHA III / IV oder bei Verschlechterung'] } },
    { id: 'unknown', risk: { flu: ['fluPayRisk', 'Herzinsuffizienz'] }, maybe: { covid: COV_HF, rsv65: RSV_HF2, rsv18: RSV_HF3, pneumo: ['pneumoRiskList', 'Herzinsuffizienz ab NYHA III / IV oder bei Verschlechterung'] } },
  ] },
  { id: 'cad', group: 'heart', illness: true, options: [
    { id: 'stable', risk: { flu: FLU_HEART } },
    { id: 'symptoms', risk: { flu: FLU_HEART, covid: ['covidRisk', 'Symptomatisches chronisches Koronarsyndrom trotz medizinischer Therapie'], rsv65: RSV_CAD, rsv18: RSV_CAD } },
    { id: 'miNew', risk: { flu: FLU_HEART, covid: ['covidRisk', 'Myokardinfarkt (STEMI und NSTEMI) in den letzten zwölf Monaten'], rsv65: RSV_MI } },
    { id: 'miOld', risk: { flu: FLU_HEART, rsv65: RSV_MI } },
  ] },
  { id: 'stroke', group: 'heart', illness: true, options: [
    { id: 'yes', risk: { flu: FLU_NEURO, covid: COV_VASC, rsv65: ['rsvRisk8', 'Status nach CVI'], rsv18: ['rsvRisk8', 'Status nach CVI'] } },
    { id: 'legs', risk: { covid: COV_VASC } },
  ] },
  { id: 'af', group: 'heart', illness: true, options: [
    { id: 'score2', risk: { flu: FLU_HEART, covid: ['covidRisk', 'Arrhythmie: Vorhofflimmern mit einem CHA2DS2-VASc Score von mindestens 2 Punkten'] } },
    { id: 'low', risk: { flu: FLU_HEART } },
    { id: 'unknown', risk: { flu: FLU_HEART }, maybe: { covid: ['covidRisk', 'Arrhythmie: Vorhofflimmern mit einem CHA2DS2-VASc Score von mindestens 2 Punkten'] } },
  ] },
  { id: 'heartOther', group: 'heart', illness: true, options: [
    { id: 'valve', risk: { flu: FLU_HEART } },
    { id: 'muscle', risk: { flu: FLU_HEART, covid: COV_HF } },
  ] },
  { id: 'htn', group: 'heart', illness: true, options: [
    { id: 'alone' },
    { id: 'organ', risk: { covid: ['covidRisk', 'Arterielle Hypertonie mit Endorganschaden, Therapieresistente arterielle Hypertonie'], rsv65: ['rsvRisk7', 'Art. Hypertonie: therapieresistent (> 160 mmHg) oder mit Endorgan-Schäden'] } },
  ] },
  { id: 'chd', group: 'heart', illness: true, options: [
    { id: 'yes', risk: { flu: ['fluPayRisk', 'Angeborene Herzfehlbildung'] }, maybe: { covid: ['covidRisk', 'Kongenitale Herzerkrankung nach individueller Beurteilung durch den behandelnden Kardiologen / die behandelnde Kardiologin'] } },
  ] },

  // ---- lungs
  { id: 'asthma', group: 'lung', illness: true, options: [
    { id: 'mild', risk: { flu: FLU_LUNG } },
    { id: 'treated', risk: { flu: FLU_LUNG, rsv65: RSV_ASTHMA, rsv18: RSV_ASTHMA } },
    { id: 'severe', risk: { flu: FLU_LUNG, rsv65: RSV_ASTHMA, rsv18: RSV_ASTHMA, covid: ['covidRisk', 'Unkontrolliertes, insbesondere schweres Asthma bronchiale'],
      pneumo: ['pneumoRiskList', 'Schweres Asthma (bei verlängerter oder häufiger Behandlung mit oralen Steroiden) ab Diagnose'], z50: Z50_LUNG } },
  ] },
  { id: 'copd', group: 'lung', illness: true, options: [
    { id: 'gold1', risk: { flu: FLU_COPD } },
    { id: 'gold2', risk: { flu: FLU_COPD, covid: COV_COPD, rsv65: RSV_COPD2 } },
    { id: 'flares', risk: { flu: FLU_COPD, rsv65: RSV_COPD2, rsv18: RSV_COPD3 }, maybe: { covid: COV_COPD, pneumo: ['pneumoRiskList', 'Chronisch obstruktive Pneumopathie ab GOLD-Stadium 3 oder bei Verschlechterung'] } },
    { id: 'gold34', risk: { flu: FLU_COPD, covid: COV_COPD, rsv65: RSV_COPD2, rsv18: RSV_COPD3, pneumo: ['pneumoRiskList', 'Chronisch obstruktive Pneumopathie ab GOLD-Stadium 3 oder bei Verschlechterung'], z50: Z50_LUNG } },
    { id: 'unknown', risk: { flu: FLU_COPD }, maybe: { covid: COV_COPD, rsv65: RSV_COPD2, rsv18: RSV_COPD3, pneumo: ['pneumoRiskList', 'Chronisch obstruktive Pneumopathie ab GOLD-Stadium 3 oder bei Verschlechterung'], z50: Z50_LUNG } },
  ] },
  { id: 'lungOther', group: 'lung', illness: true, options: [
    { id: 'fibrosis', risk: { flu: FLU_LUNG, covid: ['covidRisk', 'Interstitielle Lungenerkrankungen / Lungenfibrose'], rsv65: ['rsvRisk8', 'interstitielle Lungenerkrankung / Lungenfibrose'], rsv18: ['rsvRisk8', 'interstitielle Lungenerkrankung / Lungenfibrose'] } },
    { id: 'bronchi', risk: { flu: FLU_LUNG, covid: ['covidRisk', 'Chronische Lungeninfektionen (atypische Mykobakteriosen, Bronchiektasen etc.)'] },
      maybe: { rsv65: ['rsvRisk8', 'schwere Bronchiektasen'], rsv18: ['rsvRisk8', 'schwere Bronchiektasen'], pneumo: ['pneumoRiskList', 'Bronchiektasen durch Antikörpermangel ab Diagnose'] } },
    { id: 'emphysema', risk: { flu: FLU_LUNG, covid: ['covidRisk', 'Lungenemphysem'] }, maybe: { rsv65: RSV_EMPHYSEMA, rsv18: RSV_EMPHYSEMA } },
    { id: 'severe', risk: { flu: FLU_LUNG, covid: ['covidRisk', 'Krankheiten mit einer schwer verminderten Lungenkapazität'], rsv65: RSV_LUNG, rsv18: RSV_LUNG } },
    { id: 'pah', risk: { flu: FLU_LUNG, covid: [['covidRisk', 'Pulmonalarterielle Hypertonie'], ['covidRisk', 'Aktive Sarkoidose']] } },
  ] },

  // ---- metabolism, kidneys, liver, nerves
  { id: 'diabetes', group: 'organs', illness: true, options: [
    { id: 'controlled', risk: { fluWide: FLU_DM } },
    { id: 'high', risk: { fluWide: FLU_DM, covid: COV_DM } },
    { id: 'type1', risk: { fluWide: FLU_DM, covid: COV_DM, z50: Z50_DM1 } },
    { id: 'late', risk: { fluWide: FLU_DM, covid: COV_DM, rsv65: RSV_DM } },
    { id: 'organ', risk: { flu: ['fluPayRisk', 'Diabetes mit Auswirkung auf die Funktion von Herz, Lungen oder Nieren'], covid: COV_DM, pneumo: PCV_DM, rsv65: RSV_DM, z50Table: Z50_TABLE } },
    { id: 'unknown', risk: { fluWide: FLU_DM }, maybe: { covid: COV_DM, pneumo: PCV_DM, rsv65: RSV_DM, z50: [Z50_DM1, Z50_TABLE] } },
  ] },
  { id: 'kidney', group: 'organs', illness: true, options: [
    { id: 's12', risk: { flu: FLU_KIDNEY } },
    { id: 's3', risk: { flu: FLU_KIDNEY, covid: COV_KIDNEY, pneumoPay: ['pneumoPayRisk', 'Niereninsuffizienz ab Stadium 3 (GFR < 60 ml/min)'] } },
    { id: 's4', risk: { flu: FLU_KIDNEY, covid: COV_KIDNEY, pneumo: PCV_KIDNEY, rsv65: RSV_KIDNEY, rsv18: RSV_KIDNEY } },
    { id: 'dialysis', immuno: 1, risk: { flu: FLU_KIDNEY, covid: COV_KIDNEY, pneumo: PCV_KIDNEY, rsv65: RSV_KIDNEY, rsv18: RSV_KIDNEY, z50: Z50_KIDNEY, hbv: ['hepbRisk', 'Hämodialyse'] } },
    { id: 'nephrotic', risk: { flu: ['fluPayRisk', 'Nephrotisches Syndrom'], pneumo: ['pneumoRiskList', 'Nephrotisches Syndrom ab Diagnose'] } },
    { id: 'unknown', risk: { flu: FLU_KIDNEY }, maybe: { covid: COV_KIDNEY, pneumo: PCV_KIDNEY, rsv65: RSV_KIDNEY, rsv18: RSV_KIDNEY, z50: Z50_KIDNEY } },
  ] },
  { id: 'liver', group: 'organs', illness: true, options: [
    { id: 'chronic', risk: { flu: ['fluPayRisk', 'Chronische Lebererkrankung'], hbv: ['hepbRisk', 'Chronische Lebererkrankung'] } },
    { id: 'cirrhosis', risk: { flu: ['fluPayRisk', 'Leberzirrhose'], covid: ['covidRisk', 'Leberzirrhose'], pneumo: ['pneumoRiskList', 'Leberzirrhose ab Diagnose'], hbv: ['hepbRisk', 'Leberzirrhose'] } },
  ] },
  { id: 'bmi', group: 'organs', illness: true, options: [
    { id: '35', risk: { covid: ['covidRisk', 'Adipositas mit Body-Mass-Index (BMI) von 35 kg / m2 oder mehr'] } },
    { id: '40', risk: { covid: ['covidRisk', 'Adipositas mit Body-Mass-Index (BMI) von 35 kg / m2 oder mehr'], flu: ['fluPayRisk2', 'Adipositas ab BMI ≥40'] } },
  ] },
  { id: 'neuro', group: 'organs', illness: true, options: [
    { id: 'chronic', risk: { flu: FLU_NEURO } },
    { id: 'breathing', risk: { flu: ['fluPayRisk', 'Muskuloskelettale Erkrankung mit Auswirkung auf die Funktion von Herz, Lungen oder Nieren'], rsv65: ['rsvRisk8', 'Neuromuskuläre Erkrankung mit eingeschränkter Atemfunktion'], rsv18: ['rsvRisk8', 'Neuromuskuläre Erkrankung mit eingeschränkter Atemfunktion'] } },
  ] },
  { id: 'coeliac', group: 'organs', illness: true, options: [{ id: 'yes', risk: { pneumo: ['pneumoRiskList', 'Zöliakie bei Erwachsenen ab Neudiagnose'] } }] },
  { id: 'ear', group: 'organs', illness: true, options: [{ id: 'yes', risk: { pneumo: ['pneumoRiskList', 'Cochleaimplantat, in situ oder geplant: so bald als möglich nach Indikationsstellung'] } }] },
  { id: 't21', group: 'organs', illness: true, options: [{ id: 'yes', risk: { covid: ['covidRisk', 'Personen im Alter von ≥ 16 Jahren mit Trisomie 21'] } }] },
  { id: 'cvrisk', group: 'heart', options: [{ id: 'yes' }] },

  // ---- life situation
  { id: 'pregnancy', group: 'life', sex: 'f', from: 16, to: 55, options: [{ id: 'w12' }, { id: 'w13' }, { id: 'w32' }, { id: 'w37' }] },
  { id: 'postpartum', group: 'life', sex: 'f', from: 16, to: 55, options: [{ id: 'yes' }] },
  { id: 'home', group: 'life', options: [{ id: 'nursing' }, { id: 'frail' }] },
  { id: 'baby', group: 'life', options: [{ id: 'yes' }] },
  // Asked only without a booklet: "no" also stands for "does not know" (footnote 3 to table 4)
  { id: 'tetanusSaid', group: 'life', options: [{ id: 'yes' }] },
  { id: 'contact', group: 'life', options: [{ id: 'risk' }, { id: 'work' }, { id: 'birds' }] },
  { id: 'ticks', group: 'life', options: [{ id: 'yes' }] },
  { id: 'covidRecent', group: 'life', options: [{ id: 'yes' }] },
  { id: 'menExposure', group: 'life', options: [{ id: 'recruit' }, { id: 'lab' }, { id: 'travel' }, { id: 'case' }] },
  { id: 'chickenpox', group: 'life', to: 39, options: [{ id: 'yes' }, { id: 'never' }] },

  // ---- checked before every injection
  { id: 'acute', group: 'safety', options: [{ id: 'yes' }] },
  { id: 'allergy', group: 'safety', options: [{ id: 'yes' }] },
  { id: 'zosterNow', group: 'safety', options: [{ id: 'yes' }] },
  { id: 'bleeding', group: 'safety', options: [{ id: 'yes' }] },
]

export const FACT = Object.fromEntries(FACTS.map(f => [f.id, f])) as Record<string, Fact>

export interface RiskHit {
  fact: string
  option: string
  cite: Cite
  /** A second answer without which the first would not count. */
  and?: { fact: string; option: string }
}
export interface RiskProfile {
  hits: Partial<Record<Risk, RiskHit[]>>
  maybe: Partial<Record<Risk, RiskHit[]>>
  immuno: 0 | 1 | 2
  immunoFacts: string[]
  illness: string[]
}

/** Everything the answered questions imply. Unanswered questions are ignored here. */
export function riskProfile(facts: Facts): RiskProfile {
  const out: RiskProfile = { hits: {}, maybe: {}, immuno: 0, immunoFacts: [], illness: [] }
  for (const f of FACTS) {
    const v = facts[f.id]
    if (!v || v === 'no') continue
    const o = f.options.find(x => x.id === v)
    if (!o) continue
    if (f.illness && !(f.id === 'cancer' && v === 'past')) out.illness.push(f.id)
    if (o.immuno) { out.immuno = Math.max(out.immuno, o.immuno) as 0 | 1 | 2; out.immunoFacts.push(f.id) }
    for (const kind of ['risk', 'maybe'] as const) {
      const into = kind === 'risk' ? out.hits : out.maybe
      for (const [r, x] of Object.entries(o[kind] ?? {}) as [Risk, Lines][]) for (const [id, line] of lines(x)) (into[r] ??= []).push({ fact: f.id, option: v, cite: { id, line } })
    }
  }
  // "At least two cardiovascular risk factors, one of them diabetes or high blood pressure"
  const factors = ['diabetes', 'htn', 'cvrisk'].filter(id => facts[id] && facts[id] !== 'no')
  if (factors.length >= 2) {
    const [a, b] = factors.map(id => ({ fact: id, option: facts[id]! }));
    (out.hits.covid ??= []).push({ ...a, and: b, cite: { id: 'covidRisk', line: 'Mindestens zwei kardiovaskulären Risikofaktoren (einer davon Diabetes oder arterielle Hypertonie)' } })
  }
  return out
}

/** Can this question apply to the person at all? */
export function applies(f: Fact, age: number, sex?: 'f' | 'm'): boolean {
  if (f.from !== undefined && age < f.from) return false
  if (f.to !== undefined && age > f.to) return false
  return !(f.sex === 'f' && sex === 'm')
}
