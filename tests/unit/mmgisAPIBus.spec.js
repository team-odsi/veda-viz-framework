import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

// Viewer_ drags the photosphere, model and PDF viewers in with it, and
// with them a bundled THREE build, react-pdf and WebVR. Nothing in this
// test touches a viewer, so stub the aggregator to keep the mmgisAPI
// import chain light in the jsdom test env.
vi.mock('../../src/essence/Basics/Viewer_/Viewer_', () => ({ default: {} }))

import { mmgisAPI } from '../../src/essence/mmgisAPI/mmgisAPI'
import { ALIASES } from '../../src/essence/mmgisAPI/contract/aliases'
import { installBusCheck } from '../../src/essence/mmgisAPI/contract/hook'

// These tests are about delivery, and use names no channel is declared under.
installBusCheck(null)

// The bus is a module-level singleton, so a subscription outliving its test is
// heard by the next one. Collected here so a test that fails partway through
// still unsubscribes.
const cleanups = []
const listen = (event, fn) => {
    cleanups.push(mmgisAPI.on(event, fn))
}

afterEach(() => {
    cleanups.splice(0).forEach((off) => off())
    vi.restoreAllMocks()
})

test('a listener receives the emitted payload', () => {
    const seen = []
    listen('test:payload', (data) => seen.push(data))
    mmgisAPI.emit('test:payload', { a: 1 })
    expect(seen).toEqual([{ a: 1 }])
})

test('a throwing listener does not reach the emitter', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    listen('test:isolation', () => { throw new Error('boom') })
    expect(() => mmgisAPI.emit('test:isolation', { a: 1 })).not.toThrow()
    expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('test:isolation'),
        expect.any(Error)
    )
})

test('a throwing listener does not stop later listeners', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const seen = []
    listen('test:order', () => { throw new Error('boom') })
    listen('test:order', () => { seen.push('second') })
    mmgisAPI.emit('test:order', {})
    expect(seen).toEqual(['second'])
})

test('wildcard listeners still receive event name and payload', () => {
    const seen = []
    listen('*', (type, data) => { seen.push([type, data]) })
    mmgisAPI.emit('test:wildcard', { v: 7 })
    expect(seen).toEqual([['test:wildcard', { v: 7 }]])
})

test('a throwing wildcard listener is isolated too', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const seen = []
    listen('*', () => { throw new Error('boom') })
    listen('test:wildcard-isolation', () => seen.push('specific'))

    expect(() => mmgisAPI.emit('test:wildcard-isolation', {})).not.toThrow()

    expect(seen).toEqual(['specific'])
    expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('wildcard listener'),
        expect.any(Error)
    )
})

test('a listener that unsubscribes mid-emit does not disturb the rest', () => {
    // Every listener registered when the emit began still receives it.
    const seen = []
    let offSecond
    listen('test:mutation', () => seen.push('first'))
    listen('test:mutation', () => {
        seen.push('second')
        offSecond()
    })
    offSecond = cleanups[cleanups.length - 1]
    listen('test:mutation', () => seen.push('third'))

    mmgisAPI.emit('test:mutation', {})
    expect(seen).toEqual(['first', 'second', 'third'])

    seen.length = 0
    mmgisAPI.emit('test:mutation', {})
    expect(seen).toEqual(['first', 'third'])
})

test('a listener that subscribes mid-emit is not called by that same emit', () => {
    const seen = []
    listen('test:late-subscribe', () => {
        seen.push('first')
        listen('test:late-subscribe', () => seen.push('added-during-emit'))
    })

    mmgisAPI.emit('test:late-subscribe', {})
    expect(seen).toEqual(['first'])

    seen.length = 0
    mmgisAPI.emit('test:late-subscribe', {})
    expect(seen).toEqual(['first', 'added-during-emit'])
})

test('specific listeners run before wildcards', () => {
    const order = []
    listen('*', () => order.push('wildcard'))
    listen('test:precedence', () => order.push('specific'))

    mmgisAPI.emit('test:precedence', {})
    expect(order).toEqual(['specific', 'wildcard'])
})

describe('old names', () => {
    let count = 0
    let warn
    let oldName
    let newName

    // A fresh pair each time, since a warning is only given once per name.
    beforeEach(() => {
        count += 1
        oldName = `test:old${count}`
        newName = `test:new${count}`
        ALIASES[oldName] = {
            to: newName,
            toNew: ({ name }) => ({ id: name }),
            toOld: ({ id }) => ({ name: id }),
        }
        warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    })
    afterEach(() => {
        delete ALIASES[oldName]
    })

    const collect = (event) => {
        const seen = []
        listen(event, (data) => seen.push(data))
        return seen
    }

    test('a listener under the old name gets the old payload', () => {
        const seen = collect(oldName)
        mmgisAPI.emit(newName, { id: 'a' })
        expect(seen).toEqual([{ name: 'a' }])
    })

    test('emitting the old name reaches listeners of both names once', () => {
        const old = collect(oldName)
        const current = collect(newName)
        mmgisAPI.emit(oldName, { name: 'a' })
        expect(current).toEqual([{ id: 'a' }])
        expect(old).toEqual([{ name: 'a' }])
    })

    test('without a conversion the payload is passed on as it is', () => {
        ALIASES[oldName] = { to: newName }
        const old = collect(oldName)
        const current = collect(newName)
        mmgisAPI.emit(oldName, { a: 1 })
        expect([old, current]).toEqual([[{ a: 1 }], [{ a: 1 }]])
    })

    test('off removes a listener registered under the old name', () => {
        const heard = vi.fn()
        mmgisAPI.on(oldName, heard)
        mmgisAPI.off(oldName, heard)
        mmgisAPI.emit(newName, { id: 'a' })
        expect(heard).not.toHaveBeenCalled()
    })

    test('a wildcard listener hears the current name once', () => {
        const seen = []
        listen('*', (type, data) => seen.push([type, data]))
        mmgisAPI.emit(oldName, { name: 'a' })
        expect(seen).toEqual([[newName, { id: 'a' }]])
    })

    test('says once that the name has changed', () => {
        listen(oldName, () => {})
        mmgisAPI.emit(oldName, { name: 'a' })
        mmgisAPI.emit(oldName, { name: 'b' })
        expect(warn.mock.calls).toEqual([
            [`[mmgisAPI] "${oldName}" is now "${newName}"`],
        ])
    })

    test('says when the current name is a command, which has no listeners', () => {
        ALIASES[oldName] = { to: newName, isCommand: true }
        listen(oldName, () => {})
        expect(warn.mock.calls).toEqual([
            [`[mmgisAPI] "${oldName}" is now "${newName}", a command: request it. Listeners do not hear requests`],
        ])
    })

    test('a payload that cannot be converted is logged, not thrown', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const current = collect(newName)
        const old = collect(oldName)
        expect(() => mmgisAPI.emit(oldName)).not.toThrow()
        expect(() => mmgisAPI.emit(newName)).not.toThrow()
        expect(old).toEqual([])
        expect(current).toEqual([undefined])
        expect(error).toHaveBeenCalledTimes(2)
    })

    test('emitting an old name for a command calls its provider', () => {
        const provider = vi.fn()
        cleanups.push(mmgisAPI.provide(newName, provider))
        mmgisAPI.emit(oldName, { name: 'a' })
        expect(provider).toHaveBeenCalledWith({ id: 'a' })
    })
})

describe('emitting a command', () => {
    const provide = (name, handler) => cleanups.push(mmgisAPI.provide(name, handler))

    test('calls its provider before emit returns, and still reaches listeners', () => {
        const calls = []
        provide('test:command', (data) => calls.push(['provider', data]))
        listen('test:command', (data) => calls.push(['listener', data]))
        mmgisAPI.emit('test:command', { a: 1 })
        expect(calls).toEqual([
            ['provider', { a: 1 }],
            ['listener', { a: 1 }],
        ])
    })

    test.each([
        ['throws', () => { throw new Error('boom') }],
        ['rejects', async () => { throw new Error('boom') }],
    ])('a provider that %s is logged and does not stop listeners', async (_how, handler) => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const heard = vi.fn()
        provide('test:failing', handler)
        listen('test:failing', heard)
        mmgisAPI.emit('test:failing')
        await Promise.resolve()
        expect(heard).toHaveBeenCalledTimes(1)
        expect(error).toHaveBeenCalledWith(
            expect.stringContaining('test:failing'),
            expect.any(Error)
        )
    })
})
