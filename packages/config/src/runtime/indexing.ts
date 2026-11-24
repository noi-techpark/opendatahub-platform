import type { AppConfig } from './schema/index.ts'

export interface RobotsOptions {
  /** False for apps that are never indexed, whatever the environment. */
  indexable?: boolean
}

function indexed(
  config: Pick<AppConfig, 'robots'>,
  options: RobotsOptions,
): boolean {
  return config.robots === 'index' && (options.indexable ?? true)
}

export function robotsContent(
  config: Pick<AppConfig, 'robots'>,
  options: RobotsOptions = {},
): string {
  return indexed(config, options) ? 'index, follow' : 'noindex, nofollow'
}

/** The `robots.txt` an app serves: everything allowed when indexed, everything disallowed otherwise. */
export function robotsTxt(
  config: Pick<AppConfig, 'robots'>,
  options: RobotsOptions = {},
): string {
  return `User-agent: *\n${indexed(config, options) ? 'Allow' : 'Disallow'}: /\n`
}
