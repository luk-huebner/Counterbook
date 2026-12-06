# Counterbook

A counter assistant for Swiss pharmacies: photograph a vaccination booklet, or type what the person says, and see which vaccinations are due, whether this pharmacy may give them, who pays, and the official sentence behind every answer. German, French and English. Built for START Hack Zürich 2026, GSK track. Working title.

**Fictional data only. No medical advice: the pharmacist decides.**

## Live implementation tracker

Before changing the application, read [agent instructions](../../AGENTS.md) and the [canonical live implementation tracker](../../research/COUNTERBOOK_IMPLEMENTATION_TRACKER.md). The descriptions below reflect the existing baseline, not approved future behavior; privacy conflicts and portable-record gaps are tracked there. Update status and verification evidence after each task.

## Start

You need a Mac with Node 22.12 or newer (`node -v`) and Apple's command line tools (`xcode-select --install`), because the booklet reader uses the text recognition built into macOS.

```bash
npm install
```

```bash
npm run build
```

```bash
npm start
```

The terminal shows the address for this Mac (`http://localhost:5180`), an address for phones in the same Wi-Fi, and a QR code for it. The first start compiles the reader, which takes a few seconds. If port 5180 is taken, the next free one is used, so look at the address in the terminal.

- **Phone does not connect?** Many public networks keep devices apart. Turn on the hotspot of one phone, connect the Mac to it and start again.
- **Windows or Linux:** open the Mac's address in the browser. Started there directly, the app works without the booklet reader, entries are typed in.
- **No internet:** everything works except the map picture. Pharmacies still appear as a list.
- Close heavy programs on the demo Mac. With free memory a photo takes about one second.

## What to show it

- **B1 to B5**: the organisers' invented booklets. They appear when this folder lies in the team repository (`app/counterbook`) or next to it.
- **S1 to S3**: our own invented booklets in `samples/`, drawn by `tools/make-samples.mjs`.
- **A new one**: fill in an empty booklet by hand with invented data and photograph it.
- **No real booklets.** The rules of the track forbid real personal or health data.

Useful questions to type: `Kundin, 55, Diabetes, fragt nach Grippe und Gürtelrose`, `Femme enceinte de 33 semaines, demande pour le VRS`. Then change the canton, the visit date or the language.

## How an answer comes about

1. `server/reader/reader.swift` reads the photo on this Mac. It finds the table, levels it and reads every cell several times. Nothing is sent to the internet and nothing is saved.
2. `src/reader/` turns the readings into dates and vaccines. Where the readings disagree, the entry is marked. The pharmacist is asked only if the answer would change the result, and sees the piece of the photo.
3. `src/engine/` holds the rules as code: ages, intervals, risk groups, the 26 cantons, who pays before and after 1 January 2027, and which vaccinations fit into one visit. No language model is involved, so the same facts always give the same answer.
4. `src/data/passages.ts` holds the official sentences, word for word, with document, version and page. A test compares each one with the text of the PDF.
5. If a fact is missing, the status is "information missing" and the app says which answer decides.

The patient gets a page through a QR code. The result travels inside the link, without name or date of birth, and is stored nowhere. If the app was opened through a private internet link with a key, the QR code carries that key, so the patient’s phone can open the page too.

## The customer's side

- **Impf-Check** (`#/check`): one question per screen, about six in all: what interests the person, age, sex, canton, a single question about illnesses and situations, ticks, allergy. The same rules as at the counter give "likely suitable", with the reason and who pays. It ends with a QR code for the pharmacy: the answers travel inside the link, without a name.
- **At the counter**: the pharmacist scans that code (with the phone's camera app, or in the app where the browser can read codes). The consultation opens with age, canton and health filled in, marked as taken from the check. Today's vaccinations can be marked "given today"; the billing card shows what the insurance pays (art. 12a KLV: no deductible, the co-payment stays; until 31.12.2026 only with a doctor's order) and says that nothing is sent to an insurer.
- **Meine Impfungen** (`#/me`): the patient page can save today's vaccinations and the next dates on the person's phone. The page shows the last dose, the next date with a countdown, what is recommended (for information), and a calendar file that reminds 7 days and 1 day before. Everything stays in this browser (`localStorage`), only after the person agrees, and "Alles löschen" removes it.

## Where things are

| Folder | Contents |
|---|---|
| `src/ui/` | Screens: consultation, patient page, pharmacy finder |
| `src/i18n/` | All texts in three languages |
| `src/data/generated/` | Cantons, products, places and pharmacies, made by `npm run data` |
| `tests/` | Rules, cantons, languages, quotations, opening hours, reader |
| `local/` | Not in git: checks against the organisers' internal material |

```bash
npm test
```

## Sources and rights

- Swiss vaccination plan 2026, insurance reference document of 1 January 2027, commentary on the insurance change, RSV bulletin 2026 (all BAG), pharmaSuisse overview of 11 November 2026 and the organisers' cantonal table. The organisers' pack is internal: keep it and this app's cantonal data within the team.
- Pharmacies: © OpenStreetMap contributors, ODbL, as of 4 December 2026. Opening hours and phone numbers are as complete as OpenStreetMap is.
- Map: © swisstopo.
- Font: Hanken Grotesk, SIL Open Font License 1.1 (`src/fonts/LICENSE-hanken-grotesk.txt`).
- Product names and national supply status: viavac. Ask them before using the list beyond the hackathon.
- Travel destinations: what healthytravel.ch (Swiss Expert Committee for Travel Medicine, EKRM; the vaccination plan sends travellers there) lists per country, read on 5 December 2026 with `tools/healthytravel.py`. Only facts are kept (which vaccinations, for all or for some travellers, where in the country, the yellow fever rules, malaria levels), worded by the app; each country's page is linked and wins. The site's content may not be used commercially, and reprints need the permission of the Swiss Society for Tropical and Travel Medicine: ask them before using the table beyond the hackathon.

## Known limits

- No public list says which pharmacy vaccinates or has a vaccine in stock. The finder shows where the canton allows it and asks people to call first.
- A blurred photo is recognised as blurred, and the app asks for a new one.
- The reader was tuned on the five booklets of the pack. Booklets we drew ourselves (other handwriting fonts, other layouts, German, French, Italian and English headings) gave 191 entries: 185 right, 6 marked for checking, none wrong without a mark. With trembling handwriting, 1 of 110 dates was wrong without a mark. It has not seen real pens yet, so compare the list with the paper.
- If a page is laid out in an unknown way, the app says so and asks to check that no entry is missing.
- The destination table is a snapshot of 5 December 2026. healthytravel.ch changes with outbreaks, so the trip card shows the reading date and links the country's page. Regions are not matched automatically: the card shows which vaccinations apply only to parts of a country, next to what the person said about where exactly.
- Illnesses are asked, not detected. Only what is written in the booklet (allergies, remarks) is shown.
- In the same Wi-Fi phones reach the app without https, so "My location" is missing there. Through an https link it works. The postcode field and a tap on the map always work.

## Rules: what was checked and what stays open

On 5 December 2026 an independent check ran about 11,000 invented cases against the official documents. It found 14 errors in the canton and payment rules and further errors in the schedules: pregnancy, a baby in the family, polio, pneumococcal, meningococcal, TBE and doses entered twice. All of them are fixed, and each one has a test in `tests/fixes.test.ts`. The two reports and their cases are in `local/checks/`, which stays out of git because it quotes the organisers' material.

The check also confirmed the table of 26 cantons, the 127 quotations with their pages, the number of tetanus doses by age and the TBE dates.

Where the documents leave room, the app takes one reading. Where two documents disagree, the card shows both passages. These readings are worth confirming with someone from the field:

- **Tetanus from 65:** the plan's text gives 20 years after a dose before 65, the body of Table 4 gives one dT after 10 years, and insurance pays every 10 years from 65. The app follows the 20 years.
- **Tetanus after a booster at 11 to 15:** the app counts 20 years, so the next dose comes at about 33. The bottom row of Table 4 can also be read as 10 years.
- **Flu with diabetes:** the plan names diabetes as an example of metabolic disorders that affect the heart, lungs or kidneys. The app recommends flu for every diabetes and leaves the payment open unless those organs are affected.
- **Shingles at 50 to 64 with diabetes:** the text names poorly controlled type 1 diabetes, the table on page 33 names diabetes that affects the heart, lungs or kidneys. The app shows both.
- **Covid-19 with long-term cortisone up to 20 mg a day:** the documents disagree, so the status stays open.
- **RSV at 60 to 64:** recommended only with the illnesses the RSV bulletin lists, otherwise from 65. Basic insurance pays only in pregnancy.
- **Pneumococcal at 18 to 64 with an illness:** paid since 1 July 2026 if the vaccine is on the specialities list for this use. The plan of February still said "being clarified", and the app follows the newer text.
- **Pregnancy in cantons whose rules speak only of healthy people** (for example Bern): "possible if the canton's condition is met", not "doctor's order".
- **MenB from 25 with a missing spleen:** the plan recommends it outside the licence, and insurance requires the licence, so the payment says "clarify first".
- **The plan with the fewest visits** never moves flu, Covid-19 or RSV to save a visit.
- **Tetanus after an injury** is not asked about.
