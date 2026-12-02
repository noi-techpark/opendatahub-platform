import { describe, expect, it } from 'vitest'
import {
  backgroundStyle,
  minimumOverlay,
  resolveBackground,
} from './background.ts'

const page = 'https://site.example/en/'

describe('resolveBackground', () => {
  it.each([
    ['https://cdn.example/hero.jpg', 'https://cdn.example/hero.jpg'],
    ['/img/home/hero.jpg', 'https://site.example/img/home/hero.jpg'],
    ['hero.jpg', 'https://site.example/en/hero.jpg'],
    [' http://localhost:8800/a b.jpg ', 'http://localhost:8800/a%20b.jpg'],
  ])('takes %j as %j', (image, url) => {
    expect(resolveBackground(image, undefined, page)?.image).toBe(url)
  })

  it.each([
    [undefined],
    [''],
    ['   '],
    ['javascript:alert(1)'],
    ['data:image/svg+xml,<svg/>'],
    ['http://'],
  ])('has no background for %j', (image) => {
    expect(resolveBackground(image, '0.8', page)).toBeUndefined()
  })

  it.each([
    [undefined, 0.6],
    ['', 0.6],
    ['dark', 0.6],
    ['0.75', 0.75],
    ['1', 1],
    ['2', 1],
    ['0.2', 0.6],
    ['-1', 0.6],
  ])('reads the overlay %j as %j, never under 0.6', (overlay, strength) => {
    expect(resolveBackground('/a.jpg', overlay, page)?.overlay).toBe(strength)
  })
})

describe('backgroundStyle', () => {
  it('names the image and the overlay as custom properties', () => {
    expect(
      backgroundStyle({ image: 'https://cdn.example/a.jpg', overlay: 0.75 }),
    ).toEqual({
      '--image': 'url("https://cdn.example/a.jpg")',
      '--overlay': '75%',
    })
  })

  it('keeps a quote of the address inside the CSS string', () => {
    const background = resolveBackground(
      'https://cdn.example/a").jpg?x="y"',
      undefined,
      page,
    )!
    expect(backgroundStyle(background)['--image']).toBe(
      'url("https://cdn.example/a%22).jpg?x=%22y%22")',
    )
  })
})

describe('minimumOverlay', () => {
  const luminance = (channel: number) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }

  it('keeps white text at 4.5:1 or more over a white patch of the picture', () => {
    const veiled = 255 * (1 - minimumOverlay)
    const contrast = (1 + 0.05) / (luminance(veiled) + 0.05)
    expect(contrast).toBeGreaterThanOrEqual(4.5)
  })
})
