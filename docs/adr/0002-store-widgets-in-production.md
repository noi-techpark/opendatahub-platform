# 0002. Widgets of the webcomponent store in production

Status: proposed. It is the security record that ADR 0001 requires before production turns store
widgets on (`OPENDATAHUB_STORE_WIDGETS=on` in `deploy/chart/console/prod.yaml`). Until it is
accepted, production keeps them off.

## Context

ADR 0001 runs widgets of the webcomponent store on the console dashboard as an experiment, off by
default, on in test only. The console has two kinds of widget:

- **trusted** widgets, one registration in the console's code: its own components, the elements of
  `packages/widgets` and store widgets pinned to one version. They run in the console's page, and
  only they may get the person's token;
- **store** widgets, every other component of the webcomponent store. They are untrusted and run in
  a sandboxed frame on an origin of their component's own.

This record is about the second kind in production. It rests on the test environment, where the
switch has been on since ADR 0001, on the carsharing widget, which runs there in the frame, reading
the production mobility API and OpenStreetMap tiles, and on a spike that ran every component of the
test store in a reproduction of the frame (`docs/design/console-widgets/spike-store-widgets.html`,
kept outside the repository).

## What is accepted

Third-party code that Open Data Hub does not review runs on the dashboards of the people who opt in.
The store is not a review gate: publishers push their versions themselves. The code runs in a
sandboxed frame on an origin of its component's own, with an open network: it may contact any https
host for data, stylesheets, images, fonts, media and websockets, because what a widget calls cannot
be known in advance (ADR 0001, point 8).

## Residual risks

What the mitigations below leave:

- **Tracking and leakage.** A widget may tell any host the person's IP address, when and how they
  use the dashboard, and the options they entered. The person is told so before opting in.
- **Deception inside the frame.** A widget draws what it wants inside its frame: a fake sign-in form,
  a fake error, misleading data. It cannot draw outside the frame, navigate the console or open a
  window, and a link it asks for opens only after the person confirms the named host.
- **A bad version that is confirmed.** Hash pinning stops a changed file, not a version that was bad
  when the person confirmed it. A compromised publisher can publish a new version and send links to
  it; each person who confirms it runs it.
- **Forged links.** Anyone can make an "Add to console" link to any store component with any
  options. The confirmation names publisher, version, files and hashes, but a person may confirm
  without reading.
- **Abuse of the person's machine.** A widget may use processor, memory and network (mining, a slow
  dashboard), within one frame of the person's browser.
- **The store and its CDN.** The descriptor and the files come from the store's API and CDN. A
  compromised store can describe a new version with new hashes; it cannot change a confirmed one.
- **Nobody is on call for it.** With no owner, no time from a report and no reporting channel
  (Governance), a bad widget runs until someone of the Open Data Hub team happens to act; every
  mitigation below that needs a person, removal, the kill switch, the review, waits for one.
- **Cookies under the parent domain.** A frame keeps its origin (ADR 0001, point 5), so it may read
  and write cookies of its host and of every parent domain, and it is same-site with every host
  under the registrable domain (`opendatahub.com`, on test `testingmachine.eu`). It may set a cookie
  for `console-widgets.…` that every other component's frame then reads, or for `opendatahub.com`
  that the console, IAM, Keycloak and every sibling service then receive (cookie tossing, for
  instance a forged Keycloak `AUTH_SESSION_ID` beside the real one); it may read any cookie a host
  of the domain sets with `Domain=` the domain and without `HttpOnly`; and its credentialed requests
  carry the `SameSite=Lax` or `Strict` cookies of those hosts, as the console's own would. Today the
  apps set exactly two cookies with `Domain=` the domain, not `HttpOnly`, without an expiry (they end
  with the browser, like Keycloak's): `opendatahub-session`, a random nonce made at each sign-in, and
  `opendatahub-language`, the signed-in person's language prefixed with that nonce (`sharedCookies` of
  `@opendatahub/ui-shell`). Every frame can read them, and they hold a nonce and a language, nothing
  that names anyone; the apps keep a name only in their own origin's storage, with the nonce, and show
  it only while it is the cookie's. A frame that writes them can pin a forged value on a path of the
  domain: the apps then draw the signed-in corner, or the language it names, in the first frame of
  each load, until Keycloak's answer, which decides, replaces it; it stays until the browser closes
  or the person signs in or out, and no token and no data of the account is reachable through it.
  IAM and the
  catalog API set no cookie, and Keycloak's are host-only with `SameSite=None`,
  so nothing of the person's account is exposed; but the ecosystem has no rule that keeps it so, and
  on test the registrable domain holds unrelated services too. This is accepted for now. A later
  hardening is a registrable domain of the widget host's own, outside `opendatahub.com` (or one on
  the Public Suffix List): its frames would then be cross-site and could toss cookies only to each
  other.
- **Instances of one component.** Two frames of the same component share its origin, and so its
  storage and cookies, and can reach each other's documents; they run the same publisher's code.
- **A browser flaw.** The boundary is the browser's sandbox and same-origin policy; a flaw in them
  would expose what the frame's origin can reach, which is nothing of the console's (no storage or
  token is on that origin) but includes the cookies above.

## Mitigations

- **The sandbox.** `sandbox="allow-scripts allow-same-origin"` on the component's own origin: no
  popups, forms, modal dialogs or top-level navigation, and no access to the console's or another
  component's documents. Messages in and out are pinned to the exact origins of both sides and
  carry a nonce per mount; a frame that loads a second document is stopped.
- **An origin per component.** Each component's frame loads from `<uuid>.console-widgets.opendatahub.com`,
  under a sibling of `console.opendatahub.com`, not a subdomain of it, so no cookie of the console's
  host reaches it; outside local the container refuses a host without the wildcard and a host name
  that is the console's or under it.
- **Hash pinning.** Every file of a version carries a SHA-384 in the store's descriptor; the
  hashes the person confirmed are saved with the widget, the host page allows exactly those in its
  `script-src`, without `'unsafe-eval'` or inline handlers, and a version whose files changed is not
  run.
- **The opt-in.** Each person turns store widgets on in the Danger zone after a confirmation that
  states the risks; the choice follows the person, and turning it off stops every store widget on
  their dashboards on every device at the next read.
- **The block list.** `OPENDATAHUB_STORE_WIDGETS_BLOCKED` stops one component or version in the
  console without the store (Removing or hiding a widget).
- **The kill switch.** `OPENDATAHUB_STORE_WIDGETS=off` removes the feature: no store is read, no
  frame is drawn, saved store widgets keep their place but are disabled, nobody's opt-in is read. It
  takes one change of the production values and a deploy.
- **"Highlight risky".** Store widgets carry a Risky label where they are chosen, and customisation
  mode outlines them so they can be found and removed.
- **No token in the frame.** The frame never receives a credential (ADR 0001, point 9).

## The person's token: trusted widgets only

The only path to the person's token is the trusted registration
(`apps/console/src/dashboard/trusted.ts`). An element listed there that declares an API gets a
`fetcher` that adds the person's current access token to requests under that API's origin and path
(for the catalog its read API, `/v1/`, never the engine under `/orchestrator/`) and to nothing else;
a redirect of such a request is an error, and the element's 401s never ask the person to sign in.
The console sets it only on an instance of the class the entry's pinned files defined. Untrusted
store widgets never get it, whatever the switch, the opt-in or a link says: a store version whose
element takes the tag of a trusted widget is refused, and with `dom` isolation, in the local
environment only, such a tag is never loaded. One gap remains there: an untrusted script run in the
page could still define a trusted tag while the trusted files load; the frame, the only isolation
outside local, has no such gap. A store widget
becomes trusted only by a change of the console's code (its entry) and of each environment's values
(its pinned uuid, version and hashes), reviewed as any other console change, with the checklist of
the README ("Adding a trusted widget"). The store has no trust mark, and none is needed: the review
of the console is the review of the trusted widget.

## Removing or hiding a widget

- **One version or component, in the console.** The operator's block list,
  `OPENDATAHUB_STORE_WIDGETS_BLOCKED` in the console's values, names a component by its uuid or one
  version of it, with an optional reason. The store gate refuses a blocked version in one place: it
  is never read from the store or run, a dashboard shows it disabled with the reason, and its `/add`
  link is refused. It takes a change of the values and a deploy of the console, and needs nothing of
  the store's operators (README, "store widgets"); it holds from the next page load, while a widget
  already running keeps running until its page is left.
- **One version or component, in the store.** Deleting the version, or the component, from the
  production store makes its descriptor answer 404: the console runs it no more on any dashboard, at
  the next page load (an open page keeps the descriptor for at most five minutes, and a widget
  already running keeps running until the page is left). Hiding it in the store does not stop it: a
  hidden component keeps its descriptor.
- **Everything.** The kill switch, in the console's production values.
- **A trusted widget.** Its entry or its pin is removed by a console change and a deploy.

## Periodic review

Every six months, and after any incident: the store components people run in production, their
publishers, the hosts they contact, whether each is still maintained; the trusted registration and its pins; whether
the risks above still hold and whether the network can now be narrowed. The outcome is recorded by
editing this record or, when a decision changes, by a new one.

## Governance

No process is in place for any of the questions below. This record is a proposal for the future
Open Data Hub ecosystem; today the Open Data Hub team is the only author of the store's
webcomponents, and the console's trusted registration, a reviewed code change, is the only trust
mechanism at this stage. Trusting and certifying store widgets, and the roles below, come later.

- **Removing or hiding a component in production, and how fast.** No owner and no time from a
  report are set. Whoever operates the production store can delete a version or a component; who
  may, and within what time, is not decided.
- **The kill switch.** No owner and no on-call deploy are set. Turning store widgets off is a change
  of the console's production values and a deploy, by whoever may deploy the console.
- **The periodic review and the sign-off.** No owner of the review and no one who signs off on this
  record replacing the current security policy are named. Until someone is, production keeps the
  switch off.
- **A store widget that asks to become trusted.** No review exists beyond the console's code review
  of its entry and pins; that review is the whole trust decision today.
- **Reports from people.** There is no channel for reporting a widget and no one assigned to answer
  a report.

## Consequences

- When accepted, production may turn the switch on with the companion values ADR 0001 and the README
  name; until then it stays off.
- Store widgets in production stay untrusted: a widget that needs the person's token or the
  console's page goes through the trusted registration instead.
- Accepting this record needs the roles above to exist: an owner for removal, the kill switch, the
  periodic review and reports, and someone who signs off. Until then it stays proposed and
  production stays off.
