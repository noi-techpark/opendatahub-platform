# 0001. Widgets of the webcomponent store on the console dashboard

Status: accepted as an experiment, off by default.

## Context

The console dashboard runs only curated widgets: the console's own components and the files of
`packages/widgets`, served by the console and pinned by SHA-384, plus the map element, which the
environment names by exact address and hash. The current security assessment and policy allow
nothing else in the console. The owner chose to try widgets of the webcomponent store on the
dashboard anyway, chosen in the store and sent back with "Add to console". This record states what
that risks, what limits it, and that it stays off unless an operator turns it on. It knowingly
departs from the current policy.

## Risks

- **Third-party code next to the session.** A store component in the console's own page could read
  what the console holds (the IAM session, tokens), call the APIs as the signed-in person, redraw the
  page to phish, and read the other widgets. One bad component would be an account takeover.
- **Forged links.** "Add to console" is data in a URL. Anyone can make one that points a signed-in
  person at any store component with any options; the options are untrusted input to a script we
  did not write.
- **The store is not a review gate.** Publishers push versions themselves; a compromised publisher,
  store, CDN or DNS record serves other code.
- **Leakage and breakage.** A widget may send what it sees to any host it can reach, and a slow or
  failing script can hurt the dashboard.

## Decision

One deployment setting, `OPENDATAHUB_STORE_WIDGETS=off|on`, **off by default** and off in production.
Off means the feature does not exist: no "Browse widgets", the `/add` link is refused with an
explanation page, the host page answers 404, the store's origins are in no policy, and a store widget
already saved keeps its place and options but is shown disabled and never loaded. Turning it off
again is the kill switch; it never rewrites a saved dashboard.

When on, these hold together:

1. **Allowlisted origins.** `OPENDATAHUB_STORE_WIDGET_ORIGINS` (required; the container does not
   start without it) names the store's delivery origins. A script outside them is refused before
   anything is loaded, and the widget host's Content-Security-Policy allows scripts from them only.
2. **The link carries data, not code.** `/add?v=1&source=store&id=…&version=…&options=…` holds the
   component id, the version tag and the option values (base64url JSON, at most 2048 characters). The
   console asks the store API (`OPENDATAHUB_STORE_API_URL`) for the script address, its integrity
   hash, the element's tag and the option list; a forged link cannot name another script.
3. **Subresource Integrity.** The store publishes a `sha384-…` hash per version, the script is loaded
   with `integrity`, and the hash the person confirmed is saved with the widget. A version whose
   hash changed since is not loaded. A version without a hash is refused.
4. **A sandboxed frame on its own origin.** With `OPENDATAHUB_STORE_WIDGET_ISOLATION=frame` (the
   default) the widget runs in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`,
   on the host page `OPENDATAHUB_STORE_WIDGET_HOST`. The page is served with its own policy, which
   repeats `sandbox allow-scripts` (so it is sandboxed even when opened on its own), allows scripts
   from the store's origins, fetches from the console's `OPENDATAHUB_CONNECT_URLS` only, and may be
   framed by the console only. The frame has no cookies, no storage of the console and no token:
   options go in, and size and link requests come out, by `postMessage`, checked on both sides. A
   separate origin is preferred; a path of the console's origin is opaque all the same because of
   the sandbox. `dom` runs the script in the console's page, for development only, and the
   container refuses it in production.
5. **Confirmation per version.** Before the add flow opens, the person sees the publisher, version,
   script address, hash, where it runs and the options from the link, and confirms that they trust
   that publisher for that version. A later version is another script and asks again.
6. **Risky, everywhere.** A store widget carries a "Risky" label (icon and word) in the add flow,
   the confirmation and its frame; customisation mode offers "Highlight risky" to find and remove
   them. The rail of curated widgets never lists store components.

## Consequences

- Store components must work without the console's session, storage or DOM; a component built for
  same-page hosting may fail in the frame.
- The store must publish, per version, one ES module file and its `sha384-…` hash (`dist.integrity`
  of `GET /webcomponent/{id}/config/{version}`); until it does, the console refuses every store
  component.
- Production keeps `off`. Turning it on in production needs a new record that replaces the current
  security policy.
