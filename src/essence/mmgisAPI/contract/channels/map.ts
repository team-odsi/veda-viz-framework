import { z } from 'zod'

import { command, event, none, type ChannelDef } from '../define'
import {
    BasemapGroup,
    DateTime,
    Feature,
    LatLng,
    LatLngLike,
    LayerId,
    MapPopupRequest,
} from '../types'

const DrawShape = z.enum(['point', 'linestring', 'polygon', 'rectangle', 'circle'])

const Pixel = z.strictObject({ x: z.number(), y: z.number() })

const PointerEvent = z.strictObject({
    lat: z.number(),
    lng: z.number(),
    latlng: LatLng,
    containerPoint: Pixel.optional(),
})

const MapView = z.strictObject({
    longitude: z.number(),
    latitude: z.number(),
    zoom: z.number(),
    bearing: z.number(),
    pitch: z.number(),
})

const Corners = z.tuple([LatLngLike, LatLngLike])

const ComparisonLayout = z.enum(['swipe', 'sideBySide'])

const SideParams = z.object({
    layers: z.array(LayerId).optional(),
    date: DateTime.nullish(),
    label: z.string().optional(),
})

const ComparisonSide = z.object({
    layerIds: z.array(LayerId),
    date: DateTime.nullable(),
    label: z.string(),
})

export const MAP_CHANNELS: Record<string, ChannelDef> = {
    'map:click': event({
        doc: 'The map was clicked, away from any drawing in progress',
        payload: PointerEvent,
    }),
    'map:mousemove': event({
        doc: 'The pointer moved over the map',
        payload: PointerEvent,
    }),
    'map:move': event({
        doc: 'The view is changing. `bearing` and `pitch` are 0 on Leaflet',
        payload: MapView,
    }),
    'map:moveend': event({
        doc: 'The view stopped changing. `bearing` and `pitch` are 0 on Leaflet',
        payload: MapView,
    }),
    'map:featureClick': event({
        doc:
            'The map was clicked. `feature` is null for empty space, where deck.gl ' +
            'leaves the other fields out. Its `properties` are empty for a deck.gl ' +
            'layer whose data is not GeoJSON',
        payload: z.strictObject({
            feature: Feature.nullable(),
            layerId: LayerId.optional(),
            latlng: LatLng.optional(),
            pixel: Pixel.optional(),
        }),
    }),
    'map:drawstart': event({
        doc: 'A drawing session started',
        payload: z.strictObject({ shape: DrawShape }),
    }),
    'map:drawvertex': event({
        doc:
            'A vertex was placed. A rectangle or circle reports only its first corner ' +
            'or centre',
        payload: z.strictObject({ shape: DrawShape, vertices: z.array(LatLngLike) }),
    }),
    'map:drawcomplete': event({
        doc: 'A drawing was finished. No `map:drawcancel` follows',
        payload: z.strictObject({ feature: Feature }),
    }),
    'map:drawcancel': event({
        doc: 'A drawing session ended without a finished feature',
        payload: z.strictObject({ shape: DrawShape }),
    }),
    'map:basemapGroupsChanged': event({
        doc:
            'A basemap group was shown or hidden, or a basemap with other groups was ' +
            'chosen',
        payload: z.strictObject({ groups: z.array(BasemapGroup) }),
    }),
    'map:comparison:enabled': event({
        doc: 'Comparison mode was turned on, or its sides were replaced while on',
        payload: z.strictObject({
            leftLayers: z.array(LayerId),
            rightLayers: z.array(LayerId),
            leftDate: DateTime.nullable(),
            rightDate: DateTime.nullable(),
            leftLabel: z.string(),
            rightLabel: z.string(),
            layout: ComparisonLayout,
        }),
    }),
    'map:comparison:sidesUpdated': event({
        doc: "One side's layers, date or label were replaced",
        payload: z.strictObject({
            side: z.enum(['left', 'right']),
            layers: z.array(LayerId),
            date: DateTime.nullable(),
            label: z.string(),
        }),
    }),
    'map:comparison:layoutChanged': event({
        doc: 'The comparison layout changed',
        payload: z.strictObject({ layout: ComparisonLayout }),
    }),
    'map:comparison:dividerMoved': event({
        doc:
            'The divider was dragged. `position` is a fraction of the map width, `x` ' +
            'is in pixels',
        payload: z.strictObject({ position: z.number(), x: z.number() }),
    }),
    'map:comparison:disabled': event({
        doc: 'Comparison mode was turned off',
        payload: z.strictObject({}),
    }),
    'map:getCenter': command({
        doc: 'Get map center coordinates',
        params: none,
        result: LatLng,
    }),
    'map:getBounds': command({
        doc: 'Get map bounds',
        params: none,
        result: z.object({ southWest: LatLng, northEast: LatLng }),
    }),
    'map:getZoom': command({
        doc: 'Get current zoom level',
        params: none,
        result: z.number(),
    }),
    'map:setView': command({
        doc: 'Set map view',
        params: z.object({ center: LatLngLike, zoom: z.number().optional() }),
        result: z.boolean(),
    }),
    'map:fitBounds': command({
        doc: 'Fit map to bounds',
        params: z.union([
            Corners,
            z.object({
                bounds: z.union([
                    Corners,
                    z.object({ southWest: LatLngLike, northEast: LatLngLike }),
                ]),
                options: z.looseObject({}).optional(),
            }),
        ]),
        result: z.literal(true),
    }),
    'map:panTo': command({
        doc: 'Pan map to coordinates',
        params: LatLngLike,
        result: z.literal(true),
    }),
    'map:zoomIn': command({
        doc: 'Zoom in one level. `false` at the closest zoom',
        params: none,
        result: z.boolean(),
    }),
    'map:zoomOut': command({
        doc: 'Zoom out one level. `false` at the farthest zoom',
        params: none,
        result: z.boolean(),
    }),
    'map:latLngToContainerPoint': command({
        doc: 'Where a coordinate is on screen, in pixels from the top left of the map',
        params: LatLng.nullish(),
        result: z.object({ x: z.number(), y: z.number() }).nullable(),
    }),
    'map:enableDrawing': command({
        doc: 'Start drawing a shape',
        params: z.object({ shape: DrawShape }),
        result: z.literal(true),
    }),
    'map:disableDrawing': command({
        doc: 'End the drawing session, dropping an unfinished shape',
        params: none,
        result: z.literal(true),
    }),
    'map:finishDrawing': command({
        doc: 'Finish the shape being drawn. `false` when it cannot be finished yet',
        params: none,
        result: z.boolean(),
    }),
    'map:isDrawing': command({
        doc: 'Whether a drawing session is on',
        params: none,
        result: z.boolean(),
    }),
    'map:createLayer': command({
        doc:
            'Add a layer to the map from GeoJSON or a URL, outside the mission ' +
            'configuration',
        params: z.looseObject({ id: z.string(), type: z.string() }),
        result: z.literal(true),
    }),
    'map:removeLayer': command({
        doc: 'Remove a layer made with `map:createLayer`',
        params: z.object({ id: z.string() }),
        result: z.literal(true),
    }),
    'map:hasLayer': command({
        doc: 'Whether the map holds a layer with this id',
        params: z.object({ id: z.string() }),
        result: z.boolean(),
    }),
    'map:addOverlay': command({
        doc:
            'Anchor an HTML element to a coordinate. `mount` is a function given the ' +
            'element to fill',
        local: true,
        params: z.object({ id: z.string(), latlng: LatLngLike, mount: z.unknown() }),
        result: z.literal(true),
    }),
    'map:setLabel': command({
        doc:
            'Show a line of text at a coordinate. Another call with the same `id` ' +
            'replaces it, and `map:removeOverlay` takes it down',
        params: z.object({ id: z.string(), latlng: LatLngLike, text: z.string() }),
        result: z.literal(true),
    }),
    'map:setCursor': command({
        doc:
            'Show a CSS cursor over the map. `null` goes back to the usual one, ' +
            'whichever plugin set the cursor',
        params: z.object({ cursor: z.string().nullable() }),
        result: z.literal(true),
    }),
    'map:removeOverlay': command({
        doc: 'Remove what `map:addOverlay` or `map:setLabel` put on the map',
        params: z.object({ id: z.string() }),
        result: z.literal(true),
    }),
    'map:showPopup': command({
        doc:
            'Show a map-anchored card, replacing any current one. Answers only once ' +
            'it closes. `latlng` is required, and so is one of `title` (text) and ' +
            '`html` (sanitized); each action carries a `label`, and focus lands on ' +
            'the first one when the card opens',
        params: MapPopupRequest,
        result: z.object({ action: z.enum(['primary', 'secondary', 'dismiss', 'closed']) }),
    }),
    'map:hidePopup': command({
        doc:
            'Take the current card down, resolving its request with `{ action: ' +
            "'closed' }`",
        params: none,
        result: z.literal(true),
    }),
    'map:movePopup': command({
        doc:
            'Re-anchor the open card without reopening it: its `map:showPopup` ' +
            'request stays pending. `false` when no card is open or `latlng` is not a ' +
            'finite pair',
        params: z.object({ latlng: LatLng.nullish() }),
        result: z.boolean(),
    }),
    'map:queryRenderedFeatures': command({
        doc:
            'The features drawn within `radius` pixels of a map coordinate (only the ' +
            'topmost one when `radius` is omitted), optionally limited to the given ' +
            "layer ids, each as plain GeoJSON. A vector tile feature's geometry is as " +
            'precise as the tile it was drawn from, so the same point read at a ' +
            'higher zoom lands closer to its true position',
        params: z.object({
            latlng: LatLng,
            radius: z.number().optional(),
            layers: z.array(LayerId).optional(),
        }),
        result: z.array(z.looseObject({ feature: Feature, layerId: LayerId.nullish() })),
    }),
    'map:getEngineType': command({
        doc:
            'Which engine is drawing the map, for a plugin whose behaviour differs by ' +
            'engine. Null until the mission has built one',
        params: none,
        result: z.enum(['leaflet', 'deckgl']).nullable(),
    }),
    'map:setBasemap': command({
        doc:
            'Switch to the basemap style with this name. `false` when there is none, ' +
            'or the map engine cannot switch',
        params: z.string(),
        result: z.boolean(),
    }),
    'map:getBasemap': command({
        doc: 'The basemap style in use',
        params: none,
        result: z.looseObject({ name: z.string() }).nullable(),
    }),
    'map:getBasemapStyles': command({
        doc: 'The basemap styles the mission offers',
        params: none,
        result: z.array(z.looseObject({ name: z.string() })),
    }),
    'map:getBasemapGroups': command({
        doc: 'The named groups of basemap layers, with whether each is shown',
        params: none,
        result: z.array(BasemapGroup),
    }),
    'map:setBasemapGroupVisible': command({
        doc:
            'Show or hide a basemap group. `false` when it is unknown or the map ' +
            'engine cannot',
        params: z.object({ id: z.string(), visible: z.boolean().optional() }),
        result: z.boolean(),
    }),
    'map:writeCoordinateURL': command({
        doc:
            'The current view as a complete share URL. `null` until the mission has ' +
            'loaded',
        params: none,
        result: z.string().nullable(),
    }),
    'map:getViewState': command({
        doc: 'The mission, time, centre and zoom in view. Fields are `null` until loaded',
        params: none,
        result: z.object({
            missionName: z.string().nullable(),
            time: z.string().nullable(),
            center: LatLng.nullable(),
            zoom: z.number().nullable(),
        }),
    }),
    'map:getScreenshot': command({
        doc:
            'A picture of the map as a PNG `Blob` with its size. Fails when no map is ' +
            'loaded',
        params: none,
        result: z.object({
            blob: z.unknown(),
            mimeType: z.string(),
            extension: z.string(),
            width: z.number(),
            height: z.number(),
        }),
    }),
    'map:comparison:enable': command({
        doc:
            'Turn on comparison mode. A side with a date draws at that date; one ' +
            'without follows the global time',
        params: z.object({
            leftLayers: z.array(LayerId).optional(),
            rightLayers: z.array(LayerId).optional(),
            leftDate: DateTime.nullish(),
            rightDate: DateTime.nullish(),
            leftLabel: z.string().optional(),
            rightLabel: z.string().optional(),
            layout: ComparisonLayout.optional(),
        }),
        result: none,
    }),
    'map:comparison:disable': command({
        doc: 'Turn off comparison mode',
        params: none,
        result: none,
    }),
    'map:comparison:setLeftSide': command({
        doc: 'Replace the layers, date and label of the left side',
        params: SideParams,
        result: none,
    }),
    'map:comparison:setRightSide': command({
        doc: 'Replace the layers, date and label of the right side',
        params: SideParams,
        result: none,
    }),
    'map:comparison:setLabels': command({
        doc: 'Rename the sides. An omitted side keeps its label',
        params: z.object({ left: z.string().optional(), right: z.string().optional() }),
        result: none,
    }),
    'map:comparison:setLayout': command({
        doc: 'Switch how the divider splits the map',
        params: z.union([ComparisonLayout, z.object({ layout: ComparisonLayout })]),
        result: none,
    }),
    'map:comparison:setDividerPosition': command({
        doc: 'Move the divider to a fraction of the map width, from 0 to 1',
        params: z.union([z.number(), z.object({ position: z.number() })]),
        result: none,
    }),
    'map:comparison:getState': command({
        doc: 'The comparison as it stands',
        params: none,
        result: z.object({
            enabled: z.boolean(),
            layout: ComparisonLayout,
            dividerPosition: z.number(),
            left: ComparisonSide,
            right: ComparisonSide,
        }),
    }),
    'globe:getMouse': command({
        doc: 'Get mouse position on globe',
        params: none,
        result: LatLng.nullable(),
    }),
    'globe:getZoom': command({
        doc: 'Get globe zoom level',
        params: none,
        result: z.number().nullish(),
    }),
}
