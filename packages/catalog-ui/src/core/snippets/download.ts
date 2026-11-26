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
import type { SnippetCode, TokenMode } from './types.ts'
import { encodeUnsafe, lines, originOf, quote, shellQuote } from './util.ts'

/** A file or document fetched in one request and streamed to disk: a GTFS or NeTEx zip, a SIRI XML document. */
export interface Download {
  url: string
  /** Where the response is saved. */
  file: string
  mode: TokenMode
  accept?: string
}

export const downloadCode = {
  curl({ url, file, mode, accept }: Download): SnippetCode {
    const headers = { mode, accept, origin: originOf(url) }
    return {
      filename: 'get-data.sh',
      run: 'bash get-data.sh',
      code: lines(
        curlSetup(headers),
        curlSetup(headers) && '',
        curlCall(
          headers,
          '-fL --progress-bar',
          `-o ${shellQuote(file)} ${shellQuote(url)}`,
        ),
      ),
    }
  },

  python({ url, file, mode, accept }: Download): SnippetCode {
    const headers = { mode, accept, origin: originOf(url) }
    return {
      filename: 'get_data.py',
      run: 'python3 get_data.py',
      code: lines(
        pythonImports(mode, 'shutil', 'urllib.request'),
        '',
        pythonHeaders(headers),
        pythonHeaders(headers) && '',
        `URL = ${quote(encodeUnsafe(url))}`,
        `FILE = ${quote(file)}`,
        '',
        `with ${pythonOpen(headers, 'URL')} as response, open(FILE, "wb") as out:`,
        '    shutil.copyfileobj(response, out)',
        'print(f"saved {FILE}")',
      ),
    }
  },

  javascript({ url, file, mode, accept }: Download): SnippetCode {
    const headers = { mode, accept, origin: originOf(url) }
    return {
      filename: 'get-data.mjs',
      run: 'node get-data.mjs',
      code: lines(
        'import { createWriteStream } from "node:fs";',
        'import { Readable } from "node:stream";',
        'import { pipeline } from "node:stream/promises";',
        '',
        javascriptHeaders(headers),
        javascriptHeaders(headers) && '',
        `const url = ${quote(url)};`,
        `const file = ${quote(file)};`,
        '',
        `const res = await ${javascriptFetch(headers, 'url')};`,
        'if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);',
        'await pipeline(Readable.fromWeb(res.body), createWriteStream(file));',
        'console.log(`saved ${file}`);',
      ),
    }
  },

  go({ url, file, mode, accept }: Download): SnippetCode {
    const headers = { mode, accept, origin: originOf(url) }
    return {
      filename: 'main.go',
      run: 'go run main.go',
      code: lines(
        'package main',
        '',
        goImports(['io', 'log', 'os', ...goGetImports(headers)]),
        '',
        'const (',
        `\taddress = ${quote(url)}`,
        `\tfile    = ${quote(file)}`,
        ')',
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
        '\tout, err := os.Create(file)',
        '\tif err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tdefer out.Close()',
        '',
        '\tn, err := io.Copy(out, res.Body)',
        '\tif err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tfmt.Printf("saved %s (%d bytes)\\n", file, n)',
        '}',
      ),
    }
  },

  java({ url, file, mode, accept }: Download): SnippetCode {
    const headers = { mode, accept, origin: originOf(url) }
    return {
      filename: 'GetData.java',
      run: 'java GetData.java',
      code: lines(
        'import java.io.IOException;',
        'import java.net.URI;',
        'import java.net.http.HttpClient;',
        'import java.net.http.HttpRequest;',
        'import java.net.http.HttpResponse;',
        'import java.nio.file.Files;',
        'import java.nio.file.Path;',
        'import java.nio.file.StandardCopyOption;',
        '',
        'public class GetData {',
        `    static final String URL = ${quote(encodeUnsafe(url))};`,
        `    static final Path FILE = Path.of(${quote(file)});`,
        '',
        javaRequest(headers),
        '',
        '    public static void main(String[] args) throws Exception {',
        '        var response = CLIENT.send(request(URL), HttpResponse.BodyHandlers.ofInputStream());',
        '        try (var body = response.body()) {',
        '            if (response.statusCode() != 200) {',
        '                throw new IOException(URL + ": HTTP " + response.statusCode());',
        '            }',
        '            Files.copy(body, FILE, StandardCopyOption.REPLACE_EXISTING);',
        '        }',
        '        System.out.println("saved " + FILE + " (" + Files.size(FILE) + " bytes)");',
        '    }',
        '}',
      ),
    }
  },
}
