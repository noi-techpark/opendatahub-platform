# Discovery

The public catalog (`discovery.opendatahub.com`): home, search with filters, dataset and
distribution pages. Everything shown comes from the catalog API; the app has no data of its own.

## Not built, on purpose

The mockup's home page has blocks that no API backs, so they are left out until one does:

- "Most used datasets" (no usage figures),
- the platform numbers and the use cases,
- the call-to-action (register, read the docs).

The home page keeps the search, the domain tiles with their dataset counts and the footer with real
links only (Platform, Tools, Support).

## Dataset cards

A card shows the lifecycle badge only when the dataset is not supported (R&D or deprecated), so the
common case stays quiet. Access is always shown, and so are the natures that are special, Realtime
and Archive; Static is the default and gets no tag.

## Maps

A dataset and a distribution get a Map tab (`/datasets/:id/map`, `/distributions/:id/map`) when the
catalog gives them tiles (`preview`); realtime distributions have none. The dataset's map draws
the tiles of each of its distributions with geometry, listed in a rail whose checkboxes turn them on
and off and whose swatches are the key. The tiles are fetched from the host in each
`preview.tiles` the API returns, so that host has to be in the Content-Security-Policy: it is the
catalog's own origin (already allowed for the API) and is also named in `OPENDATAHUB_MAP_URLS`
(`deploy/chart/discovery/*.yaml`, `deploy/local/docker-compose.yml`). A catalog that serves tiles
from another host needs that host added there. The coverage panel of both pages draws the extent and keeps
the coordinates behind "Show coordinates"; it is left out when there is no extent.
