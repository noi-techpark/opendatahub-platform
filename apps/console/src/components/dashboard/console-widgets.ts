import type { Component } from 'vue'
import ChangelogWidget from './ChangelogWidget.vue'
import LinkWidget from './LinkWidget.vue'
import SectionTitleWidget from './SectionTitleWidget.vue'
import DatasetsCountWidget from './sample/DatasetsCountWidget.vue'
import DatasetsWidget from './sample/DatasetsWidget.vue'
import NewDatasetsWidget from './sample/NewDatasetsWidget.vue'
import RateLimitWidget from './sample/RateLimitWidget.vue'
import RequestsPerDayWidget from './sample/RequestsPerDayWidget.vue'
import RequestsWidget from './sample/RequestsWidget.vue'
import SuccessWidget from './sample/SuccessWidget.vue'
import TextWidget from './TextWidget.vue'
import TokensWidget from './TokensWidget.vue'

interface ConsoleWidgetRegistration {
  component: Component
  /** The component takes the widget's stored options as the prop `options`. */
  options?: true
}

/** The component that draws each widget the console draws itself, by manifest id. */
export const consoleWidgets: Record<string, ConsoleWidgetRegistration> = {
  'console.section-title': { component: SectionTitleWidget, options: true },
  'console.text': { component: TextWidget, options: true },
  'console.link': { component: LinkWidget, options: true },
  'console.tokens': { component: TokensWidget },
  'console.changelog': { component: ChangelogWidget, options: true },
  'console.sample.requests': { component: RequestsWidget },
  'console.sample.rate-limit': { component: RateLimitWidget },
  'console.sample.success': { component: SuccessWidget },
  'console.sample.datasets-count': { component: DatasetsCountWidget },
  'console.sample.requests-per-day': { component: RequestsPerDayWidget },
  'console.sample.datasets': { component: DatasetsWidget },
  'console.sample.new-datasets': { component: NewDatasetsWidget },
}
