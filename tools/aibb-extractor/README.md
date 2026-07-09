# AIBB Member Extractor

A standalone desktop tool that scrapes the public **Find an AIBB Member**
directories on [aibb.org.au](https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/)
and saves every member to an **`.xlsx`** spreadsheet.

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
java tools/aibb-extractor/AibbExtractor.java --cli --out members.xlsx
```

## How it works

The AIBB directory is a WordPress radius/map search — you enter a location and it
returns members near that point. There is no "list everyone" page, so the tool:

1. Loads each directory page.
2. Finds the member data — either **embedded in the page** (map markers) or behind
   the page's **`admin-ajax` search endpoint**, which it auto-detects (URL, nonce,
   action).
3. **Replays the search across ~248 points blanketing Australia** at a wide radius,
   so every region is covered.
4. **De-duplicates** the union (by member id → email → name+company+phone).
5. Writes one row per member; columns are the union of all fields returned, with
   the common ones (name, company, email, phone, address…) first. Postcodes and
   phone numbers are written as text so leading zeros survive.

## If it finds nothing (the Advanced box)

Some directories don't expose their data to a plain HTTP request. If auto
extraction comes up empty:

1. Open the directory in your browser and do one search.
2. Open DevTools → **Network** tab.
3. Right-click the search request (the one that returns the member list) →
   **Copy → Copy as cURL**.
4. Paste it into the tool's **Advanced** box and Extract.

The tool takes that exact request, sweeps it across the Australia-wide grid, and
exports the result. This works no matter what the underlying endpoint looks like.

## Notes

- **Network:** your machine must be able to reach `aibb.org.au`. (Some locked-down
  corporate/CI networks block it.)
- **Courtesy:** a run makes a few hundred requests. It's a one-off export, not a
  monitor — don't loop it. Respect AIBB's terms and use the data accordingly.
- **Tests:** `java AibbExtractor.java --selftest` runs the unit checks;
  `--mocktest` runs a full end-to-end extraction against a built-in stand-in
  directory (no network).
