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

        if (cli) {
            List<String> dirs = opt.containsKey("url") ? List.of(opt.get("url")) : Arrays.asList(DIRECTORIES);
            Path out = Path.of(opt.getOrDefault("out", "aibb-members.xlsx"));
            Extractor ex = new Extractor(opt.get("curl"), System.out::println);
            List<Map<String, Object>> members = ex.run(dirs);
            Xlsx.write(out, members);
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
                log.accept("Using pasted request; sweeping the Australia-wide grid…");
                Req template = Req.fromCurl(manualCurl);
                sweepGrid(template, unique);
                log.accept("Collected " + unique.size() + " unique members.");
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
            return new ArrayList<>(unique.values());
        }

        // Replay a search request for every grid point, injecting lat/lng/radius.
        void sweepGrid(Req template, LinkedHashMap<String, Map<String, Object>> out) throws Exception {
            List<double[]> grid = Grid.australia();
            int i = 0;
            for (double[] p : grid) {
                i++;
                Req r = template.withCoords(p[0], p[1]);
                String body;
                try {
                    body = send(r);
                } catch (Exception e) {
                    continue;
                }
                Object json = Json.tryParse(body);
                if (json != null) {
                    for (List<Map<String, Object>> arr : recordArrays(json)) {
                        for (Map<String, Object> rec : arr) put(out, rec, "grid:" + p[0] + "," + p[1]);
                    }
                }
                if (i % 25 == 0) log.accept("    swept " + i + "/" + grid.size() + " points, " + out.size() + " members so far");
            }
        }

        void put(LinkedHashMap<String, Map<String, Object>> out, Map<String, Object> rec, String source) {
            String key = recordKey(rec);
            if (!out.containsKey(key)) {
                LinkedHashMap<String, Object> copy = new LinkedHashMap<>(rec);
                copy.put("__source", source);
                out.put(key, copy);
            }
        }

        // ————— HTTP —————
        String get(String url) throws Exception {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .header("User-Agent", UA).header("Accept", "text/html,application/xhtml+xml")
                    .timeout(Duration.ofSeconds(45)).GET().build();
            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 400) throw new IOException("HTTP " + resp.statusCode());
            return resp.body();
        }

        String send(Req r) throws Exception {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(r.url)).timeout(Duration.ofSeconds(45));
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
            "full_name", "name", "first_name", "last_name", "company", "business", "office",
            "email", "phone", "mobile", "telephone", "website", "url",
            "address", "suburb", "city", "state", "postcode", "region", "lat", "lng",
        };

        static void write(Path path, List<Map<String, Object>> members) throws IOException {
            List<String> cols = columns(members);
            String sheet = sheetXml(cols, members);

            try (ZipOutputStream z = new ZipOutputStream(Files.newOutputStream(path))) {
                put(z, "[Content_Types].xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                    + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                    + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                    + "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
                    + "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                    + "</Types>");
                put(z, "_rels/.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                    + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/>"
                    + "</Relationships>");
                put(z, "xl/workbook.xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\""
                    + " xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                    + "<sheets><sheet name=\"Members\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
                put(z, "xl/_rels/workbook.xml.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                    + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/>"
                    + "</Relationships>");
                put(z, "xl/worksheets/sheet1.xml", sheet);
            }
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
        final JButton run = new JButton("Extract members → .xlsx");
        final JCheckBox[] dirBoxes;

        Gui() {
            super("AIBB Member Extractor");
            setDefaultCloseOperation(EXIT_ON_CLOSE);
            setLayout(new BorderLayout(10, 10));
            ((JComponent) getContentPane()).setBorder(BorderFactory.createEmptyBorder(12, 12, 12, 12));

            JPanel top = new JPanel(new GridLayout(0, 1, 4, 4));
            top.add(new JLabel("<html><b>Extract every AIBB member to a spreadsheet.</b> "
                    + "Pick the directories, then Extract. You'll choose where to save the .xlsx.</html>"));
            JPanel dirs = new JPanel(new FlowLayout(FlowLayout.LEFT, 12, 0));
            String[] labels = {"Brokers", "Valuers", "CPBB brokers"};
            dirBoxes = new JCheckBox[DIRECTORIES.length];
            for (int i = 0; i < DIRECTORIES.length; i++) { dirBoxes[i] = new JCheckBox(labels[i], true); dirs.add(dirBoxes[i]); }
            top.add(dirs);
            add(top, BorderLayout.NORTH);

            log.setEditable(false);
            log.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 12));
            add(new JScrollPane(log), BorderLayout.CENTER);

            JPanel south = new JPanel(new BorderLayout(6, 6));
            JPanel adv = new JPanel(new BorderLayout(4, 4));
            adv.add(new JLabel("<html><small>Advanced (optional): if auto-extraction finds nothing, open the directory "
                    + "in your browser, do one search, right-click the search request in DevTools → <i>Copy as cURL</i>, "
                    + "and paste it here.</small></html>"), BorderLayout.NORTH);
            advanced.setLineWrap(true);
            adv.add(new JScrollPane(advanced), BorderLayout.CENTER);
            south.add(adv, BorderLayout.NORTH);

            JPanel bar = new JPanel(new BorderLayout(8, 0));
            bar.add(progress, BorderLayout.CENTER);
            bar.add(run, BorderLayout.EAST);
            south.add(bar, BorderLayout.SOUTH);
            add(south, BorderLayout.SOUTH);

            run.addActionListener(e -> start());
            pack();
            setLocationRelativeTo(null);
            setVisible(true);
        }

        void append(String s) { SwingUtilities.invokeLater(() -> { log.append(s + "\n"); log.setCaretPosition(log.getDocument().getLength()); }); }

        void start() {
            List<String> dirs = new ArrayList<>();
            for (int i = 0; i < dirBoxes.length; i++) if (dirBoxes[i].isSelected()) dirs.add(DIRECTORIES[i]);
            if (dirs.isEmpty() && advanced.getText().isBlank()) { append("Select at least one directory."); return; }
            run.setEnabled(false);
            progress.setIndeterminate(true);
            log.setText("");

            new SwingWorker<List<Map<String, Object>>, Void>() {
                @Override protected List<Map<String, Object>> doInBackground() throws Exception {
                    return new Extractor(advanced.getText(), Gui.this::append).run(dirs);
                }
                @Override protected void done() {
                    progress.setIndeterminate(false);
                    run.setEnabled(true);
                    try {
                        List<Map<String, Object>> members = get();
                        if (members.isEmpty()) { append("\nNo members extracted. Try the Advanced box (paste the search request)."); return; }
                        JFileChooser fc = new JFileChooser();
                        fc.setSelectedFile(new File("aibb-members.xlsx"));
                        if (fc.showSaveDialog(Gui.this) == JFileChooser.APPROVE_OPTION) {
                            Path out = fc.getSelectedFile().toPath();
                            if (!out.toString().toLowerCase().endsWith(".xlsx")) out = Path.of(out + ".xlsx");
                            Xlsx.write(out, members);
                            append("\n✔ Saved " + members.size() + " members to " + out.toAbsolutePath());
                            JOptionPane.showMessageDialog(Gui.this, "Saved " + members.size() + " members to\n" + out.toAbsolutePath(),
                                    "Done", JOptionPane.INFORMATION_MESSAGE);
                        }
                    } catch (Exception ex) {
                        append("\nError: " + ex.getMessage());
                        JOptionPane.showMessageDialog(Gui.this, ex.getMessage(), "Error", JOptionPane.ERROR_MESSAGE);
                    }
                }
            }.execute();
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
