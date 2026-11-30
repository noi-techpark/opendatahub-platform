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

A card shows the lifecycle badge only when the dataset is not supported (R&D or deprecated), so the
common case stays quiet. Access is always shown, and so are the natures that are special, Realtime
and Archive; Static is the default and gets no tag.

## Maps

A dataset and a distribution get a Map tab (`/datasets/:id/map`, `/distributions/:id/map`) when the
catalog gives them tiles (`preview`) or, for a vehicle feed, when a browser can read it: GTFS-RT
vehicle positions as JSON or protobuf and SIRI vehicle monitoring. The dataset's map draws
the tiles of each of its distributions with geometry, and each vehicle feed live, in a rail whose
checkboxes turn them on and off and whose swatches are the key. A preview with routes and stops is two
layers, Routes and Stops (`<id>/routes`, `<id>/stops`, each with its own switch and place in the URL), the
stops in a colour of their own and with the stop symbol; the Map tab of such a distribution has a rail of
its own for the two. A vehicle feed is read by the page
every 20 seconds while its layer is on and the tab is visible (`useLiveLayers` of
`@opendatahub/catalog-ui/vue`), and each vehicle is a callout labelled with its own name; the other
realtime distributions (alerts, trip updates, SIRI SX and ET) stay listed as not on the map.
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

| View                                                         | Parameters                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/` (`search.url.ts`)                                        | `q`, `category`, `standard`, `nature`, `lifecycle`, `license` (repeated), `closed`, `geospatial`, `from`, `to`, `sort`, `page`, `shape` (WKT), `bbox`                                                                                                             |
| `/datasets/:id` (`dataset.url.ts`)                           | `q`, `standard`, `media`, `nature`, `lifecycle`, `health`, `provider`, `license` (repeated, except `q` and `media`), `sort` (`title`, `provider`, `modified`), `page`, `pagesize` (10, 20, 50): the search, filters, order and page of the table of distributions |
| `/distributions/:id` and `/schema` (`distribution.url.ts`)   | `q`, the words that narrow the time series or the schema fields                                                                                                                                                                                                   |
| `/distributions/:id/get-data` (`get-data.url.ts`)            | `view`: the language of the code (`curl`, `python`, `javascript`, `go`, `java`); absent, the browser's last choice or curl                                                                                                                                        |
| `/datasets/:id/map`, `/distributions/:id/map` (`map.url.ts`) | `layers`, `map` (`zoom/lat/lon`), `sel` (`layer:id`)                                                                                                                                                                                                              |

A submitted search, a facet, a sort, a page and a chosen record push a history entry; typing in a
filter box and moving the map replace it. Defaults are left out, invalid values are dropped, other
parameters and the `#fragment` are kept, and a view whose link would pass 8 KB is not written and
says so. Open or closed disclosures, the "show all" of a table and the dialogs that ask (the area
filter) are not state. Links of earlier versions of the parameters are not read.
