import { describe, expect, test, vi } from 'vitest'

import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { createBusCheck, type Op } from '../../../src/essence/mmgisAPI/contract/check'

const problemsOf = (op: Op, name: string, data: unknown) => {
    const report = vi.fn()
    createBusCheck({ channels: CHANNELS, pluginConfigs: [], report })(op, name, data)
    return report.mock.calls.flat()
}

const start = '2025-01-01T00:00:00Z'
const end = '2025-02-01T00:00:00Z'
const corners = { southWest: { lat: 1, lng: 2 }, northEast: { lat: 3, lng: 4 } }

describe('core channels accept what their handlers do', () => {
    test.each<[Op, string, unknown]>([
        ['request', 'time:set', { startTime: 7200, endTime: 0, isRelative: true, timeOffset: 3600 }],
        ['request', 'time:set', { startTime: start, endTime: end }],
        ['emit', 'time:changeRequested', { startTime: start, endTime: end }],
        ['request', 'layers:getLoadStatus', null],
        ['request', 'layers:getLegend', undefined],
        ['request', 'layers:setColormap', { layerUUID: 'a', colormap: null, min: null, max: null }],
        ['request', 'map:fitBounds', [[1, 2], [3, 4]]],
        ['request', 'map:fitBounds', { bounds: corners }],
    ])('%s %s %j', (op, name, data) => {
        expect(problemsOf(op, name, data)).toEqual([])
    })

    test('bare corner objects are refused by map:fitBounds, which only reads them in `bounds`', () => {
        expect(problemsOf('request', 'map:fitBounds', corners)).not.toEqual([])
    })
})
