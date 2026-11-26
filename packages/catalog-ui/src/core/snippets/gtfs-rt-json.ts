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
  lines,
  originOf,
  quote,
  shellQuote,
} from './util.ts'
import { gtfsRtJson } from './gtfs-rt-media.ts'

const requestOf = (d: Target, mode: TokenMode): RequestHeaders => ({
  mode,
  accept: gtfsRtJson,
  origin: originOf(d.accessURL),
})

export const gtfsRtJsonCode = {
  curl(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get-data.sh',
      run: `bash get-data.sh > ${fileStem(d)}.ndjson`,
      install: 'jq',
      code: lines(
        curlSetup(headers),
        curlSetup(headers) && '',
        `${curlCall(headers, '-fsS', shellQuote(d.accessURL))} | jq -c '.entity[]'`,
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
        `URL = ${quote(encodeUnsafe(d.accessURL))}`,
        '',
        `with ${pythonOpen(headers, 'URL')} as response:`,
        '    feed = json.load(response)',
        '',
        'for entity in feed["entity"]:',
        '    print(json.dumps(entity, ensure_ascii=False))',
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
        `const url = ${quote(d.accessURL)};`,
        '',
        `const res = await ${javascriptFetch(headers, 'url')};`,
        'if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);',
        'const feed = await res.json();',
        'for (const entity of feed.entity) console.log(JSON.stringify(entity));',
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
        `const address = ${quote(d.accessURL)}`,
        '',
        goGet(headers),
        '',
        'func main() {',
        '\tres, err := get(address)',
        '\tif err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tdefer res.Body.Close()',
        '',
        '\tvar feed struct {',
        '\t\tEntity []json.RawMessage `json:"entity"`',
        '\t}',
        '\tif err := json.NewDecoder(res.Body).Decode(&feed); err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tfor _, entity := range feed.Entity {',
        '\t\tvar line bytes.Buffer',
        '\t\tif err := json.Compact(&line, entity); err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tfmt.Println(line.String())',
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
        `    static final String URL = ${quote(encodeUnsafe(d.accessURL))};`,
        '',
        javaRequest(headers),
        '',
        '    public static void main(String[] args) throws Exception {',
        '        var response = CLIENT.send(request(URL), HttpResponse.BodyHandlers.ofInputStream());',
        '        try (var body = response.body()) {',
        '            if (response.statusCode() != 200) {',
        '                throw new IOException(URL + ": HTTP " + response.statusCode());',
        '            }',
        '            var feed = new ObjectMapper().readTree(body);',
        '            for (JsonNode entity : feed.get("entity")) {',
        '                System.out.println(entity);',
        '            }',
        '        }',
        '    }',
        '}',
      ),
    }
  },
}
