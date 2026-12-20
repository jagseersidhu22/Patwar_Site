# ਵਾਰਬੰਦੀ ਸਹਾਇਕ / Warabandi Assistant

Patwari ke liye outlet (moga) wari calculator. Static website — koi build step ya server nahi chahiye.

## Vercel pe deploy (sabse aasan)

**Tarika 1 — GitHub se**
1. Is folder ko ek naye GitHub repo mein upload karo.
2. vercel.com → *Add New → Project* → repo chuno.
3. *Framework Preset*: **Other**. Build Command aur Output Directory **khali** chhodo → *Deploy*.

**Tarika 2 — Vercel CLI se**
```bash
cd warabandi-app
npx vercel        # pehli baar login poochega
npx vercel --prod
```

Deploy ke baad phone pe link kholo → browser menu se **"Add to Home screen / Install app"**. Uske baad offline bhi chalta hai.

## Kya-kya automatic hai
- Sr No, saare totals (GA, VCA, CCA, Nakad rakba), kanal ↔ acre equivalent
- **Wari**: har malik ka time `(uska rakba ÷ kul rakba) × chakkar (default 168 ghante)`
  - minutes hamesha exact jodh ke chakkar ke barabar aate hain (largest-remainder method)
  - kis rakbe (CCA / GA / VCA / Nakad rakba) pe wari banani hai — setting mein chuno
  - start/end time ek ke baad ek automatic (din + samay), head→tail ya tail→head
  - kisi ek malik ka time haath se fix karna ho to "ਆਟੋ" box mein `2:30` likho — baaki sabka time apne-aap adjust
- Excel/CSV se paste ya file import (heading, Sr No, Total row apne-aap pehchaan leta hai)
- Galti check: CCA > GA, naam khali, duplicate naam, rakba padha nahi gaya
- Print / PDF (A4 landscape, Patwari-Kanungo-SDO sign boxes), Excel CSV, WhatsApp text, backup JSON
- Ek se zyada moge, undo, auto-save, Punjabi / Hindi / English

## Files
| File | Kaam |
|---|---|
| `index.html`, `styles.css` | page aur design |
| `calc.js` | saari calculation (wari, kanal-marla, import parsing) |
| `app.js` | screen, table, export, save |
| `i18n.js` | Punjabi / Hindi / English text |
| `sw.js`, `manifest.webmanifest`, `icons/` | offline + install as app |
| `vercel.json` | Vercel settings |

## Dhyan rakhne wali baatein
- Data sirf us phone/computer ke browser mein save hota hai (koi server/login nahi). Phone badalna ho to **Backup (JSON)** download karke naye device pe **Restore** karo.
- Excel mein kanal-marla (`5-12`) wale column ko **Text** format mein rakho, warna Excel use date bana deta hai.
- Wari ka formula standard "rakba ke anupaat mein" hai. Agar vibhag ka koi alag niyam ho (jaise khaas minimum time ya nakad rakba ka alag weightage), to `calc.js` ke `allocate()` mein badla ja sakta hai.
