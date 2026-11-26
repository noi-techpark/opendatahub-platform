import { tokenEnv } from './types.ts'
import type { TokenMode } from './types.ts'
import { lines, quote, shellQuote } from './util.ts'

/** What a request sends besides the URL: the token when the API takes one, and an `Accept` header when the format is negotiated. */
export interface RequestHeaders {
  mode: TokenMode
  accept?: string
  /**
   * `scheme://authority` of the access URL, as spelled there. The token belongs to that origin: it is never sent
   * to another host, not to an address a response names (`follows`) and not across a redirect.
   */
  origin?: string
  /** The code requests addresses a response names, so each one is checked against `origin`. */
  follows?: boolean
}

const scoped = ({ mode, follows }: RequestHeaders) =>
  mode !== 'none' && follows === true

const tokenComment = (mode: TokenMode) =>
  mode === 'required'
    ? `Required: this distribution has closed data. export ${tokenEnv}=odh_pat_...`
    : `Optional: export ${tokenEnv}=odh_pat_... to send your token`

export const needsHeaders = ({ mode, accept }: RequestHeaders) =>
  mode !== 'none' || accept !== undefined

/** Lines that define `auth`, an array of curl arguments; `"${auth[@]}"` expands to nothing when there is no token. */
export function curlSetup(headers: RequestHeaders): string | undefined {
  const { mode, origin } = headers
  if (mode === 'none') return undefined
  return lines(
    `# ${tokenComment(mode)}`,
    mode === 'required'
      ? `: "\${${tokenEnv}:?Set ${tokenEnv} first}"`
      : undefined,
    mode === 'required'
      ? `auth=(-H "Authorization: Bearer $${tokenEnv}")`
      : `auth=(); [ -n "$${tokenEnv}" ] && auth=(-H "Authorization: Bearer $${tokenEnv}")`,
    scoped(headers) && `origin=${shellQuote(origin ?? '')}`,
  )
}

/** In a loop that follows addresses: `scope` is `auth` for an address of the origin of the access URL, else empty. */
export function curlScope(headers: RequestHeaders, address: string) {
  return scoped(headers)
    ? `scope=(); [[ ${address} == "$origin"/* ]] && scope=("\${auth[@]}")`
    : undefined
}

/** One curl call: `-g` so `[ ]` and `{ }` of an address are not read as ranges, its own flags, the headers, then the target. */
export function curlCall(
  { mode, accept }: RequestHeaders,
  flags: string,
  target: string,
  authName = 'auth',
): string {
  return [
    'curl',
    '-g',
    flags,
    mode !== 'none' && `"\${${authName}[@]}"`,
    accept && `-H ${quote(`Accept: ${accept}`)}`,
    target,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Python: defines `HEADERS` (and `TOKEN`), and with a token `OPEN`, which opens a request and takes the token off a
 * redirect to another origin. Undefined when the request sends nothing extra.
 */
export function pythonHeaders(headers: RequestHeaders): string | undefined {
  const { mode, accept, origin } = headers
  if (mode === 'none')
    return accept ? `HEADERS = {"Accept": ${quote(accept)}}` : undefined
  const acceptEntry = accept ? `"Accept": ${quote(accept)}, ` : ''
  const token =
    mode === 'required'
      ? lines(
          `TOKEN = os.environ.get("${tokenEnv}") or sys.exit("Set ${tokenEnv} first")`,
          `HEADERS = {${acceptEntry}"Authorization": f"Bearer {TOKEN}"}`,
        )
      : lines(
          `TOKEN = os.environ.get("${tokenEnv}")`,
          accept
            ? lines(
                `HEADERS = {"Accept": ${quote(accept)}}`,
                'if TOKEN:',
                '    HEADERS["Authorization"] = f"Bearer {TOKEN}"',
              )
            : 'HEADERS = {"Authorization": f"Bearer {TOKEN}"} if TOKEN else {}',
        )
  return lines(
    `# ${tokenComment(mode)}`,
    token,
    `ORIGIN = ${quote(origin ?? '')}  # the token goes to this origin only`,
    '',
    '',
    'class KeepTokenHome(urllib.request.HTTPRedirectHandler):',
    '    def redirect_request(self, req, fp, code, msg, headers, newurl):',
    '        redirected = super().redirect_request(req, fp, code, msg, headers, newurl)',
    '        if redirected and not newurl.startswith(ORIGIN + "/"):',
    '            redirected.remove_header("Authorization")',
    '        return redirected',
    '',
    '',
    'OPEN = urllib.request.build_opener(KeepTokenHome).open',
    scoped(headers) && '',
    scoped(headers) && '',
    scoped(headers) && 'def headers_for(url):',
    scoped(headers) && '    if url.startswith(ORIGIN + "/"):',
    scoped(headers) && '        return HEADERS',
    scoped(headers) &&
      '    return {name: value for name, value in HEADERS.items() if name != "Authorization"}',
  )
}

/** The `import` lines of a Python snippet: the ones it names plus what the token handling needs, sorted. */
export function pythonImports(mode: TokenMode, ...modules: string[]): string {
  const needed =
    mode === 'none' ? [] : mode === 'required' ? ['os', 'sys'] : ['os']
  return [...new Set([...modules, ...needed])]
    .sort()
    .map((name) => `import ${name}`)
    .join('\n')
}

/** The Python expression that opens a URL (an expression) with the headers, when there are any. */
export function pythonOpen(headers: RequestHeaders, url: string): string {
  if (headers.mode !== 'none') {
    const sent = scoped(headers) ? `headers_for(${url})` : 'HEADERS'
    return `OPEN(urllib.request.Request(${url}, headers=${sent}))`
  }
  return headers.accept
    ? `urllib.request.urlopen(urllib.request.Request(${url}, headers=HEADERS))`
    : `urllib.request.urlopen(${url})`
}

/** JavaScript: defines `headers`, and `headersFor` when addresses are followed; undefined when nothing extra is sent. */
export function javascriptHeaders(headers: RequestHeaders): string | undefined {
  const { mode, accept, origin } = headers
  const acceptEntry = accept ? `Accept: ${quote(accept)}` : undefined
  if (mode === 'none')
    return acceptEntry ? `const headers = { ${acceptEntry} };` : undefined
  const sent = (token: string) =>
    `const headers = { ${[acceptEntry, token].filter(Boolean).join(', ')} };`
  return lines(
    `// ${tokenComment(mode)}`,
    `const token = process.env.${tokenEnv};`,
    mode === 'required' &&
      `if (!token) throw new Error("Set ${tokenEnv} first");`,
    sent(
      mode === 'required'
        ? 'Authorization: `Bearer ${token}`'
        : '...(token && { Authorization: `Bearer ${token}` })',
    ),
    scoped(headers) &&
      `const origin = new URL(${quote(origin ?? '')}).origin; // the token goes to this origin only`,
    scoped(headers) && 'const { Authorization, ...anonymous } = headers;',
    scoped(headers) &&
      'const headersFor = (url) => (new URL(url).origin === origin ? headers : anonymous);',
  )
}

/** The `fetch` call for a URL expression. */
export function javascriptFetch(headers: RequestHeaders, url: string): string {
  if (scoped(headers)) return `fetch(${url}, { headers: headersFor(${url}) })`
  return needsHeaders(headers) ? `fetch(${url}, { headers })` : `fetch(${url})`
}

/** The sorted `import` block of a Go file. */
export function goImports(
  names: (string | false | undefined)[],
  thirdParty: string[] = [],
): string {
  const group = (list: (string | false | undefined)[]) =>
    [
      ...new Set(
        list.filter((name): name is string => typeof name === 'string'),
      ),
    ]
      .sort()
      .map((name) => `\t${quote(name)}`)
  return lines(
    'import (',
    ...group(names),
    thirdParty.length > 0 && '',
    ...group(thirdParty),
    ')',
  )
}

/** The packages `goGet` needs. */
export function goGetImports({ mode }: RequestHeaders): string[] {
  return [
    'fmt',
    'net/http',
    ...(mode === 'none' ? [] : ['net/url', 'os', 'strings']),
  ]
}

/**
 * Go: `get` sends the request and returns the response with a 200 status; the caller closes the body. The
 * token leaves with the request only for the origin of the access URL: `client` takes it off a redirect to
 * another origin (Go keeps it across ports of one host), and `get` checks an address a response named.
 */
export function goGet(headers: RequestHeaders): string {
  const { mode, accept, origin } = headers
  const guard = scoped(headers)
  const token = mode !== 'none'
  return lines(
    token &&
      `const origin = ${quote(origin ?? '')} // the token goes to this origin only`,
    token && '',
    token && 'func sameOrigin(target string) bool {',
    token && '\tnext, err := url.Parse(target)',
    token && '\thome, _ := url.Parse(origin)',
    token &&
      '\treturn err == nil && next.Scheme == home.Scheme && strings.EqualFold(next.Host, home.Host)',
    token && '}',
    token && '',
    token && 'var client = &http.Client{',
    token &&
      '\tCheckRedirect: func(req *http.Request, via []*http.Request) error {',
    token && '\t\tif len(via) >= 10 {',
    token && '\t\t\treturn http.ErrUseLastResponse',
    token && '\t\t}',
    token && '\t\tif !sameOrigin(req.URL.String()) {',
    token && '\t\t\treq.Header.Del("Authorization")',
    token && '\t\t}',
    token && '\t\treturn nil',
    token && '\t},',
    token && '}',
    token && '',
    'func get(target string) (*http.Response, error) {',
    '\treq, err := http.NewRequest(http.MethodGet, target, nil)',
    '\tif err != nil {',
    '\t\treturn nil, err',
    '\t}',
    accept && `\treq.Header.Set("Accept", ${quote(accept)})`,
    mode !== 'none' && `\t// ${tokenComment(mode)}`,
    mode === 'required' && `\ttoken := os.Getenv("${tokenEnv}")`,
    mode === 'required' && '\tif token == "" {',
    mode === 'required' &&
      `\t\treturn nil, fmt.Errorf("set ${tokenEnv} first")`,
    mode === 'required' && '\t}',
    mode === 'required' && guard && '\tif sameOrigin(target) {',
    mode === 'required' &&
      `${guard ? '\t' : ''}\treq.Header.Set("Authorization", "Bearer "+token)`,
    mode === 'required' && guard && '\t}',
    mode === 'optional' &&
      `\tif token := os.Getenv("${tokenEnv}"); token != ""${guard ? ' && sameOrigin(target)' : ''} {`,
    mode === 'optional' &&
      '\t\treq.Header.Set("Authorization", "Bearer "+token)',
    mode === 'optional' && '\t}',
    `\tres, err := ${token ? 'client' : 'http.DefaultClient'}.Do(req)`,
    '\tif err != nil {',
    '\t\treturn nil, err',
    '\t}',
    '\tif res.StatusCode != http.StatusOK {',
    '\t\tres.Body.Close()',
    '\t\treturn nil, fmt.Errorf("%s: %s", target, res.Status)',
    '\t}',
    '\treturn res, nil',
    '}',
  )
}

/**
 * Java: `CLIENT` and `request(url)`, which builds the request with its headers. The JDK client takes the
 * `Authorization` header off a redirect to another origin; an address a response names is checked by `sameOrigin`.
 */
export function javaRequest(headers: RequestHeaders): string {
  const { mode, accept, origin } = headers
  const guard = scoped(headers)

  return lines(
    '    static final HttpClient CLIENT =',
    '            HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build();',
    '',
    guard &&
      `    static final URI ORIGIN = URI.create(${quote(origin ?? '')}); // the token goes to this origin only`,
    guard && '',
    guard && '    static boolean sameOrigin(URI next) {',
    guard &&
      '        return ORIGIN.getScheme().equalsIgnoreCase(next.getScheme())',
    guard &&
      '                && ORIGIN.getAuthority().equalsIgnoreCase(next.getAuthority());',
    guard && '    }',
    guard && '',
    '    static HttpRequest request(String url) {',
    '        var uri = URI.create(url);',
    '        var builder = HttpRequest.newBuilder(uri);',
    accept && `        builder.header("Accept", ${quote(accept)});`,
    mode !== 'none' && `        // ${tokenComment(mode)}`,
    mode !== 'none' && `        var token = System.getenv("${tokenEnv}");`,
    mode === 'required' && '        if (token == null || token.isBlank()) {',
    mode === 'required' &&
      `            throw new IllegalStateException("Set ${tokenEnv} first");`,
    mode === 'required' && '        }',
    mode === 'required' &&
      `        ${guard ? 'if (sameOrigin(uri)) ' : ''}builder.header("Authorization", "Bearer " + token);`,
    mode === 'optional' &&
      `        if (token != null && !token.isBlank()${guard ? ' && sameOrigin(uri)' : ''}) {`,
    mode === 'optional' &&
      '            builder.header("Authorization", "Bearer " + token);',
    mode === 'optional' && '        }',
    '        return builder.build();',
    '    }',
  )
}
