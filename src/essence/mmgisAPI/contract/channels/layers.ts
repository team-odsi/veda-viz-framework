import { z } from 'zod'

import { command, event, none, type ChannelDef } from '../define'
import {
    Bounds,
    CogCapabilities,
    DateTime,
    LayerDataCoverage,
    LayerId,
    LayerLegend,
    LayerRuns,
    LayerTreeNode,
    TemporalExtent,
} from '../types'

/** For a request that answers for one layer, or for all of them by UUID. */
const oneOrAll = (one: z.ZodType) =>
    z.union([one.nullable(), z.record(z.string(), one.nullable())])

export const LAYER_CHANNELS: Record<string, ChannelDef> = {
    'layer:visibilityChange': event({
        doc:
            'A layer was switched on or off in the Layers or Layer Manager panel. ' +
            'Only the Layers panel sends `layer`, the live layer object',
        local: true,
        payload: z.strictObject({ layerName: LayerId, visible: z.boolean(), layer: z.unknown().optional() }),
    }),
    'layer:opacityChange': event({
        doc: "A layer's opacity was changed in the Layer Manager panel",
        payload: z.strictObject({ layerName: LayerId, opacity: z.number() }),
    }),
    'layer:cogColormapChange': event({
        doc: "A layer's colormap was changed in the Layer Manager panel",
        payload: z.strictObject({ layerName: LayerId, colormap: z.string() }),
    }),
    'layer:cogRescaleChange': event({
        doc: "A layer's color range was changed in the Layer Manager panel",
        payload: z.strictObject({ layerName: LayerId, min: z.number(), max: z.number() }),
    }),
    'layer:refreshStatusChange': event({
        doc: 'Asks panels that list layers to read them again',
        payload: none,
    }),
    'layer:listedChange': event({
        doc:
            'The layers shown in layer lists changed. `listed` holds `false` for each ' +
            'hidden layer; one that is absent is shown',
        payload: z.strictObject({ listed: z.record(z.string(), z.boolean()) }),
    }),
    'layer:runChange': event({
        doc: 'A layer was pinned to another model run, whose data covers `start` to `end`',
        payload: z.strictObject({
            layerName: LayerId,
            run: z.string(),
            start: DateTime.nullish(),
            end: DateTime.nullish(),
        }),
    }),
    'layer:viewportLoaded': event({
        doc:
            'deck.gl only. Fired when every tile a vector tile layer draws for the ' +
            'view has loaded, each time that set of tiles changes. Until then the map ' +
            'may draw coarser parent tiles in their place, whose positions are less ' +
            'precise',
        payload: z.strictObject({ layerName: LayerId }),
    }),
    'layers:listChanged': event({
        doc: 'A layer was added, removed or changed while the mission was running',
        payload: none,
    }),
    'layers:configChanged': event({
        doc: "A layer's configuration changed. `keys` names the settings that did",
        payload: z.strictObject({ layerName: LayerId, keys: z.array(z.string()) }),
    }),
    'layers:orderChanged': event({
        doc:
            'Fired after the draw order changes: a reorder, or a layer added or ' +
            'removed. `order` lists layer UUIDs top first',
        payload: z.strictObject({ order: z.array(LayerId) }),
    }),
    'layers:loadStatusChanged': event({
        doc: 'A layer loaded for the first time, or failed before ever loading',
        payload: z.strictObject({
            layerName: LayerId,
            status: z.string(),
            message: z.string().nullable(),
        }),
    }),
    'layers:dataCoverageChanged': event({
        doc:
            'Whether a layer has data at the current time changed, or its data ' +
            'coverage did',
        payload: z.strictObject({ layerName: LayerId, ...LayerDataCoverage.shape }),
    }),
    'layers:getAll': command({
        doc: 'Get all layer names',
        params: none,
        result: z.array(LayerId),
    }),
    'layers:getVisible': command({
        doc: 'Get visibility state of all layers.',
        params: none,
        result: z.record(z.string(), z.boolean()),
    }),
    'layers:isVisible': command({
        doc: 'Whether a layer is on',
        params: LayerId,
        result: z.boolean(),
    }),
    'layers:getConfig': command({
        doc:
            'Get layer configuration. The answer is a copy: to change a layer, use ' +
            '`layers:updateConfig`',
        params: LayerId,
        result: z.looseObject({}).nullable(),
    }),
    'layers:getAllConfigs': command({
        doc: "Every layer's configuration, by UUID. The answer is a copy",
        params: none,
        result: z.record(z.string(), z.looseObject({})),
    }),
    'layers:updateConfig': command({
        doc:
            "Change settings in a layer's configuration for this session. Call " +
            '`layers:refresh` to redraw it',
        params: z.object({ layerUUID: LayerId, updates: z.looseObject({}) }),
        result: z.boolean(),
    }),
    'layers:refresh': command({
        doc:
            'Redraw a layer with its current configuration. `false` when it cannot be ' +
            'refreshed',
        params: z.object({ layerUUID: LayerId, options: z.looseObject({}).optional() }),
        result: z.unknown(),
    }),
    'layers:toggle': command({
        doc: 'Toggle layer visibility',
        params: LayerId,
        result: z.boolean().nullable(),
    }),
    'layers:getOpacity': command({
        doc: "A layer's opacity, from 0 to 1",
        params: LayerId,
        result: z.number(),
    }),
    'layers:getAllOpacities': command({
        doc: "Every layer's opacity, by UUID",
        params: none,
        result: z.record(z.string(), z.number()),
    }),
    'layers:setOpacity': command({
        doc: "Set a layer's opacity. `false` for an unknown layer",
        params: z.object({ layerUUID: LayerId, opacity: z.number() }),
        result: z.boolean(),
    }),
    'layers:getListed': command({
        doc:
            'Which layers are hidden from layer lists: `false` for each hidden one, ' +
            'and nothing for the rest',
        params: none,
        result: z.record(z.string(), z.boolean()),
    }),
    'layers:setListed': command({
        doc: 'Show or hide layers in layer lists, without switching them on or off',
        params: z.object({ updates: z.record(z.string(), z.boolean()), source: z.string().optional() }),
        result: z.boolean(),
    }),
    'layers:getOrder': command({
        doc: 'Draw order as layer UUIDs, top first, headers excluded',
        params: none,
        result: z.array(LayerId),
    }),
    'layers:setOrder': command({
        doc:
            'Apply a full permutation of the draw order (UUIDs, or display names ' +
            'where the name is unique). Returns `false` and changes nothing if ' +
            '`order` is not an array or a layer is missing, unknown, or repeated. ' +
            'Each group from `layers:getTree` draws as one block: an order that ' +
            'splits a group is applied with the group placed where its top-most layer ' +
            'was asked to go, its layers in their requested order, so read ' +
            '`layers:getOrder` or `layers:orderChanged` for the order applied. Also ' +
            'returns `false` and changes nothing when placing the split groups that ' +
            'way leaves the order as it already stands; sending the current order ' +
            'itself returns `true`. On Leaflet, vectors always draw above rasters ' +
            'whatever the order says',
        params: z.object({ order: z.array(LayerId) }),
        result: z.boolean(),
    }),
    'layers:getTree': command({
        doc:
            'The configured grouping in config order: each header is `{ kind: ' +
            "'group', id, children }` and each other layer `{ kind: 'layer', id }`, " +
            "with ids as layer UUIDs. A header's title, description and `expanded` " +
            'setting are in its config: see `layers:getConfig`',
        params: none,
        result: z.array(LayerTreeNode),
    }),
    'layers:toggleGroup': command({
        doc:
            'Switch a whole group, nested groups included. When any of its layers is ' +
            'on, turns them all off; otherwise turns every layer on. `changed` lists ' +
            'the layer UUIDs whose visibility changed. `null` for an unknown group',
        params: LayerId,
        result: z.object({ visible: z.boolean(), changed: z.array(LayerId) }).nullable(),
    }),
    'layers:setGroupOpacity': command({
        doc:
            'Set one opacity in [0, 1] on every layer in a group, nested groups ' +
            'included. Returns the layer UUIDs set, or `null` for an unknown group or ' +
            'an opacity outside [0, 1]',
        params: z.object({ groupId: LayerId, opacity: z.number() }),
        result: z.array(LayerId).nullable(),
    }),
    'layers:addLayer': command({
        doc:
            'Add a layer for this session, from a layer configuration. Fails when the ' +
            'name is taken',
        params: z.looseObject({ name: z.string(), type: z.string() }),
        result: none,
    }),
    'layers:removeLayer': command({
        doc: 'Remove a layer for this session. `false` for an unknown layer',
        params: LayerId,
        result: z.boolean(),
    }),
    'layers:getLoadStatus': command({
        doc:
            'Whether a layer has loaded, or every layer when called with none. `null` ' +
            'until it is known',
        params: LayerId.optional(),
        result: oneOrAll(z.object({ status: z.string(), message: z.string().nullable() })),
    }),
    'layers:getDataCoverage': command({
        doc:
            'Whether a layer has data at the current time, and when it has data. ' +
            'Every layer when called with none',
        params: LayerId.optional(),
        result: oneOrAll(LayerDataCoverage),
    }),
    'layers:getTemporalExtent': command({
        doc:
            'When the layer has data: `start`/`end` are ISO datetimes (or `null`) ' +
            'with `now`-style policies in `dataStartTime`/`dataEndTime` resolved at ' +
            "the moment of asking, and a periodic layer's `end` floored to its last " +
            "step. `interval` is the layer's parsed `time.interval` as `{ years, " +
            'months, weeks, days, hours, minutes, seconds }`, or `null` when it ' +
            'declares none or an unparseable one. `periodAnchor` is the ISO instant ' +
            "the layer's requested periods step from, or `null` when it requests " +
            'none. Called without a layer, answers for every layer. A tile, vector or ' +
            'vector tile layer with an `interval` of an hour or more requests only ' +
            'the period holding the cursor, not the whole Time Control window, unless ' +
            'the layer lists Data Dates (`time.dataDates`): see `getLayerStartTime` ' +
            'in the Main JavaScript API',
        params: LayerId.optional(),
        result: oneOrAll(TemporalExtent),
    }),
    'layers:getRuns': command({
        doc:
            'The model runs a layer offers and the one it is pinned to. `null` for a ' +
            'layer without runs; every layer that has them when called with none',
        params: LayerId.optional(),
        result: oneOrAll(LayerRuns),
    }),
    'layers:setRun': command({
        doc:
            'Pin a layer to one of its model runs. `false` when it does not offer ' +
            'that run',
        params: z.object({ layerUUID: LayerId, run: z.string() }),
        result: z.boolean(),
    }),
    'layers:getBounds': command({
        doc:
            'Where a layer sits on the map. Asking for every layer at once is slow. ' +
            '`null` when it is not known',
        params: LayerId.optional(),
        result: oneOrAll(Bounds),
    }),
    'layers:getLegend': command({
        doc:
            "Get a layer's resolved legend: `type` (`'gradient' | 'categorical' | " +
            "'text' | 'none'`), `stops` (resolved CSS colors or null), `min`/`max` " +
            '(numbers or null when unset), `unit` (`{ label }` or null), `swatches` ' +
            '(`{ color, label }[]` or null), and `colormap` (name or null). A layer ' +
            "whose legend fails to build answers `type: 'none'`",
        params: LayerId.optional(),
        result: oneOrAll(LayerLegend),
    }),
    'layers:getCogCapabilities': command({
        doc:
            'Whether a layer has a colormap, can change it, and has had it changed. ' +
            'Every layer when called with none',
        params: LayerId.optional(),
        result: oneOrAll(CogCapabilities),
    }),
    'layers:getColormaps': command({
        doc:
            'The colormap ramp names a layer can be offered, forward and ' +
            "`_r`-reversed: its TiTiler's `/colorMaps` list, or the bundled ramps " +
            'when it has no TiTiler or the list cannot be read. `null` for an unknown ' +
            'layer',
        params: LayerId,
        result: z.array(z.string()).nullable(),
    }),
    'layers:getColormapColors': command({
        doc:
            "One ramp's colors as CSS strings, as the layer's sources define it " +
            '(bundled ramp first, then its TiTiler); `_r` answers the ramp reversed. ' +
            '`null` for a ramp no source holds',
        params: z.object({ layerUUID: LayerId, colormap: z.string() }),
        result: z.array(z.string()).nullable(),
    }),
    'layers:setColormap': command({
        doc:
            "Change a layer's ramp (`_r` for reversed), its bounds, or both, and " +
            'repaint it. A raster takes them as its runtime colormap fields; a vector ' +
            'layer coloured by a colormap `style.colorBy` takes them into that ' +
            'setting. `false`, changing nothing, for a layer whose colormap cannot ' +
            'change, a ramp not in its `layers:getColormaps` list, an empty change, ' +
            'or a `min`/`max` that is not two numbers with `min < max` (sent with a ' +
            'ramp, the ramp is refused too)',
        params: z.object({
            layerUUID: LayerId,
            colormap: z.string().optional(),
            min: z.number().optional(),
            max: z.number().optional(),
        }),
        result: z.boolean(),
    }),
    'layers:resetColormap': command({
        doc:
            "Put a layer's ramp and bounds back to the ones it was configured with, " +
            "undoing every `layers:setColormap`, and repaint it. A raster's runtime " +
            'colormap fields are cleared, so a raster configured without a range ' +
            'paints without one again. `true` also for a layer already painting as ' +
            'configured; `false` for an unknown layer or one whose colormap cannot ' +
            'change',
        params: LayerId,
        result: z.boolean(),
    }),
    'layers:getTiTilerUrl': command({
        doc:
            'The TiTiler service a layer uses, or `null` when it has none. Every ' +
            'layer when called with none',
        params: LayerId.optional(),
        result: oneOrAll(z.string()),
    }),
}
