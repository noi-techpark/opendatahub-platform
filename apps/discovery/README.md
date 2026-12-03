# Discovery

The public catalog (`discovery.opendatahub.com`): the search with its filters at the root, dataset and
distribution pages. Everything shown comes from the catalog API; the app has no data of its own.

## Not built, on purpose

The mockup's home page has blocks that no API backs; discovery has no home page, and none of them is built until an API backs it:

- "Most used datasets" (no usage figures),
- the platform numbers and the use cases,
- the call-to-action (register, read the docs).

There is no home page: the root `/` is the search. The hero with the count and the search box is the
`<odh-search>` element (`apps/search-element`), which the Open Data Hub website embeds. The search ends
with the footer, real links only (Platform, Tools, Support).

## Dataset cards

A card says only what a person has to act on or take care of, so the common case stays quiet. Open data
has no access tag; a dataset that is partly on request has "Partly on request" and one on request
throughout "On request", both with a lock (the dataset's projected `access`, read as the catalog sends it).
The lifecycle is tagged only for Beta and Deprecated; Realtime and Archive are tagged, Static is the
default and gets none. The standards of the distributions are short chips ("Time series", "Content", "GTFS").

## Access

A distribution is on request when any of its providers is closed. The dataset page has no banner and no
button for a dataset that is only partly on request: its table of distributions carries the access. Where some
distributions are on request (`access` of the dataset is `partly` or `closed`) the table has an Access column
and a "Request access" link in each row on request (the row has no colour of its own); only a dataset that is
`partly` on request has the choice between All, Open and On request, which sits in the Filters panel with the sort
(`access` and `sort` in the URL; a link that asks for it elsewhere is ignored and cleaned).
Its counts leave out distributions that are no longer served, as the dataset's own access does. A dataset on
request throughout is tagged "On request" and has a primary "Request access" in its header; so does a distribution.

The whole row of the table opens the distribution: its title is the one real link (keyboard and screen readers),
and a click elsewhere in the row goes to it unless it lands on a control or ends a text selection. A distribution
with several providers has the first one in the cell and the others in a popover. The toolbar is the search and
the Filters button; the table ends with the page size and the one pager, and the count of distributions is said only
while filters narrow it.

"Request access" leads to a step of the app (`/distributions/:id/request`, `/datasets/:id/request`): what the
data is, who decides, where the request goes and what happens next. It has one button for each address a request
goes to, naming its providers; the button opens the person's mail program with an email already written in the
page language (`accessMailsOf` of catalog-ui): the data, the page on discovery, the providers who decide and
prompts for who they are, what they will use the data for and their account's email. The address is the
provider's own when its `accessRequest` is a `mailto:`, else the Open Data Hub help address of the runtime
configuration (`helpEmail`); it is also shown as text with a copy button. A provider's row on the distribution
page leads to the step narrowed to that provider (`?provider=`). The mail program opens from the same tab and no
time is promised.

## Schema

The Schema tab shows every field of a distribution as an expanded tree (`SchemaTable`): name, type, how much of the
records fill it, description, and the details of a field behind its (i) button (path, copy path and link,
distinct values, most frequent values). The search finds a field by name, description or value and marks the
match. "Hide fields without data" and "Hide deprecated fields" (`empty=hide`, `deprecated=hide`) narrow the
tree; a field that a link names (`field=`) is shown and opened whatever they hide. The Overview tab has one line
about the data dictionary and a link to this tab.

## Maps

A dataset and a distribution get a Map tab (`/datasets/:id/map`, `/distributions/:id/map`) when the
catalog gives them tiles (`preview`) or, for a vehicle feed, when a browser can read it: GTFS-RT
vehicle positions as JSON or protobuf and SIRI vehicle monitoring. The dataset's map draws
the tiles of each of its distributions with geometry, and each vehicle feed live, in a rail whose
checkboxes turn them on and off and whose swatches are the key; only distributions the map can draw are
layers, the others are not on this tab. On a wide screen the rail is as tall as the map, with Show all and Hide
all at its top and a filter once there are more than eight layers; below 1024 px the map comes first and the
layers are in a bottom sheet (the "Layers" button). The map is one component in one place at every width: only
what is beside it changes, so it is never built again when the window crosses 1024 px. A preview with routes and stops is two
layers, Routes and Stops (`<id>/routes`, `<id>/stops`, each with its own switch and place in the URL), the
stops in a colour of their own and with the stop symbol; the Map tab of such a distribution has a rail of
its own for the two. A vehicle feed is read by the page
every 20 seconds while its layer is on and the tab is visible (`useLiveLayers` of
`@opendatahub/catalog-ui/vue`), and each vehicle is a callout labelled with its own name; the other
realtime distributions (alerts, trip updates, SIRI SX and ET) are not on the map tab.
The feeds are read from the browser, so their hosts have to be in `OPENDATAHUB_CONNECT_URLS` as well.
The tiles are fetched from the host in each
`preview.tiles` the API returns, so that host has to be in the Content-Security-Policy: it is the
catalog's own origin (already allowed for the API) and is also named in `OPENDATAHUB_MAP_URLS`
(`deploy/chart/discovery/*.yaml`, `deploy/local/docker-compose.yml`). A catalog that serves tiles
from another host needs that host added there. The coverage panel of both pages draws the extent and keeps
the coordinates behind "Show coordinates"; it is left out when there is no extent.

## API & download

The second tab of a distribution (`/distributions/:id/get-data`, shown for every distribution) holds code that
fetches its data in curl, Python, JavaScript, Go and Java: "Try it", then the loop that gets every record or the
download of the file. The generators are pure functions of `@opendatahub/catalog-ui` (`core/snippets`, chosen by the
distribution's standard); every address comes from the catalog (the distribution's `accessURL`, its data service's
`documentation`, `endpointDescription`, `authentication` and `maxPageSize`) and the console's token page from
`appUrls.console`. A distribution with a closed provider needs a token for its closed records whatever its data
service says; one without a data service has no token block and no links.

## URL state

Every view keeps its state in the URL, so a link opens the same view: the path names the resource and
the tab (`/datasets/:id`, `/datasets/:id/map`, `/distributions/:id/schema`), the query holds the rest.
The schemas sit next to the routes in `src/views/*.url.ts` and use `opendatahub-vue-design/url-state`
for codecs and schemas. The shared definition of the map names is `mapUrlNames` and `mapUrlFields` from
`@opendatahub/catalog-ui`; the registry is the design system's `docs/url-state.md`.

| View                                                         | Parameters                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/` (`search.url.ts`)                                        | `q`, `category`, `standard`, `nature`, `lifecycle`, `license`, `access` (`open`, `partly`, `closed`; both repeated), `geospatial`, `from`, `to`, `sort`, `page`, `shape` (WKT), `bbox`                                                                                                                                                                                     |
| `/datasets/:id` (`dataset.url.ts`)                           | `q`, `access` (`open`, `closed`: the choice between open and on request, only for a dataset that is not open throughout), `standard`, `media`, `nature`, `lifecycle`, `provider`, `license` (repeated, except `q`, `media` and `access`), `sort` (`title`, `provider`), `page`, `pagesize` (10, 20, 50): the search, filters, order and page of the table of distributions |
| `/distributions/:id` and `/schema` (`distribution.url.ts`)   | `q`, the words that narrow the time series or the schema fields; on the schema tab `field` (the open field) and `empty=hide`, `deprecated=hide`                                                                                                                                                                                                                            |
| `/distributions/:id/get-data` (`get-data.url.ts`)            | `view`: the language of the code (`curl`, `python`, `javascript`, `go`, `java`); absent, the browser's last choice or curl                                                                                                                                                                                                                                                 |
| `/datasets/:id/map`, `/distributions/:id/map` (`map.url.ts`) | `layers`, `map` (`zoom/lat/lon`), `sel` (`layer:id`)                                                                                                                                                                                                                                                                                                                       |

A submitted search, a facet, a sort, a page and a chosen record push a history entry; typing in a
filter box and moving the map replace it. Defaults are left out, invalid values are dropped, other
parameters and the `#fragment` are kept, and a view whose link would pass 8 KB is not written and
says so. Open or closed disclosures, the "show all" of a table and the dialogs that ask (the area
filter) are not state. Links of earlier versions of the parameters are not read.
