import type { MessageKey } from '@opendatahub/i18n'
import type { EditMessage } from './message.ts'

type FlowdocName = MessageKey extends infer K
  ? K extends `backoffice.pipelines.flowdoc.${infer Name}`
    ? Name
    : never
  : never

export function flowSay(
  name: FlowdocName,
  params?: EditMessage['params'],
): EditMessage {
  return { key: `backoffice.pipelines.flowdoc.${name}` as MessageKey, params }
}
