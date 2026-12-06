import type { Iso } from './dates.ts'
import type { PassageId } from '../data/passages.ts'
import type { MsgKey } from '../i18n/engine.ts'

export const LANGS = ['de', 'fr', 'en'] as const
export type Lang = (typeof LANGS)[number]
export const CANTONS = ['AG', 'AI', 'AR', 'BE', 'BL', 'BS', 'FR', 'GE', 'GL', 'GR', 'JU', 'LU', 'NE', 'NW', 'OW', 'SG', 'SH', 'SO', 'SZ', 'TG', 'TI', 'UR', 'VD', 'VS', 'ZG', 'ZH'] as const
export type Canton = (typeof CANTONS)[number]

/** The eight groups every answer must cover. */
export const GROUPS = ['flu', 'covid', 'rsv', 'zoster', 'pneumo', 'dtp', 'tbe', 'mening'] as const
export type GroupId = (typeof GROUPS)[number]
/** Seen in booklets, not part of the organisers' canton table. */
export const EXTRAS = ['mmr', 'hpv', 'hepb', 'varicella'] as const
export type ExtraId = (typeof EXTRAS)[number]

export type Antigen =
  | 'D' | 'T' | 'P' | 'IPV' | 'Hib' | 'HBV' | 'HAV' | 'M' | 'Mu' | 'R' | 'VZV'
  | 'ZOS' | 'ZOSlive' | 'TBE' | 'FLU' | 'FLUhd' | 'COV'
  | 'PCV' | 'PCV7' | 'PCV10' | 'PCV13' | 'PCV15' | 'PCV20' | 'PCV21' | 'PPV23'
  | 'MenACWY' | 'MenPS' | 'MenB' | 'MenC' | 'RSV' | 'HPV' | 'other'

export interface Dose {
  id: string
  /** Every date the entry may stand for, best reading first. Empty when nothing can be read. */
  dates: Iso[]
  precision: 'day' | 'month' | 'year' | 'range'
  antigens: Antigen[]
  label: string
  /** Other vaccines the handwriting may stand for. */
  others?: { label: string; antigens: Antigen[] }[]
  /** Written down from memory ("according to patient"), not documented by whoever vaccinated. */
  reported?: boolean
  /** The pharmacist decided not to count it. */
  excluded?: boolean
  /** Brought on the customer's phone: entered there, or read there from a photo of the booklet (photo). */
  from?: 'phone'
  /** Read on the customer's phone from this photo of the booklet; the person can show the photo at the counter. */
  photo?: number
  /** On the customer's phone, put there by a pharmacy's code after the vaccination, not typed by the person. */
  byPharmacy?: boolean
  /** The person keeps a photo of the confirmation of this dose on the phone, to show at the counter. */
  proof?: boolean
  /** That reading was not sure. */
  unsure?: boolean
}

export type Facts = Partial<Record<string, string>> // option id, or 'no'

export interface Person {
  birth: Iso
  sex?: 'f' | 'm'
  residence?: Canton
  pharmacy: Canton
  visit: Iso
  facts: Facts
  doses: Dose[]
  record: 'booklet' | 'none'
  /** Booklet sections nobody photographed; their vaccines cannot be judged. */
  missing?: Section[]
}
export const SECTIONS = ['dtp', 'mmr', 'tbe', 'flu', 'other'] as const
export type Section = (typeof SECTIONS)[number]

export interface Msg { k: MsgKey; p?: Record<string, string | number | Msg> }
/** A reference to an official passage (with the wording that decided), or to the canton table. */
export type Cite = { id: PassageId; line?: string } | { canton: Canton; group?: GroupId }

/** The four states the brief asks for, plus a neutral one. */
export type Status = 'ok' | 'booster' | 'catchup' | 'info' | 'none'
export interface Step { label: Msg; value: Msg }
export interface Conflict { text: Msg; a: Cite; b: Cite }

/** Why somebody is in the target group; this decides who pays. */
export type Basis = 'age' | 'risk' | 'pregnancy' | 'contact' | 'exposure' | 'travel' | 'case' | 'optional'

/** Injections that follow their own clock although they belong to one group (meningococcal ACWY and B). */
export interface Series { give: Msg; from: Iso; gaps: number[]; first?: boolean; offLabel?: boolean; verdict?: Verdict; pay?: Payment }

export interface Due {
  status: Status
  headline: Msg
  /** First day on which the next dose is recommended (past = overdue since). */
  from?: Iso
  until?: Iso
  /** Doses still needed now, the next one included. */
  doses: number
  /** What the source says to give, never a brand. */
  give?: Msg
  /** Later doses, when they differ from the first. */
  giveNext?: Msg
  series?: Series[]
  /** The documents leave open whether the vaccination is recommended for this person. */
  open?: boolean
  why: Msg[]
  calc: Step[]
  cites: Cite[]
  conflicts: Conflict[]
  notes: Msg[]
  basis?: Basis
  /** The next dose is the first of this series (some cantons allow follow-up doses only). */
  first?: boolean
  /** Catch-up of the basic diphtheria/tetanus/polio series. */
  primary?: boolean
  seasonal?: boolean
  offLabel?: boolean
  postExposure?: boolean
  /** Product families that fit; used for the neutral product list. */
  want?: string[]
}

export type Verdict = 'yes' | 'check' | 'order' | 'doctor'
export interface Permission { verdict: Verdict; text: Msg; reasons: Msg[]; cites: Cite[]; conflicts: Conflict[] }

export type Pay = 'covered' | 'order' | 'self' | 'never' | 'check'
export interface Payment { now: Pay; later: Pay; reasons: Msg[]; cites: Cite[] }

/** One answer that turns out differently depending on how an entry is read. */
export interface Branch { label: Msg; status: Status; headline: Msg }
export interface EntryDoubt { doseId: string; branches: Branch[] }

export interface GroupResult {
  group: GroupId
  due: Due
  permission: Permission
  payment: Payment
  /** Unanswered questions that would change the status, the vaccine, the place or the payer. */
  open: string[]
  /** Of those, the ones that would change whether a vaccination is recommended at all. */
  blocking: string[]
  doubts: EntryDoubt[]
}
export interface ExtraResult { group: ExtraId; due: Due; blocking: string[]; doubts: EntryDoubt[] }

export interface Question { fact: string; changes: GroupId[]; extras: ExtraId[] }

export interface PlanItem { group: GroupId; dose: Msg; from: Iso; verdict: Verdict; pay: Pay; seasonal: boolean }
export interface Visit { date: Iso; items: PlanItem[] }
export interface Plan { id: 'soon' | 'few' | 'insured'; visits: Visit[]; injections: number; selfPaid: number; toCheck: number }

export interface Result {
  age: number
  groups: GroupResult[]
  extras: ExtraResult[]
  questions: Question[]
  plans: Plan[]
  /** Needs a doctor whatever the plan is. */
  elsewhere: PlanItem[]
  stop: Msg[]
  /** Entries dated before birth or after the visit; they cannot count. */
  ignored: string[]
}
