# Counterbook local demo

The web app uses React, TypeScript and Vite. The booklet reader uses Apple Vision on the Mac serving the app. On Windows or Linux the consultation can be entered manually.

## Setup

1. Use Node 22.12 or later. For booklet recognition, run `xcode-select --install` on the demo Mac.
2. Place the team-approved runtime files `cantons.json`, `products.json` and `travel.json` in `app/counterbook/local/private-data/`. These files are distributed only through an authorised channel. The build copies them into ignored paths. The complete demo intentionally requires these inputs so it cannot silently answer with missing clinical rules.
3. From this directory run:

```sh
npm ci
npm run build
npm test
npm start
```

Open `http://localhost:5180`. The terminal prints the actual port and local network addresses. For demo booklet photos, upload a fictional image on the local demo Mac. To enable the example picker with approved fictional samples, set `SAMPLES_DIR` to a folder containing only the sample images you intend to serve before running `npm start`. Keep the demo restricted to authorised participants.

The PDF source verification test is skipped if locally extracted official PDF text is unavailable. Store that text in `local/pdftext/` to enable the check.

## Sources and credits

- Swiss vaccination plan and recommendations (BAG/EKIF), the federal insurance rules and commentary (BAG), and the pharmaSuisse cantonal overview. See [the source references](src/data/passages.ts).
- Cantonal rules, vaccine supply and travel snapshots require approved local inputs.
- Pharmacy directory data © OpenStreetMap contributors, ODbL. Map © swisstopo.
- Hanken Grotesk uses the [SIL Open Font License](src/fonts/LICENSE-hanken-grotesk.txt).
