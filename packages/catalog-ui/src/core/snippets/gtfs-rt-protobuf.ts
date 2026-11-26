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
import type { SnippetCode, Target, TokenMode } from './types.ts'
import {
  encodeUnsafe,
  fileStem,
  lines,
  originOf,
  quote,
  shellQuote,
} from './util.ts'
import { gtfsRtProtobuf } from './gtfs-rt-media.ts'

const bindings = 'com.google.transit:gtfs-realtime-bindings:0.0.4'
const protobuf = 'com.google.protobuf:protobuf-java:2.6.1'
const bindingsInstall = `for a in ${bindings} ${protobuf}; do mvn -q dependency:copy -Dartifact=$a -DoutputDirectory=.; done`
const bindingsJars = 'gtfs-realtime-bindings-0.0.4.jar:protobuf-java-2.6.1.jar'

const requestOf = (d: Target, mode: TokenMode): RequestHeaders => ({
  mode,
  accept: gtfsRtProtobuf,
  origin: originOf(d.accessURL),
})

export const gtfsRtProtobufCode = {
  curl(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    const file = `${fileStem(d)}.pb`
    return {
      filename: 'get-data.sh',
      run: 'bash get-data.sh',
      code: lines(
        curlSetup(headers),
        curlSetup(headers) && '',
        curlCall(
          headers,
          '-fsS',
          `-o ${shellQuote(file)} ${shellQuote(d.accessURL)}`,
        ),
        `# ${file} is a binary GTFS Realtime FeedMessage: decode it with the Python, JavaScript, Go or Java tab`,
      ),
    }
  },

  python(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get_data.py',
      install: 'pip install gtfs-realtime-bindings',
      run: `python3 get_data.py > ${fileStem(d)}.ndjson`,
      code: lines(
        pythonImports(mode, 'json', 'urllib.request'),
        '',
        'from google.protobuf.json_format import MessageToDict',
        'from google.transit import gtfs_realtime_pb2',
        '',
        pythonHeaders(headers),
        '',
        `URL = ${quote(encodeUnsafe(d.accessURL))}`,
        '',
        `with ${pythonOpen(headers, 'URL')} as response:`,
        '    feed = gtfs_realtime_pb2.FeedMessage.FromString(response.read())',
        '',
        'for entity in feed.entity:',
        '    print(json.dumps(MessageToDict(entity), ensure_ascii=False))',
      ),
    }
  },

  javascript(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'get-data.mjs',
      install: 'npm install gtfs-realtime-bindings',
      run: `node get-data.mjs > ${fileStem(d)}.ndjson`,
      code: lines(
        'import GtfsRealtimeBindings from "gtfs-realtime-bindings";',
        '',
        javascriptHeaders(headers),
        '',
        `const url = ${quote(d.accessURL)};`,
        '',
        `const res = await ${javascriptFetch(headers, 'url')};`,
        'if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);',
        'const { FeedMessage } = GtfsRealtimeBindings.transit_realtime;',
        'const feed = FeedMessage.decode(new Uint8Array(await res.arrayBuffer()));',
        'for (const entity of feed.entity) console.log(JSON.stringify(entity));',
      ),
    }
  },

  go(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'main.go',
      install: 'go mod init getdata && go mod tidy',
      run: `go run main.go > ${fileStem(d)}.ndjson`,
      code: lines(
        'package main',
        '',
        goImports(
          ['io', 'log', ...goGetImports(headers)],
          [
            'github.com/MobilityData/gtfs-realtime-bindings/golang/gtfs',
            'google.golang.org/protobuf/encoding/protojson',
            'google.golang.org/protobuf/proto',
          ],
        ),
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
        '\tbody, err := io.ReadAll(res.Body)',
        '\tif err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tfeed := &gtfs.FeedMessage{}',
        '\tif err := proto.Unmarshal(body, feed); err != nil {',
        '\t\tlog.Fatal(err)',
        '\t}',
        '\tfor _, entity := range feed.Entity {',
        '\t\tline, err := protojson.Marshal(entity)',
        '\t\tif err != nil {',
        '\t\t\tlog.Fatal(err)',
        '\t\t}',
        '\t\tfmt.Println(string(line))',
        '\t}',
        '}',
      ),
    }
  },

  java(d: Target, mode: TokenMode): SnippetCode {
    const headers = requestOf(d, mode)
    return {
      filename: 'GetData.java',
      install: bindingsInstall,
      run: `java -cp "${bindingsJars}" GetData.java`,
      code: lines(
        'import com.google.transit.realtime.GtfsRealtime.FeedEntity;',
        'import com.google.transit.realtime.GtfsRealtime.FeedMessage;',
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
        '            FeedMessage feed = FeedMessage.parseFrom(body);',
        '            for (FeedEntity entity : feed.getEntityList()) {',
        '                System.out.println(entity);',
        '            }',
        '        }',
        '    }',
        '}',
      ),
    }
  },
}
