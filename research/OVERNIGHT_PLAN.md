# Zürich overnight research plan

**Current GSK deadline: Saturday, 5 December 2026, 06:00 Zürich time (CET).** Finish and test the first working prototype before departure for the 08:00 pharmacy opening. Use the [current team handoff](../README.md) and [field route](GSK_SATURDAY_ROUTE.md) for the overnight build and morning visits.

## Earlier pre-allocation research plan

The timetable below records the earlier ideation plan and has been superseded for Saturday morning.

**Team preference as of Friday evening: 1. GSK, 2. u-blox, 3. CST.** The team values mentor engagement and opportunities for creativity in its first two choices. The captain records preferences in the event app. Allocation and access to sponsor packs need confirmation.

## What winners actually used

| Winner and strength of evidence | What the team did | What to borrow |
|---|---|---|
| **Vibers, Reactive AI track, START Warsaw.** Two builders describe the run in posts visible on a teammate's feed. | Four machines pursued competing solutions to the same memory task. Agents shared discoveries and failed approaches. The team reports that its combined system handled all 146 test questions with citations. That describes coverage on its test set. Accuracy on unseen questions is unknown. | Give competing ideas the same brief and common acceptance questions. Keep failed observations for the strongest surviving proposal. Their experiment involved working pipelines. Our overnight equivalent is comparing evidence and sample walkthroughs. [Builders' accounts](https://pl.linkedin.com/in/antoni-pusz-8a5276443) |
| **Runtime Terrors, overall START Hack St. Gallen winner.** University of St. Gallen interviewed the team. | The team used Antigravity with Gemini, VS Code, IntelliJ and Claude Code. A conversation with Belimo shifted the idea from detecting anomalies to helping non-specialists interpret actuator signals. They cut scope halfway through and wished they had done it sooner. | Before people leave the opening, collect one example of work the sponsor already does well and one thing users still struggle to decide. Let that answer override our original idea. [HSG interview](https://www.unisg.ch/en/newsdetail/news/the-team-runtime-terrors-wins-start-hack-2026/) |
| **Giulia, 5U track and main-stage win at START Munich.** Co-builder Quirin Bauer reports both wins. | Their challenge supplied a freight forwarder's inbox. One agent per deal handled requests, quotes and bookings. That describes the product architecture. | Treat Giulia as existing work if CST asks about dispatch. Specify exactly where a shipment exception begins, who accepts the record, and how the outcome differs from booking freight. [Builder's account](https://de.linkedin.com/in/quirin-bauer) |
| **Wrench Board, second place in Anthropic's Opus 4.7 hackathon.** Organizer interview with the builder. | Alexis Chapellier names **Superpowers** for brainstorming and planning. He scoped separate domains and used five or six agents in parallel during debugging. A known electrical path on a motherboard gave him a concrete check. | Borrow the brainstorming skill's interaction pattern. Give each candidate a check whose expected answer a sponsor could recognize. The event lasted several days, so its staffing and timing transfer only partially. [Interview](https://claude.com/resources/articles/meet-the-winners-of-built-with-opus-4-7-claude-code-hackathon) · [Brainstorming skill](https://github.com/obra/superpowers/blob/main/skills/brainstorming/SKILL.md) |
| **CrossBeam, first place in Anthropic's Opus 4.6 hackathon.** Organizer interview and public repository. | Mike Brown used Claude Code and generated tests. The published product includes a city-research skill that goes from search to page retrieval to browser fallback, and a collection of example plans and correction letters. The current repo is evidence of the design, not an inventory of what was installed on judging day. | Route ordinary sources through search, use a browser for difficult pages, and keep an example with a known answer. [Interview](https://claude.com/resources/articles/meet-the-winners-of-our-built-with-opus-4-6-claude-code-hackathon) · [Project and test assets](https://github.com/mikeOnBreeze/cc-crossbeam) |
| **ARIA, Anthropic's Managed Agents prize.** Organizer interview and team's design documents. | The builders used GitHub Projects to write milestones and acceptance criteria. The project's MCP server exposes factory-data operations. Their plan connects judging criteria to things a judge can see. | Use the acceptance-criteria table tonight. Consider a custom MCP during the build if a repeated sponsor-data operation warrants one. [Team's PRD](https://github.com/zestones/Aria/blob/main/docs/ARIA_PRD.md) · [MCP design](https://github.com/zestones/Aria/blob/main/docs/architecture/02-mcp-server.md) · [Interview](https://claude.com/resources/articles/meet-the-winners-of-built-with-opus-4-7-claude-code-hackathon) |

Your TUM inside report supplies the best local calibration. An overnight reviewer produced six confirmed test findings that were fixed, yet checked only 22 of 54 transaction hashes in a broader audit. The saved history also records hitting the weekly usage limit. This time, divide work by question, record coverage explicitly, and hand the next worker a short status note. [Inside report](https://github.com/luk-huebner/start-hack-zurich-2026-research/blob/main/HACKATHON_INSIDE_REPORT.md) · [Original overnight playbook](https://github.com/luk-huebner/start-hack-zurich-2026-research/blob/main/OVERNIGHT_AGENTS.md)

## Tools to use

| Job | First choice | When another tool earns a place |
|---|---|---|
| Retrieve the briefs and sponsor wording | Use the captured participant case texts, pitch transcript and jury notes. The GSK deck is now in the [organizer pack](../data/GSK_Data_Pack). Keep the originals with their source and record any spoken clarifications separately. The public Notion guide points to the participant app. | Use the browser on a specific authorized tab for app-only material. Preserve the wording once so every worker reads the same version. [App guide](https://startglobal1920.notion.site/Hack-League-App-41b4da13be3280efa2cee67dfff91af4) |
| Research and inspect evidence | Built-in web search for discovery, original sponsor or organizer pages for verification, GitHub connector for private notes and public project files. All three paths worked in this conversation, including the in-app browser for public Notion. | If many public pages from the same site matter, Firecrawl's search and scrape functions are a possible accelerator when available. Start with one URL and check access and cost. For a paper or dataset, inspect the original methods, schema or sample. |
| Brainstorm and compare | Use the existing GitHub kit's gap table and scorecard as the common skill. The chair asks one question at a time and draws out two or three distinct ways to solve the same decision. | Superpowers is the winner-backed optional skill to evaluate for structured brainstorming. Its approach can be used in a conversation immediately. Use GitHub Projects only if the team already works there. [Team kit](https://github.com/luk-huebner/start-hack-zurich-2026-research/blob/main/NEXT_HACKATHON_KIT.md) · [Superpowers](https://github.com/obra/superpowers) |
| Coordinate and discuss | One Codex lead assigns up to three concurrent researchers in this session. Nine specialist assignments run in three waves. Each worker returns one short note. The lead sends a specific disagreement to a second reader. | Ten Chrome tabs can hold source pages for the team. Nominate one person or agent to operate interactive tabs. The worker count comes from the Codex session. [Subagent documentation](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Chrome extension](https://learn.chatgpt.com/docs/chrome-extension) |
| Test a browser-specific dependency | First verify that one worker can read an assigned public page and return the exact result. Browser access verified here was in-app. Access to the team's Chrome profile still needs this check. | Playwright MCP is an optional later choice for repeatable browser tests. Concurrent clients need isolated sessions or distinct profile directories if using persistent profiles. Tonight's desk research can run on the existing tools. [Microsoft's Playwright MCP](https://github.com/microsoft/playwright-mcp#user-profile) |

**Before entrusting the laptop with an overnight run:** keep it on power and the network, check the account's remaining usage, verify the agreed awake setting, and have the lead reopen two independently produced notes. This machine's active Windows plan currently lists **30 minutes to idle sleep on AC and battery**. Three research workers also reported a usage limit after returning their initial findings in this planning session. Put decisive evidence in a file after each wave. If capacity runs out, the saved shortlist and objections are enough for a human morning decision. No live overnight reliability test has been run.

## Ten jobs, including the lead

The role descriptions below double as dispatch prompts. Give each worker the common instruction and one row. The three track workers get the same questions, independent of the team's preference for CST. Each wave starts when its inputs are ready.

> Read the original brief, any sponsor remarks and your assignment. Return a note of up to 300 words. Distinguish the brief, sponsor conversation, public evidence, your own observation and inference. For each decisive claim give a page, link, field, or example someone else can inspect. Say which checks you ran, what failed and what you could not verify. End with one question for a named role and the observation that would change your conclusion. Limit activity to research, discussion and inspecting existing materials.

| When | Role | Assignment and result |
|---|---|---|
| Throughout | 1. Decision lead | Maintain one decision sheet. Record the preference cutoff, actual assignment, sponsor criteria, evidence, and disputed claims. After allocation, direct all workers to the assigned case and compare two candidate approaches. |
| First wave | 2. CST | Name the person making a decision, the input, today's process and the missing evidence. Return the best candidate that fits the actual brief. Assess shipment exceptions only if the brief supports it. |
| First wave | 3. u-blox | Apply the same questions. If hardware or location data matters, identify which exact input the team and judge can access. Return the strongest idea and a reason to drop it. |
| First wave | 4. GSK | Apply the same questions. Identify the intended user, the workflow the brief permits, and an example suitable for a public demonstration. Return one verifiable outcome and the largest uncertainty. |
| Second wave | 5. Existing solutions | For the leading two, reproduce today's simplest workaround on paper, find the closest product or prior winner, and identify what it already solves. Look for an existing feature that would invalidate our pitch. |
| Second wave | 6. Data and access | Inspect a provided or public example for each finalist. Identify one indispensable field, units, missing values, access conditions and an expected output. Show the observed value or label the dependency unverified. |
| Second wave | 7. Competing ideas | Starting from the sponsor's decision, design two distinct alternatives to the favorite. Include a plain form, rule, or manual process if appropriate. Explain what each gives the user and where each fails. |
| Third wave | 8. Independent reviewer | Receive the two best candidates without their authors' rankings. Read the brief and evidence independently. Find the strongest reason each could fail. Route one decisive objection back to its author. |
| Third wave | 9. Judge and audience | Give each candidate a 60-second walkthrough on paper. Name the judge's input, the visible outcome, and how the judge can tell it is correct. Flag any moment that depends on a narrator's assertion. |
| Third wave | 10. Sponsor interview lead | Formulate the one question whose answer would change the ranking, and prepare a sample to put in front of the partner. Record who decides, what they do today and what would justify a pilot. |

## Friday discussion and Saturday decision

| Zürich time | Activity and decision |
|---|---|
| Fri 19:00–20:00 | Use the captured briefs and their published scoring weights. Collect available examples. During matchmaking, ask a partner for the last time the problem happened and what the person responsible actually did. If a conversation is unavailable, record the question and carry it to Saturday. |
| 20:00–22:00 | Team brainstorm and first wave. Give each teammate five quiet minutes to write one idea and one objection. Share them after all three track notes are in. Keep two candidates with the strongest connection to a mandatory requirement and an available example. |
| 22:00–00:00 | Second wave. Apply the same comparison to both candidates. Write down what the baseline produces for the sample. Capture missing data before treating it as available. |
| 00:00–01:00 | Third wave and relay. The independent reviewer sends the strongest objection to each author. The lead records the original claim, contrary evidence, response and resulting change. |
| 01:00–06:30 | Pursue only questions that can change the ranking. Give each follow-up a concrete stopping point, such as finding one field in one sample. If a partner must answer, prepare the question. If the evidence is exhausted, finish early and let the team sleep. |
| 06:30–08:00 | Lead prepares a one-page brief. Team discusses the strongest objection, selects its first demonstration within the assigned case and names a fallback approach. |
| Sat 10:00–12:00 | Bring the selected example and the pivot question to the first official partner slot. Use the answer to confirm or revise the morning decision. [Organizers' guidebook](https://startglobal1920.notion.site/Hacker-guidebook-START-Hack-League-Z-rich-2026-41b4da13be32806eb60cc113125b55dd) |

## The morning decision sheet

Use one row per finalist. Record a pass, fail or unknown for every mandatory requirement. Apply the sponsor's published weights if supplied. Where the rubric is silent, compare the strength of the evidence in words.

| Candidate | Exact requirement and source | User, decision and current baseline | Sample inspected and expected output | Judge action and proof | Strongest objection and pivot trigger |
|---|---|---|---|---|---|
| Lead | | | | | |
| Fallback | | | | | |

For example, if CST confirms exception handling is in scope, compare three anonymized reports in the current workflow and a proposed text interaction. Include a report with a missing critical field. Record time to a correct ticket, which fields were guessed or omitted, and whether a dispatcher can recover. A paper walkthrough can uncover missing information overnight. A speed-improvement claim needs a measured comparison during the build. If the baseline wins or the sponsor identifies a different bottleneck, move to the fallback.

The final line should say who will build the first demonstration, what a stranger can do with it, and which remaining question goes to the sponsor.

