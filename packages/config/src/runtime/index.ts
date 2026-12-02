export { getConfig, loadConfig, type ConfigSource } from './load.ts'
export { robotsContent, robotsTxt, type RobotsOptions } from './indexing.ts'
export { applyRobotsMeta } from './robots.ts'
export { elementTag, isElementTag } from './element-tag.ts'
export { hasComponentOrigins, storeFrameUrl } from './store-frame.ts'
export {
  ConfigError,
  environments,
  parseConfig,
  type AppConfig,
  type BlockedStoreWidget,
  type Badge,
  type ConfigIssue,
  type Environment,
  type RawConfig,
  type Robots,
  type StoreWidgets,
  type TrustedStorePin,
  widgetHostPath,
} from './schema/index.ts'
