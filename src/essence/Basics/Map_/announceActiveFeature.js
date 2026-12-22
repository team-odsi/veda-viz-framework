import { plainFeature } from './mapEventPayloads'

/**
 * Tell the page and the bus which feature is selected, or that none is. The
 * page event carries the live feature and its Leaflet layer; the bus carries
 * plain data.
 * @param {{feature: object, layerName: string, layer: object} | null} activeFeature
 */
export const announceActiveFeature = (activeFeature) => {
    document.dispatchEvent(new CustomEvent('newActiveFeature', { detail: { activeFeature } }))
    window.mmgisAPI?.emit('feature:activeChanged', {
        feature: plainFeature(activeFeature?.feature),
        layerId: activeFeature?.layerName ?? null,
    })
}
