# Extracting AIBB members

`scripts/aibb-extract.mjs` harvests every member from the public
**Find an AIBB Member** directories on [aibb.org.au](https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/)
and writes them to JSON + CSV.

## Why it works this way

The AIBB directory is a WordPress radius/map search: you type a location, pick a
range (AIBB suggests ≥50 km), and it returns brokers near that point. There is no
"list everything" page, so scraping means **sweeping the whole country**.

Rather than hard-code an endpoint that could change, the script:

1. Opens the directory in a real Chromium browser (Playwright).
2. **Records the network requests the page makes** and auto-detects the one that
   returns member records (any JSON response containing an array of objects with
   name/company/phone/email/postcode-like fields).
3. **Replays that request across an Australia-wide coordinate grid** (~248 points
   at a 500 km radius so the search discs overlap), rewriting the `lat`/`lng`/
   `radius` parameters for each point.
4. **De-duplicates** the union by member id → email → name+company+phone.
5. Writes the results, plus the raw discovered request(s) for auditing.

Because step 2 discovers the endpoint at runtime, the script keeps working if the
directory's underlying plugin, action name, or nonce changes — and the same code
handles the broker, valuer, and CPBB directories.

## Running it

Playwright is already a dev dependency, so installing the project brings it in.
The one-time browser download is the only extra step:

```bash
bun install            # or: npm install  — pulls in playwright
bunx playwright install chromium   # or: npx playwright install chromium

# All three directories (broker, valuer, CPBB), headless:
node scripts/aibb-extract.mjs

# One directory, watch it happen (useful the first time / if capture fails):
node scripts/aibb-extract.mjs --headed \
  --url "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/"

# Custom output directory (default: ./aibb-export):
node scripts/aibb-extract.mjs --out ./aibb-export
```

The script also runs unchanged inside the managed environments this project uses,
where Playwright and Chromium are pre-installed globally — point Node and
Playwright at them instead of installing:

```bash
NODE_PATH=/opt/node22/lib/node_modules \
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers \
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium \
node scripts/aibb-extract.mjs
```

### Output (`aibb-export/`)

| File | Contents |
|---|---|
| `members.json` | One object per unique member, fields exactly as the directory returns them (plus `__source`). |
| `members.csv` | The same data flattened; columns are the union of all member fields. |
| `discovered-requests.json` | The raw request(s) the script identified as member data — inspect this to confirm/adjust what was captured. |

## ⚠️ Network access

`aibb.org.au` must be reachable from wherever you run this. **Some managed/CI
environments block it by egress policy** — in that case the run prints
`ERR_TUNNEL_CONNECTION_FAILED` / `could not load … skipping` and writes empty
files. That is a network-policy block, not a bug: run it from a machine (or an
environment whose policy permits the domain) that can reach `aibb.org.au`.

## If auto-capture comes up empty

Run with `--headed` and watch the browser. If the directory needs a manual
interaction (e.g. accepting a cookie banner, or a search UI the auto-search
didn't recognise), do that search once by hand — the script keeps listening and
will pick up the resulting data request, then sweep the grid from it. The
captured request is saved to `discovered-requests.json` so you can verify the
lat/lng/radius parameter names the rewriter is targeting.

## Courtesy

This hits a live site a few hundred times per run. It's a one-off export, not a
monitor — don't schedule it on a tight loop. Respect AIBB's terms and use the
data accordingly.
