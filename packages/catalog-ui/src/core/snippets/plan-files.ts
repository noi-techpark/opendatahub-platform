import { downloadCode } from './download.ts'
import type { Download } from './download.ts'
import { gbfsCode, gbfsFeed } from './gbfs.ts'
import { gtfsRtCode } from './gtfs-rt.ts'
import { isProtobuf } from './gtfs-rt-media.ts'
import type { PlanContext } from './plan-context.ts'
import { buildCode, tryRecipe } from './plan-context.ts'
import { text } from './plan-text.ts'
import type { GetDataPlan, PlanFact, Recipe } from './plan-text.ts'
import { fileStem } from './util.ts'

const authFact = ({ token }: PlanContext): PlanFact => ({
  label: 'authentication',
  value: text(`auth.${token}`),
})

function fileRecipe(
  { d, token }: PlanContext,
  spec: Omit<Download, 'mode' | 'url'>,
): Recipe {
  const download: Download = { url: d.accessURL, mode: token, ...spec }
  return {
    id: 'download',
    title: text('file.title', { file: spec.file }),
    summary: text('file.summary'),
    code: buildCode((language) => downloadCode[language](download)),
  }
}

export function gtfsPlan(context: PlanContext): GetDataPlan {
  const { d, token, links } = context
  return {
    returns: text('gtfs.returns'),
    token,
    facts: [
      { label: 'request', value: `GET ${d.accessURL}` },
      { label: 'paging', value: text('file.paging') },
      { label: 'response', value: 'application/zip' },
      authFact(context),
    ],
    links,
    notes: [text('gtfs.noteSize'), text('gtfs.noteUnzip')],
    recipes: [fileRecipe(context, { file: `${fileStem(d)}.zip` })],
  }
}

export function gtfsRtPlan(context: PlanContext): GetDataPlan {
  const { d, token, links } = context
  const protobuf = isProtobuf(d)
  return {
    returns: text(protobuf ? 'gtfsRt.returnsProtobuf' : 'gtfsRt.returnsJson'),
    token,
    facts: [
      { label: 'request', value: `GET ${d.accessURL}` },
      {
        label: 'format',
        value: text('gtfsRt.format', {
          mediaType: protobuf ? 'application/x-protobuf' : 'application/json',
        }),
      },
      { label: 'paging', value: text('gtfsRt.paging') },
      authFact(context),
    ],
    links,
    notes: [
      text(protobuf ? 'gtfsRt.noteJsonToo' : 'gtfsRt.noteProtobufToo'),
      text('gtfsRt.noteSnapshot'),
      ...(protobuf ? [text('gtfsRt.noteBindings')] : []),
    ],
    recipes: [
      {
        id: 'feed',
        title: text(protobuf ? 'gtfsRt.feedProtobuf' : 'gtfsRt.feedJson'),
        summary: text('gtfsRt.feedSummary'),
        code: buildCode((language) => gtfsRtCode[language](d, token)),
      },
    ],
  }
}

export function siriPlan(context: PlanContext): GetDataPlan {
  const { d, token, links } = context
  return {
    returns: d.standard.entity
      ? text('siri.returnsEntity', { entity: d.standard.entity })
      : text('siri.returns'),
    token,
    facts: [
      { label: 'request', value: `GET ${d.accessURL}` },
      { label: 'paging', value: text('file.paging') },
      { label: 'response', value: 'application/xml' },
      authFact(context),
    ],
    links,
    notes: [
      text('siri.noteSize'),
      ...(/[?&]datasetid=/i.test(d.accessURL)
        ? [text('siri.noteDatasetId')]
        : []),
    ],
    recipes: [fileRecipe(context, { file: `${fileStem(d)}.xml` })],
  }
}

export function netexPlan(context: PlanContext): GetDataPlan {
  const { d, token, links } = context
  return {
    returns: text('netex.returns'),
    token,
    facts: [
      { label: 'request', value: `GET ${d.accessURL}` },
      { label: 'paging', value: text('file.paging') },
      { label: 'response', value: 'application/zip' },
      authFact(context),
    ],
    links,
    notes: [text('netex.noteSize'), text('netex.noteEtag')],
    recipes: [fileRecipe(context, { file: `${fileStem(d)}.zip` })],
  }
}

export function gbfsPlan(context: PlanContext): GetDataPlan {
  const { d, token, links } = context
  return {
    returns: text('gbfs.returns', { feed: gbfsFeed }),
    token,
    facts: [
      { label: 'request', value: text('gbfs.request', { url: d.accessURL }) },
      { label: 'paging', value: text('gbfs.paging') },
      { label: 'response', value: 'application/json' },
      authFact(context),
    ],
    links,
    notes: [text('gbfs.noteFeeds'), text('gbfs.noteTtl')],
    recipes: [
      tryRecipe(context, text('gbfs.trySummary'), { url: d.accessURL }),
      {
        id: 'feed',
        title: text('gbfs.feedTitle', { feed: gbfsFeed }),
        summary: text('gbfs.feedSummary'),
        code: buildCode((language) => gbfsCode[language](d, token)),
      },
    ],
  }
}
