import { ref, toValue, watchEffect, type MaybeRefOrGetter, type Ref } from 'vue'
import { sanitizeProfile, type ProfileRefusal } from '../core/profile-html.ts'

/**
 * One look for every provider profile, whoever wrote it: the allowlisted tags styled from the design
 * tokens, with no colour or size of the profile's own.
 */
export const profileProse = [
  'max-w-measure text-body-lg text-ink flex flex-col gap-4 break-words',
  '[&_h2]:text-title-md [&_h3]:text-heading [&_h4]:text-body [&_h4]:font-bold',
  '[&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2',
  '[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6',
  '[&_blockquote]:border-line [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:text-ink-muted',
  '[&_b]:font-bold [&_strong]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline',
  '[&_hr]:border-line',
].join(' ')

/**
 * Renders a profile into `element` after sanitising it with the catalog's allowlist; the profile is
 * never set as HTML. Returns what the allowlist left out, for an editor that previews it.
 */
export function useProfileHtml(
  element: Ref<HTMLElement | null | undefined>,
  html: MaybeRefOrGetter<string | undefined>,
) {
  const refused = ref<ProfileRefusal[]>([])
  watchEffect(
    () => {
      const target = element.value
      if (!target) return
      const sanitized = sanitizeProfile(
        toValue(html) ?? '',
        target.ownerDocument,
      )
      target.replaceChildren(sanitized.fragment)
      refused.value = sanitized.refused
    },
    { flush: 'post' },
  )
  return refused
}
