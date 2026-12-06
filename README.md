# Counterbook — vaccination check at the pharmacy counter

START Hack Zürich 2026 · GSK track «The Trusted Vaccine Navigator» · Team: luk-huebner, janegov, gavelsvvvv

**A pharmacist photographs a customer's paper vaccination booklet and, within about a minute, sees which vaccinations are due today, which of them this pharmacy may give, who pays, and the official passage behind every statement. The pharmacist decides.**

Fictional data only. No medical advice. «Today» is 5 December 2026, as the organisers set.

## How it works

1. The pharmacist photographs each double page of the booklet: German, French or Italian, an old one with stamps, or the yellow WHO card. A customer can also show a QR code made on their own phone.
2. The pages are read on the pharmacy's own Mac with Apple's built-in text recognition, in a few seconds. No cloud recognition service is used.
3. Every entry is marked as read for sure, «please check» or «unreadable». When an entry cannot be read with certainty, the app says so instead of guessing, and shows the cut-out of the page next to it.
4. The pharmacist answers only the two or three questions that change the result: chronic illness, pregnancy, ticks, travel.
5. The rules are written out in code, not left to a language model: the Swiss vaccination schedule 2026, the health insurance rules (KLV, including the change on 1 January 2027) and the cantonal rules for pharmacies. Every conclusion links to the exact passage of the official document.
6. One card on top says, for example, «5 vaccinations due today, 4 of them possible here». Below it: what insurance covers, what the customer pays, what needs a doctor's order, and a plan for the visits.
7. For a trip the app shows the country's vaccinations from healthytravel.ch against the doses already given. For children under 16 it shows only the history and a referral, because pharmacies do not vaccinate them.
8. Before anything goes home with the customer, the pharmacist checks the read entries and releases the handout.

## Try it

The app is in [`app/counterbook`](app/counterbook). It needs a Mac with Node 22.12 or newer and Apple's command line tools (`xcode-select --install`) for the booklet reader:

```bash
cd app/counterbook
npm install
npm run build
npm start
```

Open `http://localhost:5180`. The start page has fictional sample booklets. The terminal also shows a QR code for phones in the same Wi-Fi. On Windows or Linux the app runs without the booklet reader, and entries are typed in. The [app README](app/counterbook/README.md) covers the details, the sources and the known limits.

## What was checked

- `npm test` in `app/counterbook`: 234 automated tests pass (1 skipped). They cover the rules, the cantonal permissions, payment, the booklet reader and the counter flow.
- An internal simulation with 30 fictional customers, run on 6 December. The booklets came from four sources: 10 we generated, 12 from the organisers' pack, 7 new German ones with handwriting-style fonts, stickers and stamps, and 1 case without a booklet. The customers were 7 to 88 years old, from 12 cantons, and some came with a phone profile. Results:
  - After the pharmacist checked the flagged entries, the recommendation matched our answer key in all 30 cases.
  - After the night's reader fixes, no entry was read wrongly while marked as certain.
  - Estimated time at the counter: about 70 seconds (median).
  - The scripts and generated booklets are kept outside this repository.
- Interviews with pharmacists in Zürich shaped the flow. Notes are in [research](research). The pharmacist leads, and nothing reaches the customer before the pharmacist has checked it.

This is a hackathon prototype, not a clinically validated tool.

## Sources

The rules quote these documents word for word, in [`app/counterbook/src/data/passages.ts`](app/counterbook/src/data/passages.ts):
- Schweizerischer Impfplan 2026 (BAG / EKIF)
- Referenzdokument Prophylaktische Impfungen, Art. 12a KLV (BAG)
- Kommentar zu den Änderungen der KLV vom 9. Juni 2026 (BAG)
- Erlaubte Impfungen in der Apotheke nach Kantonen (pharmaSuisse)
- RSV recommendations, update 2026 (BAG / EKIF)
- the organisers' cantonal table

Other sources:
- travel: healthytravel.ch (EKRM), facts only, each country page linked;
- pharmacies on the map: OpenStreetMap.

The organisers' pack in [`data/GSK_Data_Pack`](data/GSK_Data_Pack) is for internal hackathon use.

## Repository

- [`app/counterbook`](app/counterbook): the app (React + TypeScript, Vite; booklet reader in Swift with Apple Vision).
- [`research`](research): interviews, the [implementation tracker](research/COUNTERBOOK_IMPLEMENTATION_TRACKER.md) and proposals.
- [`scheduler`](scheduler/README.md): a reference module for visit planning.
- [`cases`](cases), [`data`](data), [`preparation`](preparation): the case texts, the organisers' pack and the team's preparation notes.

## Team knowledge base

The team's working notes from the weekend follow, kept as they were.

**Internal prototype deadline: Saturday, 5 December 2026 at 06:00 Zürich time (CET).** By then the team needs the working interview version tested on the device it will take to the pharmacies. Reserve the time before the 08:00 opening for handoff and travel. [Saturday route](research/GSK_SATURDAY_ROUTE.md) · [Who received which email](research/GSK_SENT_EMAILS.md)

### What GSK needs at the pharmacy counter

**A pharmacist with a customer waiting should find a correct, neutral, sourced answer in under 30 seconds, see what still needs checking, and explain the next step with confidence.** The speakers described the time lost searching across sources. The team’s jury notes put the pharmacist’s consultation sheet first. In the closing discussion, the mentors described showing the patient which vaccinations could be grouped and how timing could affect the order, where the sources support it. [Opening pitch](cases/GSK-pitch-transcript.txt) · [Team’s original jury notes](research/GSK_JURY_NOTES_ORIGINAL.txt) · [Closing discussion](research/GSK_PRIVATE_MEETING_TRANSCRIPT.txt)

Start the demo with the customer’s question about flu and shingles. The pharmacist sees the one missing fact that would change the answer, what is due, whether the pharmacy can administer it here, and what basic insurance covers. Let them inspect the exact supporting passage, check an ambiguous booklet entry, and show the patient a plain-language next step in German or French. The pharmacist decides.

**Test of value for the field interviews.** Ask a pharmacist to work through the fictional case with their usual sources, then try the prototype on a comparable case. Record elapsed time, lookups and corrections, and which claim they would still double-check before speaking. Ask a reader to explain the next step in their own words. These are proposed tests; the team has yet to measure the outcome.

The team reports it received the GSK track in the [private closing conversation](research/GSK_PRIVATE_MEETING_TRANSCRIPT.txt). The case-page copies predate allocation. Check the participant platform for the sponsor pack and fictional booklet images. [Participant cases](https://app.hackleague.org/events/start-hack-league-zurich-2026/cases)

### Start here with your agent

**LIVE implementation tracker — required for all Counterbook work:** [Privacy, interview insights, portable vaccination record and status/acceptance checklist](research/COUNTERBOOK_IMPLEMENTATION_TRACKER.md). Read [AGENTS.md](AGENTS.md) before changing the application; reconcile statuses against the latest code and tests before every handoff.

**Runnable scheduling reference:** [scheduler module](scheduler/README.md) — prioritised proposed visits, same-day grouping, reviewed intervals, follow-ups and unknown handling; includes synthetic tests and a 28-pair clinical review queue. Not a validated clinical matrix.

**Open product proposal and priority field research (Saturday, 5 December):** [Two-track platform — pharmacy dashboard + patient-owned vaccination companion](research/GSK_TWO_TRACK_PRODUCT_PROPOSAL.md). Test whether patients, especially older and less digitally confident adults, consent to local booklet scanning, want a digital copy, and would use a separate app. These are separate unvalidated hypotheses; paper remains an option. See section 6 for the neutral interview script and adoption funnel. Keep the mandatory pharmacy-first prototype and no-storage constraint.

**Implementation handoff:** [GSK implementation proposal — data sources, rule engine, safety, local booklet reader, uncertainty and multi-vaccine schedule optimisation](research/GSK_IMPLEMENTATION_PROPOSAL.md). Proposed specification for team review; includes direct workbook coverage audit, mathematical formulation, acceptance tests and constraints. Not a clinically validated ruleset.

**Start with the [track pack analysis](research/GSK_PACK_ANALYSIS.md) and [all 21 original files, including the slides](data/GSK_Data_Pack).** The pack confirms eight mandatory vaccine groups, five fictional booklets, a 5 December assessment date, and on-device case handling. Read the [full English GSK pitch transcript as supplied by the team](cases/GSK-pitch-transcript.txt) alongside the [written case and scoring weights](cases/GSK.txt). The transcript preserves the spoken examples, repetitions and transcription errors. Use the approved case sources to verify medical and reimbursement claims.

Continue with the [jury interview notes](research/GSK_JURY_NOTES.md), the [booklet image evaluation plan](research/GSK_VISUAL_READER.md) and the [research and pharmacy outreach log](research/GSK_OUTREACH.md). The sponsor pack is internal to the team.

For a pharmacy visit, download the [single-file Counterbook prototype](prototype/Counterbook.html) and open it in a browser. GitHub’s file view shows the HTML source. The prototype simulates one fictional dT entry with an unclear year. The pharmacist can leave the year open, confirm either example date and view the patient explanation in German or French. The visit date is 4 December 2026. Its two canton links are lookups, and insurance coverage is left open. The pack sets 5 December for booklet assessment and 1 January 2027 for the new coverage rules. The [German introduction and interview script](research/GSK_OUTREACH.md#vor-ort-in-zürich) can be used today.

1. Read the [case comparison and interview questions](research/CASE_ANALYSIS.md), then the relevant organizer text: [GSK](cases/GSK.txt), [u-blox](cases/u-blox.txt), [CST](cases/CST.txt).
2. The team now plans to finish the first working version by 06:00 Saturday for pharmacy visits starting at 08:00. Prioritise the fictional counter consultation, a checkable source, a correctable booklet entry and a patient explanation. Test this flow end to end on the device you will carry. The [earlier brainstorm and ten research assignments](research/OVERNIGHT_PLAN.md) are background. Use the morning interviews to choose what to improve during Saturday.
3. For the lessons behind this workflow, read the [previous winning team's playbook](preparation/HACKATHON_PLAYBOOK.md), [inside report](preparation/HACKATHON_INSIDE_REPORT.md) and [scorecard templates](preparation/NEXT_HACKATHON_KIT.md).
4. Treat the [pre-event handoff](preparation/PRE_EVENT_HANDOFF.md), [early schedule notes](preparation/EVENT_FACTS.md) and [original overnight job library](preparation/OVERNIGHT_AGENTS.md) as historical sources. The three case texts and latest team decisions take precedence. Check the participant platform for current deadlines and required uploads.

#### Prompt to paste into a new agent chat

For Saturday morning, the [pharmacy walking maps, contact numbers and field plan](research/GSK_SATURDAY_ROUTE.md) cover Zürich Wiedikon, a nearby Aargau comparison and a French-language phone interview.

> Read the GSK sources linked above. Use the written brief for requirements and scoring, and the transcript and jury notes to understand the pharmacist’s workflow. Follow the outreach log to avoid duplicate requests. Investigate your assigned question and report the evidence, its source and date, what you checked, and one finding that would change your recommendation.

### Weekend logistics

Zürich local time. First partner slot Saturday 10:00–12:00, second 16:00–18:00. Sunday submission 08:00, internal target 07:00. Test the complete judge experience from another device. The spoken announcement described title and description as minimum fields and other uploads as optional, while the written guide lists six items. Verify required fields in the live submission flow. [Guidebook](https://startglobal1920.notion.site/Hacker-guidebook-START-Hack-League-Z-rich-2026-41b4da13be32806eb60cc113125b55dd) · [Event](https://app.hackleague.org/events/start-hack-league-zurich-2026)

This is the team's private research repository. Create the event submission separately. The preparation notes originate in [the earlier Zürich research repo](https://github.com/luk-huebner/start-hack-zurich-2026-research/tree/943ec7fb222443b6dbc118e324b51bf52f4c4cf3). The files under cases/ are copies of the team-provided participant-page text. The GSK originals are under data/GSK_Data_Pack. The pack is for internal hackathon use.
