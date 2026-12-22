import { afterEach, expect, test, vi } from 'vitest'
import { z } from 'zod'

// Viewer_ pulls in the photosphere, model and PDF viewers. Nothing here opens
// a viewer, so a stub keeps the import light.
vi.mock('../../../src/essence/Basics/Viewer_/Viewer_', () => ({ default: {} }))

import { createBusCheck } from '../../../src/essence/mmgisAPI/contract/check'
import { command, event, none } from '../../../src/essence/mmgisAPI/contract/define'
import { installBusCheck } from '../../../src/essence/mmgisAPI/contract/hook'
import { LayerId } from '../../../src/essence/mmgisAPI/contract/types'
import { mmgisAPI } from '../../../src/essence/mmgisAPI/mmgisAPI'

const channels = {
    'layers:orderChanged': event({
        payload: z.strictObject({ order: z.array(LayerId) }),
        doc: 'The layers were reordered.',
    }),
    'demo:count': command({ params: none, result: z.number(), doc: 'Counts.' }),
}

const throwing = (message) => {
    throw new Error(message)
}

const install = (report) =>
    installBusCheck(createBusCheck({ channels, pluginConfigs: [], report }))

const cleanups = []
const listen = (name, fn) => cleanups.push(mmgisAPI.on(name, fn))
const provide = (name, fn) => cleanups.push(mmgisAPI.provide(name, fn))

afterEach(() => {
    cleanups.splice(0).forEach((off) => off())
    installBusCheck(null)
    vi.unstubAllEnvs()
})

test('a bad payload throws at the emitter, naming the field, and is not delivered', () => {
    install(throwing)
    const listener = vi.fn()
    listen('layers:orderChanged', listener)
    expect(() => mmgisAPI.emit('layers:orderChanged', {})).toThrow(
        '[mmgisAPI] emit "layers:orderChanged": order: Invalid input: expected array, received undefined'
    )
    expect(listener).not.toHaveBeenCalled()
})

test('a checker that only reports leaves delivery alone', () => {
    const report = vi.fn()
    install(report)
    const listener = vi.fn()
    listen('layers:orderChanged', listener)
    const payload = {}
    mmgisAPI.emit('layers:orderChanged', payload)
    expect(report).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][0]).toBe(payload)
})

test('a payload the checker cannot read is still delivered', () => {
    const report = vi.fn()
    install(report)
    const listener = vi.fn()
    listen('layers:orderChanged', listener)
    const payload = {
        get order() {
            throw new Error('boom')
        },
    }
    mmgisAPI.emit('layers:orderChanged', payload)
    expect(report).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][0]).toBe(payload)
})

test('listening to and providing an undeclared name are reported', () => {
    const report = vi.fn()
    install(report)
    listen('demo:heard', () => {})
    provide('demo:provided', () => {})
    expect(report.mock.calls.flat()).toEqual([
        '[mmgisAPI] on "demo:heard": is not declared',
        '[mmgisAPI] provide "demo:provided": is not declared',
    ])
})

test.each([
    ['plain', () => 'three'],
    ['promised', () => Promise.resolve('three')],
])('a wrong %s answer is reported and still arrives', async (_, handler) => {
    const report = vi.fn()
    install(report)
    provide('demo:count', handler)
    await expect(mmgisAPI.request('demo:count')).resolves.toBe('three')
    expect(report.mock.calls.flat()).toEqual([
        '[mmgisAPI] answer "demo:count": Invalid input: expected number, received string',
    ])
})

test('bad params are reported and still reach the provider', async () => {
    const report = vi.fn()
    install(report)
    const handler = vi.fn(() => 3)
    provide('demo:count', handler)
    await mmgisAPI.request('demo:count', 'extra')
    expect(report).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith('extra')
})

test('a report that throws on an answer rejects the request', async () => {
    install(throwing)
    provide('demo:count', async () => 'three')
    await expect(mmgisAPI.request('demo:count')).rejects.toThrow('answer "demo:count"')
})

test('a provider that fails rejects the request with its own error', async () => {
    const report = vi.fn()
    install(report)
    const failure = new Error('no count')
    provide('demo:count', () => Promise.reject(failure))
    await expect(mmgisAPI.request('demo:count')).rejects.toBe(failure)
    expect(report).not.toHaveBeenCalled()
})

test('a request calls its provider before returning', () => {
    install(throwing)
    const handler = vi.fn(() => 3)
    provide('demo:count', handler)
    mmgisAPI.request('demo:count')
    expect(handler).toHaveBeenCalledTimes(1)
})

test('without a checker nothing is reported', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => mmgisAPI.emit('demo:nope', { a: () => {} })).not.toThrow()
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
})

test('production does not check, even with a checker installed', () => {
    install(throwing)
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => mmgisAPI.emit('demo:nope')).not.toThrow()
})
