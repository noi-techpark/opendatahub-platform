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
import type { RequestHeaders } from './auth.ts'
import { jacksonInstall, jacksonRun } from './jackson.ts'
import type { Language, SnippetCode } from './types.ts'
import { encodeUnsafe, lines, originOf, quote, shellQuote } from './util.ts'

/** Records per request of a "Try it" snippet. */
export const tryItPageSize = 10

/**
 * The shortest request that shows the data: one GET of `url`, printed. `field` is the array of the response to
 * print (`Items`, `data`); without it the whole document is printed. Every language fails on a non-2xx answer.
 */
export interface TryIt {
  url: string
  field?: string
  mode: RequestHeaders['mode']
  stem: string
}

const requestOf = ({ url, mode }: TryIt): RequestHeaders => ({
  mode,
  origin: originOf(url),
})

export const tryItCode: Record<Language, (t: TryIt) => SnippetCode> = {
  curl(spec) {
    const { url, field, stem } = spec
    const headers = requestOf(spec)
    const filter = field ? `.${field}[]` : '.'
    return {
      filename: `${stem}.sh`,
      run: `bash ${stem}.sh`,
      install: 'jq',
      code: lines(
        curlSetup(headers),
        curlSetup(headers) && '',
        `${curlCall(headers, '-sS --fail-with-body', shellQuote(url))} | jq '${filter}'`,
      ),
    }
  },

  python(spec) {
    const { url, field, mode } = spec
    const headers = requestOf(spec)
    return {
      filename: 'try_it.py',
      run: 'python3 try_it.py',
      code: lines(
        pythonImports(mode, 'json', 'urllib.request'),
        '',
        pythonHeaders(headers),
        pythonHeaders(headers) && '',
        `with ${pythonOpen(headers, quote(encodeUnsafe(url)))} as response:`,
        '    page = json.load(response)',
        `print(json.dumps(page${field ? `["${field}"]` : ''}, indent=2, ensure_ascii=False))`,
      ),
    }
  },

  javascript(spec) {
    const { url, field } = spec
    const headers = requestOf(spec)
    return {
      filename: 'try-it.mjs',
      run: 'node try-it.mjs',
      code: lines(
        javascriptHeaders(headers),
        javascriptHeaders(headers) && '',
        `const res = await ${javascriptFetch(headers, quote(url))};`,
        'if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);',
        `console.log(JSON.stringify(${field ? `(await res.json()).${field}` : 'await res.json()'}, null, 2));`,
      ),
    }
  },

  go(spec) {
    const { url, field } = spec
    const headers = requestOf(spec)
    return {
      filename: 'main.go',
      run: 'go run main.go',
      code: lines(
        'package main',
        '',
        goImports(['encoding/json', 'log', ...goGetImports(headers)]),
        '',
        goGet(headers),
        '',
        'func main() {',
        `\tres, err := get(${quote(url)})`,
        '\tif err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tdefer res.Body.Close()',
        '',
        field
          ? '\tvar page map[string]json.RawMessage'
          : '\tvar page json.RawMessage',
        '\tif err := json.NewDecoder(res.Body).Decode(&page); err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        `\tshown, err := json.MarshalIndent(page${field ? `[${quote(field)}]` : ''}, "", "  ")`,
        '\tif err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tfmt.Println(string(shown))',
        '}',
      ),
    }
  },

  java(spec) {
    const { url, field } = spec
    const headers = requestOf(spec)
    return {
      filename: 'TryIt.java',
      install: jacksonInstall,
      run: jacksonRun('TryIt'),
      code: lines(
        'import com.fasterxml.jackson.databind.ObjectMapper;',
        'import java.io.IOException;',
        'import java.net.URI;',
        'import java.net.http.HttpClient;',
        'import java.net.http.HttpRequest;',
        'import java.net.http.HttpResponse;',
        '',
        'public class TryIt {',
        `    static final String URL = ${quote(encodeUnsafe(url))};`,
        '',
        javaRequest(headers),
        '',
        '    public static void main(String[] args) throws Exception {',
        '        var response = CLIENT.send(request(URL), HttpResponse.BodyHandlers.ofInputStream());',
        '        try (var body = response.body()) {',
        '            if (response.statusCode() / 100 != 2) {',
        '                throw new IOException(URL + ": HTTP " + response.statusCode());',
        '            }',
        '            var json = new ObjectMapper();',
        `            var shown = json.readTree(body)${field ? `.get(${quote(field)})` : ''};`,
        '            System.out.println(json.writerWithDefaultPrettyPrinter().writeValueAsString(shown));',
        '        }',
        '    }',
        '}',
      ),
    }
  },
}
