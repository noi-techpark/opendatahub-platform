import { describe, expect, it } from 'vitest'
import { bindingNewUrl } from './bindings-edit.url.ts'

describe('the URL of the new binding page', () => {
  it('reads what the form starts with and drops what is invalid', () => {
    expect(
      bindingNewUrl.read(
        '?flow=probe&scope=dataset&dataset=museums&distribution=museums.pois&standard=gtfs&nature=static&utm_source=mail',
      ),
    ).toEqual({
      flow: 'probe',
      scope: 'dataset',
      dataset: 'museums',
      distribution: 'museums.pois',
      standard: 'gtfs',
      nature: 'static',
    })
    expect(bindingNewUrl.read('?scope=bogus').scope).toBeUndefined()
    expect(bindingNewUrl.read('').flow).toBe('')
  })
})
