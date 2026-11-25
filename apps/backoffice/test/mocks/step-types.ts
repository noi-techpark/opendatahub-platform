import { orchestratorExamples } from './contract-examples.ts'
import type { components } from '../../src/api/orchestrator.ts'

type StepType = components['schemas']['StepType']

const port = (
  type: StepType['inputs'][string]['type'],
  required: boolean,
  label: string,
  help: string,
) => ({ type, required, label, help })

// The registered types the mocked flows use, so the canvas shows real ports in the browser specs.
// The types that exist in the registry carry its title, summary, category and the ports' labels,
// help, examples, defaults and suggestions as they are; stepTypes.test.ts fails when they drift
// from backend/internal/engine/steptypes/steptypes.json.
export const mockStepTypes: StepType[] = [
  ...orchestratorExamples.listStepTypes,
  {
    uses: 'fetch.crawl',
    title: 'Download all pages',
    summary:
      'Downloads every page of an Open Data Hub API and keeps the records as one file.',
    category: 'fetch',
    kind: 'builtin',
    pool: 'builtin',
    description:
      "Downloads all pages of an Open Data Hub content or timeseries API (the distribution's standard decides how the pages are walked) into one file of records, and keeps a copy of it. Also saves the source version itself on every attempt: OK with the version and last-change time, or failed with the error while keeping the last known version. A dry run reads the same data but saves nothing.",
    inputs: {
      url: {
        type: 'string',
        required: true,
        label: 'Source address',
        help: "Where to download from; the distribution's access URL.",
        description:
          "Must be the distribution's access URL, the only address this step reads.",
        example: '${distribution.accessURL}',
        default: '${distribution.accessURL}',
      },
      pageSize: {
        type: 'integer',
        required: false,
        label: 'Records per page',
        help: 'How many records to ask for at a time.',
        description: '200 for content, 10000 for timeseries.',
        example: '200',
        optional: true,
      },
      compareWith: {
        type: 'string',
        required: false,
        label: 'Compare with',
        help: 'Skip the rest of the run when this part of the enhancement is already up to date for the downloaded version.',
        description:
          'Name of the enhancement part to compare with: `changed` is false when that part is already OK for this source version.',
        example: 'content',
        optional: true,
      },
    },
    outputs: {
      records: {
        type: 'file',
        required: true,
        label: 'Records',
        help: 'All records, one per line, without duplicates.',
        description: 'One JSON object per line.',
      },
      changed: {
        type: 'boolean',
        required: true,
        label: 'Changed',
        help: 'Whether the source differs from what was last processed.',
        description:
          'False when the compared part is already OK for this source version; always true in a dry run.',
      },
      sourceVersion: {
        type: 'string',
        required: true,
        label: 'Source version',
        help: 'The version of the downloaded source, a SHA-256 of its content.',
      },
    },
    grants: ['network', 'upstream-auth', 'snapshot-write', 'catalog-write'],
    dryRun: 'validate',
  },
  {
    uses: 'geo.ingest',
    title: 'Publish the map layer',
    summary:
      'Sends the map features to the tile server so that they show on the map.',
    category: 'layers',
    kind: 'builtin',
    pool: 'builtin',
    description:
      'Sends the features to the tile server as a new version of the layer and waits until it is ready. A layer the tile server does not load gives no preview and a warning. A dry run loads nothing and shows the preview the layer would have. Realtime distributions are never tiled, so the step refuses them: skip it with `when`.',
    inputs: {
      features: {
        type: 'file',
        required: true,
        label: 'Map features',
        help: 'The features to publish.',
        description:
          "One GeoJSON feature per line; the `layer` property names a feature's layer.",
        suggest: {
          fromOutput: 'features',
        },
      },
    },
    outputs: {
      preview: {
        type: 'object',
        required: false,
        label: 'Preview',
        help: 'How to show the layer: tile address, layer names and zoom range.',
        description: 'Empty when nothing was loaded.',
      },
    },
    grants: ['geo-ingest'],
    dryRun: 'skip',
  },
  {
    uses: 'write.enhancement',
    title: 'Write the enhancement',
    summary:
      'Saves what the run found out about the distribution so the catalog can show it.',
    category: 'write',
    kind: 'builtin',
    pool: 'builtin',
    description:
      'Saves the results of this flow for the distribution in the catalog.',
    inputs: {
      records: port(
        'file',
        true,
        'Records',
        'The records the result describes.',
      ),
    },
    outputs: {
      written: port('boolean', true, 'Saved', 'Whether the result was saved.'),
    },
    grants: ['catalog-write'],
    dryRun: 'validate',
  },
  {
    uses: 'probe.http',
    title: 'Check the source is reachable',
    summary: 'Sends one request to the access URL and measures how it answers.',
    category: 'fetch',
    kind: 'builtin',
    pool: 'builtin',
    description:
      "Sends one GET request to the distribution's access URL, never retried, and measures the answer: the status, the time until the response starts (the body is not read), whether the source asks for a login (401, 403 or WWW-Authenticate) and any announced rate limit. A request that gets no response is a result with its error, not a failed step. It only reads, so a dry run checks the same. Retired distributions are not checked.",
    inputs: {
      url: {
        type: 'string',
        required: true,
        label: 'Address',
        help: "The address to check; the distribution's access URL.",
        description:
          "Must be the distribution's own access URL, the only address this step reads.",
        example: '${distribution.accessURL}',
        default: '${distribution.accessURL}',
      },
      method: port('string', false, 'Method', 'The HTTP method to use.'),
    },
    outputs: {
      reachable: port('boolean', true, 'Reachable', 'Whether it answered.'),
    },
    grants: ['network'],
    dryRun: 'same',
  },
  {
    uses: 'gbfs.discover',
    title: 'Find the bike and scooter feeds',
    summary: 'Reads the GBFS entry document and lists the feeds to download.',
    category: 'fetch',
    kind: 'builtin',
    pool: 'builtin',
    description:
      "Reads the GBFS entry document at the distribution's access URL (version 2.x with a block of feeds per language, or 3.x with one flat list; the first language that lists a feed supplies it) and lists the feeds the catalog uses, with their addresses, sorted by name. Feeds the catalog does not use, and feeds on another host than the access URL, are left out; the second kind is reported in the warnings. Fails when no feed is left.",
    inputs: {
      url: {
        type: 'string',
        required: true,
        label: 'Entry document address',
        help: "Where the GBFS entry document is; the distribution's access URL.",
        description: "Must be the distribution's access URL.",
        example: '${distribution.accessURL}',
        default: '${distribution.accessURL}',
      },
    },
    outputs: {
      feeds: {
        type: 'list',
        required: true,
        label: 'Feeds',
        help: 'The feeds to download, each with its name and address.',
        description: '`{name, url}` for each feed, sorted by name.',
      },
      version: {
        type: 'string',
        required: true,
        label: 'GBFS version',
        help: 'The GBFS version the entry document declares.',
        description: 'Empty when it declares none.',
      },
      discoveryVersion: {
        type: 'string',
        required: true,
        label: 'Entry document version',
        help: 'A fingerprint of the entry document.',
        description:
          'SHA-256 of the entry document as `sha256:<hex>`; part of the source version.',
      },
      warnings: {
        type: 'list',
        required: true,
        label: 'Warnings',
        help: 'One text for each feed that was left out because it cannot be downloaded.',
        description: 'Empty otherwise.',
      },
    },
    grants: ['network', 'upstream-auth'],
    dryRun: 'same',
  },
  {
    uses: 'fetch.download',
    title: 'Download the source',
    summary:
      'Downloads the file the distribution points to and remembers its version.',
    category: 'fetch',
    kind: 'builtin',
    pool: 'builtin',
    description:
      'Downloads one file as it is served and keeps a copy of it. The address is the access URL, or another file on the same host, for example a feed that an index document on that host lists. Also saves the source version itself on every attempt: OK with the version and last-change time, or failed with the error while keeping the last known version. A dry run reads the same data but saves nothing. With `record` set to false the copy is kept but the source version is not saved.',
    inputs: {
      url: {
        type: 'string',
        required: true,
        label: 'Source address',
        help: "Where to download from; the distribution's access URL.",
        description:
          "The access URL, or a file on the access URL's host (for example a feed its index lists).",
        example: '${distribution.accessURL}',
        default: '${distribution.accessURL}',
      },
      compareWith: {
        type: 'string',
        required: false,
        label: 'Compare with',
        help: 'Skip the rest of the run when this part of the enhancement is already up to date for the downloaded version.',
        description:
          'Name of the enhancement part to compare with: `changed` is false when that part is already OK for this source version.',
        example: 'content',
        optional: true,
      },
    },
    outputs: {
      changed: {
        type: 'boolean',
        required: true,
        label: 'Changed',
        help: 'Whether the source differs from what was last processed.',
        description:
          'False when the compared part is already OK for this source version; always true in a dry run.',
      },
      sourceVersion: {
        type: 'string',
        required: true,
        label: 'Source version',
        help: 'The version of the downloaded source, a SHA-256 of its content.',
      },
      snapshot: {
        type: 'file',
        required: true,
        label: 'Downloaded file',
        help: 'The file as the source served it.',
      },
    },
    grants: ['network', 'upstream-auth', 'snapshot-write', 'catalog-write'],
    dryRun: 'validate',
  },
  {
    uses: 'gbfs.read',
    title: 'Read the GBFS feeds',
    summary:
      'Converts the downloaded GBFS feeds into lists of systems, stations, vehicles and zones.',
    category: 'read',
    kind: 'go',
    pool: 'compute',
    description:
      "Converts the GBFS feeds downloaded for a source into one list per kind, whatever the GBFS version: names are plain text or lists by language, `last_reported` is an RFC 3339 time and a station's position is `lon` and `lat`. It applies no rules: stations without a position, empty ids and the like are written as they are. A feed that is not a GBFS document, or lacks its list, fails the step; a feed the source does not have leaves its list empty.",
    inputs: {
      feeds: {
        type: 'list',
        required: true,
        label: 'Feeds',
        help: 'The feeds found by the find-the-feeds step.',
        description: '`{name, url}` for each feed.',
        suggest: {
          fromOutput: 'feeds',
        },
      },
      snapshots: {
        type: 'list',
        required: true,
        label: 'Downloaded feeds',
        help: 'One downloaded file for each feed, in the same order.',
        description:
          'The downloaded file of each of `feeds`, in the same order: the downloaded-file output of the download that ran once for each feed.',
        suggest: {
          fromOutput: 'snapshot',
        },
      },
    },
    outputs: {
      stations: {
        type: 'file',
        required: true,
        label: 'Stations',
        help: 'One row per station.',
        description:
          'Entity file: the stations of station_information (`station_id`, `name`, `name_it`, `name_de`, `lon`, `lat`, `address`, `region_id`, `capacity`, `is_virtual_station`). A station without a position has no `lon` or `lat`.',
      },
      stats: {
        type: 'object',
        required: true,
        label: 'Counts',
        help: 'How many rows were written for each list.',
      },
    },
    grants: [],
    dryRun: 'same',
  },
]
