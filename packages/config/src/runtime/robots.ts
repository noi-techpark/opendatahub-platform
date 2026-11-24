import type { AppConfig } from './schema/index.ts'

export interface RobotsOptions {
  /** False for apps that are never indexed, whatever the environment. */
  indexable?: boolean
}

export function robotsContent(
  config: Pick<AppConfig, 'robots'>,
  options: RobotsOptions = {},
): string {
  const indexable = options.indexable ?? true
  return config.robots === 'index' && indexable
    ? 'index, follow'
    : 'noindex, nofollow'
}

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
