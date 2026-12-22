import { describe, expect, test } from 'vitest'

import { labelOverlay } from '../../src/essence/Basics/Map_/mapLabel'

describe('labelOverlay', () => {
    const label = { id: 'a', latlng: { lat: 1, lng: 2 }, text: '<b>3 km</b>' }

    test('is an overlay with the same id and place', () => {
        expect(labelOverlay(label)).toMatchObject({ id: 'a', latlng: { lat: 1, lng: 2 } })
    })

    test('shows markup as the text it is', () => {
        const node = document.createElement('div')
        labelOverlay(label).mount(node)
        expect(node.textContent).toBe('<b>3 km</b>')
        expect(node.children).toHaveLength(0)
        expect(node.className).toBe('mmgisMapLabel')
    })
})
