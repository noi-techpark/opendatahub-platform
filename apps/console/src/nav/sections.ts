export const sections = ['overview', 'profile', 'credentials'] as const

export type Section = (typeof sections)[number]

export const sectionPaths: Record<Section, string> = {
  overview: '/',
  profile: '/profile',
  credentials: '/credentials',
}
