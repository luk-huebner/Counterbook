# Two-track vaccination platform — product architecture and patient adoption research

**Status:** proposed, open for team discussion; 4 December 2026. Field research on Saturday 5 December in Zürich. Not an approved change to GSK scope, a clinical validation, or a demonstrated finding. Read [implementation proposal](GSK_IMPLEMENTATION_PROPOSAL.md), [pack analysis](GSK_PACK_ANALYSIS.md), [jury notes](GSK_JURY_NOTES.md), [mentor transcript](GSK_PRIVATE_MEETING_TRANSCRIPT.txt) and [Saturday route](GSK_SATURDAY_ROUTE.md).

## 1. Product vision: from one consultation to continuous preventive care

The proposed two-track platform connects pharmacist-led, sourced vaccination assessment to a patient-owned digital vaccination companion. The pharmacist is the professional decision-maker; the patient controls whether to accept a digital copy and how to use it. The paper booklet remains valid and is not replaced or destroyed by scanning. No requirement to install the patient app or consent to storage to receive a pharmacy consultation.

Hypothesis, not established demand: fragmented paper records, difficult interpretation and unclear follow-up create friction; a pharmacist-verified digital record, understandable explanations and optional reminders may improve continuity, awareness and accessibility. Test this before committing to a patient app.

### Patient journey

1. Patient arrives with paper Impfbuch or other record. Pharmacist explains the scan, its purpose and handling, and offers manual assessment if the patient declines.
2. Pharmacist enters minimum required facts, scans locally, reviews uncertain OCR fields, corrects errors, confirms supported dose records and resolves critical questions.
3. Shared deterministic engine evaluates indications, timing, permission, insurance, safety and availability separately. Pharmacist discusses options, sources, unknowns and possible follow-up dates.
4. Patient chooses an optional copy: printed/locally displayed explanation first; future app transfer only on explicit consent. Patient may decline transfer or keep paper only.
5. Patient sees verified past doses, information gaps, supported next-dose windows, source/version and consultation status. Education addresses what a vaccine is intended to protect against, reasons for recommendations, benefits/limitations, possible adverse effects, consequences of remaining unvaccinated and uncertainties, without fear-based or brand-promotional messaging.
6. Patient can find participating vaccination pharmacies, view advertised services and contact/booking options, and set optional reminders for supported follow-up dates.
7. At a subsequent consultation the patient selectively shares a current record; the pharmacist reviews it, verifies changes and records an actually administered dose only after administration. Recompute plan under applicable current rules.

## 2. Track A — patient application

| Module | Function | Boundary |
|---|---|---|
| Onboarding | Language, accessibility, consent and preferred paper/digital channel | No forced account, no unnecessary identifiers, no data retention in hackathon. |
| My vaccination booklet | Timeline, verified administered doses, historical provenance, vaccine components, date precision and missing records | Separate patient-reported/unverified from professional-confirmed events; never infer absence from missing documentation. |
| My vaccination plan | Upcoming recommended dose windows and optional pharmacist-approved multi-visit plan | Clearly distinguish clinical recommendation, due status, proposed appointment and actual appointment. Rule version and assessment date visible; recheck after changes. |
| Reminders | Opt-in locally scheduled notification, calendar file or printed next-dose card | Future production only for persistent reminders; no default messages with sensitive details on lock screen; easy mute/cancel, no push to third parties. |
| Pharmacy map | Swiss pharmacy directory, filter by vaccine/service, language, accessibility, contact and booking links where known | Advertised service is not legal authorisation, real-time stock or on-duty staff; label source and freshness. No location permission necessary for postal code/canton search. |
| Vaccination knowledge | DE/FR plain-language, reviewed education by vaccine category; why recommended, benefits and limitations, possible side effects, consequences of not vaccinating | Approved sources and version; no scare tactics, absolute guarantees, manufacturer promotion or unsupported personal risk estimates. |
| Questions and answers | Source-backed questions about vaccinations and personal plan | Clinical status from deterministic engine only; templates or constrained retrieval for explanation. No diagnosis, personal treatment advice or hallucinated evidence. “Unknown — ask pharmacist” when unsupported. |
| Accessibility and alternative channels | Large text, high contrast, accessible labels, short sentences, print/QR alternatives, assisted onboarding | Test older adults and people without smartphones; caregiver access requires separate authorisation, not assumed. |
| Record management | View source, corrections, share/export and revoke future access | Future governed patient-controlled record; explain limits of revocation for already received copies. |

Suggested navigation: Home / My booklet / Next steps / Find pharmacy / Learn & ask / Settings and consent. Home prioritises next confirmed step and unresolved items, not a score or pressure to vaccinate. Use neutral status language; distinguish not indicated, up to date, due, catch-up, and information missing.

## 3. Track B — pharmacy dashboard

| Module | Function |
|---|---|
| Pharmacy configuration | Canton, qualifications, site permissions and manually verified capabilities; future service and inventory adapters. |
| Counter consultation | Ephemeral case, age/date, requested vaccine, risk/safety facts, minimal adaptive questions. |
| Booklet digitisation | Local scan, original row crops, field-level raw OCR confidence, decision-critical highlights, correction, confirmation and missing/unreadable state. |
| Vaccination matrix | All eight groups: recommendation, timing, canton, insurance, safety, stock separately. Exact source passages and Show calculation. |
| Schedule planner | Source-supported coadministration and dose intervals, proposed visit options, unresolved constraints; pharmacist confirms. |
| Patient explainer | Shared structured result rendered DE/FR, neutral why/next-step information; print or display without app. |
| Handoff | Patient-authorised minimum necessary verified record and plan; no automatic consent or transfer. |
| Subsequent consultation (future) | Patient selectively presents record, professional verifies provenance, corrections and new administered events, reconciliation. |

Do not build a real patient CRM or a persistent pharmacy patient list during the competition. Existing pharmacy systems remain systems of record; future integration and legal responsibilities must be negotiated. Workflow should not require the patient to own a phone or sign up.

## 4. Shared architecture and trust boundaries

~~~mermaid
flowchart TD
  subgraph Pharmacy_Device
    A[Ephemeral questionnaire] --> V[Validated case facts]
    B[Paper booklet] --> C[Local OCR and evidence crops]
    C --> D[Pharmacist verification]
    D --> V
    V --> E[Local deterministic engine]
    E --> P[Professional decision dashboard]
    P --> F[Approved patient summary]
  end
  R[Reviewed versioned rules and source registry] --> E
  R --> K[Reviewed multilingual knowledge]
  F --> H[Optional patient-authorised handoff]
  H --> M[Patient view / local record]
  M --> N[Next steps and opt-in reminder]
  K --> Q[Patient educational Q&A]
  M --> Q
  S[Nonpersonal pharmacy directory adapter] --> MAP[Map and service discovery]
  MAP --> M
  M -. Future selective disclosure .-> A
~~~

Use one versioned decision schema and rule library, not two divergent medical engines. Public pharmacy directory and educational sources are separate from personal case data. A future locally evaluated patient plan may detect stale rules and prompt revalidation but never silently change a professionally confirmed event or suggest an administration as cleared. Clinical and legal decisions remain scoped to context and date.

Proposed repo/app modules (adapt to team's actual stack):
- packages/domain: case facts, verified dose event, decision fields, timing, unknowns, source refs, consent and handoff DTOs.
- packages/rules: offline reviewed rules, deterministic evaluator, date logic, uncertainty, adaptive questions, planning.
- packages/reader: local OCR, extraction validation, field highlights and corrections.
- packages/education: reviewed DE/FR templates and source-indexed explanations.
- apps/pharmacy: counter workflow, review, plan, handout.
- apps/patient: accessible record, plan, educational view, map, reminder settings.
- packages/pharmacy-directory: nonpersonal service/profile schema, fixture provider, future licensed adapter (pharmaGo / Refdata / MedReg).
- packages/interoperability: CH VACD-compatible mapping and validation.
- tests: domain unit tests, scenario fixtures, bilingual and end-to-end parity, offline/no-retention tests.

### 4.1 Handoff contract

~~~typescript
type Verification = "professionally_confirmed" | "patient_reported" | "unverified";
interface PortableDose {
  eventId: string; antigenCodes: string[]; rawProduct?: string;
  occurrence: { precision: "day" | "month" | "year" | "unknown"; value?: string };
  verification: Verification; sourceRefs: string[];
}
interface PortablePlanItem {
  group: string; recommendation: string; status: string;
  earliest?: string; target?: string; latest?: string;
  missingFacts: string[]; sourceRefs: string[];
  ruleVersion: string; reviewedAt?: string;
  appointmentState: "not_booked" | "proposed" | "confirmed";
}
interface PatientHandoff {
  schemaVersion: string; fictional: boolean; assessmentDate: string;
  intendedAdministrationDate: string; ruleVersion: string;
  doses: PortableDose[]; plan: PortablePlanItem[];
  language: "de" | "fr"; issuedAt: string;
  consent: { scope: "summary_only" | "selected_record";
    explicitlyAccepted: boolean; expiresAt?: string };
}
~~~

Do not put personal health data in URL parameters, public QR URLs, analytics, logs or notification payloads. A QR code is a transport mechanism, not consent or security. For the hackathon use one-device temporary views or an entirely fictional preloaded demonstration; reset clears the session. Optional print/display of fictional summary as allowed. No persistent record, real patient transfer, account, real notification or server storage. If cross-device transfer is demonstrated, use fictional fixture only and no network upload; never include real patient information. For production evaluate authenticated/encrypted, integrity-protected transfer with short-lived single-use credentials, recipient verification, informed scope, and proper key management. Record provenance and corrections; clinical records may have legal retention obligations that must be assessed before promising deletion. Avoid a new central database unless justified.

### 4.2 Future production privacy architecture (not current hackathon)

Options to investigate: patient-controlled encrypted local vault with secure backup and device recovery; consent-based integration with existing Swiss electronic patient record/CH VACD ecosystem; or regulated backend with strict access controls, purpose limits, retention and audit. Evaluate security, availability, portability, key recovery, caregiver access, access revocation, breach response and actual Swiss data-protection and medical-device obligations with qualified experts. No claim of current regulatory compliance. Separate consent for scan, record transfer/storage, reminders, location and any research use. Pharmacist cannot unilaterally enrol a patient. Offer accessible alternatives, including paper. The sponsor's no-storage rule takes precedence during competition.

## 5. MVP versus roadmap

| Scope | Hackathon | Later production |
|---|---|---|
| Pharmacy counter assistant, booklet reader, DE/FR patient explanation | Mandatory; P0 | Maintain validated rules |
| Patient companion | Temporary fictional read-only preview of verified booklet, plan and education | Persistent patient-controlled app after validation |
| Pharmacy map | Mock/fictional service profiles; public directory only if organiser permits | Licensed verified directory, GLN matching, stale/unknown badges |
| Notifications | Preview/fictional next-dose reminder or local print | Explicitly opt-in notifications/calendar, scheduling and updates |
| Q&A | Reviewed educational templates and source cards | Expanded curated retrieval with clinical guardrails |
| Patient transfer | One-device fictional handoff simulation | Consent-based secure interoperable transfer |
| Account/record storage | Prohibited for case data | Separate legal/security design and review |

Do not compromise the overnight 06:00 prototype deadline or mandatory pharmacist-first requirements for speculative mobile features. Recommended build order: shared domain/engine and reader → counter review/summary → patient preview consuming same object → only then map and reminder mock. Future app does not require a second independent engine or full native app during hackathon.

## 6. OPEN P0 field research: will patients accept pharmacy-led digitisation?

**Unresolved research question, not an assumption:** If a pharmacist offers to scan a paper Impfbuch, will patients—particularly older adults, people less comfortable with technology, and those preferring paper—actually consent to scanning, accept a digital copy, download/use an app and trust the follow-up information? These are separate decisions. A person may welcome a scan for the current consultation but reject persistent digital storage, or may want an app but not want to disclose history across pharmacies. Older age alone does not imply digital resistance.

**Why this is critical:** The entire two-track loop depends on voluntary adoption. Do not assume pharmacy enthusiasm translates to patient adoption. The patient must be able to decline without losing care. We need evidence before treating the patient app as core product rather than optional channel.

### 6.1 Saturday 5 December Zürich: short, non-leading interviews

Coordinate with [Saturday route](GSK_SATURDAY_ROUTE.md) and [outreach](GSK_OUTREACH.md). Aim for exploratory convenience sample: 8–12 adult passers-by if time permits (include willing adults 55+/65+ and younger adults, smartphone users and non-users); 2–4 pharmacists if available. This is a proposed target, not confirmed interviews or statistically representative. Use one fictional booklet/consultation preview, with permission. No real records, scans, diagnoses, names, phone numbers, exact ages or identifiable notes. No pressure, no recruitment inside pharmacies without permission. Record only anonymous aggregated reactions to fictional concepts; do not record audio or sensitive details. Stop immediately if someone declines.

Start with current behaviour, then present alternatives neutrally; do not open by telling people digitisation is better.

**German patient interview (3–5 minutes):**

- «Wie würden Sie normalerweise Ihren Impfausweis aufbewahren oder beim nächsten Termin wiederfinden?»
- «Was ist Ihnen bei einem Impfausweis wichtig? Was finden Sie an Papier praktisch oder unpraktisch?»
- Show fictional scan: «Stellen Sie sich vor, eine Apothekerin bietet an, dieses fiktive Impfbüchlein einzulesen, um die Beratung zu erleichtern. Die Einträge werden überprüft. Wie würden Sie darauf reagieren? Was müssten Sie vorher wissen?»
- «Würden Sie das Einlesen nur für die Beratung erlauben, wenn danach nichts gespeichert wird? Warum oder warum nicht?»
- «Wenn Sie zusätzlich selbst eine digitale Kopie erhalten könnten, würden Sie Papier, eine digitale Kopie oder beides bevorzugen? Was würde Sie davon abhalten?»
- «Würden Sie dafür eine eigene App herunterladen, lieber eine ausdruckbare Übersicht erhalten oder eine andere Lösung nutzen? Was wäre am einfachsten?»
- «Wer sollte Ihrer Meinung nach auf die digitale Kopie zugreifen dürfen? Was müsste passieren, damit Sie einer späteren Weitergabe zustimmen?»
- «Welche dieser Funktionen wären für Sie nützlich: Übersicht, Erinnerung, Apothekensuche oder Erklärung, warum eine Impfung empfohlen wird? Welche würden Sie nicht nutzen?»
- «Was wäre ein Grund, das Angebot abzulehnen, auch wenn die Apotheke es empfiehlt?»
- Show paper vs app preview: «Können Sie mir in eigenen Worten sagen, was hier der nächste Schritt wäre und welche Angabe noch geprüft werden muss?»

**French equivalent for willing participants:**

«Comment préféreriez-vous conserver votre carnet de vaccination ? Si votre pharmacien proposait de numériser ce carnet fictif uniquement pour la consultation, sans conserver les données, comment réagiriez-vous ? Souhaiteriez-vous ensuite une copie papier, numérique ou les deux ? Installeriez-vous une application séparée ? Quelles conditions de confidentialité seraient importantes ? Parmi les rappels, la recherche de pharmacies et les explications, qu'utiliseriez-vous réellement ? Qu'est-ce qui vous ferait refuser ?» Show the same fictional choice and ask for teach-back.

**Pharmacist questions:** Is scanning currently offered? How would you ask consent and handle refusal? How long would correction/transfer take? Would you trust a patient-held record, and what provenance is required? Would elderly or less digitally confident clients benefit from assisted onboarding or paper? What existing systems/workflows would be disrupted? Which data can be shared legally and through what channel? How are follow-up appointments currently handled? Would this add work or save time? Ask for anonymised workflow observations, not clinical cases.

### 6.2 Separate adoption funnel; no conflation

For offered fictional workflow, record:
1. Willing to allow local scan for current consultation (yes/no/unsure).
2. Willing to receive optional digital copy (yes/no/unsure).
3. Would install app versus paper/other digital channel (choice).
4. Would opt in to reminders and which channel (choice).
5. Willing to share selected record later with another pharmacy (yes/no/unsure).
6. Can correctly explain next step from fictional patient view (yes/no/unsure).
7. Main concerns: privacy, trust in accuracy, smartphone/device, complexity, paper preference, access/recovery, sharing, notifications, other. No identifiable details.

Record aggregate counts by coarse, optional age bands only if nonidentifiable; avoid tiny-group breakdowns or linking responses. Denominators matter: scan acceptance = willing to scan / asked; digital copy acceptance = willing to receive / asked; app adoption intent = would install / asked; conditional app interest among scan-willing = would install and scan-willing / scan-willing (aggregate tally only); actual adoption is not measured by interview intent. Never report as population estimates. Treat unsure separately, not as acceptance. Log reasons and usability obstacles, not private information.

### 6.3 Decision after field research

- Scan accepted but app rejected → pharmacist assistant + printed summary/optional portable record; no forced app.
- Digital copy accepted but install friction → explore accessible local web view or interoperable export after privacy review.
- Privacy concerns dominate → validate transparent consent, local-only processing and patient control; do not manipulate consent.
- Reminders valued but app unnecessary → consider opt-in calendar/printed appointment card.
- App interest and teach-back strong → build patient companion as optional second track, validate further.
- Pharmacists report high review/onboarding burden → prioritise faster extraction and verification before expanding product.

Ask GSK mentors during Saturday slot whether patient companion preview fits scoring, what transfer is permitted under no-storage rules, and whether they know validated patient adoption evidence. Report findings, counterexamples, limitations and resulting design decision to team. **Open until interviews; no claims of demand or consent yet.**

## 7. Implementation and acceptance

Shared engine outputs must match across both tracks and DE/FR. No second independent LLM clinical judgement. Patient view consumes approved structured decision and safe subset of provenance. Test declined scan and declined digital copy still allow consultation; uncertain extraction cannot silently become confirmed; user-reported events marked; no app required; stale plan labelled; map service listing not presented as stock; notifications off by default; no personal data persistence/transmission in competition; source-backed education with abstention; keyboard/screen-reader accessibility and large-text rendering.

P0 release for hackathon: meet mandatory GSK components first, demonstrate one fictional patient handoff and optional patient preview if capacity. Research questions remain open. Future release depends on consent/usability validation, qualified clinical/legal review, permissions for pharmacy-directory data and privacy/security architecture.

**Team decision sought:** Do we solve the pharmacist's consultation problem alone or add a voluntary patient continuity layer that patients will actually want? Tomorrow's interviews should inform that decision, not merely confirm the initial idea.
