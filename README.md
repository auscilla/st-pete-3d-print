# St. Pete 3D Print

Static website for [https://stpete3dprint.com/](https://stpete3dprint.com/).

Small, fast-turnaround rush 3D printing in St. Petersburg, FL, Pinellas County, and Tampa Bay. This is a zero-build-step site: HTML, CSS, and ES modules at the repo root.

## Local preview

```bash
python3 -m http.server 4173
```

Then open `http://127.0.0.1:4173/`.

## Tests

Parser, fit-check, and pricing modules are plain ES modules so Node’s built-in test runner can import them:

```bash
npm test
```

## Configuration

All tunable business, printer, material, and pricing values live in [`js/config.js`](js/config.js).

Current lead settings:

- `business.contactEmail` is `aaron@uscilla.com`
- `business.phone` is optional and blank
- `business.formEndpoint` posts to GForms at `https://gforms.org/ajax/aaron@uscilla.com`

The first live form submission sends an activation email to that inbox. STL attachments work on the free GForms tier up to 10 MB.

Do not invent a street address, phone number, testimonials, or reviews.

## Instant quote math

```
effectiveVolumeCm3 = meshVolumeCm3 * effectiveFillFactor
weightGrams        = effectiveVolumeCm3 * densityGPerCm3
materialCost       = (weightGrams / 1000) * costPerKg
markupAmount       = materialCost * 1.50
totalQuote         = materialCost + markupAmount   # 2.5 × materialCost
```

`markupPercent` is `150` in `js/config.js`.

## Deploy

Upload the repo root to GitHub Pages, Cloudflare Pages, or any static host. No compile step is required.

This repository does not publish or deploy the live site by itself.
