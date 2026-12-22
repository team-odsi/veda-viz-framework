import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { announceActiveFeature } from '../../src/essence/Basics/Map_/announceActiveFeature'

let emit
const heard = vi.fn()
const onDomEvent = (event) => heard(event.detail)

beforeEach(() => {
    emit = vi.fn()
    heard.mockClear()
    window.mmgisAPI = { emit }
    document.addEventListener('newActiveFeature', onDomEvent)
})
afterEach(() => {
    document.removeEventListener('newActiveFeature', onDomEvent)
    delete window.mmgisAPI
})

test('the bus gets a plain feature and its layer, the page event the live one', () => {
    const feature = {
        type: 'Feature',
        properties: { a: 1 },
        geometry: { type: 'Point', coordinates: [1, 2] },
    }
    const activeFeature = {
        feature: { ...feature, onClick: () => {} },
        layerName: 'a',
        layer: { feature, _map: document.body },
    }
    announceActiveFeature(activeFeature)
    expect(emit).toHaveBeenCalledWith('feature:activeChanged', { feature, layerId: 'a' })
    expect(heard).toHaveBeenCalledWith({ activeFeature })
    expect(heard.mock.calls[0][0].activeFeature).toBe(activeFeature)
})

test('a cleared selection has neither', () => {
    announceActiveFeature(null)
    expect(emit).toHaveBeenCalledWith('feature:activeChanged', { feature: null, layerId: null })
    expect(heard).toHaveBeenCalledWith({ activeFeature: null })
})
