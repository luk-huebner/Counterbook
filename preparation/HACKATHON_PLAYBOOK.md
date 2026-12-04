# Hackathon playbook

From the TUM Blockchain & AI Hackathon, Munich, 30 to 31 October 2026. Written on 3 December 2026 from the main build chat, its five side chats, the team notes and the repository.

**[record]** means it happened and is in the chat or the files. **[inference]** means it is an explanation after the fact. There is no written judge feedback in any of our material.

## 1. The result

| Track | What it asked for | Result |
|---|---|---|
| API3, "Any API in your contract" | A contract that acts only on authenticated data, passing a live tamper test | **1st place** (€1,000) |
| TUM Blockchain Track | The most serious projects, the ones most deserving a security audit | **3rd place** (audit credits; reported as €2,000, the organisers' slide lists USD 2,000, valid one year) |
| Cardano, "Agentic Commerce" (our declared main track) | An agent or service that does a useful job and gets paid | No placement reported |

The project: **Pay-on-Proof** (website: CreatorPay). A Cardano contract checks an API3-signed response itself, then pays the creator or refunds the brand.

## 2. Ten rules

1. Decode the challenge before you look for ideas.
2. Build what 200 teams with the same AI tools would not arrive at.
3. Look in the gap between what one sponsor wants and what another can do.
4. Build one engine and show one hero use case.
5. Kill ideas with cheap checks, not with opinions.
6. Clear the pass/fail requirement in the first half day and save the proof.
7. Have someone attack your work, fix it, and tell the judges.
8. Give every claim a receipt. Name your limits before anyone asks.
9. Let the judge operate the demo.
10. In the last hour, only test what the judge will touch.

## 3. How to spot the real goal of a challenge

### Step A: collect every source

Track page, opening slides, partner slides, workshops, judging briefing, last edition's winners. [record] Our opening deck was only images, and reading it exposed a gap: API3 wanted "a way for judges to send responses", and what we had needed the judge to own a funded wallet.

### Step B: fill one win sheet per track

| Field | Question |
|---|---|
| Gate | What is pass or fail? What disqualifies? |
| Weights | Where are the points? |
| Their words | Copy the wish list exactly, and use those words later |
| Extra proof | Transaction hash, contract address, public link, tamper test? |
| Judges | Who are they, engineers or strategy people? |
| Format | Video length, slot length, booth or judged from the page only? |

[record] API3 weights: real use case 40, signed data matters 30, execution 20, novelty 10, plus up to 10 for repeated autonomous cycles. Knowing that novelty was only 10 stopped us from over-valuing clever ideas.

### Step C: ask why the sponsor is paying for this [inference]

| Track | The text said | What sat underneath | Our answer |
|---|---|---|---|
| Cardano | Agents lack standard ways to get hired, paid and trusted | People using their payment rails and their agent network (Masumi) | Payment straight into our contract; a late bridge to Masumi, tested only against a stand-in |
| API3 | Your contract verifies signer, request and freshness | Their signed data deciding real contracts, in new places, plus product feedback | A verifier on a chain we were told was not connected, a tamper bench, a real question about signer keys |
| TUM | Projects that most deserve an audit | Teams that take safety seriously and might continue | We found and fixed our own flaw and listed what is still open |

### Step D: talk to sponsors early and write down their exact sentences

[record] What we heard and what we did with it:

| They said | We read it as | We did |
|---|---|---|
| API3 is not integrated with Cardano | An opening | Made that the centre of the pitch |
| A rival to their agent network would have to be much better | Do not compete | Positioned as a bridge, not a replacement |
| They value iteration and adaptation more than a finished product | Show the journey | Kept `ITERATIONS.md`: challenge, change, evidence |
| Think of it as a service; no numbers needed, but show you thought about it | Be honest about money | Wrote `SERVICE.md`, including that we lose money on each job today |

Our miss: the decisive Cardano conversation came on Friday evening. Have it in the first two hours.

Questions worth asking at a sponsor desk:

1. What do you wish teams would build that they usually don't?
2. What do you see too often?
3. How exactly will you test the requirement?
4. Does this approach qualify? (Describe yours in one sentence.)
5. How is this problem handled today, and what goes wrong?
6. What would you want to see two weeks after the event?

## 4. How we found the idea

[record]

1. **Dropped the wrong plan.** The first workspace was drifting into customer-interview research, which does not fit a two-day event. The earlier idea (an agent checks a company, then releases a payment) was something a good coding agent could build from the sponsor docs, and a large wallet company had just announced something close.
2. **Set the bar in one sentence:** "Build something that 200 participants with the same AI tools, starter kits and sponsor documentation would not naturally arrive at, and prove why it is better." Five tests came with it: not obvious, technically defensible, measurably better than a plain baseline, worth paying for, and demonstrable live.
3. **Mapped what each sponsor had and lacked.** Cardano asked for payment only for work that passed a check. We found nothing in its payment tools that did the check automatically. API3 signs every response. Cardano contracts can verify that kind of signature. The idea sat in that gap.
4. **Widened one example into an engine.** A farm-data case study became "signed data pays": creator payouts, sunshine cover, rainfall cover, all on one contract.
5. **Picked the hero for the rubric and the live moment.** Someone likes a post and money moves. Weather stayed as the fallback and the proof of breadth.
6. **Judged every idea against the rubric, including the team's AI-written ones.** Nothing was deleted; it was parked with a written reason. The common weakness: AI in the headline, blockchain as a payment pipe, and no trusted data deciding anything. When several AI outputs land on the same idea, other teams will have it too.
7. **Did not lock early.** Ideation ran into Friday with a list of kill checks. Four paid data calls (0.14 test dollars) showed the fields we needed existed, and that a missing tweet returns an empty record marked successful. We would not have guessed that.
8. **Let the hero change and kept the engine.** A price-threshold demo was demoted after the observation that it looked like a prediction-market bet.

### Your own moves that changed the result

- Asking for more than a copy of the case study.
- Saying plainly: optimise for winning, so the track descriptions and judges matter most.
- Refusing to lock an idea before checking alternatives.
- Pasting mentor speeches and team criticism in full and asking what should change.
- Asking to be briefed well enough to answer follow-up questions before meeting a mentor.
- Asking, minutes before the deadline, whether the tests worked on the judges' devices. They did not (see section 9).

### Idea scoring sheet

| Idea | Can it pass the gate? | Fit to weights | Matches sponsor words | Live moment | Biggest risk and a check under 30 minutes | How many teams will have it? | Who pays? |
|---|---|---|---|---|---|---|---|

## 5. Why we probably won [inference]

1. **The pass/fail gate was cleared with room to spare, and the judge could try it alone:** a public page with no signing key, one valid response and four rejected ones, and a box to paste your own.
2. **The sponsor's technology was the core.** Remove the signed data and nothing works. That serves the two heaviest API3 criteria, 70 points together.
3. **It was something new to them.** To our knowledge, no earlier Cardano contract checked an API3 signature. We did not do a formal search.
4. **Every claim had a receipt:** transaction hashes in `PROOFS.md`, tests in CI.
5. **We attacked our own contract and found a real flaw** (one payment could release two escrows), fixed it within about half an hour, and kept the old version as evidence. This probably mattered most for the audit track.
6. **Limits came first.** `TRUST.md` says what the contract does not prove.
7. **Something real happened:** a like led to an on-chain payout; the release was submitted 53 seconds after the click.
8. **The project visibly moved under challenge:** 15 logged challenges and changes.
9. **The core worked by Friday lunchtime,** so the remaining day went into evidence, hardening and the demo.

**Why Cardano may not have placed** (guesses, worth asking the organisers): the Masumi layer never ran against the real service; our story moved between agents and creators; the data was paid for on another chain; a larger prize likely drew stronger competition.

## 6. What the 36 hours looked like [record, Munich time]

| When | What happened |
|---|---|
| Thu evening | Read all tracks, wrote a decision memo, set the direction |
| Fri morning | Idea comparison, kill checks, first paid data calls |
| Fri 11:33 | Engine, contract and tests with real signed data |
| Fri 12:18 to 12:38 | First paid request on testnet; lock, release and refund on chain |
| Fri 15:30 to 16:30 | Team critique, attack list, flaw found and fixed |
| Fri 18:52 | Public judge page online |
| Fri 19:25 | A real like released a real escrow |
| Fri about 21:00 | Cardano team conversation, position changed to "bridge" |
| Fri about 23:00 | Iteration log and service page |
| Sat night | A second agent on another computer ran tests and audits on separate branches |
| Sat 12:10 | Judging plan: scope frozen, video script, booth plans |
| Sat 13:00 to 14:05 | Web app integrated, with fixes from real runs |
| Sat 14:44 | Repository made public |
| Sat 14:49 to 14:53 | Judge page found failing on every case, fixed, re-verified |
| Sat 15:00 | Deadline |

## 7. Plan for the next one

Scale the times to the event's length.

| Phase | Do | Done when |
|---|---|---|
| Night before | Read everything; fill win sheets; check the code-reuse rule; test your toolchain on your own machine; note faucet, credit and rate limits | One page per track |
| First 3 hours | Sponsor desks; claim credits and test funds; cheapest checks on the riskiest assumptions | Each idea has a yes or no from a real test |
| First midday | Decide with the scoring sheet; name a fallback | One engine, one hero, one fallback |
| First afternoon | Thinnest end-to-end path through the gate; save the evidence immediately | A receipt exists |
| First evening | Team critique; attack your own work; second sponsor conversation; log changes | A list of challenges and what changed |
| Night | Second agent on a separate machine: secret scan, claims audit, tests, red team, break-it test, read the README as a stranger | Reports waiting by morning |
| Last morning | Freeze scope; record the video early; publish the submission early and keep editing | Published, not saved as draft |
| Last 2 hours | No new features. Test every link and demo logged out, on another device. Rehearse three times with a timer | The judge's path passed in the last 30 minutes |

## 8. Pitch, video and booth

**One sentence a non-expert can repeat:** a concrete user, one thing they can now do, one guarantee. Ours: "Pay only when signed data proves the work is done."

**The first 15 seconds:** what was missing, what we built, what it makes possible, one measured proof.

**Demo order** (partly taken from the transcript of a previous first-place Cardano demo):
- Names, then the product in one sentence. Be in the live demo by 0:20.
- Use an everyday action anyone understands.
- Talk over waiting time. Cut it in the video and say you cut it.
- Tell one failure and how the system handled it.
- Show the receipt early, not at the end.
- Say what is next, in one line.

**At the booth:** hand the judge the phone or laptop. Prepare plan A (live and interactive), plan B (no external dependency) and plan C (recording and old receipts). Setup time counts against your slot.

**Have honest answers ready:** Why is this better than an ordinary backend? What if the data is wrong or gamed? What did you build here and what did you reuse? Who pays and why? Is it safe for real money? How does it differ from the closest earlier winner?

**Never claim** what you did not run, "first" without "to our knowledge", customers you don't have, or an audit that did not happen.

## 9. Traps we hit

| What happened | Rule |
|---|---|
| Nine minutes before the deadline, the judge page failed all six cases: the wallet funding the test only had small coins left | Re-run the judge's path in the last 30 minutes |
| The website was deployed without the service behind it and showed "offline" while the video was waiting | Decide hosting on day one |
| The first real run through the website had a failed payment; we added a retry | Do real end-to-end runs early, not only tests |
| Test data money was capped, with no refill | Check limits in the first hour |
| The contract compiler crashed on the ARM laptop | Check tools on your hardware; keep a CI fallback |
| Code written before the start did not count | Read the rule, start a clean repository |
| The live site depended on one laptop and a temporary tunnel | Give judges something that runs without you |
| The web interface arrived about two hours before the deadline | Agree the interface contract with teammates early |
| A wallet seed phrase was pasted into the chat as a picture | Never paste secrets; if it happens, treat the wallet as exposed |
| The name wavered between Pay-on-Proof and CreatorPay | Choose names on day one |

## 10. Working with AI and the team

- Keep one main chat for the build and ask side questions in side chats.
- Let the AI propose the next step and approve in short steps.
- Run a second agent overnight with strict rules: own branch, new files only, no secrets, no spending, mark anything unrun as "not verified".
- Get an independent second review and check its findings before acting.
- Paste outside AI output as something to test, not as a plan.
- The organisers' own advice: don't let AI pick the idea, talk to the partners, and understand how your project works, because judges will ask.
- Keys stay in ignored files. Ask before anything spends, publishes or deletes. Fetch before pushing when teammates can write.

## 11. What this playbook does not know

Add these while you still remember them:

- What the judges asked at the booths and what they reacted to.
- Who won the Cardano track, and with what.
- What ended up in the final video.
- What teammates did outside this chat.

## 12. Prompt for the new chat

The fuller version of this prompt, with templates, is in `NEXT_HACKATHON_KIT.md`; the reasoning behind these rules is in `HACKATHON_INSIDE_REPORT.md`. Copy this file into the new hackathon folder, start a new chat there, and paste:

```text
Read HACKATHON_PLAYBOOK.md first. We used this approach to win a track at our last hackathon. This is a different event, so carry over the method, not the technology or the idea.

I will now give you the briefing material. Do these in order and stop after each for my decision:
1. A win sheet per track: gate, weights, the sponsor's exact words, extra proof, judges, format, deadline, and the code-reuse rule. Then your reading of what each sponsor really wants, marked as inference.
2. The questions I should ask each sponsor in the first two hours.
3. At least three clearly different idea families that look for gaps between sponsors. Test each against "would 200 teams with the same AI tools arrive at this?" and score them on the playbook's sheet.
4. For the top ideas, the cheapest check that could kill each one. Do not lock an idea before these ran.
5. A timeline for this event, with the gate cleared in the first half and the last two hours reserved for testing the judge's path.

Rules: the goal is to win this hackathon. Mark everything you did not run as not verified. Never ask for or print keys or seed phrases. Ask before anything that spends, publishes or deletes. Check the remote before every push and never force-push.
```
