<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useMe } from '@opendatahub/identity/vue'
import { useNameForm } from '../../composables/use-name-form.ts'
import { panelClass } from '../../ui/classes.ts'
import AccountField from './AccountField.vue'

const { t } = useMessages()
const me = useMe()
const form = useNameForm()
</script>

<template>
  <section :class="[panelClass, 'flex flex-col gap-4']" aria-labelledby="name">
    <h2 id="name" class="text-body-lg font-bold">
      {{ t('console.profile.details.title') }}
    </h2>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="form.submit">
      <div class="grid gap-4 sm:grid-cols-2">
        <AccountField
          v-model="form.firstName.value"
          :label="t('console.profile.details.firstName')"
          autocomplete="given-name"
          :maxlength="100"
        />
        <AccountField
          v-model="form.lastName.value"
          :label="t('console.profile.details.lastName')"
          autocomplete="family-name"
          :maxlength="100"
        />
      </div>
      <Alert v-if="form.error.value" tone="danger">{{
        t(form.error.value)
      }}</Alert>
      <Alert v-else-if="form.saved.value" tone="success">{{
        t('console.profile.details.saved')
      }}</Alert>
      <div>
        <Button
          type="submit"
          variant="primary"
          :disabled="!form.dirty.value || me.data.value === null"
          :loading="form.submitting.value"
        >
          {{ t('console.profile.details.save') }}
        </Button>
      </div>
    </form>
  </section>
</template>
