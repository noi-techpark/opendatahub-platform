// The unit tests drive the design system's Select through its native element, which a touch screen
// gets; the designed list for a mouse has its own tests in the design system.
const browserMatchMedia = window.matchMedia?.bind(window)

window.matchMedia = (query: string): MediaQueryList => {
  const list =
    browserMatchMedia?.(query) ??
    ({
      media: query,
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList)
  if (!/pointer:\s*coarse/.test(query)) return list
  return Object.defineProperty(list, 'matches', { value: true })
}
