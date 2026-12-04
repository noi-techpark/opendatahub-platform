<!--
SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>

SPDX-License-Identifier: CC0-1.0
-->

# Widgets

The dashboard's widgets as custom elements, one ES module each, built on the design tokens. The console reads `catalogue.json` and offers the widgets its trusted registration lists (`apps/console/src/dashboard/trusted.ts`); nothing else is loaded. The dashboard's map is not here: `odh-map-view` is the map element of `apps/map-element`, which the console loads from the webcomponent store.

| Tag                    | What                                                                                                                            | Options schema                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `odh-timeseries-chart` | Measurements of the timeseries API as the design system's `SeriesChart`: one for up to four stations, or the series a pin names | `src/timeseries-chart/schema.json` |

```
pnpm --filter @opendatahub/widgets run build           # dist/<tag>.js for each widget
pnpm --filter @opendatahub/widgets run catalogue       # the build, then integrity, bytes and options in catalogue.json
pnpm --filter @opendatahub/widgets run catalogue:check # fails if catalogue.json does not match dist/ (make check, CI)
pnpm --filter @opendatahub/widgets run test
```

## Language and the core

Each element has a `lang` attribute (`en`, `it`, `de`; anything else is English) that sets every text it shows, its labels for screen readers and the date and number formats. A change of `lang` starts the element over. `lang` is not an option: it is not in the schemas and never travels in a pin. The tables are `src/<widget>/strings.ts`.

`@opendatahub/widgets/core` (`src/core.ts`) holds what a host needs without any element: the schemas, `normalizeOptions`, the URL builders (`tableUrl`, `filterExpression`, `seriesUrl`, `stationsUrl`, `parseStations`), `linkUrl` (the web and mail addresses a link widget may open) and `resolveLanguage`. `longestRange` is the longest window the API gives. `nativeSchemas` are the options of the widgets a host draws itself with no element behind them (the dashboard's section title, text, link and changelog, `src/native/`); a link to a table is just a link, so it is not a custom element.

The timeseries API gives anonymous callers at most five days, so the chart's periods are 24 hours, 3 days and 5 days, and a window of `from` and `to` is used only when it is at most five days long. Station codes are sent quoted; numeric ones would otherwise be cast to integers and refused.

The chart is the design system's `SeriesChart` in a Vue app inside the element's shadow root (`src/vue/`, the only part of the package that imports Vue; the build inlines Vue, the chart and its Tailwind styles, and `vite build` fixes the flags Vue reads at run time). The options a person edits are the station type, stations, measurement, period and grouping. A pin from another tool sets `series` (up to eight: station type, station, measurement, the distribution it came from and the seconds between values) and, for an absolute window, `from` and `to`; they are `x-pinned`, stored with the widget and not offered in the options form, and while `series` has entries it takes the place of the station type, stations and measurement. One request is made for each distinct station type and measurement, and the values are drawn as the API gives them (units, and the seconds between values, from the API) unless the pin says otherwise.

## Embedding

```html
<script
  type="module"
  src="https://widgets.opendatahub.com/odh-timeseries-chart/0.3.1/odh-timeseries-chart.js"
  integrity="sha384-…"
  crossorigin="anonymous"
  referrerpolicy="no-referrer"
></script>

<odh-timeseries-chart
  style="height: 320px"
  config='{"title":"Free places","stationType":"ParkingStation","stations":["105"],"dataType":"free"}'
>
</odh-timeseries-chart>
```

The element needs a height from its container; it fills it, and its content scrolls where the container is shorter than a chart (about 330 pixels). Options come from attributes (kebab-case, `station-type`), a JSON `config` attribute or the `config` property, in increasing priority; they are checked against the schema and corrected, never thrown. `el.fetcher` replaces `fetch`: the console sets it to send the person's token to the one API a trusted entry declares, and leaves it unset otherwise. Events, composed: `odh-widget-ready`, `odh-widget-error`, `odh-widget-change`, `odh-widget-navigate`. Colours are the design tokens (`--color-ink`, `--color-line`, `--color-chart-1`, … as RGB channels) read from any ancestor; those the page leaves unset are set in the shadow root with the design system's values (`./tokens`).

`demo/index.html` is a page that embeds the chart from `dist/` with mock data; serve this folder and open it.

## Integrity pinning (F9-4)

Each file in `dist/` is a single module with no imports, because Subresource Integrity covers only the file it is set on. `catalogue.json` holds, per widget, the immutable `url` (the version is in the path) and `integrity`, the SHA-384 of the built file. `scripts/catalogue.mjs` recomputes `integrity`, `bytes` and the embedded options schema of every entry after a build.

To add a widget: create `src/<name>/schema.json` and an entry that calls `defineWidget` (`src/<name>/index.ts`, or `src/vue/<tag>.ts` for one that draws with Vue), list it in `scripts/build.mjs` and `scripts/catalogue.mjs` and its schema in `schemas` of `src/core.ts`, add its entry to `catalogue.json` (tag, version, url, title, description, category, sizes, optional `requiredRole`), then run `catalogue`, and list it in the console's trusted registration. Any change to a published file is a new version and a new url.
