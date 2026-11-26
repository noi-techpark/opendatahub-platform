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
  pageSize,
  quote,
  shellQuote,
  withParams,
} from './util.ts'

/** Records per request; the databrowser offers up to 100. */
export const contentPageSize = 100

/**
 * The content API pages with `pagenumber` and `pagesize` and answers `{ Items, NextPage, ... }`. The loop follows
 * `NextPage`, which keeps every parameter of the request and is null on the last page. `pagenumber` is always sent:
 * without it some endpoints answer a bare array.
 */
const firstPage = (d: Target) =>
  withParams(d.accessURL, {
    pagenumber: 1,
    pagesize: pageSize(d, contentPageSize),
  })

/** The loop follows `NextPage`, which may name another origin, so the token is checked against the access URL's. */
const requestOf = (d: Target, mode: TokenMode): RequestHeaders => ({
  mode,
  origin: originOf(d.accessURL),
  follows: true,
})

export const contentCode = {
  curl(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: `${fileStem(d)}.sh`,
      run: `bash ${fileStem(d)}.sh > ${fileStem(d)}.ndjson`,
      install: 'jq',
      code: lines(
        'set -e',
        curlSetup(headers),
        curlSetup(headers) && '',
        `url=${shellQuote(firstPage(d))}`,
        'while [ -n "$url" ]; do',
        curlScope(headers, '"$url"') && `  ${curlScope(headers, '"$url"')}`,
        `  page=$(${curlCall(headers, '-sS --fail-with-body', '"$url"', 'scope')}) || { echo "$page" >&2; exit 1; }`,
        '  jq -c \'.Items[]\' <<<"$page"',
        '  url=$(jq -r \'.NextPage // empty\' <<<"$page")',
        'done',
      ),
    }
  },

  python(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get_data.py',
      run: `python3 get_data.py > ${fileStem(d)}.ndjson`,
      code: lines(
        pythonImports(mode, 'json', 'urllib.request'),
        '',
        pythonHeaders(headers),
        '',
        '',
        'def get(url):',
        `    with ${pythonOpen(headers, 'url')} as response:`,
        '        return json.load(response)',
        '',
        '',
        `url = ${quote(encodeUnsafe(firstPage(d)))}`,
        'while url:',
        '    page = get(url)',
        '    for item in page["Items"]:',
        '        print(json.dumps(item, ensure_ascii=False))',
        '    url = page["NextPage"]',
      ),
    }
  },

  javascript(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get-data.mjs',
      run: `node get-data.mjs > ${fileStem(d)}.ndjson`,
      code: lines(
        javascriptHeaders(headers),
        '',
        `let url = ${quote(firstPage(d))};`,
        'while (url) {',
        `  const res = await ${javascriptFetch(headers, 'url')};`,
        '  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);',
        '  const page = await res.json();',
        '  for (const item of page.Items) console.log(JSON.stringify(item));',
        '  url = page.NextPage;',
        '}',
      ),
    }
  },

  go(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'main.go',
      run: `go run main.go > ${fileStem(d)}.ndjson`,
      code: lines(
        'package main',
        '',
        goImports(['bytes', 'encoding/json', 'log', ...goGetImports(headers)]),
        '',
        'type page struct {',
        '\tItems    []json.RawMessage `json:"Items"`',
        '\tNextPage string            `json:"NextPage"`',
        '}',
        '',
        goGet(headers),
        '',
        'func main() {',
        `\taddress := ${quote(firstPage(d))}`,
        '\tfor address != "" {',
        '\t\tres, err := get(address)',
        '\t\tif err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tvar p page',
        '\t\terr = json.NewDecoder(res.Body).Decode(&p)',
        '\t\tres.Body.Close()',
        '\t\tif err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tfor _, item := range p.Items {',
        '\t\t\tvar line bytes.Buffer',
        '\t\t\tif err := json.Compact(&line, item); err != nil {',
        '\t\t\t\tlog.Fatal(err)',
        '\t\t\t}',
        '\t\t\tfmt.Println(line.String())',
        '\t\t}',
        '\t\taddress = p.NextPage',
        '\t}',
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
        `        String url = ${quote(encodeUnsafe(firstPage(d)))};`,
        '        while (url != null) {',
        '            var page = get(url);',
        '            for (JsonNode item : page.get("Items")) {',
        '                System.out.println(item);',
        '            }',
        '            var next = page.get("NextPage");',
        '            url = next == null || next.isNull() ? null : next.asText();',
        '        }',
        '    }',
        '}',
      ),
    }
  },
}
