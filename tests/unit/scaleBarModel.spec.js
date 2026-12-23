import { describe, test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
    SCALE_BAR_MAX_WIDTH_PX,
    localizedScaleBarLabelFor,
    plainScaleBarLabel,
    scaleBarFor,
} from '../../src/essence/Basics/MapEngines/scaleBarModel.ts'

const versionOf = (name) =>
    JSON.parse(readFileSync(resolve(process.cwd(), 'node_modules', name, 'package.json'), 'utf8')).version

describe('scaleBarFor', () => {
    test('the longest bar is the 100 px the on-screen control is built with', () => {
        expect(SCALE_BAR_MAX_WIDTH_PX).toBe(100)
    })

    // maxMeters is the ground distance 100 px cover; the bar is the largest
    // 1-2-3-5-10 value that fits, and its width keeps that proportion.
    test.each([
        ['metres below 1000 m', 999, 'metric', '500 m', (100 * 500) / 999],
        ['kilometres from 1000 m', 1000, 'metric', '1 km', 100],
        ['a 5 step', 734000, 'metric', '500 km', (100 * 500) / 734],
        ['a 3 step', 35, 'metric', '30 m', (100 * 30) / 35],
        ['a 2 step', 250, 'metric', '200 m', (100 * 200) / 250],
        ['a 1 step', 12, 'metric', '10 m', (100 * 10) / 12],
        ['a distance under one unit', 0.42, 'metric', '0.4 m', (100 * 0.4) / 0.42],
        // Under one unit the libraries round to the nearest decimal, so the bar can pass 100 px.
        ['a distance just under one foot', 0.3, 'imperial', '1 ft', 100 / (3.2808 * 0.3)],
        ['feet up to 5280 ft', 1609.3, 'imperial', '5000 ft', (100 * 5000) / (3.2808 * 1609.3)],
        ['miles above 5280 ft', 1609.4, 'imperial', '1 mi', (100 * 5280) / (3.2808 * 1609.4)],
        ['miles at a country scale', 500000, 'imperial', '300 mi', (100 * 300 * 5280) / (3.2808 * 500000)],
    ])('%s: %d m in %s is "%s"', (_name, maxMeters, units, label, widthPx) => {
        const bar = scaleBarFor(maxMeters, 100, units)
        expect(bar.label).toBe(label)
        expect(bar.widthPx).toBeCloseTo(widthPx, 6)
    })

    test('from one unit up, the bar is never longer than the width it was given', () => {
        for (const maxMeters of [7, 99, 1000, 4321, 9.9e6]) {
            expect(scaleBarFor(maxMeters, 100, 'metric').widthPx).toBeLessThanOrEqual(100)
            expect(scaleBarFor(maxMeters, 100, 'imperial').widthPx).toBeLessThanOrEqual(100)
        }
    })

    test('units default to metric', () => {
        expect(scaleBarFor(2500, 100).label).toBe('2 km')
    })

    test.each([
        ['zero metres', 0, 100],
        ['negative metres', -5, 100],
        ['NaN metres', NaN, 100],
        ['infinite metres', Infinity, 100],
        ['no width', 1000, 0],
    ])('%s gives no bar', (_name, maxMeters, maxWidthPx) => {
        expect(scaleBarFor(maxMeters, maxWidthPx, 'metric')).toBeNull()
    })
})

describe('scale bar labels', () => {
    test('the plain label is the number, a space and the abbreviation', () => {
        expect(plainScaleBarLabel(1000, 'kilometer')).toBe('1000 km')
        expect(plainScaleBarLabel(500, 'foot')).toBe('500 ft')
    })

    test('the localized label groups thousands the way the language does', () => {
        expect(localizedScaleBarLabelFor('en')(1000, 'kilometer')).toBe('1,000 km')
        expect(localizedScaleBarLabelFor('en')(2000, 'mile')).toBe('2,000 mi')
        expect(localizedScaleBarLabelFor('en')(500, 'meter')).toBe('500 m')
    })

    test('no language uses the runtime default, without throwing', () => {
        for (const language of [undefined, null]) {
            expect(localizedScaleBarLabelFor(language)(5, 'meter')).toContain('5')
        }
    })

    test('a language the runtime rejects falls back to the plain label', () => {
        expect(localizedScaleBarLabelFor('not a locale')(1000, 'kilometer')).toBe('1000 km')
    })
})

// scaleBarModel.ts copies the rounding and unit rules of these two controls.
// A minor upgrade of either fails here: reread its ScaleControl, then move the pin.
describe('the library versions the scale bar rules were copied from', () => {
    test.each([
        ['mapbox-gl', '3.20.'],
        ['maplibre-gl', '5.21.'],
    ])('%s is %sx', (name, prefix) => {
        expect(versionOf(name).startsWith(prefix)).toBe(true)
    })
})
