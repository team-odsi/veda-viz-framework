import { describe, expect, test, vi } from 'vitest'

import {
    drawPayload,
    featureClickPayload,
    plainFeature,
    plainPicks,
    pointerPayload,
    viewPayload,
} from '../../src/essence/Basics/Map_/mapEventPayloads'
import { CHANNELS } from '../../src/essence/mmgisAPI/contract/channels'

const expectDeclared = (name, payload) => {
    expect(CHANNELS[name].local).toBeUndefined()
    expect(CHANNELS[name].payload.safeParse(payload).error).toBeUndefined()
    expect(structuredClone(payload)).toEqual(payload)
}

const POINTER = {
    lat: 10,
    lng: 20,
    latlng: { lat: 10, lng: 20 },
    containerPoint: { x: 1, y: 2 },
}

describe('pointer events', () => {
    const leaflet = {
        ...POINTER,
        type: 'click',
        layerPoint: { x: 5, y: 6 },
        originalEvent: new MouseEvent('click'),
    }

    test.each([
        ['Leaflet', leaflet],
        ['deck.gl', { ...POINTER, originalEvent: undefined }],
    ])('a %s click has the declared fields only', (_engine, event) => {
        const payload = pointerPayload(event)
        expect(payload).toStrictEqual(POINTER)
        expectDeclared('map:click', payload)
        expectDeclared('map:mousemove', payload)
    })

    test('a click without a pixel position is still valid', () => {
        const payload = pointerPayload({ ...POINTER, containerPoint: undefined })
        expect(payload).not.toHaveProperty('containerPoint')
        expectDeclared('map:click', payload)
    })
})

describe('camera events', () => {
    const engine = (view) => ({ getViewState: () => view })

    test('a move reports the centre, zoom, bearing and pitch', () => {
        const payload = viewPayload(
            engine({ center: { lat: 1, lng: 2 }, zoom: 3, bearing: 4, pitch: 5 })
        )
        expect(payload).toEqual({ latitude: 1, longitude: 2, zoom: 3, bearing: 4, pitch: 5 })
        expectDeclared('map:move', payload)
        expectDeclared('map:moveend', payload)
    })

    test('bearing and pitch are 0 on an engine without them', () => {
        const payload = viewPayload(engine({ center: { lat: 1, lng: 2 }, zoom: 3 }))
        expect(payload).toMatchObject({ bearing: 0, pitch: 0 })
    })
})

describe('feature clicks', () => {
    const feature = {
        type: 'Feature',
        id: 7,
        properties: { name: 'a' },
        geometry: { type: 'Point', coordinates: [20, 10] },
    }
    const place = { layerId: 'layer', latlng: { lat: 10, lng: 20 }, pixel: { x: 1, y: 2 } }

    test('carries the feature, its layer and where it was clicked', () => {
        const payload = featureClickPayload({ feature, ...place })
        expect(payload).toEqual({ feature, ...place })
        expectDeclared('map:featureClick', payload)
    })

    test('a click on empty space has a null feature', () => {
        const payload = featureClickPayload({ feature: null })
        expect(payload).toStrictEqual({ feature: null })
        expectDeclared('map:featureClick', payload)
    })

    test.each([
        ['a null id', { ...feature, id: null }],
        ['no properties', { ...feature, properties: undefined }],
        ['no geometry', { ...feature, geometry: undefined }],
    ])('a feature with %s is still valid', (_case, sparse) => {
        const payload = featureClickPayload({ feature: sparse, ...place })
        expect(payload.feature.type).toBe('Feature')
        expectDeclared('map:featureClick', payload)
    })

    test('leaves out what the engine attached to the feature', () => {
        const attached = { ...feature, layer: document.createElement('div'), onClick: () => {} }
        expect(plainFeature(attached)).toEqual(feature)
    })

    test('reads coordinates that sit behind a getter', () => {
        class TileGeometry {
            type = 'Point'
            get coordinates() {
                return [20, 10]
            }
        }
        expect(plainFeature({ ...feature, geometry: new TileGeometry() }).geometry).toEqual(
            feature.geometry
        )
    })

    test.each([
        ['a circular reference', () => { const loop = {}; loop.self = loop; return loop }],
        ['a BigInt', () => ({ count: 1n })],
    ])('drops properties holding %s, and keeps the rest', (_, properties) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        expect(plainFeature({ ...feature, properties: properties() })).toEqual({
            ...feature,
            properties: {},
        })
        expect(warn).toHaveBeenCalledOnce()
        warn.mockRestore()
    })

    test('keeps the parts of a geometry collection', () => {
        const geometry = { type: 'GeometryCollection', geometries: [feature.geometry] }
        expect(plainFeature({ ...feature, geometry }).geometry).toEqual(geometry)
    })
})

test('a query skips a hit that has no feature', () => {
    const feature = { type: 'Feature', properties: {}, geometry: null }
    expect(
        plainPicks([
            { feature: null, layerId: 'a' },
            { feature, layerId: 'b' },
        ])
    ).toEqual([{ feature, layerId: 'b' }])
})

test('a drawing event keeps its own fields and drops the engine wrapper', () => {
    const payload = drawPayload({
        type: 'drawvertex',
        originalEvent: undefined,
        shape: 'polygon',
        vertices: [{ lat: 1, lng: 2 }],
    })
    expect(payload).toStrictEqual({ shape: 'polygon', vertices: [{ lat: 1, lng: 2 }] })
})
