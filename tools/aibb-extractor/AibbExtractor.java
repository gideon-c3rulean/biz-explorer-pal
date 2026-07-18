// AIBB Member Extractor — a self-contained desktop tool that scrapes the public
// "Find an AIBB Member" directories at aibb.org.au and writes every member to an
// .xlsx spreadsheet.
//
// Independent by design: pure JDK, no Maven, no external jars, no Node. It ships
// its own tiny JSON parser and its own .xlsx (OOXML) writer, uses the built-in
// HttpClient, and puts a Swing window on screen. Run it two ways:
//
//   java AibbExtractor.java                 # no build step (JDK 11+ single-file)
//   java -jar aibb-extractor.jar            # after ./build.sh
//
// Headless / scripted use:
//   java AibbExtractor.java --cli --out members.xlsx
//   java AibbExtractor.java --cli --url <directory-page-url> --out members.xlsx
//
// How it works: the AIBB directory is a WordPress radius/map search with no
// "list everyone" page, so the tool (1) loads each directory page, (2) finds the
// member data — either embedded in the page or behind its admin-ajax search
// endpoint — then (3) replays the search across an Australia-wide coordinate grid
// and (4) de-duplicates the union. If auto-discovery can't find the endpoint, the
// Advanced box lets you paste the request straight from your browser's DevTools
// (right-click the search request → Copy as cURL) and the tool sweeps from that.

import com.sun.net.httpserver.HttpServer;

import javax.swing.*;
import java.awt.*;
import java.io.*;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.List;
import java.util.function.Consumer;
import java.util.regex.*;
import java.util.zip.*;

public class AibbExtractor {

    static final String[] DIRECTORIES = {
        "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/",
        "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-valuer/",
        "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-cpbb-broker/",
    };

    // ————————————————————————————————————————————————————————————— entry point

    public static void main(String[] args) throws Exception {
        Map<String, String> opt = parseArgs(args);
        boolean cli = opt.containsKey("cli") || GraphicsEnvironment.isHeadless();
        if (opt.containsKey("selftest")) { SelfTest.run(); return; }
        if (opt.containsKey("mocktest")) { mockTest(); return; }
        if (opt.containsKey("aibbtest")) { aibbMockTest(); return; }
        if (opt.containsKey("abtest")) { anyBusinessMockTest(); return; }
        if (opt.containsKey("twtest")) { transworldMockTest(); return; }

        if (cli) {
            Extractor ex = new Extractor(opt.get("curl"), System.out::println);
            List<Map<String, Object>> members;
            String defaultOut;
            if (opt.containsKey("transworld")) {
                members = ex.runTransworld();
                defaultOut = "transworld-brokers.xlsx";
            } else if (opt.containsKey("anybusiness")) {
                members = ex.runAnyBusiness();
                defaultOut = "anybusiness-brokers.xlsx";
            } else {
                List<String> dirs = opt.containsKey("url") ? List.of(opt.get("url")) : Arrays.asList(DIRECTORIES);
                members = ex.run(dirs);
                defaultOut = "aibb-members.xlsx";
            }
            Path out = Path.of(opt.getOrDefault("out", defaultOut));
            Xlsx.writeByCountry(out, members);
            System.out.println("Wrote " + members.size() + " members to " + out.toAbsolutePath());
        } else {
            SwingUtilities.invokeLater(Gui::new);
        }
    }

    static Map<String, String> parseArgs(String[] args) {
        Map<String, String> m = new HashMap<>();
        for (int i = 0; i < args.length; i++) {
            if (args[i].startsWith("--")) {
                String k = args[i].substring(2);
                String v = (i + 1 < args.length && !args[i + 1].startsWith("--")) ? args[++i] : "true";
                m.put(k, v);
            }
        }
        return m;
    }

    // ——————————————————————————————————————————————————————————— extraction core

    static class Extractor {
        final HttpClient http;
        final Consumer<String> log;
        final String manualCurl; // optional pasted request

        Extractor(String manualCurl, Consumer<String> log) {
            this.log = log;
            this.manualCurl = (manualCurl != null && !manualCurl.isBlank()) ? manualCurl : null;
            this.http = HttpClient.newBuilder()
                    .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .connectTimeout(Duration.ofSeconds(30))
                    .build();
        }

        List<Map<String, Object>> run(List<String> directories) throws Exception {
            LinkedHashMap<String, Map<String, Object>> unique = new LinkedHashMap<>();

            // Advanced mode: a pasted request is authoritative — sweep straight from it.
            if (manualCurl != null) {
                Req template = Req.fromCurl(manualCurl);
                boolean byAddress = template.body != null
                        && Pattern.compile("(^|[?&])address=", Pattern.CASE_INSENSITIVE).matcher(template.body).find();
                if (byAddress) {
                    log.accept("Using your pasted request; sweeping locations across Australia…");
                    sweepAddresses(template, unique);
                } else {
                    log.accept("Using your pasted request; sweeping the Australia-wide coordinate grid…");
                    sweepGrid(template, unique);
                }
                log.accept("\n✔ " + unique.size() + " unique members");
                tagAll(unique.values(), "Australia", "AIBB");
                return new ArrayList<>(unique.values());
            }

            for (String url : directories) {
                log.accept("\n▶ " + url);
                String html;
                try {
                    html = get(url);
                } catch (Exception e) {
                    log.accept("  ! could not load (" + e.getMessage() + ") — skipping");
                    continue;
                }

                // 1) Members embedded directly in the page (map markers / localized data).
                int before = unique.size();
                for (List<Map<String, Object>> arr : findRecordArrays(html)) {
                    for (Map<String, Object> rec : arr) put(unique, rec, "page");
                }
                if (unique.size() > before) log.accept("  found " + (unique.size() - before) + " members embedded in the page");

                // 2) Otherwise drive the admin-ajax search across the grid.
                Req template = discoverAjax(html, url);
                if (template != null) {
                    log.accept("  discovered search endpoint: " + template.method + " " + shortPath(template.url));
                    int b2 = unique.size();
                    sweepGrid(template, unique);
                    log.accept("  grid sweep added " + (unique.size() - b2) + " members");
                } else if (unique.size() == before) {
                    log.accept("  no member data found automatically — use the Advanced box (paste the search request)");
                }
            }
            log.accept("\n✔ " + unique.size() + " unique members");
            tagAll(unique.values(), "Australia", "AIBB");
            return new ArrayList<>(unique.values());
        }

        // anybusiness.com.au: paginate the public broker list (?page=1,2,3…) until a
        // page has no cards, parsing the mobile straight out of each card. Any card
        // missing an embedded number is filled from its /agents/{id}/show_mobile call.
        static String AB_BASE = "https://www.anybusiness.com.au/search-brokers"; // overridable for tests
        List<Map<String, Object>> runAnyBusiness() throws Exception {
            LinkedHashMap<String, Map<String, Object>> unique = new LinkedHashMap<>();
            // A pasted request (Advanced box) carries your session cookies — the list
            // page is gated, so a plain fetch comes back empty. Page 1 is sent exactly
            // as pasted; later pages just rewrite the page number.
            Req tmpl = manualCurl != null ? Req.fromCurl(manualCurl) : null;
            if (tmpl != null) log.accept("Using your pasted session to page through the list…");
            String csrf = null, cookie = tmpl != null ? tmpl.headers.get("Cookie") : null;

            for (int page = 1; page <= 500; page++) {
                String html;
                try {
                    html = fetchAbPage(tmpl, page);
                } catch (Exception e) {
                    log.accept("  page " + page + " gave up after retries (" + e.getMessage()
                            + ") — stopping with " + unique.size() + " brokers collected so far");
                    break;
                }
                if (csrf == null) csrf = firstGroup(html, "<meta name=\"csrf-token\" content=\"([^\"]+)\"");
                List<Map<String, Object>> cards = parseAnyBusinessHtml(html);
                if (cards.isEmpty()) {
                    if (page == 1) dumpDebug(html);
                    log.accept("  page " + page + ": no brokers — " + (page == 1 ? "see the diagnosis above" : "reached the end"));
                    break;
                }
                for (Map<String, Object> c : cards) put(unique, c, "page:" + page);
                log.accept("  page " + page + ": " + cards.size() + " brokers  →  " + unique.size() + " unique");
                pause();
            }

            // Fallback for any card without an embedded number.
            int filled = 0;
            for (Map<String, Object> m : unique.values()) {
                Object p = m.get("Phone");
                if (p != null && !p.toString().isBlank()) continue;
                try {
                    String j = showMobile(String.valueOf(m.get("agent_id")), csrf, cookie);
                    String num = firstGroup(j, "\"mobile_no\"\\s*:\\s*\"([0-9+ ]+)\"");
                    if (num != null && !num.isBlank()) { m.put("Phone", formatAuPhone(num)); filled++; }
                } catch (Exception ignore) { /* leave blank */ }
                pause();
            }
            if (filled > 0) log.accept("  filled " + filled + " extra phone numbers via show_mobile");
            log.accept("\n✔ " + unique.size() + " brokers");
            tagAll(unique.values(), "Australia", "AnyBusiness");
            return new ArrayList<>(unique.values());
        }

        // Fetch one list page, retrying transient failures (timeouts, rate limits)
        // with backoff so a single blip doesn't abort a long run.
        String fetchAbPage(Req tmpl, int page) throws Exception {
            Exception last = null;
            for (int attempt = 1; attempt <= 5; attempt++) {
                try {
                    return (tmpl != null) ? send(page == 1 ? tmpl : tmpl.withPage(page)) : get(AB_BASE + "?page=" + page);
                } catch (Exception e) {
                    last = e;
                    long wait = 2000L * attempt; // 2s, 4s, 6s, 8s
                    log.accept("  page " + page + " attempt " + attempt + "/5 failed (" + e.getMessage() + ")"
                            + (attempt < 5 ? " — retrying in " + (wait / 1000) + "s" : ""));
                    if (attempt < 5 && !NO_PAUSE) Thread.sleep(wait);
                }
            }
            throw last;
        }

        // When page 1 yields nothing, save what we actually received and say what it
        // looks like — that tells us whether it's a parser issue or a blocked page.
        void dumpDebug(String html) {
            try {
                Path p = Path.of("anybusiness-debug.html");
                Files.writeString(p, html == null ? "" : html);
                String low = (html == null ? "" : html).toLowerCase();
                String hint;
                if (html == null || html.length() < 1500)
                    hint = "the response is very short — the request was probably blocked or returned an empty shell.";
                else if (low.contains("just a moment") || low.contains("cf-chl") || low.contains("cloudflare"))
                    hint = "it looks like a Cloudflare bot check — grab a FRESH Copy-as-cURL and try again.";
                else if (low.contains("business-broker"))
                    hint = "the broker cards ARE in the response — this is a parser mismatch. Send me anybusiness-debug.html and I'll fix it.";
                else if (low.contains("sign in") || low.contains("log in") || low.contains(">login"))
                    hint = "it looks like a login/redirect page — the session cookie may be missing or expired.";
                else
                    hint = "no broker cards were found in the response.";
                log.accept("  ↳ received " + (html == null ? 0 : html.length()) + " chars — " + hint);
                log.accept("  ↳ raw response saved to: " + p.toAbsolutePath());
            } catch (Exception e) {
                log.accept("  (couldn't save debug file: " + e.getMessage() + ")");
            }
        }

        String showMobile(String agentId, String csrf, String cookie) throws Exception {
            HttpRequest.Builder b = HttpRequest.newBuilder(
                    URI.create("https://www.anybusiness.com.au/agents/" + agentId + "/show_mobile"))
                    .header("User-Agent", UA).header("Accept", "application/json")
                    .header("X-Requested-With", "XMLHttpRequest").header("Referer", AB_BASE)
                    .timeout(Duration.ofSeconds(30)).GET();
            if (csrf != null) b.header("X-CSRF-Token", csrf);
            if (cookie != null) b.header("Cookie", cookie);
            return http.send(b.build(), HttpResponse.BodyHandlers.ofString()).body();
        }

        // Transworld: one API call per country (the endpoint returns a country's whole
        // team; the site's "infinite scroll" is only client-side rendering).
        List<Map<String, Object>> runTransworld() throws Exception {
            if (manualCurl == null || manualCurl.isBlank()) {
                log.accept("Paste the tworld.com /api/employees request into the box first, then Extract.");
                return new ArrayList<>();
            }
            Req tmpl = Req.fromCurl(manualCurl);
            LinkedHashMap<String, Map<String, Object>> unique = new LinkedHashMap<>();
            String[] countries = WORLD_COUNTRIES;
            log.accept("Querying Transworld across " + countries.length + " countries (empty ones are skipped)…");
            int i = 0, withData = 0;
            for (String country : countries) {
                i++;
                String body;
                try {
                    body = fetchTwCountry(tmpl, country);
                } catch (Exception e) {
                    log.accept("  " + country + ": failed after retries (" + e.getMessage() + ")");
                    continue;
                }
                List<Map<String, Object>> recs = parseTransworldJson(body);
                for (Map<String, Object> r : recs) {
                    r.put("Country", country);
                    r.putIfAbsent("Source", "Transworld");
                    put(unique, r, "tw:" + country);
                }
                if (!recs.isEmpty()) { withData++; log.accept("  " + country + ": " + recs.size() + " brokers  →  " + unique.size() + " total"); }
                pause();
            }
            log.accept("\n✔ " + unique.size() + " Transworld brokers across " + withData + " countries");
            return new ArrayList<>(unique.values());
        }

        String fetchTwCountry(Req tmpl, String country) throws Exception {
            Req r = new Req();
            r.url = rewrite(tmpl.url, "((?:^|[?&])country=)[^&#]*", URLEncoder.encode(country, StandardCharsets.UTF_8));
            r.method = tmpl.method; r.body = tmpl.body; r.headers = tmpl.headers;
            Exception last = null;
            for (int a = 1; a <= 3; a++) {
                try { return send(r); }
                catch (Exception e) { last = e; if (a < 3 && !NO_PAUSE) Thread.sleep(1500L * a); }
            }
            throw last;
        }

        // Replay a search request for every grid point, injecting lat/lng/radius.
        void sweepGrid(Req template, LinkedHashMap<String, Map<String, Object>> out) throws Exception {
            List<double[]> grid = Grid.australia();
            int i = 0;
            for (double[] p : grid) {
                i++;
                try {
                    collect(send(template.withCoords(p[0], p[1])), out, "grid:" + p[0] + "," + p[1]);
                } catch (Exception e) { /* skip this point */ }
                if (i % 25 == 0) log.accept("    swept " + i + "/" + grid.size() + " points, " + out.size() + " members so far");
                pause();
            }
        }

        // Replay a small-radius search for every place across Australia, rewriting
        // the address + radius. Dense metro suburbs (tiny radius) beat any per-search
        // cap; regional towns (wider radius) mop up the sparse areas. De-dup by
        // profile id collapses the heavy overlap.
        void sweepAddresses(Req template, LinkedHashMap<String, Map<String, Object>> out) throws Exception {
            List<Object[]> locs = Grid.searchPoints();
            log.accept("Sweeping " + locs.size() + " locations suburb-by-suburb (small radius)…");
            int i = 0;
            for (Object[] loc : locs) {
                i++;
                String place = (String) loc[0];
                int kms = (Integer) loc[1];
                int found = 0;
                try {
                    found = collect(send(template.withSearch(place, kms)), out, "loc:" + place);
                } catch (Exception e) { /* skip this location */ }
                // Only meaningful on the tiny-radius pass: if a 12 km search still
                // hits the cap, that suburb is dense enough to need an even tighter
                // radius / more points. (Wide coverage searches are expected to cap.)
                if (found >= 38 && kms <= 50)
                    log.accept("    ⚠ " + place + " still capped at " + found + " even at " + kms + " km — needs finer points");
                if (i % 10 == 0 || i == locs.size())
                    log.accept("    " + i + "/" + locs.size() + "  (" + place + ")  →  " + out.size() + " members so far");
                pause();
            }
        }

        // Extract members from one response, whether it's JSON or an HTML result
        // list; returns how many records this single response contained.
        int collect(String body, LinkedHashMap<String, Map<String, Object>> out, String source) {
            int n = 0;
            Object json = Json.tryParse(body);
            if (json != null) {
                for (List<Map<String, Object>> arr : recordArrays(json))
                    for (Map<String, Object> rec : arr) { put(out, rec, source); n++; }
            } else {
                for (Map<String, Object> rec : parseProfileDirectoryHtml(body)) { put(out, rec, source); n++; }
            }
            return n;
        }

        // Be gentle: the site is behind a WAF/rate limiter, so space requests out.
        void pause() {
            if (NO_PAUSE) return;
            try { Thread.sleep(350); } catch (InterruptedException ignore) { Thread.currentThread().interrupt(); }
        }

        void put(LinkedHashMap<String, Map<String, Object>> out, Map<String, Object> rec, String source) {
            String key = recordKey(rec);
            Map<String, Object> existing = out.get(key);
            if (existing == null) {
                LinkedHashMap<String, Object> copy = new LinkedHashMap<>(rec);
                copy.put("__source", source);
                out.put(key, copy);
            } else {
                // Same member seen again — fill in any fields we didn't have yet.
                for (Map.Entry<String, Object> e : rec.entrySet()) {
                    Object cur = existing.get(e.getKey());
                    if ((cur == null || cur.toString().isBlank()) && e.getValue() != null && !e.getValue().toString().isBlank())
                        existing.put(e.getKey(), e.getValue());
                }
            }
        }

        // ————— HTTP —————
        String get(String url) throws Exception {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .header("User-Agent", UA).header("Accept", "text/html,application/xhtml+xml")
                    .timeout(Duration.ofSeconds(60)).GET().build();
            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 400) throw new IOException("HTTP " + resp.statusCode());
            return resp.body();
        }

        String send(Req r) throws Exception {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(r.url)).timeout(Duration.ofSeconds(60));
            r.headers.forEach((k, v) -> { if (isSafeHeader(k)) b.header(k, v); });
            if (!r.headers.containsKey("User-Agent")) b.header("User-Agent", UA);
            if ("GET".equalsIgnoreCase(r.method)) b.GET();
            else b.method(r.method, HttpRequest.BodyPublishers.ofString(r.body == null ? "" : r.body));
            HttpResponse<String> resp = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            return resp.body();
        }
    }

    static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            + "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

    // Every record carries a Country (→ its worksheet) and a Source (which directory).
    static void tagAll(Collection<Map<String, Object>> records, String country, String source) {
        for (Map<String, Object> m : records) { m.putIfAbsent("Country", country); m.putIfAbsent("Source", source); }
    }

    // Countries to probe for franchise APIs that filter by country name. Empty ones
    // just return nothing. Overridable so tests can use a short list.
    static String[] WORLD_COUNTRIES = {
        "United States", "Canada", "Mexico", "Guatemala", "Costa Rica", "Panama", "Dominican Republic",
        "Colombia", "Brazil", "Argentina", "Chile", "Peru", "Ecuador", "Uruguay",
        "United Kingdom", "Ireland", "France", "Germany", "Netherlands", "Belgium", "Spain", "Portugal",
        "Italy", "Switzerland", "Austria", "Poland", "Czech Republic", "Sweden", "Norway", "Denmark",
        "Finland", "Greece", "Romania", "Hungary", "Ukraine", "Turkey", "Cyprus", "Malta", "Luxembourg",
        "South Africa", "Nigeria", "Kenya", "Ghana", "Egypt", "Morocco", "Mauritius", "Tanzania",
        "United Arab Emirates", "Saudi Arabia", "Qatar", "Kuwait", "Bahrain", "Oman", "Jordan", "Lebanon", "Israel",
        "India", "Pakistan", "Bangladesh", "Sri Lanka", "Nepal",
        "Singapore", "Malaysia", "Indonesia", "Thailand", "Vietnam", "Philippines", "Cambodia",
        "China", "Hong Kong", "Taiwan", "Japan", "South Korea",
        "Australia", "New Zealand", "Fiji",
    };

    // Transworld Business Advisors (tworld.com) exposes /api/employees?country=NAME as
    // JSON: {"data":[{name, phone, office:{name}, role, license, state, slug}, …]}.
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> parseTransworldJson(String body) {
        List<Map<String, Object>> out = new ArrayList<>();
        Object root = Json.tryParse(body);
        if (!(root instanceof Map)) return out;
        Object data = ((Map<String, Object>) root).get("data");
        if (!(data instanceof List)) return out;
        for (Object o : (List<Object>) data) {
            if (!(o instanceof Map)) continue;
            Map<String, Object> e = (Map<String, Object>) o;
            LinkedHashMap<String, Object> r = new LinkedHashMap<>();
            putIf(r, "Name", e.get("name"));
            putIf(r, "Phone", e.get("phone") == null ? null : e.get("phone").toString().trim());
            putIf(r, "Role", e.get("role"));
            putIf(r, "License", e.get("license"));
            putIf(r, "State", e.get("state"));
            Object office = e.get("office");
            if (office instanceof Map) putIf(r, "Office", ((Map<String, Object>) office).get("name"));
            Object slug = e.get("slug");
            if (slug != null && !slug.toString().isBlank()) r.put("slug", slug.toString());
            if (!r.isEmpty()) out.add(r);
        }
        return out;
    }

    static void putIf(Map<String, Object> m, String k, Object v) {
        if (v != null && !v.toString().isBlank()) m.put(k, v.toString().trim());
    }

    static volatile boolean NO_PAUSE = false; // tests set this to skip inter-request delays

    static boolean isSafeHeader(String k) {
        String lk = k.toLowerCase();
        return !(lk.equals("host") || lk.equals("content-length") || lk.equals("connection")
                || lk.startsWith("sec-") || lk.equals("accept-encoding"));
    }

    static String shortPath(String url) {
        try { return URI.create(url).getPath(); } catch (Exception e) { return url; }
    }

    // ———————————————————————————————————————————————————— request template model

    static class Req {
        String url, method, body;
        Map<String, String> headers = new LinkedHashMap<>();

        static Req get(String url) { Req r = new Req(); r.url = url; r.method = "GET"; return r; }

        // Parse a `curl` command copied from browser DevTools (Copy as cURL).
        static Req fromCurl(String curl) {
            Req r = new Req();
            r.method = null;
            List<String> t = tokenizeShell(curl);
            for (int i = 0; i < t.size(); i++) {
                String a = t.get(i);
                switch (a) {
                    case "curl":
                        break;
                    case "-X": case "--request":
                        if (i + 1 < t.size()) r.method = t.get(++i);
                        break;
                    case "-H": case "--header":
                        if (i + 1 < t.size()) {
                            String h = t.get(++i);
                            int c = h.indexOf(':');
                            if (c > 0) r.headers.put(h.substring(0, c).trim(), h.substring(c + 1).trim());
                        }
                        break;
                    case "--data": case "--data-raw": case "--data-binary": case "--data-urlencode": case "-d":
                        if (i + 1 < t.size()) r.body = (r.body == null ? "" : r.body + "&") + t.get(++i);
                        break;
                    case "-b": case "--cookie":
                        if (i + 1 < t.size()) r.headers.put("Cookie", t.get(++i));
                        break;
                    case "--compressed": case "-L": case "--location": case "-s": case "-k": case "-i":
                        break;
                    default:
                        if ((a.startsWith("http://") || a.startsWith("https://")) && r.url == null) r.url = a;
                }
            }
            if (r.url == null) throw new IllegalArgumentException("No URL found in the pasted request");
            if (r.method == null) r.method = (r.body != null) ? "POST" : "GET";
            return r;
        }

        Req withCoords(double lat, double lng) {
            Req r = new Req();
            r.url = injectCoords(url, lat, lng);
            r.method = method;
            r.body = body == null ? null : injectCoords(body, lat, lng);
            r.headers = headers;
            return r;
        }

        // Replace the address= value and the kms= radius, keeping every other field
        // (directoryID, filterIDs, cookies…) exactly as captured. Small radius +
        // many close points keeps each search under any server-side result cap.
        Req withSearch(String location, int kms) {
            String enc = URLEncoder.encode(location, StandardCharsets.UTF_8);
            Req r = new Req();
            r.url = patchSearch(url, enc, kms);
            r.method = method;
            r.body = body == null ? null : patchSearch(body, enc, kms);
            r.headers = headers;
            return r;
        }

        static String patchSearch(String s, String encAddress, int kms) {
            String out = rewrite(s, "((?:^|[?&])address=)[^&#]*", encAddress);
            out = rewrite(out, "((?:^|[?&])kms=)[^&#]*", String.valueOf(kms));
            return out;
        }

        // Same request, different page number (for paginated lists like AnyBusiness).
        Req withPage(int n) {
            Req r = new Req();
            r.url = setPage(url, n);
            r.method = method; r.body = body; r.headers = headers;
            return r;
        }

        static String setPage(String url, int n) {
            if (Pattern.compile("[?&]page=\\d+").matcher(url).find())
                return url.replaceAll("([?&]page=)\\d+", "$1" + n);
            String sep = url.endsWith("?") ? "" : (url.contains("?") ? "&" : "?");
            return url + sep + "page=" + n;
        }
    }

    // Rewrite latitude / longitude / radius fields in a query string or POST body.
    static String injectCoords(String s, double lat, double lng) {
        final String RADIUS = "500";
        String out = s;
        out = replaceParam(out, "(lat|latitude)", trim(lat));
        out = replaceParam(out, "(lng|lon|long|longitude)", trim(lng));
        out = replaceParam(out, "(radius|distance|dist|range|max_distance)", RADIUS);
        return out;
    }

    static String replaceParam(String s, String nameAlt, String value) {
        // Query string / form body:  ?name=…  &name=…  name=…
        String out = rewrite(s, "((?:^|[?&])" + nameAlt + "=)[^&#\\s]*", value);
        // JSON body:  "name": -33.5   or   "name":"-33.5"
        out = rewrite(out, "(\"" + nameAlt + "\"\\s*:\\s*\"?)-?[0-9.]+", value);
        return out;
    }

    static String rewrite(String s, String regex, String value) {
        Matcher m = Pattern.compile(regex, Pattern.CASE_INSENSITIVE).matcher(s);
        StringBuilder sb = new StringBuilder();
        while (m.find()) m.appendReplacement(sb, Matcher.quoteReplacement(m.group(1) + value));
        m.appendTail(sb);
        return sb.toString();
    }

    static String trim(double d) {
        if (d == Math.floor(d)) return String.valueOf((long) d);
        return String.valueOf(Math.round(d * 1_000_000d) / 1_000_000d);
    }

    // —————————————————————————————————————————————————— admin-ajax auto-discovery

    static Req discoverAjax(String html, String pageUrl) {
        Matcher am = Pattern.compile("https?:\\\\?/\\\\?/[^\"'\\s]*admin-ajax\\.php").matcher(html);
        String ajax = am.find() ? am.group().replace("\\/", "/") : null;
        if (ajax == null) {
            // relative fallback: /wp-admin/admin-ajax.php on the page's origin
            try {
                URI u = URI.create(pageUrl);
                if (html.contains("admin-ajax.php")) ajax = u.getScheme() + "://" + u.getHost() + "/wp-admin/admin-ajax.php";
            } catch (Exception ignore) {}
        }
        if (ajax == null) return null;

        String nonce = firstGroup(html,
                "(?:nonce|security|_ajax_nonce|_wpnonce)\"?\\s*[:=]\\s*\"([a-f0-9]{6,})\"");
        String action = firstGroup(html, "action\"?\\s*[:=]\\s*\"([a-z0-9_\\-]+search[a-z0-9_\\-]*)\"");
        if (action == null) action = firstGroup(html, "\"(store_search|search_locations|find_[a-z_]+|[a-z_]*locator[a-z_]*)\"");
        if (action == null) action = "store_search"; // WP Store Locator default

        StringBuilder body = new StringBuilder();
        body.append("action=").append(enc(action));
        if (nonce != null) { body.append("&nonce=").append(enc(nonce)).append("&security=").append(enc(nonce)); }
        body.append("&lat=0&lng=0&max_results=500&radius=500&search_by_distance=1&autoload=1");

        Req r = new Req();
        r.url = ajax; r.method = "POST"; r.body = body.toString();
        r.headers.put("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
        r.headers.put("X-Requested-With", "XMLHttpRequest");
        r.headers.put("Referer", pageUrl);
        return r;
    }

    static String firstGroup(String s, String regex) {
        Matcher m = Pattern.compile(regex, Pattern.CASE_INSENSITIVE).matcher(s);
        return m.find() ? m.group(1) : null;
    }

    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    // ———————————————————————————————————————— member-record detection & identity

    static final Pattern MEMBER_KEY = Pattern.compile(
            "first_?name|last_?name|full_?name|company|business|broker|agent|phone|mobile|"
            + "email|suburb|postcode|state|address|profile|listing|member|thumb", Pattern.CASE_INSENSITIVE);

    // Scan arbitrary text (page HTML or a JSON response) for JSON arrays of members.
    static List<List<Map<String, Object>>> findRecordArrays(String text) {
        List<List<Map<String, Object>>> found = new ArrayList<>();
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c != '[' && c != '{') continue;
            char prev = prevNonSpace(text, i);
            if (prev != '=' && prev != '(' && prev != ':' && prev != ',' && prev != '[' && prev != 0) continue;
            Json.Result res = Json.parseAt(text, i);
            if (res == null) continue;
            recordArrays(res.value).forEach(found::add);
            if (res.end > i) i = res.end; // skip past what we consumed
        }
        return found;
    }

    static char prevNonSpace(String s, int i) {
        for (int j = i - 1; j >= 0; j--) { char c = s.charAt(j); if (!Character.isWhitespace(c)) return c; }
        return 0;
    }

    // Pull every member-like array-of-objects out of a parsed JSON value.
    @SuppressWarnings("unchecked")
    static List<List<Map<String, Object>>> recordArrays(Object json) {
        List<List<Map<String, Object>>> out = new ArrayList<>();
        Deque<Object> stack = new ArrayDeque<>();
        Set<Object> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        stack.push(json);
        while (!stack.isEmpty()) {
            Object node = stack.pop();
            if (node == null || !seen.add(node)) continue;
            if (node instanceof List) {
                List<?> list = (List<?>) node;
                List<Map<String, Object>> objs = new ArrayList<>();
                for (Object x : list) if (x instanceof Map) objs.add((Map<String, Object>) x);
                if (!objs.isEmpty() && looksLikeMembers(objs)) out.add(objs);
                for (Object x : list) stack.push(x);
            } else if (node instanceof Map) {
                for (Object v : ((Map<?, ?>) node).values()) stack.push(v);
            }
        }
        return out;
    }

    static boolean looksLikeMembers(List<Map<String, Object>> objs) {
        Set<String> keys = new HashSet<>();
        int n = 0;
        for (Map<String, Object> o : objs) { for (Object k : o.keySet()) keys.add(k.toString().toLowerCase()); if (++n >= 20) break; }
        for (String k : keys) if (MEMBER_KEY.matcher(k).find()) return true;
        return false;
    }

    static String recordKey(Map<String, Object> rec) {
        String id = pick(rec, "id", "memberid", "postid", "userid");
        if (!id.isEmpty()) return "id:" + id;
        String email = pick(rec, "email");
        if (!email.isEmpty()) return "email:" + email.toLowerCase();
        return "nc:" + pick(rec, "fullname", "name", "displayname") + "|"
                + pick(rec, "company", "business", "office") + "|"
                + pick(rec, "phone", "mobile", "telephone");
    }

    // ———————————————————— AIBB "_profiledirectories" HTML result parser ————————————————————
    // Each broker is a <div class="well"> block with a stable profile id, an <h2>
    // name, an <h3> company, and a <dl> of <dt>Label</dt><dd>Value</dd> fields.
    static List<Map<String, Object>> parseProfileDirectoryHtml(String html) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (html == null || !html.contains("fulllisting/id/")) return out;

        // Slice the page into blocks at each "well" card boundary.
        List<Integer> starts = new ArrayList<>();
        Matcher wm = Pattern.compile("<div class=\"well").matcher(html);
        while (wm.find()) starts.add(wm.start());
        starts.add(html.length());

        Pattern idP = Pattern.compile("fulllisting/id/(\\d+)");
        Pattern h2P = Pattern.compile("<h2[^>]*>(.*?)</h2>", Pattern.DOTALL);
        Pattern h3P = Pattern.compile("<h3[^>]*>(.*?)</h3>", Pattern.DOTALL);
        Pattern latP = Pattern.compile("data-lat=\"\\s*(-?[0-9.]+)\\s*,\\s*(-?[0-9.]+)");
        Pattern dtddP = Pattern.compile("<dt>(.*?)</dt>\\s*<dd[^>]*>(.*?)</dd>", Pattern.DOTALL);
        Pattern pP = Pattern.compile("<p>(.*?)</p>", Pattern.DOTALL);

        for (int i = 0; i + 1 < starts.size(); i++) {
            String block = html.substring(starts.get(i), starts.get(i + 1));
            Matcher id = idP.matcher(block);
            if (!id.find()) continue; // not a member card
            LinkedHashMap<String, Object> rec = new LinkedHashMap<>();
            rec.put("profile_id", id.group(1));

            Matcher h2 = h2P.matcher(block);
            if (h2.find()) rec.put("Name", stripTags(h2.group(1)));
            Matcher h3 = h3P.matcher(block);
            if (h3.find()) { String c = stripTags(h3.group(1)); if (!c.isEmpty()) rec.put("Company", c); }

            // Address lines: the <p> tags before the "…km away" note.
            int cut = block.indexOf("<small");
            Matcher pm = pP.matcher(cut > 0 ? block.substring(0, cut) : block);
            List<String> lines = new ArrayList<>();
            while (pm.find()) { String s = stripTags(pm.group(1)); if (!s.isEmpty()) lines.add(s); }
            if (!lines.isEmpty()) rec.put("Address", String.join(", ", lines));

            // All labelled fields.
            Matcher dd = dtddP.matcher(block);
            while (dd.find()) {
                String label = stripTags(dd.group(1)).replaceAll(":\\s*$", "").trim();
                String value = stripTags(dd.group(2));
                if (!label.isEmpty() && !value.isEmpty() && !rec.containsKey(label)) rec.put(label, value);
            }

            Matcher lat = latP.matcher(block);
            if (lat.find()) { rec.put("Latitude", lat.group(1)); rec.put("Longitude", lat.group(2)); }

            rec.put("Profile URL", "https://www.aibb.org.au/_profiledirectories/fulllisting/id/" + id.group(1) + "/dir/19");
            out.add(rec);
        }
        return out;
    }

    static String stripTags(String s) {
        return decodeEntities(s.replaceAll("(?s)<[^>]+>", " ")).replaceAll("\\s+", " ").trim();
    }

    // ———————————————————————————— anybusiness.com.au broker-card parser ————————————————————————————
    // Each broker is a <div class="uk-card uk-card-default"> card. The mobile is
    // embedded in the "View mobile" button's data-react-props (defaultContactNO),
    // so no per-broker reveal call is needed; the agent id ties it all together.
    static List<Map<String, Object>> parseAnyBusinessHtml(String html) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (html == null) return out;
        List<Integer> starts = new ArrayList<>();
        // Attributes use single OR double quotes on this site, so every pattern here
        // is quote-agnostic. Split on each <div> whose class list has uk-card-default;
        // fall back to broker profile links if the card wrapper isn't found.
        Matcher cm = Pattern.compile("<div[^>]*class=['\"][^'\"]*\\buk-card-default\\b").matcher(html);
        while (cm.find()) starts.add(cm.start());
        if (starts.isEmpty()) {
            Matcher lm = Pattern.compile("<a[^>]*href=['\"][^'\"]*/business-broker/\\d+/").matcher(html);
            while (lm.find()) starts.add(lm.start());
        }
        starts.add(html.length());

        Pattern idP = Pattern.compile("/business-broker/(\\d+)/([a-z0-9\\-]*)");
        Pattern nameP = Pattern.compile("<a[^>]*href=['\"][^'\"]*/business-broker/\\d+/[^'\"]*['\"][^>]*>\\s*([^<]+?)\\s*</a>", Pattern.DOTALL);
        Pattern officeP = Pattern.compile("<a[^>]*href=['\"][^'\"]*/business-brokers/[^'\"]*['\"][^>]*>(.*?)</a>", Pattern.DOTALL);
        // data-react-props JSON is HTML-entity-encoded (&quot;) inside the attribute.
        Pattern phoneP = Pattern.compile("defaultContactNO(?:&quot;|['\"])\\s*:\\s*(?:&quot;|['\"])([0-9+ ]+)");

        for (int i = 0; i + 1 < starts.size(); i++) {
            String card = html.substring(starts.get(i), starts.get(i + 1));
            Matcher id = idP.matcher(card);
            if (!id.find()) continue;
            LinkedHashMap<String, Object> rec = new LinkedHashMap<>();
            rec.put("agent_id", id.group(1));

            Matcher nm = nameP.matcher(card);
            while (nm.find()) { String n = stripTags(nm.group(1)); if (!n.isEmpty()) { rec.put("Name", n); break; } }
            Matcher of = officeP.matcher(card);
            if (of.find()) { String o = stripTags(of.group(1)); if (!o.isEmpty()) rec.put("Office", o); }
            Matcher ph = phoneP.matcher(card);
            if (ph.find()) rec.put("Phone", formatAuPhone(ph.group(1)));

            rec.put("Profile URL", "https://www.anybusiness.com.au/business-broker/" + id.group(1) + "/" + id.group(2));
            out.add(rec);
        }
        return out;
    }

    // 61421278308 → 0421 278 308 (Australian numbers arrive with a 61 country code).
    static String formatAuPhone(String raw) {
        String d = raw.replaceAll("[^0-9]", "");
        if (d.startsWith("61")) d = "0" + d.substring(2);
        if (d.length() == 10 && d.startsWith("04")) // mobile: 04xx xxx xxx
            return d.substring(0, 4) + " " + d.substring(4, 7) + " " + d.substring(7);
        return d;
    }

    static String decodeEntities(String s) {
        String o = s.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'").replace("&nbsp;", " ");
        Matcher m = Pattern.compile("&#(\\d+);").matcher(o);
        StringBuffer sb = new StringBuffer();
        while (m.find()) m.appendReplacement(sb, Matcher.quoteReplacement(String.valueOf((char) Integer.parseInt(m.group(1)))));
        m.appendTail(sb);
        return sb.toString();
    }

    static String pick(Map<String, Object> rec, String... needles) {
        for (String needle : needles) {
            for (Map.Entry<String, Object> e : rec.entrySet()) {
                String k = e.getKey().toLowerCase().replaceAll("[^a-z]", "");
                if (k.contains(needle) && e.getValue() != null && !e.getValue().toString().isBlank())
                    return e.getValue().toString().trim();
            }
        }
        return "";
    }

    // ————————————————————————————————————————————————————— minimal shell tokenizer

    static List<String> tokenizeShell(String s) {
        List<String> out = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean in = false; char quote = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length() && quote != '\'') { cur.append(s.charAt(++i)); in = true; continue; }
            if (quote != 0) {
                if (c == quote) quote = 0; else cur.append(c);
                continue;
            }
            if (c == '\'' || c == '"') { quote = c; in = true; continue; }
            if (Character.isWhitespace(c) || c == '\n' || c == '\\') {
                if (in) { out.add(cur.toString()); cur.setLength(0); in = false; }
            } else { cur.append(c); in = true; }
        }
        if (in) out.add(cur.toString());
        return out;
    }

    // ————————————————————————————————————————————————————————— Australia-wide grid

    static class Grid {
        static List<double[]> australia() {
            List<double[]> pts = new ArrayList<>();
            for (double lat = -43.5; lat <= -10.5; lat += 2.5)
                for (double lng = 113; lng <= 154; lng += 2.5) pts.add(new double[]{round(lat), round(lng)});
            double[][] capitals = {
                {-33.8688, 151.2093}, {-37.8136, 144.9631}, {-27.4698, 153.0251}, {-31.9523, 115.8613},
                {-34.9285, 138.6007}, {-42.8821, 147.3272}, {-35.2809, 149.1300}, {-12.4634, 130.8456},
                {-28.0167, 153.4000}, {-19.2589, 146.8169},
            };
            for (double[] c : capitals) pts.add(c);
            return pts;
        }
        static double round(double d) { return Math.round(d * 100d) / 100d; }

        // Two passes, unioned (de-dup by profile id):
        //   COVERAGE — capitals + regional centres at a WIDE radius. Guarantees the
        //     whole country is covered, so the result can never be worse than a
        //     plain city-by-city sweep.
        //   CAPBEAT  — dense capital-city suburbs at a TINY radius. Each search stays
        //     under the server's ~40-result cap, so it surfaces the inner-city
        //     brokers a single wide search leaves behind. It can only ADD members.
        static final int COVERAGE_KM = 500;
        static final int CAPBEAT_KM = 12;

        static List<Object[]> searchPoints() {
            List<Object[]> pts = new ArrayList<>();
            for (String s : CAPITALS) pts.add(new Object[]{s, COVERAGE_KM});
            for (String s : REGIONAL) pts.add(new Object[]{s, COVERAGE_KM});
            for (String s : CAPBEAT) pts.add(new Object[]{s, CAPBEAT_KM});
            return pts;
        }

        static final String[] CAPITALS = {
            "Sydney NSW", "Melbourne VIC", "Brisbane QLD", "Perth WA", "Adelaide SA",
            "Canberra ACT", "Hobart TAS", "Darwin NT", "Gold Coast QLD", "Newcastle NSW",
        };

        // Dense suburb-level points across the eight capitals + satellite cities.
        static final String[] CAPBEAT = {
            // Greater Sydney
            "Sydney NSW 2000", "North Sydney NSW", "Chatswood NSW", "St Leonards NSW", "Crows Nest NSW",
            "Neutral Bay NSW", "Manly NSW", "Dee Why NSW", "Mona Vale NSW", "Hornsby NSW",
            "Macquarie Park NSW", "Ryde NSW", "Parramatta NSW", "Castle Hill NSW", "Blacktown NSW",
            "Penrith NSW", "Liverpool NSW", "Bankstown NSW", "Hurstville NSW", "Sutherland NSW",
            "Cronulla NSW", "Rockdale NSW", "Bondi Junction NSW", "Surry Hills NSW", "Pyrmont NSW",
            "Alexandria NSW", "Burwood NSW", "Ashfield NSW", "Leichhardt NSW", "Campbelltown NSW",
            // Newcastle / Central Coast / Wollongong
            "Newcastle NSW 2300", "Charlestown NSW", "Maitland NSW", "Gosford NSW", "Tuggerah NSW",
            "Wollongong NSW 2500", "Shellharbour NSW",
            // Greater Melbourne
            "Melbourne VIC 3000", "South Yarra VIC", "Richmond VIC", "St Kilda VIC", "Hawthorn VIC",
            "Camberwell VIC", "Box Hill VIC", "Doncaster VIC", "Glen Waverley VIC", "Ringwood VIC",
            "Dandenong VIC", "Frankston VIC", "Cheltenham VIC", "Brighton VIC", "Footscray VIC",
            "Sunshine VIC", "Werribee VIC", "Melton VIC", "Essendon VIC", "Moonee Ponds VIC",
            "Preston VIC", "Brunswick VIC", "Bundoora VIC", "Craigieburn VIC", "Dandenong South VIC",
            // South East Queensland
            "Brisbane QLD 4000", "Fortitude Valley QLD", "Toowong QLD", "Indooroopilly QLD", "Chermside QLD",
            "Mount Gravatt QLD", "Sunnybank QLD", "Cleveland QLD", "Redcliffe QLD", "Caboolture QLD",
            "Ipswich QLD", "Springwood QLD", "Logan Central QLD",
            "Southport QLD", "Surfers Paradise QLD", "Robina QLD", "Burleigh Heads QLD", "Coomera QLD",
            "Maroochydore QLD", "Caloundra QLD", "Noosa Heads QLD",
            // Perth
            "Perth WA 6000", "Fremantle WA", "Joondalup WA", "Midland WA", "Cannington WA",
            "Morley WA", "Subiaco WA", "Osborne Park WA", "Booragoon WA", "Rockingham WA", "Armadale WA",
            // Adelaide
            "Adelaide SA 5000", "Glenelg SA", "Norwood SA", "Marion SA", "Modbury SA",
            "Elizabeth SA", "Noarlunga SA", "Port Adelaide SA", "Unley SA",
            // Canberra
            "Canberra ACT 2600", "Belconnen ACT", "Woden ACT", "Gungahlin ACT", "Tuggeranong ACT",
            // Hobart / Launceston
            "Hobart TAS 7000", "Glenorchy TAS", "Kingston TAS", "Launceston TAS 7250",
            // Darwin
            "Darwin NT 0800", "Palmerston NT",
        };

        // Regional and remote centres, wider radius, to cover the gaps between metros.
        static final String[] REGIONAL = {
            // NSW
            "Coffs Harbour NSW", "Port Macquarie NSW", "Taree NSW", "Tamworth NSW", "Armidale NSW",
            "Dubbo NSW", "Orange NSW", "Bathurst NSW", "Wagga Wagga NSW", "Albury NSW", "Griffith NSW",
            "Nowra NSW", "Batemans Bay NSW", "Lismore NSW", "Tweed Heads NSW", "Broken Hill NSW",
            // VIC
            "Geelong VIC", "Ballarat VIC", "Bendigo VIC", "Shepparton VIC", "Traralgon VIC",
            "Mildura VIC", "Warrnambool VIC", "Wodonga VIC", "Horsham VIC", "Sale VIC", "Bairnsdale VIC",
            // QLD
            "Toowoomba QLD", "Bundaberg QLD", "Hervey Bay QLD", "Gympie QLD", "Gladstone QLD",
            "Rockhampton QLD", "Mackay QLD", "Townsville QLD", "Cairns QLD", "Emerald QLD", "Mount Isa QLD",
            // WA
            "Mandurah WA", "Bunbury WA", "Busselton WA", "Geraldton WA", "Kalgoorlie WA", "Albany WA",
            "Broome WA", "Port Hedland WA", "Karratha WA", "Esperance WA",
            // SA
            "Mount Gambier SA", "Victor Harbor SA", "Murray Bridge SA", "Whyalla SA", "Port Lincoln SA",
            "Port Augusta SA", "Renmark SA",
            // TAS
            "Devonport TAS", "Burnie TAS", "Ulverstone TAS",
            // NT
            "Alice Springs NT", "Katherine NT",
        };
    }

    // ————————————————————————————————————————————————————————— minimal JSON parser

    static class Json {
        static class Result { Object value; int end; Result(Object v, int e) { value = v; end = e; } }

        static Object tryParse(String s) {
            if (s == null) return null;
            String t = s.trim();
            if (t.isEmpty() || (t.charAt(0) != '{' && t.charAt(0) != '[')) return null;
            try { return new Parser(t).parseValueRoot(); } catch (RuntimeException e) { return null; }
        }

        // Parse a JSON value beginning at position `start` inside a larger string.
        static Result parseAt(String s, int start) {
            try {
                Parser p = new Parser(s);
                p.i = start;
                Object v = p.parseValue();
                return new Result(v, p.i);
            } catch (RuntimeException e) { return null; }
        }

        static class Parser {
            final String s; int i = 0;
            Parser(String s) { this.s = s; }

            Object parseValueRoot() { Object v = parseValue(); return v; }

            Object parseValue() {
                skipWs();
                char c = peek();
                switch (c) {
                    case '{': return parseObject();
                    case '[': return parseArray();
                    case '"': return parseString();
                    case 't': case 'f': return parseBool();
                    case 'n': return parseNull();
                    default: return parseNumber();
                }
            }

            Map<String, Object> parseObject() {
                Map<String, Object> m = new LinkedHashMap<>();
                expect('{'); skipWs();
                if (peek() == '}') { i++; return m; }
                while (true) {
                    skipWs();
                    String k = parseString();
                    skipWs(); expect(':');
                    m.put(k, parseValue());
                    skipWs();
                    char c = next();
                    if (c == ',') continue;
                    if (c == '}') break;
                    throw err("expected , or }");
                }
                return m;
            }

            List<Object> parseArray() {
                List<Object> a = new ArrayList<>();
                expect('['); skipWs();
                if (peek() == ']') { i++; return a; }
                while (true) {
                    a.add(parseValue());
                    skipWs();
                    char c = next();
                    if (c == ',') continue;
                    if (c == ']') break;
                    throw err("expected , or ]");
                }
                return a;
            }

            String parseString() {
                skipWs(); expect('"');
                StringBuilder sb = new StringBuilder();
                while (true) {
                    char c = next();
                    if (c == '"') break;
                    if (c == '\\') {
                        char e = next();
                        switch (e) {
                            case '"': sb.append('"'); break;
                            case '\\': sb.append('\\'); break;
                            case '/': sb.append('/'); break;
                            case 'b': sb.append('\b'); break;
                            case 'f': sb.append('\f'); break;
                            case 'n': sb.append('\n'); break;
                            case 'r': sb.append('\r'); break;
                            case 't': sb.append('\t'); break;
                            case 'u': sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; break;
                            default: throw err("bad escape");
                        }
                    } else sb.append(c);
                }
                return sb.toString();
            }

            Object parseNumber() {
                int start = i;
                while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
                String num = s.substring(start, i);
                if (num.isEmpty()) throw err("expected value");
                try { return Double.parseDouble(num); } catch (NumberFormatException e) { throw err("bad number"); }
            }

            Object parseBool() {
                if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
                if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
                throw err("bad literal");
            }

            Object parseNull() {
                if (s.startsWith("null", i)) { i += 4; return null; }
                throw err("bad literal");
            }

            void skipWs() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
            char peek() { if (i >= s.length()) throw err("eof"); return s.charAt(i); }
            char next() { if (i >= s.length()) throw err("eof"); return s.charAt(i++); }
            void expect(char c) { if (next() != c) throw err("expected " + c); }
            RuntimeException err(String m) { return new RuntimeException(m + " at " + i); }
        }
    }

    // —————————————————————————————————————————————————————————— minimal XLSX writer

    static class Xlsx {
        static final String[] PREFERRED = {
            "country", "source", "full_name", "name", "first_name", "last_name", "company", "business", "office",
            "email", "phone", "mobile", "telephone", "website", "url",
            "address", "suburb", "city", "state", "postcode", "region", "lat", "lng",
        };

        // Single-sheet workbook (kept for simple/legacy callers and tests).
        static void write(Path path, List<Map<String, Object>> members) throws IOException {
            LinkedHashMap<String, List<Map<String, Object>>> one = new LinkedHashMap<>();
            one.put("Members", members);
            writeSheets(path, one);
        }

        // One worksheet per country (records grouped by their "Country" field).
        static void writeByCountry(Path path, List<Map<String, Object>> records) throws IOException {
            LinkedHashMap<String, List<Map<String, Object>>> byCountry = new LinkedHashMap<>();
            for (Map<String, Object> r : records) {
                String c = r.get("Country") == null ? "" : r.get("Country").toString().trim();
                byCountry.computeIfAbsent(c.isEmpty() ? "Unknown" : c, k -> new ArrayList<>()).add(r);
            }
            // Alphabetical sheets, with "Unknown" pushed to the end.
            LinkedHashMap<String, List<Map<String, Object>>> sorted = new LinkedHashMap<>();
            byCountry.keySet().stream().filter(k -> !k.equals("Unknown")).sorted()
                    .forEach(k -> sorted.put(k, byCountry.get(k)));
            if (byCountry.containsKey("Unknown")) sorted.put("Unknown", byCountry.get("Unknown"));
            writeSheets(path, sorted.isEmpty() ? byCountry : sorted);
        }

        static void writeSheets(Path path, LinkedHashMap<String, List<Map<String, Object>>> sheets) throws IOException {
            if (sheets.isEmpty()) sheets.put("Sheet1", new ArrayList<>());
            List<String> names = new ArrayList<>();
            List<List<Map<String, Object>>> datas = new ArrayList<>();
            Set<String> used = new HashSet<>();
            for (Map.Entry<String, List<Map<String, Object>>> e : sheets.entrySet()) {
                names.add(sanitizeSheetName(e.getKey(), used));
                datas.add(e.getValue());
            }

            StringBuilder types = new StringBuilder(
                "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                + "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>");
            StringBuilder sheetTags = new StringBuilder();
            StringBuilder rels = new StringBuilder(
                "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">");
            for (int i = 0; i < names.size(); i++) {
                int n = i + 1;
                types.append("<Override PartName=\"/xl/worksheets/sheet").append(n)
                     .append(".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>");
                sheetTags.append("<sheet name=\"").append(xml(names.get(i))).append("\" sheetId=\"").append(n)
                         .append("\" r:id=\"rId").append(n).append("\"/>");
                rels.append("<Relationship Id=\"rId").append(n)
                    .append("\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet")
                    .append(n).append(".xml\"/>");
            }
            types.append("</Types>");
            rels.append("</Relationships>");

            try (ZipOutputStream z = new ZipOutputStream(Files.newOutputStream(path))) {
                put(z, "[Content_Types].xml", types.toString());
                put(z, "_rels/.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                    + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/>"
                    + "</Relationships>");
                put(z, "xl/workbook.xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\""
                    + " xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                    + "<sheets>" + sheetTags + "</sheets></workbook>");
                put(z, "xl/_rels/workbook.xml.rels", rels.toString());
                for (int i = 0; i < names.size(); i++)
                    put(z, "xl/worksheets/sheet" + (i + 1) + ".xml", sheetXml(columns(datas.get(i)), datas.get(i)));
            }
        }

        // Excel sheet names: ≤31 chars, none of []:*?/\, unique, non-empty.
        static String sanitizeSheetName(String raw, Set<String> used) {
            String s = (raw == null ? "" : raw).replaceAll("[\\[\\]:*?/\\\\]", " ").trim();
            if (s.isEmpty()) s = "Sheet";
            if (s.length() > 31) s = s.substring(0, 31);
            String base = s;
            int n = 2;
            while (!used.add(s.toLowerCase())) {
                String suffix = " (" + n++ + ")";
                s = (base.length() + suffix.length() > 31 ? base.substring(0, 31 - suffix.length()) : base) + suffix;
            }
            return s;
        }

        static List<String> columns(List<Map<String, Object>> members) {
            LinkedHashSet<String> all = new LinkedHashSet<>();
            for (Map<String, Object> m : members) for (String k : m.keySet()) if (!k.equals("__source")) all.add(k);
            List<String> ordered = new ArrayList<>();
            for (String pref : PREFERRED)
                for (String k : all) if (!ordered.contains(k) && k.toLowerCase().replaceAll("[^a-z]", "").contains(pref.replace("_", ""))) ordered.add(k);
            List<String> rest = new ArrayList<>(all); rest.removeAll(ordered); Collections.sort(rest);
            ordered.addAll(rest);
            ordered.add("__source");
            return ordered;
        }

        static String sheetXml(List<String> cols, List<Map<String, Object>> members) {
            StringBuilder sb = new StringBuilder();
            sb.append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>")
              .append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>");
            // header row
            sb.append("<row r=\"1\">");
            for (int c = 0; c < cols.size(); c++) cell(sb, c, 1, cols.get(c));
            sb.append("</row>");
            // data rows
            int r = 2;
            for (Map<String, Object> m : members) {
                sb.append("<row r=\"").append(r).append("\">");
                for (int c = 0; c < cols.size(); c++) {
                    Object v = m.get(cols.get(c));
                    cell(sb, c, r, v == null ? "" : stringify(v));
                }
                sb.append("</row>");
                r++;
            }
            sb.append("</sheetData></worksheet>");
            return sb.toString();
        }

        // Everything is written as inline text so postcodes / phone numbers keep leading zeros.
        static void cell(StringBuilder sb, int col, int row, String value) {
            if (value == null || value.isEmpty()) return;
            sb.append("<c r=\"").append(colName(col)).append(row).append("\" t=\"inlineStr\"><is><t xml:space=\"preserve\">")
              .append(xml(value)).append("</t></is></c>");
        }

        static String stringify(Object v) {
            if (v instanceof Double) { Double d = (Double) v; return (d == Math.floor(d) && !d.isInfinite()) ? String.valueOf(d.longValue()) : d.toString(); }
            if (v instanceof Map || v instanceof List) return v.toString();
            return v.toString();
        }

        static String colName(int idx) {
            StringBuilder s = new StringBuilder();
            idx++;
            while (idx > 0) { int rem = (idx - 1) % 26; s.insert(0, (char) ('A' + rem)); idx = (idx - 1) / 26; }
            return s.toString();
        }

        static String xml(String s) {
            StringBuilder o = new StringBuilder();
            for (int i = 0; i < s.length(); i++) {
                char c = s.charAt(i);
                switch (c) {
                    case '&': o.append("&amp;"); break;
                    case '<': o.append("&lt;"); break;
                    case '>': o.append("&gt;"); break;
                    case '"': o.append("&quot;"); break;
                    case '\'': o.append("&apos;"); break;
                    default: if (c >= 0x20 || c == '\t' || c == '\n' || c == '\r') o.append(c);
                }
            }
            return o.toString();
        }

        static void put(ZipOutputStream z, String name, String content) throws IOException {
            z.putNextEntry(new ZipEntry(name));
            z.write(content.getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
        }
    }

    // ————————————————————————————————————————————————————————————————————— Swing UI

    static class Gui extends JFrame {
        final JTextArea log = new JTextArea(16, 60);
        final JTextArea advanced = new JTextArea(4, 60);
        final JProgressBar progress = new JProgressBar();
        final JButton run = new JButton("Extract → add to workbook");
        final JButton save = new JButton("Save workbook…");
        final JLabel status = new JLabel("Workbook empty.");
        final JCheckBox[] dirBoxes;
        final JComboBox<String> source = new JComboBox<>(new String[]{
            "AIBB member directories (aibb.org.au)", "AnyBusiness broker list (anybusiness.com.au)",
            "Transworld — global (tworld.com)"});
        // Accumulates across sources this session, keyed by country + record identity.
        final LinkedHashMap<String, Map<String, Object>> combined = new LinkedHashMap<>();

        Gui() {
            super("Broker Directory Extractor");
            setDefaultCloseOperation(EXIT_ON_CLOSE);
            setLayout(new BorderLayout(10, 10));
            ((JComponent) getContentPane()).setBorder(BorderFactory.createEmptyBorder(12, 12, 12, 12));

            JPanel top = new JPanel(new GridLayout(0, 1, 4, 4));
            top.add(new JLabel("<html><b>Extract broker/member directories to a spreadsheet.</b> "
                    + "Choose a source, then Extract. You'll choose where to save the .xlsx.</html>"));
            JPanel srcRow = new JPanel(new FlowLayout(FlowLayout.LEFT, 8, 0));
            srcRow.add(new JLabel("Source:"));
            srcRow.add(source);
            top.add(srcRow);
            JPanel dirs = new JPanel(new FlowLayout(FlowLayout.LEFT, 12, 0));
            String[] labels = {"Brokers", "Valuers", "CPBB brokers"};
            dirBoxes = new JCheckBox[DIRECTORIES.length];
            for (int i = 0; i < DIRECTORIES.length; i++) { dirBoxes[i] = new JCheckBox(labels[i], true); dirs.add(dirBoxes[i]); }
            top.add(dirs);
            // Only AIBB uses the directory checkboxes; both sources use the paste box.
            Runnable sync = () -> {
                boolean aibb = source.getSelectedIndex() == 0;
                for (JCheckBox b : dirBoxes) b.setVisible(aibb);
            };
            source.addActionListener(e -> sync.run());
            add(top, BorderLayout.NORTH);

            log.setEditable(false);
            log.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 12));
            add(new JScrollPane(log), BorderLayout.CENTER);

            JPanel south = new JPanel(new BorderLayout(6, 6));
            JPanel adv = new JPanel(new BorderLayout(4, 4));
            adv.add(new JLabel("<html><small><b>Paste a request here (Copy as cURL).</b> "
                    + "AIBB: the <i>search</i> request after one search. AnyBusiness: the "
                    + "<i>search-brokers</i> page (Doc) request. The tool reuses your session "
                    + "cookies — needed because both lists are gated.</small></html>"), BorderLayout.NORTH);
            advanced.setLineWrap(true);
            adv.add(new JScrollPane(advanced), BorderLayout.CENTER);
            south.add(adv, BorderLayout.NORTH);

            JPanel bar = new JPanel(new BorderLayout(8, 0));
            bar.add(progress, BorderLayout.CENTER);
            JPanel btns = new JPanel(new FlowLayout(FlowLayout.RIGHT, 6, 0));
            btns.add(run); btns.add(save);
            bar.add(btns, BorderLayout.EAST);
            JPanel southWrap = new JPanel(new BorderLayout(0, 6));
            southWrap.add(status, BorderLayout.NORTH);
            southWrap.add(bar, BorderLayout.SOUTH);
            south.add(southWrap, BorderLayout.SOUTH);
            add(south, BorderLayout.SOUTH);

            run.addActionListener(e -> start());
            save.addActionListener(e -> saveWorkbook());
            pack();
            setLocationRelativeTo(null);
            setVisible(true);
        }

        void append(String s) { SwingUtilities.invokeLater(() -> { log.append(s + "\n"); log.setCaretPosition(log.getDocument().getLength()); }); }

        void start() {
            int src = source.getSelectedIndex();
            boolean anyBusiness = src == 1, transworld = src == 2;
            List<String> dirs = new ArrayList<>();
            for (int i = 0; i < dirBoxes.length; i++) if (dirBoxes[i].isSelected()) dirs.add(DIRECTORIES[i]);
            if (src == 0 && dirs.isEmpty() && advanced.getText().isBlank()) { append("Select at least one directory."); return; }
            run.setEnabled(false);
            progress.setIndeterminate(true);
            log.setText("");

            new SwingWorker<List<Map<String, Object>>, Void>() {
                @Override protected List<Map<String, Object>> doInBackground() throws Exception {
                    Extractor ex = new Extractor(advanced.getText(), Gui.this::append);
                    return transworld ? ex.runTransworld() : anyBusiness ? ex.runAnyBusiness() : ex.run(dirs);
                }
                @Override protected void done() {
                    progress.setIndeterminate(false);
                    run.setEnabled(true);
                    try {
                        List<Map<String, Object>> members = get();
                        if (members.isEmpty()) { append("\nNothing extracted. If it's AIBB/AnyBusiness, paste the request into the box."); return; }
                        int added = 0;
                        for (Map<String, Object> r : members) {
                            String country = r.get("Country") == null ? "Unknown" : r.get("Country").toString();
                            if (combined.putIfAbsent(country + "|" + recordKey(r), r) == null) added++;
                        }
                        append("\nAdded " + added + " new brokers to the workbook.");
                        refreshStatus();
                        append("Run another source, or click 'Save workbook…' to write the per-country .xlsx.");
                    } catch (Exception ex) {
                        append("\nError: " + ex.getMessage());
                        JOptionPane.showMessageDialog(Gui.this, ex.getMessage(), "Error", JOptionPane.ERROR_MESSAGE);
                    }
                }
            }.execute();
        }

        void refreshStatus() {
            Set<String> countries = new TreeSet<>();
            for (Map<String, Object> r : combined.values())
                countries.add(r.get("Country") == null ? "Unknown" : r.get("Country").toString());
            status.setText(combined.isEmpty() ? "Workbook empty."
                    : combined.size() + " brokers across " + countries.size() + " countries: " + String.join(", ", countries));
        }

        void saveWorkbook() {
            if (combined.isEmpty()) { append("Nothing to save yet — run a source first."); return; }
            JFileChooser fc = new JFileChooser();
            fc.setSelectedFile(new File("global-brokers.xlsx"));
            if (fc.showSaveDialog(Gui.this) != JFileChooser.APPROVE_OPTION) return;
            try {
                Path out = fc.getSelectedFile().toPath();
                if (!out.toString().toLowerCase().endsWith(".xlsx")) out = Path.of(out + ".xlsx");
                Xlsx.writeByCountry(out, new ArrayList<>(combined.values()));
                append("\n✔ Saved " + combined.size() + " brokers to " + out.toAbsolutePath());
                JOptionPane.showMessageDialog(Gui.this, "Saved " + combined.size() + " brokers (one tab per country) to\n" + out.toAbsolutePath(),
                        "Saved", JOptionPane.INFORMATION_MESSAGE);
            } catch (Exception ex) {
                JOptionPane.showMessageDialog(Gui.this, ex.getMessage(), "Error", JOptionPane.ERROR_MESSAGE);
            }
        }
    }

    // ————————————————————————————————————————————————————————————————— self-test

    static class SelfTest {
        static void run() throws Exception {
            int failures = 0;
            failures += check("JSON object", () -> {
                Object o = Json.tryParse("{\"a\":1,\"b\":[true,null,\"x\"]}");
                return o instanceof Map && ((Map<?, ?>) o).get("a").equals(1.0);
            });
            failures += check("record detection", () -> {
                Object o = Json.tryParse("{\"data\":{\"stores\":[{\"company\":\"Acme\",\"email\":\"a@b.com\"}]}}");
                return recordArrays(o).size() == 1;
            });
            failures += check("embedded scan", () -> {
                String html = "<script>var x = [{\"first_name\":\"Jane\",\"company\":\"Acme\",\"phone\":\"04\"}];</script>";
                return findRecordArrays(html).size() == 1;
            });
            failures += check("coord injection (body)", () ->
                injectCoords("action=store_search&lat=0&lng=0&radius=50", -37.81, 144.96)
                    .equals("action=store_search&lat=-37.81&lng=144.96&radius=500"));
            failures += check("coord injection (url)", () ->
                injectCoords("https://x/api?latitude=0&longitude=0&distance=25", -27.47, 153.02)
                    .equals("https://x/api?latitude=-27.47&longitude=153.02&distance=500"));
            failures += check("coord injection (json body)", () -> {
                String r = injectCoords("{\"lat\":-33.0,\"lng\":151.0,\"radius\":50}", -37.81, 144.96);
                return r.contains("\"lat\":-37.81") && r.contains("\"lng\":144.96") && r.contains("\"radius\":500");
            });
            failures += check("curl parse", () -> {
                Req r = Req.fromCurl("curl 'https://x/wp-admin/admin-ajax.php' -X POST -H 'Content-Type: text/plain' --data-raw 'action=store_search&lat=0&lng=0'");
                return r.method.equals("POST") && r.url.contains("admin-ajax") && r.body.contains("action=store_search");
            });
            failures += check("dedupe key", () -> {
                Map<String, Object> a = new LinkedHashMap<>(); a.put("id", 7.0); a.put("company", "X");
                Map<String, Object> b = new LinkedHashMap<>(); b.put("id", 7.0); b.put("company", "Y");
                return recordKey(a).equals(recordKey(b));
            });
            failures += check("xlsx is a valid zip", () -> {
                Path tmp = Files.createTempFile("aibb", ".xlsx");
                Map<String, Object> m = new LinkedHashMap<>(); m.put("company", "Acme & Co <AU>"); m.put("postcode", "0800");
                Xlsx.write(tmp, List.of(m));
                try (ZipFile zf = new ZipFile(tmp.toFile())) {
                    boolean ok = zf.getEntry("xl/worksheets/sheet1.xml") != null && zf.getEntry("[Content_Types].xml") != null;
                    String sheet = new String(zf.getInputStream(zf.getEntry("xl/worksheets/sheet1.xml")).readAllBytes(), StandardCharsets.UTF_8);
                    Files.deleteIfExists(tmp);
                    return ok && sheet.contains("Acme &amp; Co &lt;AU&gt;") && sheet.contains("0800");
                }
            });
            failures += check("grid covers AU", () -> Grid.australia().size() > 200);
            failures += check("curl parses cookie + address", () -> {
                Req r = Req.fromCurl("curl 'https://x/_profiledirectories/search' "
                        + "-b 'aws-waf-token=abc; AWSALB=xyz' "
                        + "--data-raw 'directoryID=19&kms=500&address=sydney&country=Australia'");
                return r.headers.get("Cookie").contains("aws-waf-token") && r.body.contains("address=sydney");
            });
            failures += check("withSearch rewrites address and radius", () -> {
                Req r = new Req(); r.url = "https://x/s"; r.method = "POST";
                r.body = "directoryID=19&kms=500&address=sydney&country=Australia&filter%5B258%5D=";
                return r.withSearch("Perth WA", 15).body
                        .equals("directoryID=19&kms=15&address=Perth+WA&country=Australia&filter%5B258%5D=");
            });
            failures += check("parse profiledirectories HTML", () -> {
                String html = "<div class=\"well \"><div class=\"col-md-2\"><h2>Jason Phillips</h2>"
                    + "<h3>JNP Advisory</h3><p>1 Bligh Street</p><p>Sydney</p><small><i>less than 0 km away</i></small></div>"
                    + "<dl class=\"dl-horizontal\"><dt>Phone:</dt> <dd>02 9011 5565</dd>"
                    + "<dt>Email:</dt> <dd> <a href=\"mailto:jason@x.com\">jason@x.com</a></dd>"
                    + "<dt>Brokerage Company:</dt><dd class='clearfix'>Groves &amp; Partners</dd></dl>"
                    + "<a href=\"/_profiledirectories/fulllisting/id/907434/dir/19\" data-lat=\"-33.86, 151.20\">more</a></div>";
                List<Map<String, Object>> m = parseProfileDirectoryHtml(html);
                return m.size() == 1 && "Jason Phillips".equals(m.get(0).get("Name"))
                    && "jason@x.com".equals(m.get(0).get("Email")) && "907434".equals(m.get(0).get("profile_id"))
                    && "Groves & Partners".equals(m.get(0).get("Brokerage Company"))
                    && recordKey(m.get(0)).equals("id:907434");
            });
            failures += check("setPage handles all url shapes", () ->
                Req.setPage("https://x/search-brokers", 3).equals("https://x/search-brokers?page=3")
                && Req.setPage("https://x/search-brokers?", 3).equals("https://x/search-brokers?page=3")
                && Req.setPage("https://x/search-brokers?page=1", 3).equals("https://x/search-brokers?page=3")
                && Req.setPage("https://x/s?q=a&page=1", 3).equals("https://x/s?q=a&page=3"));
            failures += check("format AU phone", () ->
                formatAuPhone("61421278308").equals("0421 278 308") && formatAuPhone("61 2 9011 5565").equals("0290115565"));
            failures += check("parse anybusiness card", () -> {
                String html = "<div class=\"uk-card uk-card-default uk-margin\">"
                    + "<a href=\"/business-brokers/link-nsw-sydney\"><div>LINK NSW - Sydney</div></a>"
                    + "<a href=\"/business-broker/7496/gerald-feickert\"><img></a>"
                    + "<div class=\"view-agent-mobile-btn\" data-react-props=\"{&quot;agentId&quot;:7496,"
                    + "&quot;isMobileDevice&quot;:false,&quot;defaultContactNO&quot;:&quot;61421278308&quot;}\"></div>"
                    + "<dt><a href=\"/business-broker/7496/gerald-feickert\"> Gerald Feickert </a></dt></div>";
                List<Map<String, Object>> m = parseAnyBusinessHtml(html);
                return m.size() == 1 && "7496".equals(m.get(0).get("agent_id"))
                    && "Gerald Feickert".equals(m.get(0).get("Name"))
                    && "LINK NSW - Sydney".equals(m.get(0).get("Office"))
                    && "0421 278 308".equals(m.get(0).get("Phone"))
                    && recordKey(m.get(0)).equals("id:7496");
            });
            failures += check("parse transworld json", () -> {
                String body = "{\"status\":201,\"success\":true,\"data\":[{\"name\":\"Seow Yang Kwek\","
                    + "\"last_name\":\"Kwek\",\"phone\":\" (65) 90170847\",\"office\":{\"office_id\":\"singapore_383\","
                    + "\"name\":\"Singapore\",\"slug\":\"singapore\"},\"license\":\"\",\"role\":\"Franchisee\",\"slug\":\"seowyangkwek\"}]}";
                List<Map<String, Object>> m = parseTransworldJson(body);
                return m.size() == 1 && "Seow Yang Kwek".equals(m.get(0).get("Name"))
                    && "(65) 90170847".equals(m.get(0).get("Phone")) && "Singapore".equals(m.get(0).get("Office"))
                    && "Franchisee".equals(m.get(0).get("Role")) && !m.get(0).containsKey("License");
            });
            failures += check("sheet-name sanitize", () -> {
                Set<String> used = new HashSet<>();
                return Xlsx.sanitizeSheetName("A/B:C*?", used).equals("A B C")
                    && Xlsx.sanitizeSheetName("A/B:C*?", used).equals("A B C (2)");
            });
            failures += check("one worksheet per country", () -> {
                List<Map<String, Object>> recs = new ArrayList<>();
                for (String[] nc : new String[][]{{"A", "Australia"}, {"B", "United States"}, {"C", null}}) {
                    Map<String, Object> m = new LinkedHashMap<>(); m.put("Name", nc[0]);
                    if (nc[1] != null) m.put("Country", nc[1]); recs.add(m);
                }
                Path tmp = Files.createTempFile("multi", ".xlsx");
                Xlsx.writeByCountry(tmp, recs);
                try (ZipFile zf = new ZipFile(tmp.toFile())) {
                    String wb = new String(zf.getInputStream(zf.getEntry("xl/workbook.xml")).readAllBytes(), StandardCharsets.UTF_8);
                    boolean ok = zf.getEntry("xl/worksheets/sheet3.xml") != null
                        && wb.contains("Australia") && wb.contains("United States") && wb.contains("Unknown");
                    Files.deleteIfExists(tmp);
                    return ok;
                }
            });
            System.out.println(failures == 0 ? "\nALL TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
            if (failures > 0) System.exit(1);
        }

        interface Chk { boolean ok() throws Exception; }
        static int check(String name, Chk c) {
            try {
                boolean ok = c.ok();
                System.out.println((ok ? "  ✓ " : "  ✗ ") + name);
                return ok ? 0 : 1;
            } catch (Exception e) {
                System.out.println("  ✗ " + name + " — " + e);
                return 1;
            }
        }
    }

    // End-to-end test against the stand-in directory: discover endpoint from the
    // page, sweep the grid, dedupe, write + re-read the xlsx.
    static void mockTest() throws Exception {
        int port = 8931;
        HttpServer server = startMock(port);
        try {
            String page = "http://127.0.0.1:" + port + "/find-broker/";
            Extractor ex = new Extractor(null, System.out::println);
            List<Map<String, Object>> members = ex.run(List.of(page));
            Path out = Files.createTempFile("aibb-mock", ".xlsx");
            Xlsx.write(out, members);
            // verify the xlsx re-reads and contains exactly the two de-duplicated members
            try (ZipFile zf = new ZipFile(out.toFile())) {
                String sheet = new String(zf.getInputStream(zf.getEntry("xl/worksheets/sheet1.xml")).readAllBytes(), StandardCharsets.UTF_8);
                boolean ok = members.size() == 2
                        && sheet.contains("Acme Business Sales") && sheet.contains("Beta Brokers")
                        && sheet.contains("jane@acme.com");
                System.out.println("\nMOCK E2E: " + (ok ? "PASS" : "FAIL") + " (" + members.size() + " members) → " + out);
                if (!ok) System.exit(1);
            }
        } finally {
            server.stop(0);
        }
    }

    // End-to-end test of the real AIBB path: a pasted cURL (with cookies + an
    // address= body) drives an address sweep against a stand-in that mimics the
    // _profiledirectories HTML, overlapping profiles across cities to prove dedupe.
    static void aibbMockTest() throws Exception {
        int port = 8932;
        boolean[] gotCookie = {false};
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/_profiledirectories/search", ex -> {
            if (ex.getRequestHeaders().containsKey("Cookie")) gotCookie[0] = true;
            String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String addr = param(body, "address").toLowerCase();
            StringBuilder h = new StringBuilder();
            if (addr.contains("sydney")) { h.append(well(12, "Jason Phillips", "JNP Advisory", "jason@x.com"));
                                           h.append(well(13, "Paul de Rome", "Jamieson", "paul@x.com")); }
            if (addr.contains("melbourne")) { h.append(well(13, "Paul de Rome", "Jamieson", "paul@x.com")); // overlap
                                              h.append(well(14, "Sam Testa", "Testa & Co", "sam@x.com")); }
            byte[] b = h.toString().getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, b.length); ex.getResponseBody().write(b); ex.close();
        });
        server.start();
        NO_PAUSE = true;
        try {
            String curl = "curl 'http://127.0.0.1:" + port + "/_profiledirectories/search' "
                    + "-b 'aws-waf-token=abc; AWSALB=xyz' "
                    + "--data-raw 'directoryID=19&kms=500&address=sydney&country=Australia&filter%5B258%5D='";
            Extractor ex = new Extractor(curl, s -> {});
            List<Map<String, Object>> members = ex.run(List.of());
            Path out = Files.createTempFile("aibb-mock2", ".xlsx");
            Xlsx.write(out, members);
            boolean ok = members.size() == 3 && gotCookie[0];
            System.out.println("AIBB E2E: " + (ok ? "PASS" : "FAIL") + " ("
                    + members.size() + " members, cookie forwarded=" + gotCookie[0] + ") → " + out);
            if (!ok) System.exit(1);
        } finally {
            server.stop(0);
            NO_PAUSE = false;
        }
    }

    // End-to-end test of the AnyBusiness path: paginate a stand-in that serves
    // broker cards on pages 1-2 then an empty page, and confirm phones are read
    // from the embedded data-react-props and de-duplicated by agent id.
    static void anyBusinessMockTest() throws Exception {
        int port = 8933;
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/search-brokers", ex -> {
            String q = ex.getRequestURI().getQuery();
            int page = q != null && q.contains("page=") ? Integer.parseInt(q.replaceAll(".*page=(\\d+).*", "$1")) : 1;
            String body;
            if (page == 1) body = abCard(7496, "Gerald Feickert", "LINK NSW - Sydney", "61421278308")
                                 + abCard(7497, "Jane Broker", "ABC Brokers", "61412345678");
            else if (page == 2) body = abCard(7496, "Gerald Feickert", "LINK NSW - Sydney", "61421278308") // dup across pages
                                     + abCard(7498, "Sam Agent", "XYZ Sales", "61400111222");
            else body = "<html>no results</html>";
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, b.length); ex.getResponseBody().write(b); ex.close();
        });
        server.start();
        String saved = Extractor.AB_BASE;
        Extractor.AB_BASE = "http://127.0.0.1:" + port + "/search-brokers";
        NO_PAUSE = true;
        try {
            List<Map<String, Object>> m = new Extractor(null, s -> {}).runAnyBusiness();
            Path out = Files.createTempFile("ab-mock", ".xlsx");
            Xlsx.write(out, m);
            boolean ok = m.size() == 3
                    && m.stream().anyMatch(r -> "0421 278 308".equals(r.get("Phone")))
                    && m.stream().anyMatch(r -> "Sam Agent".equals(r.get("Name")));
            System.out.println("ANYBUSINESS E2E: " + (ok ? "PASS" : "FAIL") + " (" + m.size() + " brokers) → " + out);
            if (!ok) System.exit(1);
        } finally {
            server.stop(0); Extractor.AB_BASE = saved; NO_PAUSE = false;
        }
    }

    // End-to-end test of the Transworld path against a stand-in /api/employees.
    static void transworldMockTest() throws Exception {
        int port = 8934;
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/api/employees", ex -> {
            String q = ex.getRequestURI().getQuery();
            String country = "";
            if (q != null && q.contains("country=")) {
                try { country = java.net.URLDecoder.decode(q.replaceAll(".*country=([^&]*).*", "$1"), StandardCharsets.UTF_8); }
                catch (Exception ignore) {}
            }
            String data = "";
            if (country.equals("Singapore")) data = twEmp("Seow Yang Kwek", " (65) 90170847", "Singapore", "Franchisee");
            else if (country.equals("United States")) data = twEmp("John Smith", "+1 305 555 0100", "Miami", "Broker");
            byte[] b = ("{\"status\":201,\"success\":true,\"data\":[" + data + "]}").getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(200, b.length); ex.getResponseBody().write(b); ex.close();
        });
        server.start();
        String[] saved = WORLD_COUNTRIES;
        WORLD_COUNTRIES = new String[]{"Singapore", "United States", "Nowhere"};
        NO_PAUSE = true;
        try {
            String curl = "curl 'http://127.0.0.1:" + port + "/api/employees?country=Singapore' -X POST "
                    + "-H 'x-xsrf-token: t' -b 'cf_clearance=x'";
            List<Map<String, Object>> m = new Extractor(curl, s -> {}).runTransworld();
            Path out = Files.createTempFile("tw-mock", ".xlsx");
            Xlsx.writeByCountry(out, m);
            boolean ok = m.size() == 2
                    && m.stream().anyMatch(r -> "Singapore".equals(r.get("Country")) && "Seow Yang Kwek".equals(r.get("Name")))
                    && m.stream().anyMatch(r -> "United States".equals(r.get("Country")) && "Miami".equals(r.get("Office")));
            System.out.println("TRANSWORLD E2E: " + (ok ? "PASS" : "FAIL") + " (" + m.size() + " brokers) → " + out);
            if (!ok) System.exit(1);
        } finally {
            server.stop(0); WORLD_COUNTRIES = saved; NO_PAUSE = false;
        }
    }

    static String twEmp(String name, String phone, String office, String role) {
        return "{\"name\":\"" + name + "\",\"phone\":\"" + phone + "\",\"office\":{\"name\":\"" + office
                + "\"},\"role\":\"" + role + "\",\"slug\":\"x\",\"state\":\"" + office + "\"}";
    }

    static String abCard(int id, String name, String office, String phone) {
        return "<div class=\"uk-card uk-card-default uk-margin\">"
            + "<a href=\"/business-brokers/office-" + id + "\"><div>" + office + "</div></a>"
            + "<div class=\"view-agent-mobile-btn\" data-react-props=\"{&quot;agentId&quot;:" + id
            + ",&quot;isMobileDevice&quot;:false,&quot;defaultContactNO&quot;:&quot;" + phone + "&quot;}\"></div>"
            + "<dt><a href=\"/business-broker/" + id + "/" + name.toLowerCase().replace(" ", "-") + "\"> " + name + " </a></dt></div>";
    }

    static String well(int id, String name, String company, String email) {
        return "<div class=\"well \"><div class=\"col-md-2\"><h2>" + name + "</h2><h3>" + company + "</h3>"
            + "<p>Sydney</p><small><i>1 km away</i></small></div>"
            + "<dl class=\"dl-horizontal\"><dt>Email:</dt> <dd> <a href=\"mailto:" + email + "\">" + email + "</a></dd>"
            + "<dt>Mobile:</dt> <dd> 0400 000 000</dd></dl>"
            + "<a href=\"/_profiledirectories/fulllisting/id/" + id + "/dir/19\" data-lat=\"-33.86, 151.20\">more</a></div>";
    }

    static String param(String body, String name) {
        Matcher m = Pattern.compile("(?:^|&)" + name + "=([^&]*)").matcher(body);
        try { return m.find() ? java.net.URLDecoder.decode(m.group(1), StandardCharsets.UTF_8) : ""; }
        catch (Exception e) { return ""; }
    }

    // A tiny stand-in AIBB directory for end-to-end testing (used by mockTest).
    static HttpServer startMock(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        String ajax = "http://127.0.0.1:" + port + "/wp-admin/admin-ajax.php";
        server.createContext("/find-broker/", ex -> {
            String html = "<html><head><script>var wpslSettings={\"ajaxurl\":\"" + ajax
                    + "\",\"nonce\":\"abc123def456\",\"action\":\"store_search\"};</script></head><body>Directory</body></html>";
            byte[] b = html.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, b.length); ex.getResponseBody().write(b); ex.close();
        });
        server.createContext("/wp-admin/admin-ajax.php", ex -> {
            String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            double lat = paramD(body, "lat"), lng = paramD(body, "lng");
            // Return a member only for grid points near two "offices" — proves grid sweep + dedupe.
            StringBuilder j = new StringBuilder("[");
            boolean first = true;
            double[][] offices = {{-33.87, 151.21}, {-37.81, 144.96}};
            String[][] who = {{"12", "Acme Business Sales", "jane@acme.com"}, {"13", "Beta Brokers", "john@beta.com"}};
            for (int k = 0; k < offices.length; k++) {
                if (Math.abs(lat - offices[k][0]) < 3 && Math.abs(lng - offices[k][1]) < 3) {
                    if (!first) j.append(","); first = false;
                    j.append("{\"id\":").append(who[k][0]).append(",\"company\":\"").append(who[k][1])
                     .append("\",\"email\":\"").append(who[k][2]).append("\",\"phone\":\"0400000000\",\"state\":\"AU\"}");
                }
            }
            j.append("]");
            byte[] b = j.toString().getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(200, b.length); ex.getResponseBody().write(b); ex.close();
        });
        server.start();
        return server;
    }

    static double paramD(String body, String name) {
        Matcher m = Pattern.compile("(?:^|&)" + name + "=([-0-9.]+)").matcher(body);
        return m.find() ? Double.parseDouble(m.group(1)) : 0;
    }
}
