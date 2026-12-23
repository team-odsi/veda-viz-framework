import { z } from 'zod'

import type {
    CommandRefusalReason as CommandRefusalReasonName,
    PanelState as PanelStateName,
    PluginState as PluginStateName,
} from '../../Tools/_shared/adapters/mmgisAPI'

/**
 * Types shared by the channels of the event bus. Each has a name, which the
 * generated reference prints and a plugin's `config.json` can refer to.
 */

export const LayerId = z.string().meta({ id: 'LayerId' })

export const DateTime = z
    .string()
    .refine((text) => !Number.isNaN(Date.parse(text)), 'expected a date and time')
    .meta({ id: 'DateTime' })

export const TimeWindow = z
    .strictObject({
        startTime: DateTime.nullable(),
        endTime: DateTime.nullable(),
        currentTime: DateTime.nullable(),
    })
    .meta({ id: 'TimeWindow' })

export const LatLng = z.object({ lat: z.number(), lng: z.number() }).meta({ id: 'LatLng' })

/** South-west corner, then north-east, each as latitude then longitude. */
export const Bounds = z
    .tuple([z.tuple([z.number(), z.number()]), z.tuple([z.number(), z.number()])])
    .meta({ id: 'Bounds' })

/** A GeoJSON feature. Extra members are allowed. */
export const Feature = z
    .looseObject({
        type: z.literal('Feature'),
        geometry: z.looseObject({}).nullable(),
        properties: z.looseObject({}).nullable(),
    })
    .meta({ id: 'Feature' })

export const FeatureSelection = z
    .strictObject({
        feature: Feature,
        layerId: LayerId.nullish(),
        latlng: LatLng.nullish(),
    })
    .meta({ id: 'FeatureSelection' })

const ChartPoint = z.object({
    x: z.union([z.string(), z.number()]),
    y: z.number().nullable(),
})

const ChartSeries = z.object({
    id: z.string().min(1),
    label: z.string(),
    points: z.array(ChartPoint),
    style: z.enum(['line', 'area', 'bar']).optional(),
    color: z.string().optional(),
    unit: z.string().optional(),
    displayLabel: z.string().optional(),
    title: z.string().optional(),
})

export const Chart = z
    .object({
        chartId: z.string().min(1),
        title: z.string(),
        subtitle: z.string().optional(),
        cadence: z.enum(['hour', 'day', 'month', 'year']).optional(),
        series: z.array(ChartSeries).min(1),
        meta: z
            .object({
                sourcePlugin: z.string().optional(),
                layerName: z.string().optional(),
                featureId: z.union([z.string(), z.number()]).optional(),
            })
            .optional(),
    })
    .meta({ id: 'Chart' })

/** Forces a list of names to match a union of them exactly. */
type Names<T extends string> = { [K in T]: K }

const PANEL_STATES: Names<PanelStateName> = {
    collapsed: 'collapsed',
    expanded: 'expanded',
    iconified: 'iconified',
    focused: 'focused',
}
const PLUGIN_STATES: Names<PluginStateName> = {
    unloaded: 'unloaded',
    hidden: 'hidden',
    visible: 'visible',
}
const REFUSAL_REASONS: Names<CommandRefusalReasonName> = {
    'bad-request': 'bad-request',
    'not-found': 'not-found',
    'state-not-allowed': 'state-not-allowed',
    'no-visible-state': 'no-visible-state',
    'layout-inactive': 'layout-inactive',
    'load-failed': 'load-failed',
    'transition-failed': 'transition-failed',
}

const PanelState = z.enum(PANEL_STATES)
const PluginState = z.enum(PLUGIN_STATES)

export const PanelInfo = z
    .strictObject({
        id: z.string(),
        position: z.string(),
        state: PanelState,
        toolIds: z.array(z.string()),
    })
    .meta({ id: 'PanelInfo' })

export const PluginInfo = z
    .strictObject({ id: z.string(), state: PluginState })
    .meta({ id: 'PluginInfo' })

export const CommandResult = z
    .union([
        z.strictObject({
            ok: z.literal(true),
            state: z.union([PanelState, PluginState]),
            changed: z.boolean(),
        }),
        z.strictObject({
            ok: z.literal(false),
            reason: z.enum(REFUSAL_REASONS),
        }),
    ])
    .meta({ id: 'CommandResult' })

/** Epoch milliseconds, or an infinity for a span with an open end. */
export const EpochMs = z
    .custom<number>((value) => typeof value === 'number' && !Number.isNaN(value), {
        message: 'expected epoch milliseconds',
    })
    .meta({ id: 'EpochMs', type: 'number' })

/** A point as an object, or as `[lat, lng]` with an optional altitude. */
export const LatLngLike = z
    .union([
        LatLng,
        z.tuple([z.number(), z.number()]),
        z.tuple([z.number(), z.number(), z.number()]),
    ])
    .meta({ id: 'LatLngLike' })

export const LayerTreeNode: z.ZodType = z
    .union([
        z.object({
            kind: z.literal('group'),
            id: LayerId,
            get children() {
                return z.array(LayerTreeNode)
            },
        }),
        z.object({ kind: z.literal('layer'), id: LayerId }),
    ])
    .meta({ id: 'LayerTreeNode' })

export const LayerLegend = z
    .object({
        type: z.enum(['gradient', 'categorical', 'text', 'none']),
        stops: z.array(z.string()).nullable(),
        min: z.number().nullable(),
        max: z.number().nullable(),
        unit: z.object({ label: z.string() }).nullable(),
        swatches: z.array(z.object({ color: z.string(), label: z.string() })).nullable(),
        colormap: z.string().nullable(),
    })
    .meta({ id: 'LayerLegend' })

export const CogCapabilities = z
    .object({
        hasColormap: z.boolean(),
        canChangeColormap: z.boolean(),
        colormapModified: z.boolean().optional(),
    })
    .meta({ id: 'CogCapabilities' })

export const Duration = z
    .object({
        years: z.number(),
        months: z.number(),
        weeks: z.number(),
        days: z.number(),
        hours: z.number(),
        minutes: z.number(),
        seconds: z.number(),
    })
    .meta({ id: 'Duration' })

export const TemporalExtent = z
    .object({
        start: DateTime.nullable(),
        end: DateTime.nullable(),
        interval: Duration.nullable(),
        periodAnchor: DateTime.nullable(),
    })
    .meta({ id: 'TemporalExtent' })

export const LayerRuns = z
    .object({
        runs: z.array(z.string()),
        selected: z.string().nullable(),
        step: z.string(),
        leadRange: z.tuple([z.number(), z.number()]).nullable(),
        lead: z.unknown(),
    })
    .meta({ id: 'LayerRuns' })

const CoverageSpan = z.object({
    start: EpochMs,
    end: EpochMs,
    at: EpochMs.optional(),
    unit: z.enum(['year', 'month', 'day', 'hour']).optional(),
})

export const LayerDataCoverage = z
    .object({
        outOfDataRange: z.boolean(),
        kind: z.enum(['continuous', 'sparse']).nullable(),
        spans: z.array(CoverageSpan).nullable(),
        requestedWindow: z.object({ start: EpochMs, end: EpochMs }).nullable(),
        periodic: z.boolean(),
    })
    .meta({ id: 'LayerDataCoverage' })

const BasemapGroupState = z.object({
    id: z.string(),
    name: z.string(),
    state: z.enum(['on', 'off', 'mixed']),
})

export const BasemapGroup = BasemapGroupState.extend({
    children: z.array(BasemapGroupState).optional(),
}).meta({ id: 'BasemapGroup' })

const MapPopupAction = z.object({ label: z.string() })

export const MapPopupRequest = z
    .object({
        latlng: LatLng,
        title: z.string().optional(),
        html: z.string().optional(),
        primaryAction: MapPopupAction.optional(),
        secondaryAction: MapPopupAction.optional(),
    })
    .meta({ id: 'MapPopupRequest' })

export const TYPES: Record<string, z.ZodType> = {
    LayerId,
    DateTime,
    TimeWindow,
    LatLng,
    Bounds,
    Feature,
    FeatureSelection,
    Chart,
    PanelInfo,
    PluginInfo,
    CommandResult,
    EpochMs,
    LatLngLike,
    LayerTreeNode,
    LayerLegend,
    CogCapabilities,
    Duration,
    TemporalExtent,
    LayerRuns,
    LayerDataCoverage,
    BasemapGroup,
    MapPopupRequest,
}
