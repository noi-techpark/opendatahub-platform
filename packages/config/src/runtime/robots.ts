import { robotsContent, type RobotsOptions } from './indexing.ts'
import type { AppConfig } from './schema/index.ts'

export function applyRobotsMeta(
  config: Pick<AppConfig, 'robots'>,
  options: RobotsOptions = {},
  document: Document = window.document,
): void {
  let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'robots'
    document.head.append(meta)
  }
  meta.content = robotsContent(config, options)
}
