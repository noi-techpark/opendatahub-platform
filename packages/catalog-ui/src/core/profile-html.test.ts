// happy-dom is the workspace's DOM for tests; jsdom is not installed, and these tests add no dependency.
import { describe, expect, it } from 'vitest'
import { profileTags, sanitizeProfile } from './profile-html.ts'

function render(html: string) {
  const { fragment, refused } = sanitizeProfile(html)
  const host = document.createElement('div')
  host.appendChild(fragment)
  return { html: host.innerHTML, refused }
}

const keptHref = (html: string) => {
  const host = document.createElement('div')
  host.appendChild(sanitizeProfile(html).fragment)
  return host.querySelector('a')?.getAttribute('href') ?? null
}

describe('sanitizeProfile', () => {
  it('keeps the allowlisted tags and attributes, with links that send no referrer', () => {
    const { html, refused } = render(
      '<h2>About</h2><p>Data on <strong>parking</strong> and ' +
        '<a href="https://example.org/a">more</a>.</p><ul><li>one</li></ul>' +
        '<blockquote><p>Quote</p></blockquote><hr>' +
        '<p><a href="mailto:info@example.org">Write</a><br><b>b</b><i>i</i><u>u</u><em>e</em></p>' +
        '<ol><li><h3>x</h3><h4>y</h4></li></ol>',
    )
    expect(refused).toEqual([])
    expect(html).toBe(
      '<h2>About</h2><p>Data on <strong>parking</strong> and ' +
        '<a href="https://example.org/a" rel="noreferrer">more</a>.</p><ul><li>one</li></ul>' +
        '<blockquote><p>Quote</p></blockquote><hr>' +
        '<p><a href="mailto:info@example.org" rel="noreferrer">Write</a><br><b>b</b><i>i</i><u>u</u><em>e</em></p>' +
        '<ol><li><h3>x</h3><h4>y</h4></li></ol>',
    )
  })

  it('leaves out images, figures and their captions', () => {
    const { html, refused } = render(
      '<p>ok</p><figure><img src="https://e.example/a.png" alt="A"><figcaption>c</figcaption></figure><image src="https://e.example/b.png">',
    )
    expect(html).toBe('<p>ok</p>')
    expect(refused).toEqual([
      { kind: 'tag', tag: 'figure' },
      { kind: 'tag', tag: 'img' },
      { kind: 'tag', tag: 'figcaption' },
      { kind: 'tag', tag: 'image' },
    ])
  })

  it('names the allowlist in its order', () => {
    expect(profileTags).toEqual([
      'p',
      'br',
      'strong',
      'em',
      'b',
      'i',
      'u',
      'a',
      'ul',
      'ol',
      'li',
      'h2',
      'h3',
      'h4',
      'blockquote',
      'hr',
    ])
  })

  it('leaves out a tag outside the allowlist with its content', () => {
    const { html, refused } = render(
      '<p>Kept</p><script>alert(1)</script><style>p{}</style><div>Gone</div><iframe src="https://x.example"></iframe>',
    )
    expect(html).toBe('<p>Kept</p>')
    expect(refused).toEqual([
      { kind: 'tag', tag: 'script' },
      { kind: 'tag', tag: 'style' },
      { kind: 'tag', tag: 'div' },
      { kind: 'tag', tag: 'iframe' },
    ])
  })

  it('leaves out SVG and MathML, even an element named like an allowed one', () => {
    const { html, refused } = render(
      '<svg><a href="https://x.example"><text>s</text></a></svg><math><mi>m</mi></math><p>ok</p>',
    )
    expect(html).toBe('<p>ok</p>')
    expect(refused).toContainEqual({ kind: 'tag', tag: 'svg' })
    expect(refused).toContainEqual({ kind: 'tag', tag: 'math' })
  })

  it('leaves out template and noscript with what they hold', () => {
    const { html, refused } = render(
      '<template><p>t</p></template><noscript><p>n</p></noscript><p>ok</p>',
    )
    expect(html).toBe('<p>ok</p>')
    expect(refused).toContainEqual({ kind: 'tag', tag: 'template' })
    expect(refused).toContainEqual({ kind: 'tag', tag: 'noscript' })
  })

  it.each([
    ['an entity-encoded scheme', '<a href="java&#115;cript:alert(1)">x</a>'],
    ['a scheme in capitals', '<a href="JAVASCRIPT:alert(1)">x</a>'],
    ['a tab inside the scheme', '<a href="java&#9;script:alert(1)">x</a>'],
    ['leading whitespace', '<a href=" https://example.org">x</a>'],
    ['trailing whitespace', '<a href="https://example.org ">x</a>'],
    ['a protocol-relative URL', '<a href="//example.org">x</a>'],
    ['a relative URL', '<a href="/path">x</a>'],
    ['plain http', '<a href="http://example.org">x</a>'],
    ['https without a host', '<a href="https:///path">x</a>'],
    ['https without slashes', '<a href="https:example.org">x</a>'],
    ['a port that is not a number', '<a href="https://example.org:80a/">x</a>'],
    ['a broken percent escape', '<a href="https://example.org/%zz">x</a>'],
    [
      'an escaped ASCII byte in the host',
      '<a href="https://ex%41mple.org">x</a>',
    ],
    ['mailto without an address', '<a href="mailto:">x</a>'],
  ])('drops a link with %s', (_, html) => {
    expect(keptHref(html)).toBeNull()
    expect(sanitizeProfile(html).refused).toEqual([
      { kind: 'attribute', tag: 'a', attribute: 'href' },
    ])
  })

  it.each([
    'https://example.org',
    'HTTPS://example.org/a?b=%zz',
    'https://example.org:8443/a%20b#top',
    'https://[::1]:443/',
    'mailto:info@example.org?subject=Hello',
  ])('keeps the link %s as written', (href) => {
    expect(keptHref(`<a href="${href}">x</a>`)).toBe(href)
  })

  it('drops target, id, name, style and event attributes', () => {
    const { html, refused } = render(
      '<a href="https://e.example" target="_blank" id="x" name="y" rel="opener">a</a>' +
        '<p style="color:red" onclick="x()">p</p>',
    )
    expect(html).toBe(
      '<a href="https://e.example" rel="noreferrer">a</a><p>p</p>',
    )
    expect(refused).toEqual([
      { kind: 'attribute', tag: 'a', attribute: 'target' },
      { kind: 'attribute', tag: 'a', attribute: 'id' },
      { kind: 'attribute', tag: 'a', attribute: 'name' },
      { kind: 'attribute', tag: 'a', attribute: 'rel' },
      { kind: 'attribute', tag: 'p', attribute: 'style' },
      { kind: 'attribute', tag: 'p', attribute: 'onclick' },
    ])
  })

  it('refuses what the parser would repair: a tag cut off at the end, a stray end tag, a doctype', () => {
    expect(render('<p>text</p><a href="https://e.example"').refused).toEqual([
      { kind: 'unterminated' },
    ])
    expect(render('<p>text</p></div>').refused).toEqual([
      { kind: 'tag', tag: 'div' },
    ])
    expect(render('<!doctype html><p>x</p>').refused).toEqual([
      { kind: 'doctype' },
    ])
  })

  it('takes no tag or attribute name from the object prototype', () => {
    const { html, refused } = render(
      '<constructor>x</constructor><p constructor="1">y</p>',
    )
    expect(html).toBe('<p>y</p>')
    expect(refused).toEqual([
      { kind: 'tag', tag: 'constructor' },
      { kind: 'attribute', tag: 'p', attribute: 'constructor' },
    ])
  })

  it('leaves out comments and keeps text as text', () => {
    const { html, refused } = render('<!-- note --><p>1 &lt; 2 &lt;b&gt;</p>')
    expect(html).toBe('<p>1 &lt; 2 &lt;b&gt;</p>')
    expect(refused).toEqual([{ kind: 'comment' }])
  })

  it('has nothing for an empty profile', () => {
    expect(render('')).toEqual({ html: '', refused: [] })
  })
})
