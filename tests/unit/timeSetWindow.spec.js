import { afterEach, beforeEach, expect, test, vi } from 'vitest'
vi.mock('../../src/essence/Basics/Viewer_/Viewer_', () => ({ default: {} }))
vi.mock('../../src/essence/Basics/Map_/Map_', () => ({ default: {} }))

import L_ from '../../src/essence/Basics/Layers_/Layers_'
import TimeControl from '../../src/essence/Basics/TimeControl_/TimeControl'
import { mmgisAPI } from '../../src/essence/mmgisAPI/mmgisAPI'
import { withoutBusCheck } from './contract/strictBusCheck'

const WINDOW = {
    startTime: '2025-01-01T00:00:00Z',
    endTime: '2025-02-01T00:00:00Z',
    currentTime: '2025-01-15T00:00:00Z',
}
let changes
let stop

beforeEach(() => {
    L_.configData = { time: { enabled: false } }
    TimeControl.init()
    TimeControl.enabled = true
    vi.spyOn(TimeControl, 'updateLayersTime').mockImplementation(() => [])
    vi.spyOn(TimeControl, 'reloadTimeLayers').mockImplementation(async () => [])
    changes = []
    stop = mmgisAPI.on('time:changed', (payload) => changes.push(payload))
})
afterEach(() => {
    stop()
    TimeControl.enabled = false
    vi.restoreAllMocks()
})

test('commits the window before the call returns', async () => {
    const answer = mmgisAPI.request('time:setWindow', WINDOW)
    expect(changes).toEqual([WINDOW])
    expect(await answer).toBe(true)
})

test('uses the end as the current time when none is given', () => {
    const { startTime, endTime } = WINDOW
    mmgisAPI.request('time:setWindow', { startTime, endTime })
    expect(changes).toEqual([{ startTime, endTime, currentTime: endTime }])
})

test('answers false and changes nothing while time is off', async () => {
    TimeControl.enabled = false
    expect(await mmgisAPI.request('time:setWindow', WINDOW)).toBe(false)
    expect(changes).toEqual([])
})

test.each([
    ['nothing', undefined],
    ['no times', {}],
    ['a null start', { ...WINDOW, startTime: null }],
    ['an end that is no time', { ...WINDOW, endTime: 'soon' }],
    ['a current time that is no time', { ...WINDOW, currentTime: 'soon' }],
])('answers false and changes nothing for %s', (_, params) =>
    withoutBusCheck(async () => {
        expect(await mmgisAPI.request('time:setWindow', params)).toBe(false)
        expect(changes).toEqual([])
    })())

test('emitting the earlier name still commits the window at once', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mmgisAPI.emit('time:changeRequested', WINDOW)
    expect(changes).toEqual([WINDOW])
})
