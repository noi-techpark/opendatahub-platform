<script setup lang="ts">
import { Alert, Button, Panel, StatusIndicator } from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import { loadFlow } from '../../flowdoc/index.ts'
import { useFlow } from '../../composables/use-engine.ts'
import ListPage from '../../components/ListPage.vue'
import { scriptsUsed } from '../../components/pipelines/testrun/requests.ts'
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
const name = computed(() => String(route.params.flow))
const canAuthor = computed(() => can('pipeline-author'))
const detail = useFlow(name)
const flow = computed(() => detail.data.value?.flow)
const active = computed(() => detail.data.value?.active)
const scripts = computed(() =>
  active.value ? scriptsUsed(loadFlow(active.value.content)) : [],
)
</script>

<template>
  <ListPage
    :title="name"
    :description="
      flow?.description ?? t('backoffice.pipelines.flowDetail.fallback')
    "
  >
    <template v-if="canAuthor" #actions>
      <Button
        variant="primary"
        :href="`/catalog/pipelines/flows/${encodeURIComponent(name)}/edit`"
      >
        {{ t('backoffice.pipelines.flowDetail.edit') }}
      </Button>
    </template>
    <QueryState
      :loading="detail.isPending.value"
      :error="detail.error.value"
      @retry="detail.refetch()"
    >
      <template v-if="flow && active">
        <Alert v-if="!canAuthor" tone="info">
          {{ t('backoffice.pipelines.flowDetail.readOnly') }}
        </Alert>
        <Panel>
          <dl class="grid gap-x-6 gap-y-2 md:grid-cols-[12rem_1fr]">
            <dt class="font-bold">
              {{ t('backoffice.pipelines.flowDetail.target') }}
            </dt>
            <dd>
              {{ t(`backoffice.pipelines.flows.item.target.${flow.target}`) }}
            </dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.flowDetail.revision') }}
            </dt>
            <dd class="flex flex-wrap items-center gap-2">
              <span>
                <template v-if="flow.activeRevision !== undefined">
                  <span class="font-mono">r{{ flow.activeRevision }}</span>
                  {{ t('backoffice.pipelines.flowDetail.activeComma') }}
                </template>
                <template v-else>
                  {{ t('backoffice.pipelines.flowDetail.noneComma') }}
                </template>
                <span class="font-mono">r{{ flow.latestRevision }}</span>
                {{ t('backoffice.pipelines.flowDetail.newest') }}
              </span>
              <StatusIndicator v-if="flow.paused" tone="warning">
                {{ t('backoffice.pipelines.pause.paused') }}
              </StatusIndicator>
            </dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.flowDetail.lastChange') }}
            </dt>
            <dd>{{ flow.updatedBy }}, {{ when(flow.updatedAt) }}</dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.flowDetail.scripts') }}
            </dt>
            <dd>
              <span v-if="!scripts.length" class="text-ink-muted">
                {{ t('backoffice.pipelines.words.none') }}
              </span>
              <ul v-else>
                <li v-for="script in scripts" :key="script.name">
                  <RouterLink
                    :to="`/catalog/pipelines/scripts/${encodeURIComponent(script.name)}`"
                    class="font-mono underline"
                  >
                    {{ script.name }}
                  </RouterLink>
                  <template v-if="script.pinned !== undefined">
                    {{ t('backoffice.pipelines.flowDetail.pinnedAt') }}
                    <span class="font-mono">r{{ script.pinned }}</span>
                  </template>
                  <template v-else>
                    {{ t('backoffice.pipelines.flowDetail.follows') }}
                  </template>
                </li>
              </ul>
            </dd>
            <dt class="font-bold">
              {{ t('backoffice.pipelines.flowDetail.bindings') }}
            </dt>
            <dd>
              <RouterLink
                class="underline"
                :to="{
                  path: '/catalog/pipelines/bindings',
                  query: { flow: flow.name },
                }"
              >
                {{
                  t('backoffice.pipelines.flowDetail.bindingsOf', {
                    flow: flow.name,
                  })
                }}
              </RouterLink>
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
              t('backoffice.pipelines.flowDetail.yamlOf', {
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
            kind="flows"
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
