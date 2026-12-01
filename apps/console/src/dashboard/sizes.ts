import { sizeFor } from './manifests.ts'
import { breakpoints } from './types.ts'
import type { LayoutContext, Size, WidgetManifest } from './types.ts'

export type SizePreset = 'small' | 'medium' | 'large'

export const sizePresets: SizePreset[] = ['small', 'medium', 'large']

const clamp = (size: Size, manifest: WidgetManifest): Size => ({
  w: Math.max(
    manifest.minSize.w,
    Math.min(manifest.maxSize?.w ?? breakpoints.lg.cols, size.w),
  ),
  h: Math.max(manifest.minSize.h, Math.min(manifest.maxSize?.h ?? 12, size.h)),
})

/**
 * Three sizes on the wide grid a widget suits: Medium is the size it starts with, Small a third
 * narrower and lower, Large half as wide and high again, all within the widget's limits.
 */
export function presetSizes(
  manifest: WidgetManifest,
  context?: LayoutContext,
): Record<SizePreset, Size> {
  const medium = clamp(sizeFor(manifest, context), manifest)
  return {
    small: clamp(
      {
        w: Math.round((medium.w * 2) / 3),
        h: Math.round((medium.h * 2) / 3),
      },
      manifest,
    ),
    medium,
    large: clamp(
      { w: Math.round(medium.w * 1.5), h: Math.round(medium.h * 1.5) },
      manifest,
    ),
  }
}

/** The preset a size is, or nothing when the person set another one. */
export function presetOf(
  size: Size,
  presets: Record<SizePreset, Size>,
): SizePreset | undefined {
  return sizePresets.find(
    (name) => presets[name].w === size.w && presets[name].h === size.h,
  )
}
