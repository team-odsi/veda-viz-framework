/**
 * What the map engines report, reduced to plain data. Each engine wraps its
 * events in its own objects; the bus carries the same fields for all of them.
 */

const pick = (source, keys) =>
    Object.fromEntries(
        keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]])
    )

/**
 * A feature as plain GeoJSON, or null. Its members are read out by name: a
 * vector tile pick keeps its coordinates behind a getter, which a JSON
 * round-trip of the geometry itself would drop.
 */
export const plainFeature = (feature) => {
    if (!feature) return null
    const { id, properties, geometry } = feature
    return JSON.parse(
        JSON.stringify({
            type: 'Feature',
            id: id ?? undefined,
            properties: properties || {},
            geometry: geometry
                ? pick(geometry, ['type', 'coordinates', 'geometries'])
                : null,
        })
    )
}

/** Query hits as plain data. An engine may report a layer it hit without a feature. */
export const plainPicks = (picks) =>
    picks
        .filter(({ feature }) => feature)
        .map(({ feature, layerId }) => ({ layerId, feature: plainFeature(feature) }))
