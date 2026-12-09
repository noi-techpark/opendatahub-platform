import { defaultWidgets } from '../src/dashboard/defaults.ts'
import type { DefaultsContent } from '../src/dashboard/defaults.ts'

export const defaultsContent: DefaultsContent = {
  usage: { title: 'My usage', description: 'Calls in the last 30 days.' },
  datasets: { title: 'My datasets', description: 'What you call.' },
  discover: { title: 'Discover', description: 'New data.' },
  docs: {
    title: 'API documentation',
    description: 'Endpoints and filters.',
    label: 'Open docs',
    url: 'https://docs.example',
  },
  request: {
    title: 'Missing a dataset?',
    description: 'Tell us what you need.',
    label: 'Request data',
    url: 'mailto:help@example.org?subject=Data',
  },
}

export const standardWidgets = () => defaultWidgets(defaultsContent)
