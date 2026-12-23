// Mirrors ScaleControl in mapbox-gl 3.20 and maplibre-gl 5.21; recheck on upgrade.

import type { ScaleBarUnits } from './types/view'

export const SCALE_BAR_MAX_WIDTH_PX = 100

export type ScaleBarUnit = 'meter' | 'kilometer' | 'foot' | 'mile'
export type ScaleBarLabelFormatter = (distance: number, unit: ScaleBarUnit) => string

const FEET_PER_METER = 3.2808
const FEET_PER_MILE = 5280
const METERS_PER_KILOMETER = 1000

const UNIT_ABBREVIATIONS: Record<ScaleBarUnit, string> = {
    meter: 'm',
    kilometer: 'km',
    foot: 'ft',
    mile: 'mi',
}

export const plainScaleBarLabel: ScaleBarLabelFormatter = (distance, unit) =>
    `${distance} ${UNIT_ABBREVIATIONS[unit]}`

export const localizedScaleBarLabelFor =
    (language?: string | string[] | null): ScaleBarLabelFormatter =>
    (distance, unit) => {
        try {
            return new Intl.NumberFormat(language ?? undefined, {
                style: 'unit',
                unitDisplay: 'short',
                unit,
            }).format(distance)
        } catch {
            return plainScaleBarLabel(distance, unit)
        }
    }

const roundDecimal = (value: number): number => {
    const multiplier = Math.pow(10, Math.ceil(-Math.log(value) / Math.LN10))
    return Math.round(value * multiplier) / multiplier
}

const roundDownToLadder = (value: number): number => {
    const pow10 = Math.pow(10, `${Math.floor(value)}`.length - 1)
    const d = value / pow10
    const step = d >= 10 ? 10 : d >= 5 ? 5 : d >= 3 ? 3 : d >= 2 ? 2 : d >= 1 ? 1 : roundDecimal(d)
    return pow10 * step
}

const unitDistanceFor = (
    maxMeters: number,
    units: ScaleBarUnits,
): { distance: number; unit: ScaleBarUnit } => {
    if (units === 'imperial') {
        const feet = FEET_PER_METER * maxMeters
        return feet > FEET_PER_MILE
            ? { distance: feet / FEET_PER_MILE, unit: 'mile' }
            : { distance: feet, unit: 'foot' }
    }
    return maxMeters >= METERS_PER_KILOMETER
        ? { distance: maxMeters / METERS_PER_KILOMETER, unit: 'kilometer' }
        : { distance: maxMeters, unit: 'meter' }
}

export const scaleBarFor = (
    maxMeters: number,
    maxWidthPx: number,
    units: ScaleBarUnits = 'metric',
    formatLabel: ScaleBarLabelFormatter = plainScaleBarLabel,
): { label: string; widthPx: number } | null => {
    if (!Number.isFinite(maxMeters) || !(maxMeters > 0) || !(maxWidthPx > 0)) return null
    const { distance, unit } = unitDistanceFor(maxMeters, units)
    const rounded = roundDownToLadder(distance)
    return {
        label: formatLabel(rounded, unit),
        widthPx: (maxWidthPx * rounded) / distance,
    }
}
