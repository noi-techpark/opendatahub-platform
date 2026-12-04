import {
  AppWindow,
  ArrowLeftRight,
  Braces,
  Building,
  CircleMinus,
  Database,
  FileText,
  Megaphone,
  PackageCheck,
  TriangleExclamationPoint,
  Wrench,
} from '@lucide/vue'
import type { Component } from 'vue'
import type { ChangelogKind, ChangelogSubjectType } from '../../core/types.ts'

export const kindIcons: Record<ChangelogKind, Component> = {
  release: PackageCheck,
  change: ArrowLeftRight,
  deprecation: TriangleExclamationPoint,
  removal: CircleMinus,
  maintenance: Wrench,
  announcement: Megaphone,
}

export const subjectIcons: Record<ChangelogSubjectType, Component> = {
  dataset: Database,
  distribution: FileText,
  provider: Building,
  'data-service': Braces,
  tool: AppWindow,
}

export { TriangleExclamationPoint as BreakingIcon }
