import type { MessageKey } from '@opendatahub/i18n'
import type { StatusTone } from 'opendatahub-vue-design'
import type { ChangelogState } from '../api/types.ts'

const area = 'backoffice.changelog'

export const stateKeys: Record<ChangelogState, MessageKey> = {
  draft: `${area}.states.draft`,
  scheduled: `${area}.states.scheduled`,
  published: `${area}.states.published`,
}

export const stateTones: Record<ChangelogState, StatusTone> = {
  draft: 'muted',
  scheduled: 'warning',
  published: 'success',
}
