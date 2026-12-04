# Inside the previous win (team edition)

Sections 2–5 from the preparation repository at commit 943ec7fb222443b6dbc118e324b51bf52f4c4cf3 cover ideation, evidence, technical decisions, collaboration and lessons. The team won first in API3 and third in the TUM Blockchain Track.

## 2. How we got to a problem that was worth solving

The idea did not arrive in one step. These are the turns, in order, in Munich time. [record, with the lesson as inference]

| # | When | What happened | The move to repeat |
|---|---|---|---|
| 1 | Thu 21:15 | We started from a weak inherited plan: customer interviews, and an agent that checks a company and then pays | Say out loud what is wrong with the current plan |
| 2 | Thu 21:15 | You brought a bar: build what 200 teams with the same AI tools and sponsor docs would not arrive at, and prove why it is better | Fix the bar before generating ideas |
| 3 | Thu evening | All tracks and sponsor material read, then the live services probed. Calls the local catalogue labelled free asked for payment. Evidence cost about 0.001 per call, so "buy evidence cleverly" died as a headline | Test the sponsor's service. Do not trust a list of it |
| 4 | Thu 21:35 | **The gap was found** (see below) | Look for the five parts of the gap formula |
| 5 | Thu evening | You asked for a wow effect from a case study (farm data), then said: do not copy one case study, and bring in more business users | Push from one example to the pattern behind it |
| 6 | Thu 21:45 | The pattern became "the data pays": one engine, several buyers (creator payouts, sunshine cover, rainfall cover) | Separate the engine from the use case |
| 7 | Fri morning | You doubted demand and platform coverage. Four short checks were defined, any of which could change the lead idea | Turn each doubt into a check |
| 8 | Fri morning | Teammates' AI-written ideas were assessed. Several AI outputs landed on the same idea | If your AI keeps producing it, so do other teams' |
| 9 | Fri 08:23 | You set the goal: optimise for winning, so track wording and judges come first. Ideas were re-ranked on the weights, and earlier advice to skip a 10-point bonus was reversed | Score on the rubric, not on what sounds like a business |
| 10 | Fri 08:36 | You refused to lock early. Result: nine checks, ten idea families, a decision gate at lunch | Ideate until a stated time, then gate |
| 11 | Fri 10:00 to 11:30 | Compiler crashed on the laptop, so CI ran it. The sponsor's signed example passed verification in contract tests. Four paid calls showed the data fields, and that a missing tweet returns an empty record marked successful | Kill the biggest technical risk first |
| 12 | Fri 11:33 | Engine, contract and tests with real signed data, while the hero use case was still open | Build what every candidate needs |

### The gap, written as a formula [inference]

| Part | In our case |
|---|---|
| A wish in the sponsor's own words | Cardano: pay only for work that passed a check |
| A missing mechanism, checked | We found nothing in its payment tools that did that check automatically (a web search, not proof) |
| An ingredient that exists elsewhere | API3 signs every data response |
| A cheap proof that the two fit | 11 of 11 signatures had the format the Cardano contract language can check |
| A way for a judge to try it | Change one number and watch the contract refuse |

If one of the five is missing, the idea is a wish. For the next event, fill this table for every candidate. It works without blockchain and with one sponsor: take the gap between what the track text promises and what the sponsor's starter kit does by itself.

## 3. The system itself

### In plain words

Two sides agree on a condition. The money is locked. A trusted source signs what happened. A contract checks the signature, the question asked, the age and the rule. It pays, or the money can be taken back after a deadline. A scheduled helper (the keeper) fetches the data and submits it, within a spending limit.

### Why it was the strong part [inference]

- **One engine, many stories.** Creator likes, rainfall and a price feed ran on chain on one contract design, and a YouTube view count passed its tests (not run on chain). A new use was a new template.
- **It survived changes of mind.** The hero changed and a demo was demoted without a rebuild.
- **It served two tracks at once** and gave the audit track one thing to audit.
- **It could be attacked in public.** The tamper bench turned a claim into something a judge could test.
- **Attacking it paid off.** The flaw (one payment releasing two escrows) was confirmed and fixed the same afternoon. Tests went 39, 55, 65, 73, 78.

### The reusable shape

| Layer | Question to answer for any new system | Our version |
|---|---|---|
| Terms | What is fixed up front that nobody can edit later? | Signer, request, rule, deadline, payee |
| Evidence | Who vouches, and can a machine check it? | A signed API response |
| Gate | What refuses by default? | The contract |
| Action | What really changes when it passes? | Money moves |
| Fallback | What happens if nothing arrives? | Refund after the deadline, signed by the refund party |
| Operator | Who triggers it, with what limits? | Keeper with a spending cap, backoff and a log |
| Proof | How does a stranger verify it? | Transaction hashes, tamper bench |
| Limits | What does it not prove? | `TRUST.md`: a signature shows who said it, not that it is true |

### Design rules we found by building [record]

- Bind identity into what gets signed: author id, post id and creation time.
- Treat "success with empty data" as a failure.
- A fresh signature is not a fresh observation.
- Let one action spend one thing. The flaw came from two releases reading the same payment.
- The client rechecks what the server offers before paying.
- An error message can arrive although the payment landed. Look up the state before retrying.
- Derive polling frequency from the cost of each look.

### Where it is still weak

One pinned signer key with no rotation or registry. No dispute process. Bought likes are not detected. No external audit. Testnets only. The agent-network layer never ran against the real service.

## 4. How we worked

| Part of the working system | What it did | Keep or change |
|---|---|---|
| One long build chat | Held the whole project. 42 of your 105 messages in it during the event were 30 characters or less: the AI proposed the next step and you approved | Keep the short loop, split the chat |
| Side chats | Explained things and prepared questions without derailing the build | Keep |
| Decision memo | A running log with every turn and its reason. It carried context across long sessions | Keep, but add a one-page current state on top. It grew past 100 KB |
| Small check scripts with a dry run | Showed the price before anything was paid | Keep |
| CI on GitHub | Compiled and tested what the laptop could not | Set up in the first hour |
| Proof files | Receipts, trust limits, audit notes, an iteration log | Keep, start on day one |
| Team pack | Numbered notes: briefing from zero, open tasks, workplan, pitch sheet, video runbook, checklist, paste-ready submission text | Keep, write the briefing earlier |
| Second agent overnight | Own computer, own branches. Secret scan, claims audit, extra tests, break-it test, reading the README as a stranger. Six confirmed findings from its tests were fixed | Keep. Its claims audit stayed partial (22 of 54 transaction hashes opened), so give it narrower jobs |
| A second outside audit | Led to a transaction journal | Keep if time allows |
| You and the team | Logins, captchas, the test tweet, mentor talks, recording, publishing | Plan these as tasks with owners |

### What the human side added [inference]

The turns that changed the result mostly came from you or the team: the differentiation bar, "optimise for winning", not locking early, the teammate's critique that led to the attack matrix, "this looks like a prediction market", mentor speeches pasted in full, and asking minutes before the deadline whether the judge test worked.

### What it cost [record, counted from the saved transcripts]

- The main chat made about 1,500 model requests and wrote about 2.2 million output tokens.
- It re-read about 809 million tokens of cached history, roughly 540,000 per request. Side chats were about 2% of that.
- The first message after the event, on 1 November, hit the weekly limit.
- [inference] The expensive habit was one ever-growing chat. A fresh chat per phase, started from a short status file, would cost far less. These counts do not convert directly into plan percentages.

## 5. How to do better next time

| What went wrong | What it cost | Change | By when |
|---|---|---|---|
| Decisive talk with the main sponsor came Friday evening | Our position moved late to "a bridge" | Visit the main sponsor first | Hour 2 |
| The main track story moved between agents and creators, and its key partner layer ran only against a stand-in | Probably the Cardano placing [inference] | Pick as main track the one whose own technology is at the core. One user, one sentence. Run the sponsor's real service early | First midday |
| Web interface arrived about two hours before the deadline | Integration in the last stretch; the first real run through it had a failed payment | Agree the interface between engine and UI, ship a thin version early | First afternoon |
| Live site depended on a laptop and a tunnel | "Service offline" while the video waited | Decide hosting | Day one |
| Judge test failed on every case near the deadline (wallet state) | Nearly lost the pass/fail gate | Repeat the judge's path on a schedule and in the last 30 minutes | From first deploy |
| Publishing the submission was still open in the last quarter hour | Risk of not being judged | Publish early, then edit | Last morning |
| Toolchain crashed, no Docker, faucet captchas, weak train internet | Hours on Friday morning | Test tools, logins and limits at home | Night before |
| Test data budget was capped with no refill | Had to ration demo runs | Read limits first, save every paid response | Hour 1 |
| The pitch says a like became a payout "in 53 seconds". The record says the release was **submitted** 52.9 s after the click | A judge could catch the difference | Word every number exactly as the receipt does | Always |
| The AI stated things it had not fully checked (no captcha on a faucet; who could reach the hosting links) | Corrections later | Ask "how do you know?" and keep a "not verified" list | Always |
| A seed phrase was shared as a picture; placeholder secrets landed in hosting | Exposure risk | Secrets rule told to the whole team at the start | Hour 1 |
| Keeper released our own public test bench once, and nearly a second time | Broken demo state | Protect demo fixtures from your own automation | When automation starts |


