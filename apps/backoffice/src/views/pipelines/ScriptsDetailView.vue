<script setup lang="ts">
import { Alert, Button, Panel } from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import { useScript } from '../../composables/use-engine.ts'
import ListPage from '../../components/ListPage.vue'
import CodeView from '../../components/pipelines/bindings/CodeView.vue'
import RevisionHistory from '../../components/pipelines/bindings/RevisionHistory.vue'
import { useTimes } from '../../components/pipelines/bindings/times.ts'
import QueryState from '../../components/QueryState.vue'
import {
  revisionSelection,
  revisionsUrl,
  selectedRevision,
} from './revisions.url.ts'

const { can } = useRoles()
const { t } = useMessages()
const { when } = useTimes()

const route = useRoute()
const url = useUrlState(revisionsUrl, { router: useRouter() })
const revision = computed(() => selectedRevision(url.state.value))
const name = computed(() => String(route.params.script))
const detail = useScript(name)
const script = computed(() => detail.data.value?.script)
const active = computed(() => detail.data.value?.active)
const canAuthor = computed(() => can('pipeline-author'))
</script>

<template>
  <ListPage
    :title="name"
    :description="
      script?.description ??
      t('backoffice.pipelines.scriptList.detail.fallback')
    "
  >
    <template v-if="canAuthor" #actions>
      <Button
        variant="primary"
        :href="`/catalog/pipelines/scripts/${encodeURIComponent(name)}/edit`"
      >
        {{ t('backoffice.pipelines.scriptList.detail.edit') }}
      </Button>
    </template>
    <QueryState
      :loading="detail.isPending.value"
      :error="detail.error.value"
      @retry="detail.refetch()"
    >
      <template v-if="script && active">
        <Alert v-if="!canAuthor" tone="info">
          {{ t('backoffice.pipelines.scriptList.detail.readOnly') }}
        </Alert>
        <Panel>
          <dl class="grid gap-x-6 gap-y-2 md:grid-cols-[12rem_1fr]">
            <dt class="font-bold">
              {{ t('backoffice.pipelines.scriptList.columns.language') }}
            </dt>
            <dd>{{ script.language }}</dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.scriptList.columns.revision') }}
            </dt>
            <dd>
              <template v-if="script.activeRevision !== undefined">
                <span class="font-mono">r{{ script.activeRevision }}</span>
                {{ t('backoffice.pipelines.flowDetail.activeComma') }}
              </template>
              <template v-else>
                {{ t('backoffice.pipelines.scriptList.detail.noneComma') }}
              </template>
              <span class="font-mono">r{{ script.latestRevision }}</span>
              {{ t('backoffice.pipelines.flowDetail.newest') }}
            </dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.flowDetail.lastChange') }}
            </dt>
            <dd>{{ script.updatedBy }}, {{ when(script.updatedAt) }}</dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.scriptList.columns.usedBy') }}
            </dt>
            <dd>
              <span v-if="!script.usedBy.length" class="text-ink-muted">
                {{ t('backoffice.pipelines.scriptList.noFlow') }}
              </span>
              <ul v-else>
                <li v-for="flow in script.usedBy" :key="flow">
                  <RouterLink
                    :to="`/catalog/pipelines/flows/${encodeURIComponent(flow)}`"
                    class="font-mono underline"
                  >
                    {{ flow }}
                  </RouterLink>
                </li>
              </ul>
            </dd>
          </dl>
        </Panel>

        <section aria-labelledby="active-heading" class="flex flex-col gap-2">
          <h2 id="active-heading" class="text-title-sm font-bold">
            {{
              t('backoffice.pipelines.flowDetail.activeRevision', {
                revision: active.revision,
              })
            }}
          </h2>
          <p class="text-body-sm text-ink-muted">
            {{
              t('backoffice.pipelines.flowDetail.activeMeta', {
                message: active.message,
                author: active.author,
                at: when(active.createdAt),
              })
            }}
          </p>
          <CodeView
            :text="active.content"
            :label="
              t('backoffice.pipelines.revisions.sourceOf', {
                revision: active.revision,
              })
            "
          />
        </section>

        <section aria-labelledby="history-heading" class="flex flex-col gap-2">
          <h2 id="history-heading" class="text-title-sm font-bold">
            {{ t('backoffice.pipelines.flowDetail.revisions') }}
          </h2>
          <RevisionHistory
            kind="scripts"
            :name="name"
            :selected="revision"
            :mode="url.state.value.panel"
            :against="url.state.value.against"
            :page="url.state.value.page"
            @update:page="url.set({ page: $event })"
            @clamp="url.set({ page: $event }, { history: 'replace' })"
            @show="
              (number, panel) =>
                url.set({
                  sel: revisionSelection(number),
                  panel,
                  against: undefined,
                })
            "
            @update:against="url.set({ against: $event })"
          />
        </section>
      </template>
    </QueryState>
  </ListPage>
</template>
