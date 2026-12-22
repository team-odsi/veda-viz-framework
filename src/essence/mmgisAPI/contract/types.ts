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
}
