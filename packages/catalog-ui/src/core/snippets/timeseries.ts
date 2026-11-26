import {
  curlCall,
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
  originOf,
  lines,
  pageSize,
  quote,
  querySeparator,
  shellQuote,
  withoutParams,
} from './util.ts'

/** Rows per request; a `latest` row is about 1 KB, so a page is about half a megabyte. */
export const timeseriesPageSize = 500

/**
 * The timeseries API pages with `limit` and `offset` and answers `{ offset, limit, data: [...] }` with no total and
 * no next link, so a page with fewer rows than `limit` is the last one. The access URL's own `limit` and `offset`
 * are replaced; every other parameter (a `where`, a `select`) stays.
 */
const base = (d: Target) => withoutParams(d.accessURL, ['limit', 'offset'])

const requestOf = (d: Target, mode: TokenMode): RequestHeaders => ({
  mode,
  origin: originOf(d.accessURL),
})

const pagedUrl = (d: Target) =>
  `${base(d)}${querySeparator(base(d))}limit=${pageSize(d, timeseriesPageSize)}&offset=`

export const timeseriesCode = {
  curl(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    const sep = querySeparator(base(d))
    return {
      filename: `${fileStem(d)}.sh`,
      run: `bash ${fileStem(d)}.sh > ${fileStem(d)}.ndjson`,
      install: 'jq',
      code: lines(
        'set -e',
        curlSetup(headers),
        curlSetup(headers) && '',
        `base=${shellQuote(base(d))}`,
        `limit=${pageSize(d, timeseriesPageSize)}; offset=0`,
        'while :; do',
        `  page=$(${curlCall(headers, '-sS --fail-with-body', `"$base${sep}limit=$limit&offset=$offset"`)}) || { echo "$page" >&2; exit 1; }`,
        '  jq -c \'.data[]\' <<<"$page"',
        '  [ "$(jq \'.data | length\' <<<"$page")" -lt "$limit" ] && break',
        '  offset=$((offset + limit))',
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
        `URL = ${quote(encodeUnsafe(pagedUrl(d)))}`,
        `LIMIT = ${pageSize(d, timeseriesPageSize)}`,
        '',
        '',
        'def get(address):',
        `    with ${pythonOpen(headers, 'url')} as response:`,
        '        return json.load(response)',
        '',
        '',
        'offset = 0',
        'while True:',
        '    rows = get(f"{URL}{offset}")["data"]',
        '    for row in rows:',
        '        print(json.dumps(row, ensure_ascii=False))',
        '    if len(rows) < LIMIT:',
        '        break',
        '    offset += LIMIT',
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
        `const url = ${quote(pagedUrl(d))};`,
        `const limit = ${pageSize(d, timeseriesPageSize)};`,
        '',
        'for (let offset = 0; ; offset += limit) {',
        `  const res = await ${javascriptFetch(headers, '`${url}${offset}`')};`,
        '  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}${offset}`);',
        '  const { data } = await res.json();',
        '  for (const row of data) console.log(JSON.stringify(row));',
        '  if (data.length < limit) break;',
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
        'const (',
        `\taddress = ${quote(pagedUrl(d))}`,
        `\tlimit   = ${pageSize(d, timeseriesPageSize)}`,
        ')',
        '',
        'type page struct {',
        '\tData []json.RawMessage `json:"data"`',
        '}',
        '',
        goGet(headers),
        '',
        'func main() {',
        '\tfor offset := 0; ; offset += limit {',
        '\t\tres, err := get(fmt.Sprintf("%s%d", address, offset))',
        '\t\tif err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tvar p page',
        '\t\terr = json.NewDecoder(res.Body).Decode(&p)',
        '\t\tres.Body.Close()',
        '\t\tif err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tfor _, row := range p.Data {',
        '\t\t\tvar line bytes.Buffer',
        '\t\t\tif err := json.Compact(&line, row); err != nil {',
        '\t\t\t\tlog.Fatal(err)',
        '\t\t\t}',
        '\t\t\tfmt.Println(line.String())',
        '\t\t}',
        '\t\tif len(p.Data) < limit {',
        '\t\t\tbreak',
        '\t\t}',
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
        `    static final String URL = ${quote(encodeUnsafe(pagedUrl(d)))};`,
        `    static final int LIMIT = ${pageSize(d, timeseriesPageSize)};`,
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
        '        for (int offset = 0; ; offset += LIMIT) {',
        '            var rows = get(URL + offset).get("data");',
        '            for (JsonNode row : rows) {',
        '                System.out.println(row);',
        '            }',
        '            if (rows.size() < LIMIT) {',
        '                break;',
        '            }',
        '        }',
        '    }',
        '}',
      ),
    }
  },
}
