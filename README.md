# START Hack Zürich 2026 team knowledge

**Internal prototype deadline: Saturday, 5 December 2026 at 06:00 Zürich time (CET).** By then the team needs the working interview version tested on the device it will take to the pharmacies. Reserve the time before the 08:00 opening for handoff and travel. [Saturday route](research/GSK_SATURDAY_ROUTE.md) · [Who received which email](research/GSK_SENT_EMAILS.md)

## What GSK needs at the pharmacy counter

**A pharmacist with a customer waiting should find a correct, neutral, sourced answer in under 30 seconds, see what still needs checking, and explain the next step with confidence.** The speakers described the time lost searching across sources. The team’s jury notes put the pharmacist’s consultation sheet first. In the closing discussion, the mentors described showing the patient which vaccinations could be grouped and how timing could affect the order, where the sources support it. [Opening pitch](cases/GSK-pitch-transcript.txt) · [Team’s original jury notes](research/GSK_JURY_NOTES_ORIGINAL.txt) · [Closing discussion](research/GSK_PRIVATE_MEETING_TRANSCRIPT.txt)

Start the demo with the customer’s question about flu and shingles. The pharmacist sees the one missing fact that would change the answer, what is due, whether the pharmacy can administer it here, and what basic insurance covers. Let them inspect the exact supporting passage, check an ambiguous booklet entry, and show the patient a plain-language next step in German or French. The pharmacist decides.

**Test of value for the field interviews.** Ask a pharmacist to work through the fictional case with their usual sources, then try the prototype on a comparable case. Record elapsed time, lookups and corrections, and which claim they would still double-check before speaking. Ask a reader to explain the next step in their own words. These are proposed tests; the team has yet to measure the outcome.

The team reports it received the GSK track in the [private closing conversation](research/GSK_PRIVATE_MEETING_TRANSCRIPT.txt). The case-page copies predate allocation. Check the participant platform for the sponsor pack and fictional booklet images. [Participant cases](https://app.hackleague.org/events/start-hack-league-zurich-2026/cases)

## Start here with your agent

**Required live Counterbook handoff:** [Implementation tracker on the application branch](https://github.com/luk-huebner/start-hack-zurich-2026-team-knowledge/blob/counterbook-app/research/COUNTERBOOK_IMPLEMENTATION_TRACKER.md) — privacy, field interview insights, portable vaccination record, open gaps and acceptance criteria. Read [AGENTS.md](AGENTS.md) first. Verify latest application code and update the canonical tracker after each task; do not create a competing status copy on main.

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

### Prompt to paste into a new agent chat

For Saturday morning, the [pharmacy walking maps, contact numbers and field plan](research/GSK_SATURDAY_ROUTE.md) cover Zürich Wiedikon, a nearby Aargau comparison and a French-language phone interview.

> Read the GSK sources linked above. Use the written brief for requirements and scoring, and the transcript and jury notes to understand the pharmacist’s workflow. Follow the outreach log to avoid duplicate requests. Investigate your assigned question and report the evidence, its source and date, what you checked, and one finding that would change your recommendation.

## Weekend logistics

Zürich local time. First partner slot Saturday 10:00–12:00, second 16:00–18:00. Sunday submission 08:00, internal target 07:00. Test the complete judge experience from another device. The spoken announcement described title and description as minimum fields and other uploads as optional, while the written guide lists six items. Verify required fields in the live submission flow. [Guidebook](https://startglobal1920.notion.site/Hacker-guidebook-START-Hack-League-Z-rich-2026-41b4da13be32806eb60cc113125b55dd) · [Event](https://app.hackleague.org/events/start-hack-league-zurich-2026)

This is the team's private research repository. Create the event submission separately. The preparation notes originate in [the earlier Zürich research repo](https://github.com/luk-huebner/start-hack-zurich-2026-research/tree/943ec7fb222443b6dbc118e324b51bf52f4c4cf3). The files under cases/ are copies of the team-provided participant-page text. The GSK originals are under data/GSK_Data_Pack. The pack is for internal hackathon use.
