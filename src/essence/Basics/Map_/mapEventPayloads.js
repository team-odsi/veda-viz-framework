/**
 * What the map engines report, reduced to plain data. Each engine wraps its
 * events in its own objects; the bus carries the same fields for all of them.
 */

const pick = (source, keys) =>
    Object.fromEntries(
        keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]])
    )

const copy = (value) => JSON.parse(JSON.stringify(value))

/**
 * A feature as plain GeoJSON, or null. Its members are read out by name: a
 * vector tile pick keeps its coordinates behind a getter, which a JSON
 * round-trip of the geometry itself would drop. Properties that cannot be
 * copied are left out, so that the click they came with is still reported.
 */
export const plainFeature = (feature) => {
    if (!feature) return null
    const { id, properties, geometry } = feature
    const plain = {
        type: 'Feature',
        id: id ?? undefined,
        properties: properties || {},
        geometry: geometry ? pick(geometry, ['type', 'coordinates', 'geometries']) : null,
    }
    try {
        return copy(plain)
    } catch (err) {
        console.warn("[Map_] a feature's properties could not be copied:", err)
        return copy({ ...plain, properties: {} })
    }
}

/** Query hits as plain data. An engine may report a layer it hit without a feature. */
export const plainPicks = (picks) =>
    picks
        .filter(({ feature }) => feature)
        .map(({ feature, layerId }) => ({ layerId, feature: plainFeature(feature) }))

export const pointerPayload = (event) =>
    pick(event, ['lat', 'lng', 'latlng', 'containerPoint'])

export const viewPayload = (engine) => {
    const { center, zoom, bearing = 0, pitch = 0 } = engine.getViewState()
    return { longitude: center.lng, latitude: center.lat, zoom, bearing, pitch }
}

export const featureClickPayload = (picked) => ({
    ...pick(picked, ['layerId', 'latlng', 'pixel']),
    feature: plainFeature(picked.feature),
})

export const drawPayload = (event) => pick(event, ['shape', 'vertices', 'feature'])
