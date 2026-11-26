import { gtfsRtJsonCode } from './gtfs-rt-json.ts'
import { isProtobuf } from './gtfs-rt-media.ts'
import { gtfsRtProtobufCode } from './gtfs-rt-protobuf.ts'
import type { Language, SnippetCode, Target, TokenMode } from './types.ts'

export const gtfsRtCode: Record<
  Language,
  (d: Target, mode: TokenMode) => SnippetCode
> = {
  curl: (d, mode) =>
    (isProtobuf(d) ? gtfsRtProtobufCode : gtfsRtJsonCode).curl(d, mode),
  python: (d, mode) =>
    (isProtobuf(d) ? gtfsRtProtobufCode : gtfsRtJsonCode).python(d, mode),
  javascript: (d, mode) =>
    (isProtobuf(d) ? gtfsRtProtobufCode : gtfsRtJsonCode).javascript(d, mode),
  go: (d, mode) =>
    (isProtobuf(d) ? gtfsRtProtobufCode : gtfsRtJsonCode).go(d, mode),
  java: (d, mode) =>
    (isProtobuf(d) ? gtfsRtProtobufCode : gtfsRtJsonCode).java(d, mode),
}
