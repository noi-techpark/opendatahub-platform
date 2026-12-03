import { catalogValues, orchestratorValues } from '@opendatahub/api'

export const catalogExamples = {
  listDatasets: {
    items: [
      {
        id: 'parking-stations',
        detail: {
          en: {
            title: 'Parking stations',
            description:
              'Parking facilities in South Tyrol with their capacity and occupancy.',
          },
        },
        hasLanguage: ['en', 'it', 'de'],
        categories: ['mobility'],
        tags: ['parking'],
        owners: [
          { id: 'municipality-of-bolzano', name: 'Municipality of Bolzano' },
          { id: 'municipality-of-merano', name: 'Municipality of Merano' },
        ],
        licenses: ['CC0-1.0'],
        standards: ['opendatahub-timeseries'],
        natures: ['static', 'realtime'],
        access: 'open',
        lifecycle: 'supported',
        distributionCount: 2,
        bbox: [11.13, 46.48, 11.37, 46.68],
        temporal: { start: '2014-03-01T00:00:00Z' },
        modified: '2026-11-20T08:00:00Z',
        shapeCoverage: 0.62,
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies catalogValues.operations['listDatasets']['responses'][200]['content']['application/json'],
  listDatasetFacets: {
    category: [{ value: 'mobility', count: 1 }],
    tag: [{ value: 'parking', count: 1 }],
    license: [{ value: 'CC0-1.0', count: 6 }],
    owner: [
      {
        value: 'municipality-of-bolzano',
        label: 'Municipality of Bolzano',
        count: 2,
      },
      {
        value: 'Car sharing cooperative of Merano',
        label: 'Car sharing cooperative of Merano',
        count: 1,
      },
    ],
    standard: [
      { value: 'opendatahub-timeseries', count: 4 },
      { value: 'gtfs', count: 2 },
    ],
    mediaType: [{ value: 'application/json', count: 6 }],
    nature: [
      { value: 'static', count: 7 },
      { value: 'realtime', count: 5 },
    ],
    access: [
      { value: 'open', count: 5 },
      { value: 'partly', count: 1 },
      { value: 'closed', count: 1 },
    ],
    lifecycle: [
      { value: 'supported', count: 5 },
      { value: 'beta', count: 1 },
    ],
    geospatial: [
      { value: 'true', count: 5 },
      { value: 'false', count: 2 },
    ],
    timeseries: [
      { value: 'free', count: 1 },
      { value: 'occupied', count: 1 },
    ],
  } satisfies catalogValues.operations['listDatasetFacets']['responses'][200]['content']['application/json'],
  getDataset: {
    id: 'parking-stations',
    aliases: ['178ea911-cc54-418e-b42e-52cad18f1ec1'],
    detail: {
      en: {
        title: 'Parking stations',
        description:
          'Parking facilities in South Tyrol with their capacity and occupancy, one distribution per access mode.',
      },
      it: { title: 'Parcheggi' },
      de: { title: 'Parkplätze' },
    },
    hasLanguage: ['en', 'it', 'de'],
    categories: ['mobility'],
    tags: ['parking'],
    owners: [
      { id: 'municipality-of-bolzano', name: 'Municipality of Bolzano' },
      { id: 'municipality-of-merano', name: 'Municipality of Merano' },
    ],
    licenses: ['CC0-1.0'],
    standards: ['opendatahub-timeseries'],
    mediaTypes: ['application/json'],
    natures: ['static', 'realtime'],
    access: 'open',
    lifecycle: 'supported',
    timeseries: ['free', 'occupied'],
    bbox: [11.13, 46.48, 11.37, 46.68],
    temporal: { start: '2014-03-01T00:00:00Z' },
    modified: '2026-11-20T08:00:00Z',
    preview: {
      tiles:
        'http://localhost:8000/tiles/layers/{z}/{x}/{y}.pbf?keys=parking-stations.bolzano.static&operationmode=pointsandtracks&displaytracksonzoomlevel=0',
      layers: ['points'],
      minzoom: 6,
      maxzoom: 18,
    },
    distributions: [
      {
        id: 'parking-stations.bolzano.static',
        datasetId: 'parking-stations',
        title: { en: 'Parking stations, inventory' },
        standard: {
          name: 'opendatahub-timeseries',
          version: 'v2',
          entity: 'ParkingStation',
        },
        mediaType: 'application/json',
        nature: 'static',
        lifecycle: 'supported',
        providers: [
          {
            provider: {
              id: 'municipality-of-bolzano',
              name: 'Municipality of Bolzano',
            },
            technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
            license: 'CC0-1.0',
            closed: false,
          },
        ],
        closed: false,
        accessURL:
          'https://mobility.api.opendatahub.com/v2/flat/ParkingStation',
        health: 'reachable',
      },
      {
        id: 'parking-stations.bolzano.timeseries',
        datasetId: 'parking-stations',
        title: {
          en: 'Parking stations by the Municipality of Bolzano, timeseries',
        },
        standard: {
          name: 'opendatahub-timeseries',
          version: 'v2',
          entity: 'ParkingStation',
        },
        mediaType: 'application/json',
        nature: 'realtime',
        lifecycle: 'supported',
        providers: [
          {
            provider: {
              id: 'municipality-of-bolzano',
              name: 'Municipality of Bolzano',
            },
            technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
            license: 'CC0-1.0',
            closed: false,
          },
        ],
        closed: false,
        accessURL:
          'https://mobility.api.opendatahub.com/v2/flat/ParkingStation/occupied/latest',
        health: 'reachable',
      },
    ],
    dataServices: [
      {
        id: 'opendatahub-timeseries-api',
        title: { en: 'Open Data Hub timeseries API' },
        endpointURL: 'https://mobility.api.opendatahub.com/v2',
        endpointDescription: 'https://mobility.api.opendatahub.com/v2/apispec',
        authentication: 'optional',
        documentation:
          'https://docs.opendatahub.com/use-data/time-series-api/reference/',
      },
    ],
  } satisfies catalogValues.operations['getDataset']['responses'][200]['content']['application/json'],
  putDataset: {
    id: 'parking-stations',
    aliases: ['178ea911-cc54-418e-b42e-52cad18f1ec1'],
    detail: {
      en: {
        title: 'Parking stations',
        description:
          'Parking facilities in South Tyrol with their capacity and occupancy, one distribution per access mode.',
      },
      it: { title: 'Parcheggi' },
      de: { title: 'Parkplätze' },
    },
    hasLanguage: ['en', 'it', 'de'],
    categories: ['mobility'],
    tags: ['parking'],
    owners: [
      { id: 'municipality-of-bolzano', name: 'Municipality of Bolzano' },
      { id: 'municipality-of-merano', name: 'Municipality of Merano' },
    ],
    licenses: ['CC0-1.0'],
    standards: ['opendatahub-timeseries'],
    mediaTypes: ['application/json'],
    natures: ['static', 'realtime'],
    access: 'open',
    lifecycle: 'supported',
    timeseries: ['free', 'occupied'],
    bbox: [11.13, 46.48, 11.37, 46.68],
    temporal: { start: '2014-03-01T00:00:00Z' },
    modified: '2026-11-20T08:00:00Z',
    preview: {
      tiles:
        'http://localhost:8000/tiles/layers/{z}/{x}/{y}.pbf?keys=parking-stations.bolzano.static&operationmode=pointsandtracks&displaytracksonzoomlevel=0',
      layers: ['points'],
      minzoom: 6,
      maxzoom: 18,
    },
    distributions: [
      {
        id: 'parking-stations.bolzano.static',
        datasetId: 'parking-stations',
        title: { en: 'Parking stations, inventory' },
        standard: {
          name: 'opendatahub-timeseries',
          version: 'v2',
          entity: 'ParkingStation',
        },
        mediaType: 'application/json',
        nature: 'static',
        lifecycle: 'supported',
        providers: [
          {
            provider: {
              id: 'municipality-of-bolzano',
              name: 'Municipality of Bolzano',
            },
            technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
            license: 'CC0-1.0',
            closed: false,
          },
        ],
        closed: false,
        accessURL:
          'https://mobility.api.opendatahub.com/v2/flat/ParkingStation',
        health: 'reachable',
      },
      {
        id: 'parking-stations.bolzano.timeseries',
        datasetId: 'parking-stations',
        title: {
          en: 'Parking stations by the Municipality of Bolzano, timeseries',
        },
        standard: {
          name: 'opendatahub-timeseries',
          version: 'v2',
          entity: 'ParkingStation',
        },
        mediaType: 'application/json',
        nature: 'realtime',
        lifecycle: 'supported',
        providers: [
          {
            provider: {
              id: 'municipality-of-bolzano',
              name: 'Municipality of Bolzano',
            },
            technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
            license: 'CC0-1.0',
            closed: false,
          },
        ],
        closed: false,
        accessURL:
          'https://mobility.api.opendatahub.com/v2/flat/ParkingStation/occupied/latest',
        health: 'reachable',
      },
    ],
    dataServices: [
      {
        id: 'opendatahub-timeseries-api',
        title: { en: 'Open Data Hub timeseries API' },
        endpointURL: 'https://mobility.api.opendatahub.com/v2',
        endpointDescription: 'https://mobility.api.opendatahub.com/v2/apispec',
        authentication: 'optional',
        documentation:
          'https://docs.opendatahub.com/use-data/time-series-api/reference/',
      },
    ],
  } satisfies catalogValues.operations['putDataset']['responses'][200]['content']['application/json'],
  listDistributions: {
    items: [
      {
        id: 'parking-stations.bolzano.static',
        datasetId: 'parking-stations',
        title: { en: 'Parking stations, inventory' },
        standard: {
          name: 'opendatahub-timeseries',
          version: 'v2',
          entity: 'ParkingStation',
        },
        mediaType: 'application/json',
        nature: 'static',
        lifecycle: 'supported',
        closed: false,
        providers: [
          {
            provider: {
              id: 'municipality-of-bolzano',
              name: 'Municipality of Bolzano',
            },
            technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
            license: 'CC0-1.0',
            closed: false,
          },
        ],
        accessURL:
          'https://mobility.api.opendatahub.com/v2/flat/ParkingStation',
        health: 'reachable',
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies catalogValues.operations['listDistributions']['responses'][200]['content']['application/json'],
  getDistribution: {
    id: 'parking-stations.bolzano.static',
    datasetId: 'parking-stations',
    detail: {
      en: {
        title: 'Parking stations, inventory',
        description:
          'Parking facilities of every provider with their capacity.',
      },
    },
    hasLanguage: ['en'],
    providers: [
      {
        provider: {
          id: 'municipality-of-bolzano',
          name: 'Municipality of Bolzano',
        },
        technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
        license: 'CC0-1.0',
        closed: false,
      },
      {
        provider: {
          id: 'municipality-of-merano',
          name: 'Municipality of Merano',
        },
        technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
        license: 'CC0-1.0',
        closed: false,
      },
    ],
    standard: {
      name: 'opendatahub-timeseries',
      version: 'v2',
      entity: 'ParkingStation',
    },
    mediaType: 'application/json',
    nature: 'static',
    lifecycle: 'supported',
    accessURL: 'https://mobility.api.opendatahub.com/v2/flat/ParkingStation',
    accessService: 'opendatahub-timeseries-api',
    enhancement: {
      bbox: [11.31, 46.48, 11.37, 46.51],
      recordCount: 32,
      modified: '2026-11-20T08:00:00Z',
      facts: [
        {
          key: 'stations',
          label: { en: 'Stations', it: 'Stazioni', de: 'Stationen' },
          value: 32,
        },
      ],
      preview: {
        tiles:
          'http://localhost:8090/api/tiles/layer/parking-stations.bolzano.static/{z}/{x}/{y}.pbf',
        layers: ['stations'],
        minzoom: 8,
        maxzoom: 18,
      },
      timeseries: [
        {
          name: 'free',
          unit: '',
          description: 'Free parking spaces',
          type: 'Instantaneous',
          period: 300,
        },
        {
          name: 'occupied',
          unit: '',
          description: 'Occupied parking spaces',
          type: 'Instantaneous',
          period: 300,
        },
      ],
    },
    health: 'reachable',
    latestProbe: {
      at: '2026-11-20T08:15:02Z',
      statusCode: 200,
      latencyMs: 184,
    },
  } satisfies catalogValues.operations['getDistribution']['responses'][200]['content']['application/json'],
  putDistribution: {
    id: 'parking-stations.bolzano.static',
    datasetId: 'parking-stations',
    detail: {
      en: {
        title: 'Parking stations, inventory',
        description:
          'Parking facilities of every provider with their capacity.',
      },
    },
    hasLanguage: ['en'],
    providers: [
      {
        provider: {
          id: 'municipality-of-bolzano',
          name: 'Municipality of Bolzano',
        },
        technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
        license: 'CC0-1.0',
        closed: false,
      },
      {
        provider: {
          id: 'municipality-of-merano',
          name: 'Municipality of Merano',
        },
        technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
        license: 'CC0-1.0',
        closed: false,
      },
    ],
    standard: {
      name: 'opendatahub-timeseries',
      version: 'v2',
      entity: 'ParkingStation',
    },
    mediaType: 'application/json',
    nature: 'static',
    lifecycle: 'supported',
    accessURL: 'https://mobility.api.opendatahub.com/v2/flat/ParkingStation',
    accessService: 'opendatahub-timeseries-api',
    enhancement: {
      bbox: [11.31, 46.48, 11.37, 46.51],
      recordCount: 32,
      modified: '2026-11-20T08:00:00Z',
      facts: [
        {
          key: 'stations',
          label: { en: 'Stations', it: 'Stazioni', de: 'Stationen' },
          value: 32,
        },
      ],
      preview: {
        tiles:
          'http://localhost:8090/api/tiles/layer/parking-stations.bolzano.static/{z}/{x}/{y}.pbf',
        layers: ['stations'],
        minzoom: 8,
        maxzoom: 18,
      },
      timeseries: [
        {
          name: 'free',
          unit: '',
          description: 'Free parking spaces',
          type: 'Instantaneous',
          period: 300,
        },
        {
          name: 'occupied',
          unit: '',
          description: 'Occupied parking spaces',
          type: 'Instantaneous',
          period: 300,
        },
      ],
    },
    health: 'reachable',
    latestProbe: {
      at: '2026-11-20T08:15:02Z',
      statusCode: 200,
      latencyMs: 184,
    },
  } satisfies catalogValues.operations['putDistribution']['responses'][200]['content']['application/json'],
  getDistributionSchema: {
    distributionId: 'activities-and-pois.lts',
    topValuesLimit: 100,
    recordCount: 46012,
    fields: [
      {
        path: 'Active',
        type: 'boolean',
        description: 'Whether the record is active.',
        fillPercentage: 100,
        distinctCount: 2,
        topValues: [
          { value: true, count: 41877 },
          { value: false, count: 4135 },
        ],
      },
      {
        path: 'Detail',
        type: 'object',
        fillPercentage: 100,
        distinctCount: 0,
        topValues: [],
        children: [
          {
            path: 'Detail.de.Title',
            type: 'string',
            description: 'Title of the record in German.',
            fillPercentage: 98.7,
            distinctCount: 45210,
            topValues: [{ value: 'Parkplatz', count: 212 }],
          },
        ],
      },
    ],
  } satisfies catalogValues.operations['getDistributionSchema']['responses'][200]['content']['application/json'],
  listDistributionParts: {
    items: [
      {
        key: '2019/2019-06.json.gz',
        period: { from: '2019-06-01', to: '2019-06-30' },
        size: 1843201,
        sha256:
          '3a7bd3e2360a3d29eea436fcfb7e44c735d117c42d1c1835420b6b9942dd4f1b',
        downloadURL:
          'https://opendatahub-served.example.opendatahub.com/archive/e-charging-stations/2019/2019-06.json.gz',
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies catalogValues.operations['listDistributionParts']['responses'][200]['content']['application/json'],
  listTimeseries: {
    items: [
      {
        name: 'free',
        unit: '',
        description: 'Free parking spaces',
        type: 'Instantaneous',
        periods: [60, 300],
        stationTypes: ['ParkingSensor', 'ParkingStation'],
        datasets: 2,
        distributions: 2,
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies catalogValues.operations['listTimeseries']['responses'][200]['content']['application/json'],
  getTimeseries: {
    name: 'free',
    unit: '',
    description: 'Free parking spaces',
    type: 'Instantaneous',
    periods: [60, 300],
    stationTypes: ['ParkingSensor', 'ParkingStation'],
    datasets: 2,
    distributions: [
      {
        id: 'parking-sensors.inventory',
        datasetId: 'parking-sensors',
        title: { en: 'Parking sensors, inventory' },
        stationType: 'ParkingSensor',
        nature: 'static',
        period: 60,
      },
      {
        id: 'parking-stations.bolzano.static',
        datasetId: 'parking-stations',
        title: { en: 'Parking stations, inventory' },
        stationType: 'ParkingStation',
        nature: 'static',
        period: 300,
      },
    ],
  } satisfies catalogValues.operations['getTimeseries']['responses'][200]['content']['application/json'],
  listProviders: {
    items: [
      {
        id: 'municipality-of-bolzano',
        name: 'Municipality of Bolzano',
        description: { en: 'The city of Bolzano, capital of South Tyrol.' },
        website: 'https://www.comune.bolzano.it',
        email: 'info@comune.bolzano.it',
        distributionCount: 4,
        datasetCount: 2,
      },
      {
        id: 'noi-techpark',
        name: 'NOI Techpark',
        website: 'https://noi.bz.it',
        distributionCount: 180,
        datasetCount: 41,
      },
    ],
  } satisfies catalogValues.operations['listProviders']['responses'][200]['content']['application/json'],
  getProvider: {
    id: 'municipality-of-bolzano',
    name: 'Municipality of Bolzano',
    description: {
      en: 'The city of Bolzano, capital of South Tyrol.',
      it: "La città di Bolzano, capoluogo dell'Alto Adige.",
      de: 'Die Stadt Bozen, Hauptstadt Südtirols.',
    },
    profile:
      '<p>The municipality publishes the occupancy of its <strong>parking garages</strong>.</p>',
    website: 'https://www.comune.bolzano.it',
    email: 'info@comune.bolzano.it',
    distributionCount: 4,
    datasetCount: 2,
  } satisfies catalogValues.operations['getProvider']['responses'][200]['content']['application/json'],
  putProvider: {
    id: 'municipality-of-bolzano',
    name: 'Municipality of Bolzano',
    description: {
      en: 'The city of Bolzano, capital of South Tyrol.',
      it: "La città di Bolzano, capoluogo dell'Alto Adige.",
      de: 'Die Stadt Bozen, Hauptstadt Südtirols.',
    },
    profile:
      '<p>The municipality publishes the occupancy of its <strong>parking garages</strong>.</p>',
    website: 'https://www.comune.bolzano.it',
    email: 'info@comune.bolzano.it',
    distributionCount: 4,
    datasetCount: 2,
  } satisfies catalogValues.operations['putProvider']['responses'][200]['content']['application/json'],
  listDataServices: {
    items: [
      {
        id: 'opendatahub-timeseries-api',
        detail: {
          en: {
            title: 'Open Data Hub timeseries API',
            description:
              'Stations and their measurements for mobility and environment data.',
          },
          it: { title: 'API serie temporali Open Data Hub' },
        },
        hasLanguage: ['en', 'it'],
        endpointURL: 'https://mobility.api.opendatahub.com/v2',
        endpointDescription: 'https://mobility.api.opendatahub.com/v2/apispec',
        authentication: 'optional',
        documentation:
          'https://docs.opendatahub.com/use-data/time-series-api/reference/',
        servesDatasets: ['parking-stations', 'e-charging-stations'],
      },
    ],
  } satisfies catalogValues.operations['listDataServices']['responses'][200]['content']['application/json'],
  getDataService: {
    id: 'opendatahub-timeseries-api',
    detail: {
      en: {
        title: 'Open Data Hub timeseries API',
        description:
          'Stations and their measurements for mobility and environment data.',
      },
      it: { title: 'API serie temporali Open Data Hub' },
    },
    hasLanguage: ['en', 'it'],
    endpointURL: 'https://mobility.api.opendatahub.com/v2',
    endpointDescription: 'https://mobility.api.opendatahub.com/v2/apispec',
    authentication: 'optional',
    documentation:
      'https://docs.opendatahub.com/use-data/time-series-api/reference/',
    servesDatasets: ['parking-stations', 'e-charging-stations'],
  } satisfies catalogValues.operations['getDataService']['responses'][200]['content']['application/json'],
  putDataService: {
    id: 'opendatahub-timeseries-api',
    detail: {
      en: {
        title: 'Open Data Hub timeseries API',
        description:
          'Stations and their measurements for mobility and environment data.',
      },
      it: { title: 'API serie temporali Open Data Hub' },
    },
    hasLanguage: ['en', 'it'],
    endpointURL: 'https://mobility.api.opendatahub.com/v2',
    endpointDescription: 'https://mobility.api.opendatahub.com/v2/apispec',
    authentication: 'optional',
    documentation:
      'https://docs.opendatahub.com/use-data/time-series-api/reference/',
    servesDatasets: ['parking-stations', 'e-charging-stations'],
  } satisfies catalogValues.operations['putDataService']['responses'][200]['content']['application/json'],
  listTools: {
    items: [
      {
        id: 'databrowser',
        detail: {
          en: {
            title: 'Open in Databrowser',
            description: 'Browse and filter the records of this distribution.',
          },
        },
        hasLanguage: ['en'],
        icon: 'https://databrowser.opendatahub.com/safari-pinned-tab.svg',
        urlTemplate:
          'https://databrowser.opendatahub.com/catalog/distributions/{distributionId}',
        recordUrlTemplate:
          'https://databrowser.opendatahub.com/catalog/distributions/{distributionId}/records/{recordId}',
        areaUrlTemplate:
          'https://databrowser.opendatahub.com/catalog/distributions/{distributionId}?bbox={bbox}',
        appliesTo: {
          standards: ['opendatahub-content', 'opendatahub-timeseries'],
          natures: ['static'],
        },
      },
    ],
  } satisfies catalogValues.operations['listTools']['responses'][200]['content']['application/json'],
  putTool: {
    id: 'databrowser',
    detail: {
      en: {
        title: 'Open in Databrowser',
        description: 'Browse and filter the records of this distribution.',
      },
    },
    hasLanguage: ['en'],
    icon: 'https://databrowser.opendatahub.com/safari-pinned-tab.svg',
    urlTemplate:
      'https://databrowser.opendatahub.com/catalog/distributions/{distributionId}',
    recordUrlTemplate:
      'https://databrowser.opendatahub.com/catalog/distributions/{distributionId}/records/{recordId}',
    areaUrlTemplate:
      'https://databrowser.opendatahub.com/catalog/distributions/{distributionId}?bbox={bbox}',
    appliesTo: {
      standards: ['opendatahub-content', 'opendatahub-timeseries'],
      natures: ['static'],
    },
  } satisfies catalogValues.operations['putTool']['responses'][200]['content']['application/json'],
  listDistributionEnhancements: {
    items: [
      {
        distributionId: 'parking-stations.bolzano.static',
        pipeline: 'timeseries',
        jobId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        pipelineVersion: '1.4.0+flow.7',
        sourceVersion:
          'sha256:9f2c1e7a4b8d3f6e0a5c2b9d8e7f1a3c4b6d5e8f0a1b2c3d4e5f6a7b8c9d0e1f',
        status: 'ok',
        enhancedAt: '2026-11-20T08:16:40Z',
        bbox: [11.31, 46.48, 11.37, 46.51],
        hull: {
          type: 'Polygon',
          coordinates: [
            [
              [11.31, 46.48],
              [11.37, 46.48],
              [11.37, 46.51],
              [11.31, 46.51],
              [11.31, 46.48],
            ],
          ],
        },
        h3: {
          r7: ['871f8a2f4ffffff', '871f8a2f6ffffff'],
          r5: ['851f8a2bfffffff'],
        },
        recordCount: 32,
        facts: [{ key: 'stations', label: { en: 'Stations' }, value: 32 }],
        preview: {
          tiles:
            'http://localhost:8090/api/tiles/layer/parking-stations.bolzano.static/{z}/{x}/{y}.pbf',
          layers: ['stations'],
          minzoom: 8,
          maxzoom: 18,
        },
      },
    ],
  } satisfies catalogValues.operations['listDistributionEnhancements']['responses'][200]['content']['application/json'],
  listDistributionProbes: {
    items: [
      {
        at: '2026-11-20T08:15:02Z',
        statusCode: 200,
        latencyMs: 184,
        authDetected: false,
        rateLimit: {
          limit: 1000,
          remaining: 997,
          resetAt: '2026-11-20T09:00:00Z',
        },
      },
    ],
  } satisfies catalogValues.operations['listDistributionProbes']['responses'][200]['content']['application/json'],
  getDatasetProjectionStatus: {
    datasetId: 'parking-stations',
    projectedAt: '2026-11-20T08:20:11Z',
    inputHash:
      'sha256:4e1a9c0b7d2f3e5a6c8b9d0e1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c',
    jobId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
  } satisfies catalogValues.operations['getDatasetProjectionStatus']['responses'][200]['content']['application/json'],
  listEnhancements: {
    items: [
      {
        distributionId: 'parking-stations.bolzano.static',
        pipeline: 'timeseries',
        jobId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        pipelineVersion: '1.4.0+flow.7',
        sourceVersion:
          'sha256:9f2c1e7a4b8d3f6e0a5c2b9d8e7f1a3c4b6d5e8f0a1b2c3d4e5f6a7b8c9d0e1f',
        status: 'ok',
        enhancedAt: '2026-11-20T08:16:40Z',
        recordCount: 32,
        facts: [],
        timeseries: [
          {
            name: 'free',
            unit: '',
            description: 'Free parking spaces',
            type: 'Instantaneous',
            period: 300,
          },
        ],
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies catalogValues.operations['listEnhancements']['responses'][200]['content']['application/json'],
  getTimeseriesIndexStatus: {
    projectedAt: '2026-11-20T08:21:05Z',
    inputHash:
      'sha256:7c2e4a1b9d0f3e6a5c8b7d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a',
    jobId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
  } satisfies catalogValues.operations['getTimeseriesIndexStatus']['responses'][200]['content']['application/json'],
}
export const orchestratorExamples = {
  listStepTypes: [
    {
      uses: 'catalog.enhancement',
      title: 'Write the enhancement',
      summary:
        'Saves what the run found out about the distribution so the catalog can show it.',
      category: 'write',
      kind: 'builtin',
      pool: 'builtin',
      description:
        'Saves the results of this flow for the distribution in the catalog.',
      inputs: {
        slice: {
          type: 'string',
          required: true,
          label: 'Kind of data',
          help: 'Which part of the enhancement this flow owns, such as content or timeseries.',
          example: 'content',
        },
        facts: {
          type: 'list',
          required: false,
          label: 'Facts',
          help: 'Counts and descriptions shown on the distribution page.',
          suggest: { fromOutput: 'facts' },
        },
      },
      outputs: {
        written: {
          type: 'boolean',
          required: true,
          label: 'Saved',
          help: 'Whether the result was saved.',
        },
      },
      grants: ['catalog-write'],
      dryRun: 'validate',
    },
  ] satisfies orchestratorValues.operations['listStepTypes']['responses'][200]['content']['application/json'],
  listFlows: [
    {
      name: 'content',
      description:
        'Crawl a content API endpoint, extract record geometry and schema, write the content slice.',
      target: 'distribution',
      activeRevision: 7,
      latestRevision: 8,
      paused: false,
      updatedAt: '2026-11-22T10:12:00Z',
      updatedBy: 'alice',
    },
  ] satisfies orchestratorValues.operations['listFlows']['responses'][200]['content']['application/json'],
  validateFlow: {
    valid: false,
    problems: [
      {
        path: 'steps[2].with.features',
        line: 31,
        message:
          'steps.geometry.outputs.points is not an output of step geometry (outputs are features, stats)',
      },
      { path: 'steps', message: 'cycle: tiles -> write -> tiles' },
    ],
  } satisfies orchestratorValues.operations['validateFlow']['responses'][200]['content']['application/json'],
  getFlow: {
    flow: {
      name: 'probe',
      description: 'Check that a distribution answers.',
      target: 'distribution',
      activeRevision: 2,
      latestRevision: 2,
      paused: false,
      updatedAt: '2026-11-22T10:12:00Z',
      updatedBy: 'alice',
    },
    active: {
      flow: 'probe',
      revision: 2,
      sha256:
        '3f1c9a7e5b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a',
      content:
        'format: 1\nname: probe\ntarget: distribution\nsteps:\n  - id: probe\n    kind: builtin\n    uses: probe.http\n    with: {url: ${distribution.accessURL}}\n',
      message: 'Probe with HEAD first',
      author: 'alice',
      writerKind: 'human',
      createdAt: '2026-11-22T10:12:00Z',
      active: true,
    },
  } satisfies orchestratorValues.operations['getFlow']['responses'][200]['content']['application/json'],
  listFlowRevisions: {
    items: [
      {
        revision: 8,
        sha256:
          '9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
        message: 'Skip tiles for realtime distributions',
        author: 'alice',
        writerKind: 'human',
        createdAt: '2026-11-22T10:12:00Z',
        active: false,
        parentRevision: 7,
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies orchestratorValues.operations['listFlowRevisions']['responses'][200]['content']['application/json'],
  createFlowRevision: {
    flow: 'probe',
    revision: 2,
    sha256: '3f1c9a7e5b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a',
    content:
      'format: 1\nname: probe\ntarget: distribution\nsteps:\n  - id: probe\n    kind: builtin\n    uses: probe.http\n    with: {url: ${distribution.accessURL}}\n',
    message: 'Probe with HEAD first',
    author: 'alice',
    writerKind: 'human',
    createdAt: '2026-11-22T10:12:00Z',
    active: false,
  } satisfies orchestratorValues.operations['createFlowRevision']['responses'][200]['content']['application/json'],
  getFlowRevision: {
    flow: 'content',
    revision: 7,
    sha256: '1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c',
    content: 'format: 1\nname: content\n...',
    message: 'Geometry sources as a parameter',
    author: 'alice',
    writerKind: 'human',
    createdAt: '2026-11-21T16:40:00Z',
    active: true,
    parentRevision: 6,
  } satisfies orchestratorValues.operations['getFlowRevision']['responses'][200]['content']['application/json'],
  diffFlowRevision: {
    from: 7,
    to: 8,
    unified:
      '--- content r7\n+++ content r8\n@@ -30,6 +30,9 @@\n   - id: tiles\n+    when:\n+      field: distribution.nature\n+      notIn: [realtime]\n',
  } satisfies orchestratorValues.operations['diffFlowRevision']['responses'][200]['content']['application/json'],
  activateFlowRevision: {
    name: 'content',
    description:
      'Crawl a content API endpoint, extract record geometry and schema, write the content slice.',
    target: 'distribution',
    activeRevision: 6,
    latestRevision: 8,
    paused: false,
    updatedAt: '2026-11-22T11:00:00Z',
    updatedBy: 'alice',
  } satisfies orchestratorValues.operations['activateFlowRevision']['responses'][200]['content']['application/json'],
  deactivateFlow: {
    name: 'content',
    description:
      'Crawl a content API endpoint, extract record geometry and schema, write the content slice.',
    target: 'distribution',
    latestRevision: 8,
    paused: false,
    updatedAt: '2026-11-22T11:30:00Z',
    updatedBy: 'alice',
  } satisfies orchestratorValues.operations['deactivateFlow']['responses'][200]['content']['application/json'],
  listScripts: [
    {
      name: 'content.geometry',
      language: 'python',
      description: 'One GeoJSONSeq feature per content record position.',
      activeRevision: 4,
      latestRevision: 4,
      usedBy: ['content'],
      updatedAt: '2026-11-22T09:30:00Z',
      updatedBy: 'alice',
    },
  ] satisfies orchestratorValues.operations['listScripts']['responses'][200]['content']['application/json'],
  getScript: {
    script: {
      name: 'content.geometry',
      language: 'python',
      description: 'One GeoJSONSeq feature per content record position.',
      activeRevision: 4,
      latestRevision: 4,
      usedBy: ['content'],
      updatedAt: '2026-11-22T09:30:00Z',
      updatedBy: 'alice',
    },
    active: {
      script: 'content.geometry',
      revision: 4,
      sha256:
        'a243ff2660f1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7',
      language: 'python',
      content:
        '"""One GeoJSONSeq feature per content record position."""\nfrom opendatahub_flow import step\n...',
      message: 'Round to six decimals',
      author: 'alice',
      writerKind: 'human',
      createdAt: '2026-11-22T09:30:00Z',
      active: true,
    },
  } satisfies orchestratorValues.operations['getScript']['responses'][200]['content']['application/json'],
  listScriptRevisions: {
    items: [
      {
        revision: 4,
        sha256:
          'a243ff2660f1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7',
        message: 'Round to six decimals',
        author: 'alice',
        writerKind: 'human',
        createdAt: '2026-11-22T09:30:00Z',
        active: true,
        parentRevision: 3,
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies orchestratorValues.operations['listScriptRevisions']['responses'][200]['content']['application/json'],
  createScriptRevision: {
    script: 'content.geometry',
    revision: 4,
    sha256: 'a243ff2660f1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7',
    language: 'python',
    content: '"""One GeoJSONSeq feature per content record position."""\n...',
    message: 'Round to six decimals',
    author: 'alice',
    writerKind: 'human',
    createdAt: '2026-11-22T09:30:00Z',
    active: false,
    parentRevision: 3,
  } satisfies orchestratorValues.operations['createScriptRevision']['responses'][200]['content']['application/json'],
  getScriptRevision: {
    script: 'content.geometry',
    revision: 3,
    sha256: '1d0857960931a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7',
    language: 'python',
    content: '"""One GeoJSONSeq feature per content record position."""\n...',
    message: 'GpsInfo before Geo',
    author: 'alice',
    writerKind: 'human',
    createdAt: '2026-11-21T15:00:00Z',
    active: false,
    parentRevision: 2,
  } satisfies orchestratorValues.operations['getScriptRevision']['responses'][200]['content']['application/json'],
  diffScriptRevision: {
    from: 3,
    to: 4,
    unified:
      '--- content.geometry r3\n+++ content.geometry r4\n@@ -48,7 +48,7 @@\n-    return {"type": "Point", "coordinates": [lon, lat]}\n+    return {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]}\n',
  } satisfies orchestratorValues.operations['diffScriptRevision']['responses'][200]['content']['application/json'],
  activateScriptRevision: {
    name: 'content.geometry',
    language: 'python',
    description: 'One GeoJSONSeq feature per content record position.',
    activeRevision: 4,
    latestRevision: 4,
    usedBy: ['content'],
    updatedAt: '2026-11-22T09:30:00Z',
    updatedBy: 'alice',
  } satisfies orchestratorValues.operations['activateScriptRevision']['responses'][200]['content']['application/json'],
  listBindings: [
    {
      id: 'rule.content.opendatahub-content.any',
      scope: 'rule',
      flow: 'content',
      match: { standard: 'opendatahub-content' },
      params: {},
      schedule: { everySeconds: 86400 },
      enabled: true,
      version: 1,
      writtenBy: 'alice',
      writerKind: 'human',
      writtenAt: '2026-11-22T08:00:00Z',
      paused: null,
      nextRunAt: '2026-11-23T08:00:00Z',
      lastRun: {
        id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        status: 'succeeded',
        finishedAt: '2026-11-22T08:00:41Z',
        target: 'museums.pois',
      },
    },
  ] satisfies orchestratorValues.operations['listBindings']['responses'][200]['content']['application/json'],
  createBinding: {
    id: 'distribution.content.museums.pois',
    scope: 'distribution',
    flow: 'content',
    distributionId: 'museums.pois',
    params: { sources: ['GpsInfo', 'Geo', 'LatLon'] },
    schedule: { everySeconds: 21600 },
    enabled: true,
    version: 1,
    writtenBy: 'alice',
    writerKind: 'human',
    writtenAt: '2026-11-22T08:00:00Z',
    paused: null,
  } satisfies orchestratorValues.operations['createBinding']['responses'][201]['content']['application/json'],
  pauseBindings: [
    {
      key: 'binding:rule.content.opendatahub-content.static',
      scope: 'binding',
      bindingId: 'rule.content.opendatahub-content.static',
      flow: 'content',
      reason: 'Source migrating to a new host',
      pausedBy: 'bob',
      pausedAt: '2026-11-22T11:00:00Z',
    },
  ] satisfies orchestratorValues.operations['pauseBindings']['responses'][200]['content']['application/json'],
  getBinding: {
    id: 'distribution.content.museums.pois',
    scope: 'distribution',
    flow: 'content',
    distributionId: 'museums.pois',
    params: { sources: ['GpsInfo', 'Geo', 'LatLon'] },
    pinnedRevision: 6,
    scriptPins: { 'content.geometry': 5 },
    schedule: { everySeconds: 21600 },
    enabled: true,
    version: 3,
    writtenBy: 'alice',
    writerKind: 'human',
    writtenAt: '2026-11-22T08:00:00Z',
    paused: null,
    nextRunAt: '2026-11-22T18:00:00Z',
    lastRun: {
      id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
      status: 'succeeded',
      finishedAt: '2026-11-22T12:00:41Z',
      target: 'museums.pois',
    },
  } satisfies orchestratorValues.operations['getBinding']['responses'][200]['content']['application/json'],
  replaceBinding: {
    id: 'distribution.content.museums.pois',
    scope: 'distribution',
    flow: 'content',
    distributionId: 'museums.pois',
    params: { sources: ['GpsInfo', 'Geo', 'LatLon'] },
    pinnedRevision: 6,
    schedule: { everySeconds: 21600 },
    enabled: true,
    version: 3,
    writtenBy: 'alice',
    writerKind: 'human',
    writtenAt: '2026-11-22T08:00:00Z',
    paused: null,
  } satisfies orchestratorValues.operations['replaceBinding']['responses'][200]['content']['application/json'],
  setBindingSchedule: {
    id: 'distribution.content.museums.pois',
    scope: 'distribution',
    flow: 'content',
    distributionId: 'museums.pois',
    params: {},
    schedule: { everySeconds: 3600 },
    enabled: true,
    version: 4,
    writtenBy: 'bob',
    writerKind: 'human',
    writtenAt: '2026-11-22T12:00:00Z',
  } satisfies orchestratorValues.operations['setBindingSchedule']['responses'][200]['content']['application/json'],
  overrideBinding: {
    id: 'distribution.content.museums.pois',
    scope: 'distribution',
    flow: 'content',
    distributionId: 'museums.pois',
    params: {},
    schedule: { everySeconds: 86400 },
    enabled: true,
    version: 1,
    writtenBy: 'bob',
    writerKind: 'human',
    writtenAt: '2026-11-22T11:00:00Z',
    paused: null,
  } satisfies orchestratorValues.operations['overrideBinding']['responses'][200]['content']['application/json'],
  listBindingHistory: [
    {
      at: '2026-11-22T12:00:00Z',
      writer: 'bob',
      writerKind: 'human',
      action: 'schedule',
      before: { schedule: { everySeconds: 21600 } },
      after: { schedule: { everySeconds: 3600 } },
    },
  ] satisfies orchestratorValues.operations['listBindingHistory']['responses'][200]['content']['application/json'],
  listDistributionFlows: {
    distributionId: 'museums.pois',
    standard: 'opendatahub-content',
    nature: 'static',
    lifecycle: 'supported',
    flows: [
      {
        flow: 'content',
        revision: 6,
        pinned: true,
        scriptRevisions: { 'content.geometry': 5 },
        params: { pageSize: 200, sources: ['GpsInfo', 'Geo', 'LatLon'] },
        schedule: { everySeconds: 21600 },
        bindingIds: [
          'rule.content.opendatahub-content.static',
          'distribution.content.museums.pois',
        ],
        winningBindingId: 'distribution.content.museums.pois',
        nextRunAt: '2026-11-22T18:00:00Z',
        lastRun: {
          id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
          status: 'succeeded',
          finishedAt: '2026-11-22T12:00:41Z',
        },
      },
      {
        flow: 'probe',
        revision: 2,
        pinned: false,
        params: {},
        schedule: { everySeconds: 900 },
        bindingIds: ['rule.probe.any.any'],
        winningBindingId: 'rule.probe.any.any',
        pausedBindingIds: ['rule.probe.any.any'],
        nextRunAt: '2026-11-22T12:15:00Z',
        pausedBy: 'binding:rule.probe.any.any',
      },
      {
        flow: 'gtfs',
        revision: 3,
        pinned: false,
        params: {},
        bindingIds: ['distribution.gtfs.museums.pois'],
        winningBindingId: 'distribution.gtfs.museums.pois',
        error: 'flow gtfs: param feedUrl is required and has no default',
      },
    ],
  } satisfies orchestratorValues.operations['listDistributionFlows']['responses'][200]['content']['application/json'],
  listAllDistributionFlows: {
    items: [
      {
        distributionId: 'museums.pois',
        standard: 'opendatahub-content',
        nature: 'static',
        lifecycle: 'supported',
        flows: [
          {
            flow: 'content',
            revision: 6,
            pinned: false,
            params: { pageSize: 200 },
            schedule: { everySeconds: 21600 },
            bindingIds: ['rule.content.opendatahub-content.static'],
            winningBindingId: 'rule.content.opendatahub-content.static',
            nextRunAt: '2026-11-22T18:00:00Z',
          },
        ],
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies orchestratorValues.operations['listAllDistributionFlows']['responses'][200]['content']['application/json'],
  listPauses: [
    {
      key: 'binding:rule.content.opendatahub-content.static',
      scope: 'binding',
      bindingId: 'rule.content.opendatahub-content.static',
      flow: 'content',
      reason: 'Source migrating to a new host',
      pausedBy: 'bob',
      pausedAt: '2026-11-22T11:00:00Z',
    },
  ] satisfies orchestratorValues.operations['listPauses']['responses'][200]['content']['application/json'],
  pause: {
    key: 'binding:rule.content.opendatahub-content.static',
    scope: 'binding',
    bindingId: 'rule.content.opendatahub-content.static',
    flow: 'content',
    reason: 'Source migrating to a new host',
    pausedBy: 'bob',
    pausedAt: '2026-11-22T11:00:00Z',
  } satisfies orchestratorValues.operations['pause']['responses'][200]['content']['application/json'],
  listFlowRuns: {
    items: [
      {
        id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        flow: 'content',
        revision: 7,
        distributionId: 'museums.pois',
        trigger: 'schedule',
        mode: 'normal',
        status: 'failed',
        dismissed: false,
        force: false,
        params: { pageSize: 200, sources: ['GpsInfo', 'Geo', 'LatLon'] },
        failedStep: 'write',
        error: {
          kind: 'retryable',
          message:
            'PUT http://metadata-api:8080/v1/distributions/museums.pois/enhancements/content: 503 Service Unavailable',
        },
        traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
        queuedAt: '2026-11-22T12:00:00Z',
        outputsExpired: false,
        startedAt: '2026-11-22T12:00:01Z',
        finishedAt: '2026-11-22T12:03:10Z',
        steps: [
          { stepId: 'fetch', status: 'succeeded', attempts: 1 },
          { stepId: 'write', status: 'failed', attempts: 3 },
        ],
      },
    ],
    total: 1,
    totalPages: 1,
    pagenumber: 1,
    pagesize: 50,
  } satisfies orchestratorValues.operations['listFlowRuns']['responses'][200]['content']['application/json'],
  createFlowRun: {
    id: '0193a4c9-1f20-7c55-8e0a-3b6d2c1f9e44',
    flow: 'content',
    revision: 7,
    distributionId: 'museums.pois',
    trigger: 'manual',
    mode: 'normal',
    requestedBy: 'bob',
    status: 'queued',
    dismissed: false,
    force: true,
    params: { pageSize: 50, sources: ['GpsInfo', 'Geo', 'LatLon'] },
    traceId: '0af7651916cd43dd8448eb211c80319c',
    queuedAt: '2026-11-22T12:05:00Z',
    outputsExpired: false,
    steps: [{ stepId: 'fetch', status: 'pending', attempts: 0 }],
  } satisfies orchestratorValues.operations['createFlowRun']['responses'][202]['content']['application/json'],
  createTestRun: {
    id: '0193a4d0-3a10-7e21-9b11-2c4d6e8f0a12',
    flow: 'content',
    revision: 7,
    distributionId: 'museums.pois',
    trigger: 'test',
    mode: 'dry-run',
    requestedBy: 'alice',
    status: 'queued',
    dismissed: false,
    force: true,
    params: { pageSize: 200, sources: ['Geo', 'GpsInfo', 'LatLon'] },
    draft: true,
    reuseFrom: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    traceId: '5c1f7e9a2b4d6f8a0c2e4b6d8f0a1c3e',
    queuedAt: '2026-11-22T12:10:00Z',
    outputsExpired: false,
    steps: [
      { stepId: 'fetch', status: 'pending', attempts: 0 },
      { stepId: 'geometry', status: 'pending', attempts: 0 },
    ],
  } satisfies orchestratorValues.operations['createTestRun']['responses'][202]['content']['application/json'],
  getFlowRun: {
    run: {
      id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
      flow: 'content',
      revision: 7,
      distributionId: 'museums.pois',
      trigger: 'schedule',
      mode: 'normal',
      status: 'running',
      dismissed: false,
      force: false,
      params: { pageSize: 200, sources: ['GpsInfo', 'Geo', 'LatLon'] },
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      queuedAt: '2026-11-22T12:00:00Z',
      outputsExpired: false,
      startedAt: '2026-11-22T12:00:01Z',
      outputsExpireAt: '2026-12-06T12:00:00Z',
      steps: [
        { stepId: 'fetch', status: 'succeeded', attempts: 0 },
        { stepId: 'geometry', status: 'running', attempts: 1 },
      ],
    },
    stepRuns: [
      {
        stepId: 'fetch',
        kind: 'builtin',
        uses: 'fetch.crawl',
        status: 'succeeded',
        attempt: 0,
        maxAttempts: 3,
        finally: false,
        reusedFrom: {
          runId: '0193a4b0-5c2d-7a10-8e21-3f4a5b6c7d8e',
          stepRunId: '0193a4b0-6000-7a10-8e21-3f4a5b6c7d90',
        },
        finishedAt: '2026-11-22T12:00:01Z',
      },
      {
        stepId: 'geometry',
        kind: 'script',
        uses: 'content.geometry',
        scriptRevision: 4,
        status: 'running',
        attempt: 1,
        maxAttempts: 1,
        finally: false,
        spanId: '53995c3f42cd8ad8',
        startedAt: '2026-11-22T12:00:03Z',
        progress: {
          done: 320,
          total: 513,
          message: 'records',
          at: '2026-11-22T12:00:04Z',
        },
      },
    ],
    graph: { edges: [{ from: 'fetch', to: 'geometry', via: 'records' }] },
  } satisfies orchestratorValues.operations['getFlowRun']['responses'][200]['content']['application/json'],
  retryFlowRun: {
    id: '0193a4e1-0a20-7c11-9d31-4e5f6a7b8c9d',
    flow: 'content',
    revision: 7,
    distributionId: 'museums.pois',
    trigger: 'retry',
    reuseFrom: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    rerunSteps: ['geometry', 'summary', 'tiles'],
    mode: 'normal',
    requestedBy: 'bob',
    status: 'queued',
    dismissed: false,
    force: false,
    params: { pageSize: 200, sources: ['GpsInfo', 'Geo', 'LatLon'] },
    traceId: '7e3b9a1c5d2f4e6a8b0c1d3e5f7a9b2c',
    queuedAt: '2026-11-22T12:20:00Z',
    outputsExpired: false,
    steps: [
      { stepId: 'fetch', status: 'pending', attempts: 0 },
      { stepId: 'geometry', status: 'pending', attempts: 0 },
    ],
  } satisfies orchestratorValues.operations['retryFlowRun']['responses'][202]['content']['application/json'],
  cancelFlowRun: {
    id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    flow: 'content',
    revision: 7,
    distributionId: 'museums.pois',
    trigger: 'schedule',
    mode: 'normal',
    status: 'running',
    cancelRequestedBy: 'bob',
    dismissed: false,
    force: false,
    params: {},
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    queuedAt: '2026-11-22T12:00:00Z',
    outputsExpired: false,
    steps: [],
  } satisfies orchestratorValues.operations['cancelFlowRun']['responses'][202]['content']['application/json'],
  dismissFlowRun: {
    id: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    flow: 'content',
    revision: 7,
    distributionId: 'museums.pois',
    trigger: 'schedule',
    mode: 'normal',
    status: 'failed',
    dismissed: true,
    dismissedBy: 'bob',
    dismissedAt: '2026-11-22T13:00:00Z',
    dismissReason: 'Upstream outage, fixed by the next scheduled run',
    force: false,
    params: {},
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    queuedAt: '2026-11-22T12:00:00Z',
    outputsExpired: false,
    steps: [],
  } satisfies orchestratorValues.operations['dismissFlowRun']['responses'][200]['content']['application/json'],
  compareFlowRun: {
    runId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    againstRunId: '0193a3f0-1111-7aaa-8bbb-0c1d2e3f4a5b',
    steps: [
      {
        stepId: 'geometry',
        status: 'failed',
        againstStatus: 'succeeded',
        outputs: [
          {
            name: 'stats',
            change: 'changed',
            patch: [{ op: 'replace', path: '/none', value: 513 }],
          },
          {
            name: 'features',
            change: 'changed',
            before: {
              size: 811042,
              lines: 514,
              sha256:
                '5e8f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f',
            },
            after: {
              size: 0,
              lines: 0,
              sha256:
                'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
            },
          },
        ],
      },
    ],
  } satisfies orchestratorValues.operations['compareFlowRun']['responses'][200]['content']['application/json'],
  getStepIO: {
    runId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    stepId: 'geometry',
    attempt: 1,
    inputs: {
      records: {
        type: 'file',
        file: {
          name: 'records.ndjson',
          size: 7461120,
          sha256:
            '2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d',
          mediaType: 'application/x-ndjson',
          lines: 513,
          sampleURL:
            '/orchestrator/flow-runs/0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07/steps/fetch/files/records?sample=20',
        },
      },
      sources: { type: 'list', value: ['GpsInfo', 'Geo', 'LatLon'] },
    },
    outputs: {
      stats: { type: 'object', value: { GpsInfo: 513, Geo: 0, none: 0 } },
      features: {
        type: 'file',
        file: {
          name: 'features.geojsonseq',
          size: 811042,
          sha256:
            '5e8f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f',
          mediaType: 'application/geo+json-seq',
          lines: 514,
          sampleURL:
            '/orchestrator/flow-runs/0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07/steps/geometry/files/features?sample=20',
        },
      },
    },
  } satisfies orchestratorValues.operations['getStepIO']['responses'][200]['content']['application/json'],
  getStepFile:
    '{"type":"Feature","geometry":{"type":"Point","coordinates":[11.354,46.498]},"properties":{"layer":"points"}}\n' satisfies orchestratorValues.operations['getStepFile']['responses'][200]['content']['text/plain'],
  getStepLogs: {
    items: [
      {
        seq: 41,
        at: '2026-11-22T12:00:03.512Z',
        runId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        stepId: 'geometry',
        attempt: 1,
        level: 'warn',
        source: 'script',
        message: 'record has no position',
        fields: { record: 'smgpoi12345' },
        traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
        spanId: '53995c3f42cd8ad8',
      },
    ],
    nextAfter: 41,
  } satisfies orchestratorValues.operations['getStepLogs']['responses'][200]['content']['application/json'],
  streamRunLogs:
    'id: 41\nevent: log\ndata: {"seq":41,"at":"2026-11-22T12:00:03.512Z","runId":"0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07","stepId":"geometry","attempt":1,"level":"warn","source":"script","message":"record has no position"}\n\nevent: progress\ndata: {"stepId":"geometry","progress":{"done":320,"total":513,"message":"records","at":"2026-11-22T12:00:04Z"}}\n' satisfies orchestratorValues.operations['streamRunLogs']['responses'][200]['content']['text/event-stream'],
  searchLogs: {
    items: [
      {
        seq: 41,
        at: '2026-11-22T12:00:03.512Z',
        runId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        stepId: 'geometry',
        attempt: 1,
        level: 'warn',
        source: 'script',
        message: 'record has no position',
        distributionId: 'museums.pois',
        flow: 'content',
        traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
        spanId: '53995c3f42cd8ad8',
      },
    ],
    nextCursor: 'eyJhdCI6IjIwMjYtMTEtMjJUMTI6MDA6MDMuNTEyWiIsInNlcSI6NDF9',
  } satisfies orchestratorValues.operations['searchLogs']['responses'][200]['content']['application/json'],
  exportBundle: {
    format: 1,
    exportedAt: '2026-11-22T13:00:00Z',
    flows: [
      {
        name: 'probe',
        revision: 2,
        content:
          'format: 1\nname: probe\ntarget: distribution\nsteps:\n  - id: probe\n    kind: builtin\n    uses: probe.http\n    with: {url: ${distribution.accessURL}}\n',
      },
    ],
    scripts: [
      {
        name: 'content.geometry',
        language: 'python',
        revision: 4,
        content: 'from opendatahub_flow import step\n...',
      },
    ],
    bindings: [
      {
        scope: 'rule',
        flow: 'probe',
        params: {},
        schedule: { everySeconds: 900 },
        enabled: true,
      },
    ],
  } satisfies orchestratorValues.operations['exportBundle']['responses'][200]['content']['application/json'],
  getEngineQueues: {
    generatedAt: '2026-12-01T10:15:00Z',
    flows: [
      {
        flow: 'probe',
        description:
          'Probe the access URL of a distribution and record its health.',
        current: true,
        cap: 12,
        revisions: [3],
        running: 12,
        queued: 219,
        oldestQueuedAt: '2026-12-01T10:08:30Z',
        oldestQueuedSeconds: 390,
        state: 'backlog',
        endedLast15Minutes: 342,
        endedLastHour: 1370,
        failedLastHour: 4,
        averageWaitSeconds: 390.2,
        averageDurationSeconds: 21.4,
      },
      {
        flow: 'content',
        description:
          'Crawl a content API endpoint, extract record geometry and schema, write the content slice.',
        current: true,
        cap: 4,
        revisions: [7],
        running: 1,
        queued: 0,
        state: 'running',
        endedLast15Minutes: 2,
        endedLastHour: 9,
        failedLastHour: 0,
        averageWaitSeconds: 0.4,
        averageDurationSeconds: 48.9,
      },
    ],
    totals: {
      running: 13,
      queued: 219,
      capacity: 16,
      oldestQueuedAt: '2026-12-01T10:08:30Z',
      oldestQueuedSeconds: 390,
      endedLast15Minutes: 344,
      endedLastHour: 1379,
      failedLastHour: 4,
    },
    stepPools: [
      {
        pool: 'builtin',
        label: 'Builtin steps (I/O and writes)',
        queue: 'catalog.engine.steps.builtin',
        queued: 3,
        running: 20,
        oldestQueuedAt: '2026-12-01T10:14:58Z',
        oldestQueuedSeconds: 2,
      },
      {
        pool: 'compute',
        label: 'Go steps (compute)',
        queue: 'catalog.engine.steps.compute',
        queued: 0,
        running: 1,
      },
      {
        pool: 'script',
        label: 'Scripts',
        queue: 'catalog.engine.steps.script',
        queued: 0,
        running: 0,
      },
    ],
    databasePools: [
      {
        pool: 'engine',
        label: 'Background work (runner, scheduler, sweeps)',
        acquired: 6,
        idle: 0,
        max: 6,
        waitedAcquires: 15230,
        acquireWaitSeconds: 812.5,
      },
      {
        pool: 'api',
        label: 'HTTP handlers',
        acquired: 1,
        idle: 3,
        max: 4,
        waitedAcquires: 2,
        acquireWaitSeconds: 0.1,
      },
    ],
  } satisfies orchestratorValues.operations['getEngineQueues']['responses'][200]['content']['application/json'],
  importBundle: {
    dryRun: false,
    skipped: false,
    flows: [{ name: 'probe', action: 'created', revision: 1, activated: true }],
    scripts: [],
    bindings: [],
  } satisfies orchestratorValues.operations['importBundle']['responses'][200]['content']['application/json'],
}
