# Broker Directory Extractor

A standalone desktop tool that scrapes business-broker directories into a single
**`.xlsx`** with **one worksheet per country**. It's built to grow into a global
dataset: run each source in turn, and every broker is tagged with its country and
source and accumulated into one workbook.

## Building a global workbook

1. Pick a **Source** from the dropdown and click **Extract → add to workbook**.
2. Repeat for other sources — each run adds its brokers (deduplicated) to the
   in-progress workbook. The status line shows the running total and which
   countries are covered.
3. Click **Save workbook…** to write the `.xlsx`: one tab per country, with
   `Country` and `Source` columns on every row.

Sources are added over time; the two below are live today (both Australia). More
(global franchise directories, marketplaces, national associations) plug in the
same way — each needs one *Copy as cURL* to wire up.

## Sources

Pick one from the **Source** dropdown at the top:

- **AIBB member directories** ([aibb.org.au](https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/)) —
  brokers, valuers, CPBB. Needs a pasted search request (see below).
- **AnyBusiness broker list** ([anybusiness.com.au](https://www.anybusiness.com.au/search-brokers)) —
  paginates the whole list and reads each broker's mobile from the page. Needs a
  pasted page request (the list is session-gated).
- **Transworld — global** ([tworld.com](https://www.tworld.com/about/our-team)) —
  a franchise with offices worldwide. Its `/api/employees?country=NAME` endpoint
  is swept across ~75 countries in one run; every broker lands on its country's
  tab. Paste the `api/employees` request (it's behind Cloudflare + an XSRF token,
  so grab a **fresh** Copy-as-cURL just before running).

It is deliberately **self-contained** — one Java file, no Node, no Maven, no
external libraries. It ships its own JSON parser and its own `.xlsx` writer and
uses only the Java runtime. If you have Java, it runs.

## Requirements

- **Java 11 or newer.** Check with `java -version`. If you don't have it, install
  [Temurin/OpenJDK](https://adoptium.net/).

## Run it

**Easiest — no build step** (Java 11+ can run the source directly):

```sh
java tools/aibb-extractor/AibbExtractor.java
```

**Or build the double-clickable JAR once:**

```sh
sh tools/aibb-extractor/build.sh
java -jar tools/aibb-extractor/aibb-extractor.jar
```

Either way a window opens: tick the directories you want (Brokers / Valuers /
CPBB), click **Extract**, and when it finishes you choose where to save the
`.xlsx`.

### Command line (no window)

```sh
# AIBB (needs --curl with a pasted request for the member directories)
java tools/aibb-extractor/AibbExtractor.java --cli --out aibb.xlsx

# AnyBusiness broker list (no paste needed)
java tools/aibb-extractor/AibbExtractor.java --cli --anybusiness --out anybusiness.xlsx
```

## AnyBusiness broker list

Pick **AnyBusiness broker list** from the Source dropdown and click Extract —
nothing to paste. The tool walks `search-brokers?page=1,2,3…` until the pages run
out, and for each broker pulls the name, office, profile link and **mobile
number** (decoded from the card and formatted as `04xx xxx xxx`). Results are
de-duplicated by the broker's agent id. If a card ever lacks an embedded number
the tool falls back to that broker's `/agents/{id}/show_mobile` call.

## The reliable way to run it: paste the search request

The AIBB directory searches by **location + radius** (e.g. "Sydney" / 500 km) and
sits behind a web-application firewall, so the most dependable method reuses your
own browser session:

1. Open the [directory](https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/)
   in Chrome and do **one** search (any location).
2. Open DevTools (**F12**) → **Network** tab → filter **Fetch/XHR**.
3. Find the `search` request (its response is the list of brokers), right-click →
   **Copy → Copy as cURL**.
4. Paste it into the tool's **Advanced** box and click **Extract**.

The tool then:

1. Reuses your request exactly — endpoint, headers and **cookies** (so it clears
   the firewall).
2. **Sweeps ~175 locations suburb-by-suburb**, rewriting the `address` and the
   radius each time (a polite ~⅓-second gap between requests). Capital-city
   suburbs use a **tiny 15 km radius** so each search stays under the site's
   per-search result cap; regional towns use a wider radius to cover the sparse
   areas between metros.
3. Parses each broker card — name, company, phone, mobile, email, website,
   position, specialities, licence numbers, address, profile link.
4. **De-duplicates** by the broker's stable profile ID, so the same person found
   from several nearby searches is counted once.
5. Writes one row per broker; columns are the union of all fields, common ones
   (name, company, email, phone…) first. Phone numbers and postcodes are written
   as text so leading zeros survive.

> Why suburb-by-suburb: the directory appears to cap how many results a single
> search returns, so one wide "Sydney / 500 km" search misses brokers past the
> cap. Many small-radius searches keep every result set under the cap and, taken
> together, blanket the whole country. If a search still comes back at the cap the
> tool prints a ⚠ so you know that spot needs a tighter radius.

The auto mode (no paste) still works for simpler directories — it loads the page
and looks for embedded data or an `admin-ajax` endpoint — but for AIBB, paste the
request.

## Notes

- **Network:** your machine must be able to reach `aibb.org.au`. (Some locked-down
  corporate/CI networks block it.)
- **Courtesy:** a run makes a few hundred requests. It's a one-off export, not a
  monitor — don't loop it. Respect AIBB's terms and use the data accordingly.
- **Tests:** `java AibbExtractor.java --selftest` runs the unit checks;
  `--mocktest` runs a full end-to-end extraction against a built-in stand-in
  directory (no network).
