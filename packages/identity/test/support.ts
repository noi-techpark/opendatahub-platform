import type { ApiAccess, App, Me } from '@opendatahub/api'

export const carol: Me = {
  id: 'user-1',
  username: 'carol',
  email: 'carol@example.org',
  emailVerified: true,
  firstName: 'Carol',
  lastName: '',
  name: 'Carol',
  locale: null,
}

export const carolAccess: ApiAccess[] = [
  {
    clientId: 'opendatahub-catalog',
    label: 'Catalog',
    roles: [{ name: 'pipeline-author', inherited: false }],
  },
]

export const carolApps: App[] = [
  {
    id: 'opendatahub-console',
    label: 'Console',
    url: 'https://console.example',
    icon: null,
    description: {},
    open: false,
  },
]

export function meOf(name: string): Me {
  return {
    id: name,
    username: name,
    email: '',
    emailVerified: true,
    firstName: name,
    lastName: '',
    name,
    locale: null,
  }
}
