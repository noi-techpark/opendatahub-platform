<script setup lang="ts">
import { SiteFooter, type FooterGroup } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { mailtoHref } from '@opendatahub/ui-shell'
import { computed } from 'vue'
import { useAppConfig } from '../composables/use-app-config.ts'

const { t } = useMessages()
const config = useAppConfig()

const groups = computed<FooterGroup[]>(() => [
  {
    title: t('discovery.footer.platform'),
    links: [
      { label: t('discovery.footer.collections'), href: '/' },
      { label: t('discovery.footer.changelog'), href: '/changelog' },
      {
        label: t('discovery.footer.apiDocs'),
        href: config.docsUrl,
        external: true,
      },
    ],
  },
  {
    title: t('discovery.footer.tools'),
    links: [
      {
        label: t('discovery.footer.console'),
        href: config.appUrls.console,
        external: true,
      },
      {
        label: t('discovery.footer.website'),
        href: config.appUrls.website,
        external: true,
      },
    ],
  },
  {
    title: t('discovery.footer.support'),
    links: [
      {
        label: t('discovery.footer.sendRequest'),
        href: mailtoHref(config.helpEmail, t('shell.header.requestSubject')),
        emphasis: true,
      },
      { label: config.helpEmail, href: `mailto:${config.helpEmail}` },
    ],
  },
])
</script>

<template>
  <SiteFooter
    :groups="groups"
    :tagline="t('discovery.footer.tagline')"
    :logo-alt="t('shell.brand')"
    :label="t('discovery.footer.label')"
  />
</template>
