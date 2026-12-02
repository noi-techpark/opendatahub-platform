# 0001. Widgets of the webcomponent store on the console dashboard

Status: accepted as an experiment, off by default.

## Context

The console dashboard runs trusted widgets: the console's own components, the files of
`packages/widgets`, served by the console and pinned by SHA-384, and the map element, a widget of
the webcomponent store pinned by exact version and hash. The current security assessment and policy
allow nothing else in the console. The owner chose to try widgets of the webcomponent store on the
dashboard anyway, chosen in the store and sent back with "Add to console". This record states what
that risks, what limits it, and that it stays off unless an operator turns it on and each person
opts in. It knowingly departs from the current policy.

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
- **An open network.** The frame does not restrict where a widget connects (point 8). A widget can
  contact any https host, and so learn the person's IP address and when and how they use the
  dashboard, and send out the options the person entered.

## Decision

There are two kinds of widget.

- **Trusted.** One registration in the console's code (`apps/console/src/dashboard/trusted.ts`)
  lists them: console-built widgets (the console's Vue components and the elements of
  `packages/widgets`) and store widgets pinned to one version. A trusted store widget's entry is the
  console's decision; each environment pins the version its own store holds by the component's uuid,
  the version tag and the SHA-384 of every file (`OPENDATAHUB_TRUSTED_STORE_WIDGETS`), because every
  store gives a component its own uuid. Trusted widgets run in the console's page, are offered in
  the Add widget rail and need neither switch below. They are the only widgets that may get the
  person's token: an element whose entry declares an API (`token: 'catalog'`) gets a `fetcher`
  that adds the person's current access token to that API's requests and to nothing else; an entry
  that declares none gets none. Adding a store widget to the list is a reviewed change of the
  console (registration entry and pins); the store has no trust mark, and nothing a store, a link or
  a person does makes a widget trusted.
- **Store (untrusted).** Every other widget of the webcomponent store, under the rest of this
  record: the sandboxed frame on a host name of its own, the open network, the opt-in, "Highlight
  risky". It never gets a token.

Two switches decide about untrusted store widgets, the operator's first, then the person's.

The deployment setting `OPENDATAHUB_STORE_WIDGETS=off|on` is **off by default** and off in production.
Off means the feature does not exist: no "Browse widgets", the `/add` link is refused with an
explanation page that names the operator's decision, the host page answers 404, the store's origins
are in no policy, a store widget already saved keeps its place and options but is shown disabled and
never loaded, and nobody's opt-in is read or offered. Turning it off again is the kill switch; it
never rewrites a saved dashboard.

While it is on, each person opts in or not. The profile page has a Danger zone, shown only while the
switch is on, with "Run widgets from the webcomponent store": off by default, turned on only after a
confirmation that repeats the risks below in short (third-party code, a sandboxed frame, what it can
reach, nothing reviewed by Open Data Hub), turned off at once. The choice is IAM user data
`console.settings` (`storeWidgets`, with `updatedAt`), written by the person's own session with the
version it read, so it follows the person to every browser; anything but an explicit `true`, and a
setting that cannot be read, runs nothing. Until the person opts in, the console behaves as if the
switch were off for them, with one difference: the `/add` link is answered with a page that says
what store widgets are, why they are off for this account and links to the Danger zone with the link
kept, which opens again once they turn them on, and a saved store widget says where to turn them on.
The console asks one gate (`useStoreGate`) for both everywhere it offers, reads or runs a store
widget, so no consumer checks the switch alone. "Highlight risky" finds store widgets either way.

When both are on, these hold together:

1. **Allowlisted origins.** `OPENDATAHUB_STORE_WIDGET_ORIGINS` (required; the container does not
   start without it) names the store's delivery origins. A script outside them is refused before
   anything is loaded, and the widget host's Content-Security-Policy allows scripts from them only.
2. **The link carries data, not code.** `/add?v=1&source=store&id=…&version=…&options=…` holds the
   component id, the version tag and the option values (base64url JSON, at most 2048 characters); a
   link with another parameter, or one of these twice, is refused whole. The console reads the
   version's descriptor from the store API (`OPENDATAHUB_STORE_API_URL`),
   `GET /webcomponent/{uuid}/descriptor/{tag}`, where `{tag}` is the version tag: it names the
   element's `tagName`, the option list and 1 to 5 `scripts`, each with its `url` and
   `scripts[].integrity`. A forged link cannot name another script. Nothing is read from the store
   before the person is signed in.
3. **Subresource Integrity, and nothing but the confirmed files.** Every entry of `scripts` must
   carry a `sha384-…` hash in `scripts[].integrity`, or the version is refused. The hashes the
   person confirmed are saved with the widget, and a version whose hashes changed since is not
   loaded. The host page puts the element, with its attributes, in the page first (some store scripts
   fill the elements of their tag once, when they run, instead of defining a custom element; the
   host accepts either). Before it loads any script it adds a `<meta http-equiv="Content-Security-Policy">`
   whose `script-src` holds exactly those hashes and its own script, with `worker-src blob:` of its
   own so the map libraries' workers are not refused by that `script-src`, and the policy of its response
   allows its own script only as `/widget-host/host.js`. A file the confirmed hashes do not name is
   refused by the browser, even from the store's origin: a module that imports further chunks, or
   a script that adds others at run time, does not load. That is the intended trade-off: a store
   component must ship each of its files in `scripts`, at most five, each with its hash. A script the
   descriptor marks `nomodule` is the fallback for browsers without modules: it is neither loaded
   nor pinned.
4. **A sandboxed frame.** With `OPENDATAHUB_STORE_WIDGET_ISOLATION=frame` (the default) the widget
   runs in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`, on the host page
   `OPENDATAHUB_STORE_WIDGET_HOST`. The page is served with its own policy, which repeats
   `sandbox allow-scripts` (so it is sandboxed even when opened on its own), and may be framed by
   the console only. The sandbox grants nothing else: no same origin, no popups, no forms, no
   top-level navigation. The
   frame has no cookies, no storage of the console and no token: options go in and link requests
   come out by `postMessage`, checked on both sides. Each mount has a nonce the console sends with
   `mount` and the host page returns on every later message; a message without it is dropped, and
   once the frame has loaded a second document (the widget navigated it) the console stops sending
   to it and shows the widget as failed. A link the widget asks for opens only after the person
   confirms it in the console, which names the destination host, whether it is a link the person
   clicked or a `window.open` of the widget, which the host page turns into the same request; while one such question is open,
   further requests are dropped, and it opens in a new tab with `noopener`. `dom` runs the script
   in the console's page and is allowed in the local environment only.
5. **Its own origin outside local.** The sandbox gives the frame an opaque origin, but the frame
   can still navigate itself to another page of its host's origin. Test and production therefore
   require the host page on an origin other than the console's; the container refuses the console's
   own origin there. The host name of its own belongs to the console and sits beside it,
   `console-widgets.opendatahub.com` (on test `console-widgets.opendatahub.testingmachine.eu`), not
   under it: a cookie set for `.console.opendatahub.com` would reach a subdomain such as
   `widgets.console.opendatahub.com`, while a sibling name shares no cookie scope with the console
   but the parent domain's. The console image answers it with the host page under `/widget-host/` and a 404 for everything
   else, and the console's own `/widget-host/` is then a 404. Production needs its DNS record and
   proxy entry before the switch is turned on (README, "Before store widgets are turned on in
   production").
6. **Confirmation per version.** Before the add flow opens, the person sees the publisher, version,
   script addresses, hashes, where it runs and the options from the link that will be applied, and
   confirms that they trust that publisher for that version. A later version is another script and
   asks again. When the dashboard cannot take the widget, the dialog says why and nothing is added.
7. **Risky where it is chosen, found when editing.** A store widget carries a "Risky" label (icon
   and word) in the add flow and the confirmation, which states the risks. On the dashboard its card
   is named by its header like any other; customisation mode offers "Highlight risky", which
   outlines store widgets and dims the rest, to find and remove them. The rail lists trusted widgets only, never an untrusted store component, and a pin link never adds one.
8. **The network is not restricted.** The host page's policy allows `connect-src https: wss:`,
   `img-src https: data: blob:`, and stylesheets, fonts and media from `https:` (plus the store's
   origins, which are http locally); `'unsafe-eval'`, inline event handlers and frames inside the
   frame stay refused. What a store widget calls cannot be known in advance: the carsharing widget,
   for one, reads the production mobility API and OpenStreetMap tiles even on test, and a list of
   allowed hosts breaks such widgets without protecting anything. The frame holds no credential, no session
   and no storage of the console, on an opaque origin under a domain of its own, so an open network
   gives a widget nothing of the person's account. The boundary is what runs and where it runs:
   `script-src` limited to the confirmed hashes and the host page's own script, the sandbox,
   `frame-ancestors` the console, the dedicated domain, the deployment switch and the person's
   opt-in. The leakage named under Risks, "An open network", is accepted.
9. **No token, ever.** The frame receives the widget's tag, its confirmed files, its attributes and
   the language; no message carries a credential, and with `dom` isolation the element is placed in
   the page without a `fetcher`. The person's token reaches trusted widgets only.

## Consequences

- Store components must work without the console's session, storage or DOM; a component built for
  same-page hosting may fail in the frame. They may call any https host, so they need no setting of
  the console to reach their data or tiles.
- A person who opts in accepts that a store widget may tell any host their IP address, their use of
  the dashboard and the options they entered; the Danger zone says so before they confirm.
- The store must publish, per version, a descriptor with 1 to 5 `scripts`, each with its
  `sha384-…` `integrity`; until it does, the console refuses the component. A component split into
  chunks it loads itself does not run.
- Production keeps `off`. Turning it on in production needs the dedicated host name of point 5 and
  the security record that replaces the current policy, `0002-store-widgets-in-production.md`, once
  it is accepted. Once on, only the people who opt in run store widgets; everyone else sees the
  trusted widgets as before.
- A widget that needs the person's token, or that must run in the console's page, is not a store
  widget but a trusted one, and goes through the console's review.
- The opt-in is per person, not per browser: while the switch is on the console reads
  `console.settings` when a person signs in and again whenever the page comes back into view, so a
  person who turns it off on one device stops every store widget on their dashboard on the others
  too, without the dashboard being rewritten. A read or write that answers after another person
  signed in is dropped.
