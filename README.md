# Geo Drill

Learn country **names, locations, flags and capitals** — by region (World → continent → e.g. Baltics, Southeast Asia).

## Modes
- **▶ Quiz** – adaptive. Each round shows one fact (name / flag / capital / highlighted on map) and asks for the others, so you learn them together. Mistakes come back soon; ~6 new countries are in rotation at a time; a country counts as learned after 3 correct in a row per skill. Countries you often miss come up more; after 10 in a row (glowing icon in Learn) a country is mastered and only shows up rarely. 💡 = hint (no credit).
- **📖 Learn** – tap any country: it says the name, shows flag, capital, neighbours. Search box, ◀ ▶ to step through, list view, Aa = label every country.
- **🎯 Sweep** – every country in the region once, highlighted on the map; score + "retry missed" at the end.
- **⌨ Type all** – type every country (or capital) you can; the map fills in.
- **✗ n** – practise only the ones you got wrong.

Pick what to practise (Name / Map / Flag / Capital) and the answer style (4 or 6 choices, or typing). Typing accepts common abbreviations and nicknames (UK, USA, Aus, NK, DRC, UAE, Holland…) and ISO 3-letter codes (DEU, AUT…). Progress is saved on the device.

## Run on a computer
```
npm start
```
then open http://localhost:5173

## Android
- Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk` — copy to the phone and install (allow "install unknown apps").
- After changing anything in `www/`: `npm run sync`, then rebuild (`cd android; ./gradlew assembleDebug`) or open in Android Studio with `npm run android:open`.
- Alternatively host `www/` anywhere (e.g. GitHub Pages / Netlify) and "Add to Home screen" — it works offline as a PWA.

## Data
`npm run data` rebuilds `www/data`, `www/flags`, `www/vendor` from the `world-countries`, `world-atlas` (Natural Earth 1:50m) and `flag-icons` npm packages.
