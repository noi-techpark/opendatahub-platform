import {
  curlCall,
  curlScope,
  curlSetup,
  goGet,
  goGetImports,
  goImports,
  javaRequest,
  javascriptFetch,
  javascriptHeaders,
  pythonHeaders,
  pythonImports,
  pythonOpen,
} from './auth.ts'
import { jacksonInstall, jacksonRun } from './jackson.ts'
import type { RequestHeaders } from './auth.ts'
import type { SnippetCode, Target, TokenMode } from './types.ts'
import {
  encodeUnsafe,
  fileStem,
  lines,
  originOf,
  quote,
  shellQuote,
} from './util.ts'

/** The feed the snippets fetch after the discovery file; `gbfs.json` lists the others. */
export const gbfsFeed = 'station_status'

/**
 * `gbfs.json` is the auto-discovery file: GBFS 2.x nests the feed list under a language (`data.en.feeds`), 3.x does
 * not (`data.feeds`). The snippets accept both, so they do not depend on `standard.version`.
 */
/** The feed addresses come from `gbfs.json` and are often on another host, so the token is checked against the access URL's. */
const requestOf = (d: Target, mode: TokenMode): RequestHeaders => ({
  mode,
  origin: originOf(d.accessURL),
  follows: true,
})

export const gbfsCode = {
  curl(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get-data.sh',
      run: `bash get-data.sh > ${fileStem(d)}.json`,
      install: 'jq',
      code: lines(
        curlSetup(headers),
        curlSetup(headers) && '',
        `feed=${shellQuote(gbfsFeed)}`,
        `url=$(${curlCall(headers, '-fsS', shellQuote(d.accessURL))} \\`,
        '  | jq -r --arg feed "$feed" \'(.data.feeds // (.data | to_entries[0].value.feeds))[] | select(.name == $feed) | .url\')',
        curlScope(headers, '"$url"'),
        curlCall(headers, '-fsS', '"$url"', 'scope'),
      ),
    }
  },

  python(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get_data.py',
      run: `python3 get_data.py > ${fileStem(d)}.json`,
      code: lines(
        pythonImports(mode, 'json', 'urllib.request'),
        '',
        pythonHeaders(headers),
        pythonHeaders(headers) && '',
        `DISCOVERY = ${quote(encodeUnsafe(d.accessURL))}`,
        `FEED = ${quote(gbfsFeed)}`,
        '',
        '',
        'def get(url):',
        `    with ${pythonOpen(headers, 'url')} as response:`,
        '        return json.load(response)',
        '',
        '',
        'data = get(DISCOVERY)["data"]',
        'feeds = data.get("feeds") or next(iter(data.values()))["feeds"]',
        'urls = {feed["name"]: feed["url"] for feed in feeds}',
        'print(json.dumps(get(urls[FEED]), ensure_ascii=False))',
      ),
    }
  },

  javascript(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get-data.mjs',
      run: `node get-data.mjs > ${fileStem(d)}.json`,
      code: lines(
        javascriptHeaders(headers),
        javascriptHeaders(headers) && '',
        `const discovery = ${quote(d.accessURL)};`,
        `const feedName = ${quote(gbfsFeed)};`,
        '',
        'async function get(url) {',
        `  const res = await ${javascriptFetch(headers, 'url')};`,
        '  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);',
        '  return res.json();',
        '}',
        '',
        'const { data } = await get(discovery);',
        'const feeds = data.feeds ?? Object.values(data)[0].feeds;',
        'const feed = feeds.find((f) => f.name === feedName);',
        'console.log(JSON.stringify(await get(feed.url)));',
      ),
    }
  },

  go(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'main.go',
      run: `go run main.go > ${fileStem(d)}.json`,
      code: lines(
        'package main',
        '',
        goImports(['encoding/json', 'log', ...goGetImports(headers)]),
        '',
        'const (',
        `\tdiscovery = ${quote(d.accessURL)}`,
        `\tfeedName  = ${quote(gbfsFeed)}`,
        ')',
        '',
        goGet(headers),
        '',
        'func getJSON(url string, v any) error {',
        '\tres, err := get(url)',
        '\tif err != nil {',
        '\t\treturn err',
        '\t}',
        '\tdefer res.Body.Close()',
        '\treturn json.NewDecoder(res.Body).Decode(v)',
        '}',
        '',
        'type feeds struct {',
        '\tFeeds []struct {',
        '\t\tName string `json:"name"`',
        '\t\tURL  string `json:"url"`',
        '\t} `json:"feeds"`',
        '}',
        '',
        'func main() {',
        '\tvar doc struct {',
        '\t\tData json.RawMessage `json:"data"`',
        '\t}',
        '\tif err := getJSON(discovery, &doc); err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '',
        '\t// 3.x: data.feeds. 2.x: data.<language>.feeds.',
        '\tvar list feeds',
        '\tvar byLanguage map[string]feeds',
        '\tif json.Unmarshal(doc.Data, &list) != nil || len(list.Feeds) == 0 {',
        '\t\tif err := json.Unmarshal(doc.Data, &byLanguage); err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tfor _, l := range byLanguage {',
        '\t\t\tlist = l',
        '\t\t\tbreak',
        '\t\t}',
        '\t}',
        '',
        '\tfor _, f := range list.Feeds {',
        '\t\tif f.Name != feedName {',
        '\t\t\tcontinue',
        '\t\t}',
        '\t\tvar feed json.RawMessage',
        '\t\tif err := getJSON(f.URL, &feed); err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tfmt.Println(string(feed))',
        '\t\treturn',
        '\t}',
        '\tlog.Fatalf("feed %q not listed in %s", feedName, discovery)',
        '}',
      ),
    }
  },

  java(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'GetData.java',
      install: jacksonInstall,
      run: jacksonRun('GetData'),
      code: lines(
        'import com.fasterxml.jackson.databind.JsonNode;',
        'import com.fasterxml.jackson.databind.ObjectMapper;',
        'import java.io.IOException;',
        'import java.net.URI;',
        'import java.net.http.HttpClient;',
        'import java.net.http.HttpRequest;',
        'import java.net.http.HttpResponse;',
        '',
        'public class GetData {',
        `    static final String DISCOVERY = ${quote(encodeUnsafe(d.accessURL))};`,
        `    static final String FEED = ${quote(gbfsFeed)};`,
        '',
        javaRequest(headers),
        '',
        '    static final ObjectMapper JSON = new ObjectMapper();',
        '',
        '    static JsonNode get(String url) throws Exception {',
        '        var response = CLIENT.send(request(url), HttpResponse.BodyHandlers.ofInputStream());',
        '        try (var body = response.body()) {',
        '            if (response.statusCode() != 200) {',
        '                throw new IOException(url + ": HTTP " + response.statusCode());',
        '            }',
        '            return JSON.readTree(body);',
        '        }',
        '    }',
        '',
        '    public static void main(String[] args) throws Exception {',
        '        var data = get(DISCOVERY).get("data");',
        '        var feeds = data.has("feeds") ? data.get("feeds") : data.elements().next().get("feeds");',
        '        for (JsonNode feed : feeds) {',
        '            if (FEED.equals(feed.get("name").asText())) {',
        '                System.out.println(get(feed.get("url").asText()));',
        '                return;',
        '            }',
        '        }',
        '        throw new IllegalStateException("feed " + FEED + " is not listed in " + DISCOVERY);',
        '    }',
        '}',
      ),
    }
  },
}
