# GSK vaccination navigator — implementation proposal and engineering handoff

**Status:** proposed specification, 4 December 2026; not a clinically validated ruleset. Internal team review only. Read [pack analysis](GSK_PACK_ANALYSIS.md), [jury notes](GSK_JURY_NOTES.md), [private mentor discussion](GSK_PRIVATE_MEETING_TRANSCRIPT.txt), [visual reader](GSK_VISUAL_READER.md), [outreach](GSK_OUTREACH.md), and [written challenge](../cases/GSK.txt). The delivered pack supersedes the provisional six-group brief. Do not send sponsor pack material or case data to external models, or publish the internal pack.

## 1. Product goal

Pharmacist-first counter assistant, sourced neutral answer in ~30 seconds (max 60 seconds), DE/FR patient explainer, local booklet reader. Eight mandatory groups: influenza, COVID-19, TBE/FSME, herpes zoster, dT(P) booster with or without polio, pneumococcal, meningococcal, RSV. Recognise additional entries where possible. No diagnosis, brand preference, autonomous administration clearance, unsupported physician referral or real patient data. Pharmacist makes final decision. On-device consultation processing and no patient storage (team pack analysis, slide 11).

Separate six decision domains: clinical recommendation, dose timing, cantonal permission, reimbursement, safety, operational readiness. Not covered ≠ prohibited; recommended ≠ due; pharmacy advertises vaccine ≠ usable stock. Dates: freeze 2026-12-02; booklet assessment 2026-12-05; new federal coverage effective 2027-01-01. Keep assessment date and proposed administration date separate; never use future coverage rules for December.

## 2. Data catalogue and source coverage

### 2.1 Directly inspected frozen workbooks

Both XLSX files in this repository were fetched and their worksheet XML inspected. [Cantonal table](../data/GSK_Data_Pack/02_Cantonal_table.xlsx), [source metadata](../data/GSK_Data_Pack/04_Sources_metadata.xlsx), [official documents](../data/GSK_Data_Pack/01_Official_documents).

| Input | Verified content and role |
|---|---|
| Rules | 208 data rows plus header: Key, Canton, Canton name, Vaccine, Pharmacist may vaccinate, Min. age, Prescription needed, Vaccine-specific note, pharmaSuisse 11.11.2026, Status, Source, Source URL, Source date. |
| Cantons | 26 profiles plus header: general conditions, source, URL, date, second check, status. AG profile specifies completed age 16, healthy persons, pregnancy exclusion, COVID product-dependent age. AI profile explicitly says cantonal conditions not checked and assumes healthy/non-pregnant: do not code an assumption as confirmed permission. |
| Overview | Summary display only; Rules and Cantons are inputs. |
| National_2027 | Eight topics plus header: federal policy summaries and sources; not a full indication-specific reimbursement ruleset. |
| Sources | 22 records plus header; includes D01–D05, workbook, 12 photos and four link-only references L01–L04; publisher, version, date, URL and usage. |
| Booklets | 12 JPGs across five fictional people, DE/FR; no separate entry answer key identified. |
| README and slides | Team analysis reports internal sharing and on-device/no-storage restrictions. |

| ID | Official source / version | Use |
|---|---|---|
| D01 | [Swiss vaccination plan](https://www.bag.admin.ch/dam/de/sd-web/Oj0BSN-w-Ggs/Schweizerischer%20Impfplan_2026_DE_Web_final%20(3).pdf), February 2026 | Clinical indications, age/risk, dose sequence, timing, catch-up. |
| D02 | [KLV Art. 12a reference](https://www.bag.admin.ch/dam/de/sd-web/i47oc0NkmKhD/KLV_Art.%2012a_Referenzdokument%20Prophylaktische%20Impfungen%20vom%201.%20Januar%202027.pdf), effective 2027-01-01 | OKP coverage and prescribing exceptions. |
| D03 | BAG KLV amendment commentary 09.06.2026, published 24.06.2026 | Reform interpretation, not a substitute for binding reference. |
| D04 | [pharmaSuisse cantonal overview](https://pharmasuisse.org/system/files/media/documents/2026-11/261111_Erlaubte%20Impfungen%20in%20der%20Apotheke%20nach%20Kantonen.pdf), 11.11.2026 | Cross-check; underlying applicable cantonal law prevails. |
| D05 | [BAG RSV update](https://www.bag.admin.ch/de/bag-bulletin-2026-1-36), 29.09.2026 | Updated indications, timing and coverage context. |
| L01 | [InfoVac](https://www.infovac.ch) | Approved link only: patient information. |
| L02 | [Swissmedicinfo](https://www.swissmedicinfo.ch) | Approved link only: official product information. |
| L03 | [BAG plan page](https://www.bag.admin.ch/de/schweizerischer-impfplan) | Approved link only: plan and updates. |
| L04 | [BAG prophylactic vaccinations](https://www.bag.admin.ch/de/prophylaktische-impfungen) | Approved link only: reimbursement. |

The PDFs are present, but their individual medical passages have not been independently audited here. Team pack analysis reports 171 allowed, 5 follow-up only, 32 not in list, 58 pharmaSuisse-only rows and NE conflicts. Recalculate on import. Approved links do not imply every live revision is frozen. Extract exact source passages locally; obtain second review. Abstain where frozen evidence is missing.

### 2.2 Additional public sources and proposed data integrations

Research/production leads, not extra authorised clinical inputs. Confirm GSK permission before ingesting any additional data or current versions. No external datasets or live records imported by this proposal.

| Source | Data / acquisition | Limitation |
|---|---|---|
| [pharmaGo](https://ihre-apotheke.ch/de/pharmago) | National pharmacy directory, location and vaccination service filters. Request licensed bulk export/API from pharmaSuisse. | No public bulk API established. Service listing ≠ stock or site permission. |
| [InfoVac vaccine availability](https://www.infovac.ch/de/impfungen/in-der-schweiz-verfuegbare-impfstoffe) | National product availability, authorisation and reimbursement information; request documented service access/datable export. L01 already in pack. | Not individual pharmacy stock. Public API contract unverified. |
| [Medizinalberuferegister (MedReg), BAG](https://www.bag.admin.ch/de/medizinalberuferegister-medreg) | Professional identity, qualifications and licence information; clarify reuse/access. | Does not independently prove vaccination-specific certification, site permit or staff on duty. |
| [Refdata partner database](https://refdata.ch/de/partner/abfrage) | GLN identifiers of health professionals and organisations; request registered interface access, verify licence and product identifier availability. | Identity ≠ authorisation. Branch and person identifiers differ. |
| [pharmaSuisse vaccination guidance](https://pharmasuisse.org/de/dienstleistungen/fuer-den-apothekenalltag/impfen-und-impfberatung) | Cantonal matrix, professional guidance and contact for training and directory access. D04 already supplied. | Applicable canton text takes precedence. |
| [Swissmedic authorised lists](https://www.swissmedic.ch/swissmedic/en/home/services/listen_neu.html), [AIPS](https://www.swissmedic.ch/de/market-access/medicinal-product-authorisation/arzneimittelinformationen--publizierung-.html) | Official product information XML, authorised products, antigen mapping, product-specific ages, contraindications, handling and intervals. L02 link already supplied. | Version and permission to use must be verified. No product promotion. |
| [BAG Spezialitätenliste](https://sl.bag.admin.ch/resources/current-and-archived-data) | Archived/current Excel and FHIR listing, limitations. | Listed product ≠ reimbursable administration or clinical indication. |
| [BWL shortage monitoring](https://www.bwl.admin.ch/de/meldestelle-heilmittel) | National supply disruptions. | Absence of reported shortage ≠ usable local stock. |
| [Ofac](https://www.ofac.ch/de/dienstleistungen/verwaltungssystem), [pharma4](https://pharma4.ch/en/), [OneDoc](https://www.onedoc.ch/) | Potential pharmacy management / inventory and appointment partners. Request documented interfaces. | No access confirmed. Use fictional site profile instead. |
| [CH VACD](https://fhir.ch/ig/ch-vacd/6.0.0/index.html) | Swiss FHIR R4 vaccination record and forecast interoperability. | Not clinical rules or access to patient records; pin published compatible version. |
| [viavac](https://www.viavac.ch/de/) | Existing vaccination calculation software benchmark. | Investigate feature scope before claiming differentiation. |

Create a source manifest: id, title, publisher, licence, scope, version, publication/effective/retrieval dates, frozenAsOf, sha256, URL, permittedUse (pack/approved-link/research-only), review status. For production: governed source updates, clinician/legal review, regression tests, staged release and rollback. Never fetch live rules at the counter.

## 3. Pharmacy capability and availability schema

Distinguish national authorisation, market availability, pharmacy advertised service, and usable stock/staff today. Future join: directory branch → Refdata organisation GLN → cantonal site permission → professional GLN / MedReg → vaccination qualification and on-duty roster → inventory/GTIN/lot/expiry → appointment availability. No nationwide real-time pharmacy stock API verified. Do not make this an MVP dependency.

~~~typescript
type Truth = "yes" | "no" | "unknown";
type Group = "influenza"|"covid19"|"tbe"|"zoster"|"dtp_polio"|
  "pneumococcal"|"meningococcal"|"rsv";
type Evidence<T> = { value: T|null; sourceIds: string[]; verifiedAt?: string;
  state: "confirmed"|"unverified"|"conflicting"|"missing" };
interface PharmacyProfile {
  siteId: string; gln?: string; canton: string; fictional: boolean;
  sitePermission: Evidence<Truth>; vaccinatorQualified: Evidence<Truth>;
  qualifiedStaffOnDuty: Evidence<Truth>; facilityReady: Evidence<Truth>;
  services: Partial<Record<Group,Evidence<Truth>>>;
  stock: { group: Group; productCode?: string; usable: Evidence<Truth>;
    checkedAt?: string; expiresAt?: string }[];
}
~~~

Hackathon: fictional site with manually confirmed readiness. Missing/stale data remain unknown. Do not confuse professional attestation with verified registry evidence. Physical conditions must be checked by qualified personnel.

## 4. Proposed architecture

~~~mermaid
flowchart TD
  P[Questionnaire and pharmacy context] --> V[Validated facts]
  B[Booklet photo locally] --> O[Local OCR / vision extraction]
  O --> H[Highlight uncertainty and pharmacist review]
  H --> V
  S[Frozen source registry] --> C[Reviewed rule compilation]
  C --> E[Deterministic rule engine]
  V --> E
  E --> Q[Decision-critical follow-up questions]
  Q --> P
  E --> R[Structured decisions and source / calculation trace]
  R --> F[Pharmacist view and confirmation]
  F --> X[DE / FR patient explanation]
  R --> T[Optional source-supported appointment planning]
~~~

Suggested modules: sources/manifest; ingest/canton; rules/clinical, timing, legal, insurance, safety, coadministration; engine/evaluate, temporal, uncertainty, questions; reader/local; i18n; ui/counter, patient; tests/fixtures. Use TS or Python pure functions, Zod/Pydantic, static versioned JSON or read-only local SQLite for nonpersonal rules, local OCR/vision, Vitest/Pytest, reviewed translations. No runtime LLM clinical decision. No case persistence, server-side uploads, telemetry, analytics or crash logs containing case details. Disable browser persistence for images/patient fields; clear session and buffers on reset (no absolute memory-erasure guarantee). Test offline; public source citations, not internal pack in public assets. Confirm distribution permission for derived rules and source extracts.

## 5. Correct vaccination calculations and explicit rules

### 5.1 Machine-readable rule schema

~~~typescript
interface SourceRef {
  id: string; title: string; publisher: string; version: string;
  publicationDate?: string; effectiveFrom?: string; effectiveUntil?: string;
  frozenAsOf: string; url: string; page?: number; section?: string;
  sheet?: string; row?: number; exactPassage: string;
}
type Predicate =
  | {fact: string; op:"eq"|"gte"|"gt"|"lte"|"lt"|"in"; value:unknown}
  | {all: Predicate[]} | {any: Predicate[]} | {not: Predicate};
interface Rule {
  id: string; revision: string; group: Group;
  domain:"clinical"|"timing"|"legal"|"insurance"|"safety"|"coadministration";
  jurisdiction:string; effectiveFrom:string; effectiveUntil?:string;
  conditions:Predicate; outcome:{code:string; parameters?:Record<string,unknown>};
  overrides?:string[]; sources:SourceRef[];
  review:"draft"|"reviewed"|"blocked";
}
interface DateEvidence {
  raw:string; precision:"day"|"month"|"year"|"unknown";
  candidates:string[]; interval?:[string,string]; confirmed:boolean;
}
interface DoseEvent {
  id:string; rawProduct?:string; antigenCodes:string[]; productCode?:string;
  administeredOn:DateEvidence; lot?:string; sourceEntryId:string;
  state:"confirmed"|"unverified"|"unreadable";
}
interface CaseFacts {
  assessmentDate:string; intendedAdministrationDate:string;
  birthDate?:string; ageYears?:number; residenceCanton?:string;
  pharmacyCanton:string; riskFactors:Record<string,Truth>;
  historyCompleteness:"complete"|"partial"|"unknown"; doses:DoseEvent[];
  safetyAnswers:Record<string,Truth>;
}
interface DecisionField<T> {
  value:T; reasonCodes:string[]; ruleIds:string[]; sources:SourceRef[];
  missingFacts:string[]; conflicts:string[];
}
interface VaccineDecision {
  group:Group; indication:DecisionField<Truth>;
  timing:DecisionField<"up_to_date"|"booster_due"|"catch_up_needed"|
    "primary_due"|"not_yet_due"|"not_indicated"|"information_missing">;
  permission:DecisionField<"allowed"|"follow_up_only"|"doctor_needed"|"not_allowed"|"unknown">;
  coverage:DecisionField<Truth>; safety:DecisionField<Truth>; availability:DecisionField<Truth>;
  calculation?:{validDoseIds:string[]; excludedDoseIds:string[]; earliest?:string;
    target?:string; latest?:string; seasonId?:string; steps:string[];
    ruleIds:string[]; sources:SourceRef[]};
}
~~~

Pure typed predicate evaluator, no eval or runtime AI rule generation. Preserve raw workbook notes and provenance. Import Rules + Cantons + National_2027 independently, validate 26×8 unique canonical keys. Explicit age comparator (strict/inclusive), not just numeric minimum; missing/unparsed fields → unknown. Use applicable reviewed rules only. Every affirmative/negative claim must have exact passage, version/date and page/section or sheet row, no invented citations. Resolve conflicts only through documented precedence within the same domain/time. NE row 101 has numeric 65 vs “over 65”; rows 103/104 conflict with overview. VD zoster row 181 follow-up only versus ZH row 205 conditional permission: test first/later/unknown dose. These row references are from team pack analysis; verify before implementation. 58 pharmaSuisse-only rows reported by team require transparent provenance.

### 5.2 Temporal, seasonal, age and risk logic

Calculate completed calendar years at intended administration date, not 365-day division. If only age in years and future birthday boundary is unknown, ask or abstain. Explicit season identifiers/windows from source; do not assume all winter recommendations or calendar years coincide. Risk factors are factual inputs, not diagnosed by app. Previous infection, exposure, occupation, immune status, pregnancy, product and dose history only when applicable.

For a validated schedule state with a prior valid dose at $t_d$,

$$t_{\mathrm{earliest}}=\operatorname{calendarAdd}(t_d,\Delta_{\min}),\qquad
t_{\mathrm{target}}=\operatorname{calendarAdd}(t_d,\Delta_{\mathrm{rec}}).$$

Some rules instead anchor on first dose, age threshold, season or other event; use the sourced anchor. Intersect applicable intervals and season/age windows; distinguish earliest permissible, recommended target/window, latest if specified and overdue status. Test month-end and leap-year handling; calendar months not 30 days. Do not restart an interrupted series or count early doses without explicit rule. Map verified combination products to antigen components; deduplicate records, preserve original dose IDs. Partial dates remain intervals.

| Group | Required rule dimensions (not clinical schedules) |
|---|---|
| Influenza | Season, age, risk/exposure, prior same-season dose, formulation constraints. |
| COVID-19 | Dated seasonal guidance, risk/age, previous vaccine/infection timing if required, immune status and product. |
| TBE | Exposure/risk, primary sequence, product-specific intervals, booster and catch-up. |
| Zoster | Age/risk, immune status, previous doses, multidose interval and product. |
| dT(P) ± polio | Primary/catch-up vs routine booster, age-dependent schedule, antigen components, special indications if sourced. |
| Pneumococcal | Age/risk, prior product/type, sequence and interval. |
| Meningococcal | Age/risk/exposure, serogroup/product, sequence and booster. |
| RSV | D05 updated risk/age/season, product and prior-dose constraints; distinguish pregnancy-specific indications and coverage. |

D01/D05 are input documents, not precompiled schedules. D02/National_2027 are coverage inputs, not timing rules. If applicable season/product guidance missing in permitted sources, abstain and show where to verify. Mandatory Show calculation for at least TBE and dT(P): validated dose history, rule/anchor, interval units and type, earliest/target, reference date, comparison, excluded/uncertain events, exact source. All eight require independent expert-reviewed cases.

### 5.3 Three-valued logic and uncertainty propagation

Use strong Kleene logic $\{T,F,U\}$: conjunction false if any false, true only if all true, unknown otherwise; disjunction true if any true, false only if all false, unknown otherwise; negation preserves unknown. Keep missing/conflicting reasons even if another gate is false.

Let $R$ = clinically recommended, $D$ = due, $L$ = legally allowed, $S$ = required safety screening satisfied, $A$ = operationally ready, $I$ = insurance eligible.

$$V=R\land D\land L\land S\land A.$$

$I$ independent; $V=T$ means modelled prerequisites satisfied, not guaranteed safe or an instruction to administer. Pharmacist confirms. Clinical status remains available even if stock is unknown.

Let $\mathcal H$ contain plausible histories consistent with the evidence. For each decision field $f_j$:

$$\mathcal Y_j=\{f_j(h):h\in\mathcal H\},\qquad
\widehat f_j=\begin{cases}y&\mathcal Y_j=\{y\},\ y\ne U\\ U&\text{otherwise.}\end{cases}$$

Only resolve if all feasible alternatives agree, including unknown/other possibilities where relevant. Empty or non-exhaustive history sets are not proof. Use interval/symbolic bounds to avoid combinatorial blowup; if budget exceeded, abstain. Example purely computational: if two candidate dates give the same reviewed due status, that status is robust to that ambiguity; if one gives due and one not due, request clarification. Do not waive mandatory pharmacist review. Raw OCR confidence cannot override clinical/legal/safety unknowns.

## 6. Ensure proper vaccination: coverage audit and safety barriers

| Check | Present in provided data? | Strengthen / implementation |
|---|---|---|
| Age/risk, dose schedule | D01/D05 present; individual passages not yet compiled | Extract and review dated clinical rules; approved seasonal guidance. |
| Cantonal permission, age, prescription | Rules/Cantons directly inspected | Parse both; verify applicable legal text if permitted; preserve unknown assumptions. |
| Insurance | D02/D03/National_2027 | Indication, effective date, exceptions and coverage details. |
| Pregnancy/immunodeficiency | Cantonal conditions and clinical sources available; completeness unverified | Source each relevant check, no universal restriction inferred. |
| Allergies, prior reactions, acute illness and contraindications | No dedicated complete structured safety table identified | Review D01 and L02 official product information; manual check where not verifiable. |
| Product/formulation, age, handling | L02 link; no complete product dataset supplied | Approved dated AIPS/product documents, reviewed antigen mapping. |
| Professional qualification and pharmacy authorisation | General requirements may exist; individual/site records not supplied | MedReg + canton/site and training proof + local attestation. |
| Facilities, emergency preparedness | General cantonal conditions; actual site proof absent | Pharmacy SOP and professional confirmation. |
| Stock, lot, expiry, storage/cold chain | No pharmacy inventory supplied | Local confirmation; future PMS integration; InfoVac/BWL only national availability. |
| Consent, identity, administration and observation | Complete SOP not established in workbook inspection | Qualified professional and local SOP, approved product instructions. |
| Coadministration | D01 p.43 is a lead in team analysis; pairwise compatibility not fully verified | Exact applicable passage and product-specific information where needed. |

The engine cannot verify physical storage, clinical state or real qualifications from a public directory. No medical clearance based on a score. If physician involvement is mandated by sourced conditions, display doctor needed; otherwise show verify/unknown. No diagnosis or prescriptive administration instructions.

### 6.1 High-priority safety tests (P0)

- Age boundary: day before/on/after threshold; NE 65 vs “over 65”.
- Pregnancy, immunodeficiency, serious prior reaction, allergy, acute illness; applicable sourced restrictions or unresolved safety checks prevent unconditional clearance.
- Missing history ≠ never vaccinated. Supported catch-up rule only; unknown otherwise.
- Unreadable date/year, wrong row, EXP mistaken for administration, duplicate records, combination products: preserve evidence, never fabricate or double count.
- Early dose, missing primary dose, long gap, future dose, unknown product: validate source-specific sequence and interval.
- Same-season repeat, changed season, birthday during future visit.
- VD follow-up-only first/later/unknown dose; canton switch while residence stays constant; missing/assumed canton rule.
- NE conflicting canton vs pharmaSuisse; documented precedence or abstain.
- 5 Dec 2026 vs 1 Jan 2027 coverage; separately test permission and coverage.
- Advertised service but no usable stock, expired/uncertain lot, absent qualified staff; clinical status still independent.
- Unsupported coadministration pair; no automatic grouping.
- DE/FR switch: identical decision fields, calculations, source IDs and dates.
- Missing passage or draft rule: no affirmative factual claim.
- Offline, timeout, reset: safe partial result and no case retention/network transmission.

## 7. Booklet reader: highlight uncertainty and confidence

Local image quality/rotation → table/row/column localisation → local OCR or vision → separate administration date from EXP/lot → extract raw product/date + page/row coordinates → reviewed antigen mapping → validation → pharmacist confirmation → recalculate dependent outputs. Support manual additions, corrections, deletion of false entries and unreadable flag. Show original region next to extracted field. No fabricated full dates or product matches.

~~~typescript
interface ExtractedField<T> {
  raw:string; candidates:T[]; selected:T|null;
  page:number; rowId:string; bbox:[number,number,number,number];
  confidence:{score:number|null; kind:"ocr_raw"|"calibrated"|"unavailable";
    modelVersion:string; calibrationVersion?:string};
  reviewState:"unverified"|"confirmed"|"corrected"|"unreadable";
  decisionCritical:boolean;
}
~~~

Highlight exact uncertain text region on image and table: red/conflict or unreadable, amber/ambiguous or requires review, neutral/machine-read but unverified. Use text/icons as well as color. Show confidence per field as explicitly labelled raw model score, not medical correctness probability. Confirmed field gets separate human-verified mark, not fake 100% score. No score available → say unavailable. Calibrated probability $p_i=P(\text{field correct}\mid\text{score/features})$ only with independent labelled evidence. Optional Brier score $\frac1N\sum_i(p_i-z_i)^2$ with binary correctness $z_i$. Five booklets cannot establish robust calibration; use raw scores and manual review. Prioritise decision-critical ambiguity regardless of confidence. Do not average OCR scores into clinical certainty. Recompute after correction, show changed reason/status in both languages.

### 7.1 Swiss vaccination data interoperability

Use [CH VACD](https://fhir.ch/ig/ch-vacd/6.0.0/index.html) and [CH Term](https://fhir.ch/ig/ch-term/) published compatible versions. Map verified dose events to FHIR R4 Immunization (vaccineCode, occurrence, lot, status and provenance), forecasts to ImmunizationRecommendation (forecast status/reason/date criteria); keep uncertain evidence local, do not export guesses as administered events. Validate profiles before claiming conformance. No EPR integration required.

Provided scans: 12 images / five fictional booklets. Two independent reviewers transcribe vaccine/date/row and reconcile or mark ambiguous. Reserve complete DE and FR booklets, all crops kept with same person. Prior local smoke test touched all five, so report development holdouts; judge unseen booklet is independent demo. Evaluate correct vaccine/date pairs, omissions/inventions, wrong-row or expiry errors, decision-critical ambiguity recall, correction time and denominators. No cloud inference or external training on sponsor scans. See [visual reader](GSK_VISUAL_READER.md) and [booklet research leads](booklet-sources).

## 8. Intelligent questionnaire and 30-second counter UX

Start with age/assessment date, pharmacy canton, request and confirmed history; evaluate requested groups, ask applicable mandatory safety questions first, then only missing facts that could change decision. After each answer, recompute dependent rules. “Unknown” distinct from “no”; return safe partial answer before time cap.

Let $U(s)$ be severity-weighted unresolved decisions at state $s$, $C(q)>0$ cost of question, possible answers $a$:

$$q^*=\arg\max_{q\in Q}
\frac{U(s)-\sum_a P(a\mid s,q)U(s\cup\{q=a\})}{C(q)}.$$

No answer distribution provided; MVP use deterministic heuristic number/weight of affected unresolved predicates divided by cost. Safety questions hard priority, not optimised away. Do not optimise toward more vaccinations. Counter UI: independent indication, timing, permission, insurance, safety, local availability, next question, source passage, Show calculation. DE/FR from one decision object with reviewed translations. Patient handout short neutral why/next step, date only if supported; optional local print/QR only as permitted without remote patient storage.

## 9. Mentor discussion: multi-vaccine scheduling optimisation

The [private meeting transcript](GSK_PRIVATE_MEETING_TRANSCRIPT.txt) and [jury notes](GSK_JURY_NOTES.md) explicitly discuss whether vaccines can be combined, seasonal priority and showing patients a possible plan across appointments. Three appointments was illustrative, not a fixed target. This is a potential differentiator beyond an independent status checker: evidence-constrained scheduling, not automated treatment selection.

### 9.1 Formulation

Let $V$ be source-supported indicated doses (each dose has its own identifier, including sequential doses); $T$ finite candidate appointment dates within a review horizon; $x_{v,t}\in\{0,1\}$ dose $v$ scheduled at date $t$; $y_t\in\{0,1\}$ appointment used. Define $F_v\subseteq T$ as eligible dates after intersection of source-derived timing, age, season and verified operational constraints. Unknown readiness → unconfirmed, not booked. Pairwise coadministration compatibility $K_{vw}$ is true, false or unknown and must be sourced for actual formulations/context. Some combinations may need higher-order constraints; pairwise compatibility alone is not sufficient when more restrictive rules exist.

$$\min_{x,y}\quad \alpha\sum_{t\in T}y_t+
\sum_{v\in V}\sum_{t\in T}c_{v,t}x_{v,t}.$$

The first term counts appointments; second penalises delays or source-supported timing costs. Never invent medical urgency weights. Enforce medically required time windows as hard constraints before optimisation; use equal costs or transparent nonmedical tie-breakers where no sourced priority. Offer alternatives and pharmacist decision. Do not delay clinically time-sensitive doses merely to combine.

Constraints:

$$\sum_{t\in T}x_{v,t}=1\quad(v\in V),\qquad x_{v,t}\le y_t,\qquad
y_t\le\sum_v x_{v,t}.$$

$$x_{v,t}=0\quad(t\notin F_v).$$

For prohibited or unverified coadministration, do not put the pair together:

$$x_{v,t}+x_{w,t}\le1\quad(K_{vw}\ne T).$$

For sequential doses $v_i,v_j$ with a sourced minimum/maximum separation, define $\tau(v)=\sum_t d(t)x_{v,t}$ with ordinal day function $d$. If interval is expressed in days:

$$\Delta_{\min}\le\tau(v_j)-\tau(v_i)\le\Delta_{\max}.$$

Omit upper bound if no sourced maximum. Calendar-month/year intervals instead precompute compatible date pairs using calendarAdd; forbid invalid assignments via $x_{v_i,t}+x_{v_j,u}\le1$. Add capacity, site restrictions, valid prescription, safety, product and any cross-vaccine separation constraints when evidenced. A planning option may require future pharmacist screening; distinguish proposed versus confirmed appointments. If no feasible complete solution, return a partial schedule and explicit unresolved constraints, not silent dose omission.

### 9.2 How to calculate the optimum

1. Evaluate all groups independently; collect only reviewed indicated and schedulable dose events; keep unresolved ones in a separate “verify” list.
2. Calculate each date window from prior valid dose/age/season and effective rule version. Build feasible dates from allowed calendar slots; show whether stock/staff is confirmed or unknown.
3. Construct compatibility matrix from exact sourced passages, including formulation, condition and date constraints. Unknown is not assumed compatible.
4. Enumerate small sets of candidate dates/partitions for MVP or use a local integer/constraint solver (e.g. OR-Tools CP-SAT in Python). Do not send case to solver service. Set deterministic timeout and return safe partial schedule.
5. Evaluate only feasible assignments with objective above. Show which dates/doses were grouped, required intervals, reasons for priority and evidence; if ties, present options rather than pretending one is medically superior.
6. Pharmacist validates before any administration. No real appointment booking required; no follow-up contact data stored.

**Synthetic numerical unit test (abstract doses A/B/C, not real vaccines or clinical guidance):** candidate dates are ordinal days 0, 7, 14; $F_A=\{0,7\}$, $F_B=\{0,7\}$, $F_C=\{14\}$. Suppose A and B compatible under fictional rule, $\alpha=10$, $c_{v,t}=d(t)/7$ in arbitrary cost units. Schedule A+B at day 0 and C at day 14: two appointments, cost $10(2)+0+0+2=22$. A+B day 7 and C day 14 costs $20+1+1+2=24$. Splitting A/B across 0 and 7 costs $30+0+1+2=33$. Therefore the first assignment minimises this synthetic objective. If A/B compatibility is unknown, the two-visit solutions are infeasible; split into three if possible. The numerical weights/dates are solely software-test fixtures and must never be used as clinical rules.

### 9.3 Data feasibility and unanswered questions

D01 p.43 general timing is a lead from team analysis, not verified full compatibility data. D02 controls coverage, Rules/Cantons permissions, D05 RSV. No verified full product-specific compatibility matrix, approved seasonal priority weights or live appointment/stock feed. Ask mentors whether frozen sources provide all needed combinations, what precedence applies, whether exact product information can be consulted at freeze and how they want ambiguous combinations surfaced. Start with source-supported “today / later / verify” and limited combinations; expand only when evidence supports it. No unsourced claim that every vaccine can be grouped.

## 10. Evaluation, abstention and release gates

Define unit: case × vaccine × decision domain. Let $N$ be total labelled units, $A$ unresolved, $E$ incorrect resolved:

$$\mathrm{AbstentionRate}=A/N,\quad
\mathrm{Coverage}=(N-A)/N,\quad
\mathrm{SelectiveRisk}=E/(N-A).$$

Report undefined for zero denominators; distinguish appropriate safety abstentions from avoidable ones. Measure unsafe false-positive clearance count and rate among independently verified non-clearable cases. Example mathematical test: 100 units, 20 unresolved, 2 incorrect among 80 resolved: 20% abstention, 80% coverage, 2.5% selective risk. Do not present fictional numbers as measured performance.

Maximise decision coverage subject to safety, provenance and latency constraints. Zero observed unsafe clearances is a target, not proof of absolute safety. Workbook agreement does not equal independently validated medicine. Acceptance: all 208 unique lookup keys, boundary/conflict and missing data tests, expert-reviewed cases across eight groups, two Show calculations, 100% traceability on resolved factual claims, DE/FR equivalence, local OCR metrics, no patient retention, median <=30s and maximum tested <=60s. Measure time including input/reader review separately; timeout must show explicit unknowns.

## 11. Implementation plan and agent handoff

Related open proposal: [Two-track product architecture and Saturday patient-adoption research](GSK_TWO_TRACK_PRODUCT_PROPOSAL.md). It describes the pharmacy dashboard and optional patient companion, shared data contracts, consent boundaries, and field interviews. Persistent records/reminders are production possibilities, not permitted hackathon case storage; do not expand the P0 build at the expense of mandatory components.

P0: local import/validate workbook, source manifest, reviewed explicit rules, deterministic evaluator, eight vaccine statuses, bilingual patient view, local reader + highlighted uncertainty and correction, two calculations, safety regression tests. First demo subset may expose other groups as unknown but complete all eight before claiming compliance. P1: adaptive questions, uncertainty propagation, sourced multi-vaccine scheduling, fictional pharmacy capability, FHIR-compatible records. P2: licensed pharmacy directory/GLN integrations, actual inventory and booking, real-world clinical validation, Swiss medical-device software assessment and source governance.

Implementation agent: read this and existing pack/jury/reader files first. Keep pack local; do not transmit it to external models. Preserve prototype; implement in the team's chosen app repository, not by modifying original source files. Generate rules with exact approved evidence, review status and tests; unverified rules disabled by default. Do not invent actual intervals or contraindications from this architecture. Provide a rule coverage matrix (8 groups × domain), missing-source queue, test results and reproducible build. Use fictional examples only.

Team review questions: Which rules are already explicit enough to compile, which need product-level evidence, what is permissible under freeze, who validates the medical gold cases, which pharmacy data interface is available, and which sourced coadministration/timing constraints can be demonstrated before Sunday? Ask pharmacists what lookup takes longest; compare current workflow vs prototype using same fictional case. No confirmed external access or clinical validation at time of writing.
