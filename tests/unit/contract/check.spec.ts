import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { z } from 'zod'

import { createBusCheck } from '../../../src/essence/mmgisAPI/contract/check'
import { command, event, none } from '../../../src/essence/mmgisAPI/contract/define'
import {
    awaitBusCheck,
    checkBus,
    installBusCheck,
} from '../../../src/essence/mmgisAPI/contract/hook'

const doc = 'For tests.'

const channels = {
    'demo:event': event({ payload: z.strictObject({ n: z.number() }), doc }),
    'demo:signal': event({ payload: none, doc }),
    'demo:any': event({ payload: z.unknown(), doc }),
    'demo:local': event({ payload: z.unknown(), local: true, doc }),
    'demo:list': event({ payload: z.object({ ids: z.array(z.string()) }), doc }),
    'demo:either': event({
        payload: z.object({ at: z.union([z.string(), z.object({ x: z.number() })]) }),
        doc,
    }),
    'demo:command': command({
        params: z.object({ id: z.string() }),
        result: z.object({ ok: z.boolean() }),
        doc,
    }),
}

const pluginConfigs = [
    {
        id: 'known',
        events: { said: { payload: '{ any }', doc }, picked: { type: 'LatLng', doc } },
        commands: { run: { params: '{ any }', doc }, goTo: { type: 'LatLng', doc } },
    },
    { id: 'open', events: { '*': { doc } } },
    { name: 'NoDeclarations' },
]

let report: ReturnType<typeof vi.fn>
let check: ReturnType<typeof createBusCheck>

beforeEach(() => {
    report = vi.fn()
    check = createBusCheck({ channels, pluginConfigs, report })
})

afterEach(() => installBusCheck(null))

const messages = () => report.mock.calls.map(([message]) => message)

describe('names', () => {
    test.each(['emit', 'on', 'provide', 'request'] as const)(
        '%s of an undeclared name is reported',
        (op) => {
            check(op, 'demo:nope')
            expect(messages()).toEqual([`[mmgisAPI] ${op} "demo:nope": is not declared`])
        }
    )

    test('names found on every object are not taken for declared', () => {
        check('emit', 'constructor')
        expect(report).toHaveBeenCalledTimes(1)
    })

    test.each([
        ['on', '*'],
        ['emit', 'custom:anything'],
        ['request', 'custom:anything'],
        ['provide', 'plugin:whatever:getVars'],
        ['request', 'plugin:whatever:getVars'],
        ['emit', 'plugin:open:any-name'],
        ['on', 'plugin:open:any-name'],
    ] as const)('%s "%s" is allowed', (op, name) => {
        check(op, name, { any: 'thing' })
        expect(messages()).toEqual([])
    })

    test.each(['plugin:nodeclarations:said', 'plugin:known:nope'])(
        'undeclared plugin name %s says how to declare it',
        (name) => {
            check('emit', name, {})
            expect(messages()).toEqual([
                `[mmgisAPI] emit "${name}": is not declared; declare it under "events" or "commands" in the plugin's config.json`,
            ])
        }
    )

    test('a plugin that may emit any name still declares its commands', () => {
        check('request', 'plugin:open:run')
        expect(messages()[0]).toContain('is not declared')
    })
})

describe('kinds', () => {
    test('emitting a command is allowed, and its payload is checked', () => {
        check('emit', 'demo:command', { id: 'a' })
        expect(messages()).toEqual([])
        check('emit', 'demo:command', { id: 5 })
        expect(messages()[0]).toContain('emit "demo:command": id:')
    })

    test('requesting an event is reported', () => {
        check('request', 'demo:event', { n: 1 })
        expect(messages()).toEqual([
            '[mmgisAPI] request "demo:event": is an event, so it cannot be requested',
        ])
    })

    test('emitting a plugin command is allowed', () => {
        check('emit', 'plugin:known:run', { a: 1 })
        expect(messages()).toEqual([])
    })
})

describe('values', () => {
    test('values that match are not reported', () => {
        check('emit', 'demo:event', { n: 1 })
        check('emit', 'demo:signal')
        check('request', 'demo:command', { id: 'a' })
        check('answer', 'demo:command', { ok: true })
        check('emit', 'plugin:known:picked', { lat: 1, lng: 2 })
        expect(messages()).toEqual([])
    })

    test('a bad payload names the field', () => {
        check('emit', 'demo:event', { n: 'x' })
        expect(messages()).toEqual([
            '[mmgisAPI] emit "demo:event": n: Invalid input: expected number, received string',
        ])
    })

    test('bad params name the field', () => {
        check('request', 'demo:command', {})
        expect(messages()[0]).toContain('request "demo:command": id: ')
    })

    test('a bad answer names the field', () => {
        check('answer', 'demo:command', { ok: 'yes' })
        expect(messages()[0]).toContain('answer "demo:command": ok: ')
    })

    test('a value that fits none of the alternatives says what each expected', () => {
        check('emit', 'demo:either', { at: { x: 'y' } })
        expect(messages()).toEqual([
            '[mmgisAPI] emit "demo:either": at: Invalid input: expected string, received object, or x: Invalid input: expected number, received string',
        ])
    })

    test.each(['picked', 'goTo'])('a plugin entry with a type is checked: %s', (name) => {
        check('emit', `plugin:known:${name}`, { lat: 1 })
        expect(messages()[0]).toContain('lng: ')
    })
})

describe('copying', () => {
    test.each([
        ['a function', () => {}],
        ['a symbol', Symbol('s')],
        ['an element', document.createElement('div')],
        ['a DOM event', new Event('click')],
    ])('%s is reported with its place', (_, value) => {
        check('emit', 'demo:any', { a: [{ b: value }] })
        expect(messages()).toEqual([
            '[mmgisAPI] emit "demo:any": a.0.b: cannot be copied to another window',
        ])
    })

    test('a value only structuredClone refuses is reported', () => {
        check('emit', 'demo:any', { a: new WeakMap() })
        expect(messages()).toEqual([
            '[mmgisAPI] emit "demo:any": cannot be copied to another window',
        ])
    })

    test('the same function is allowed on a local channel', () => {
        check('emit', 'demo:local', { a: () => {} })
        expect(messages()).toEqual([])
    })

    test('a value that contains itself can be copied', () => {
        const loop: Record<string, unknown> = {}
        loop.self = loop
        check('emit', 'demo:any', loop)
        expect(messages()).toEqual([])
    })

    test('functions are found where structuredClone is missing', () => {
        vi.stubGlobal('structuredClone', undefined)
        check('emit', 'demo:any', { fine: 1 })
        expect(messages()).toEqual([])
        check('emit', 'demo:any', { a: () => {} })
        vi.unstubAllGlobals()
        expect(report).toHaveBeenCalledTimes(1)
    })
})

describe('reporting', () => {
    test('the same problem is reported once', () => {
        for (let i = 0; i < 100; i++) check('emit', 'demo:event', { n: 'x' })
        expect(report).toHaveBeenCalledTimes(1)
    })

    test('the same problem at another index is not reported again', () => {
        check('emit', 'demo:list', { ids: [1] })
        check('emit', 'demo:list', { ids: ['a', 'b', 3, 4] })
        expect(report).toHaveBeenCalledTimes(1)
    })

    test('an undeclared name is reported once however it is used', () => {
        check('on', 'demo:nope')
        check('emit', 'demo:nope')
        expect(report).toHaveBeenCalledTimes(1)
    })

    test.each(['demo:nope', 'demo:event'])(
        'a mistaken request for %s is not reported again for its answer',
        (name) => {
            check('request', name, { n: 1 })
            check('answer', name, 'anything')
            expect(report).toHaveBeenCalledTimes(1)
        }
    )

    test('a payload that throws when read is reported, not thrown', () => {
        const bad = {
            get n() {
                throw new Error('boom')
            },
        }
        expect(() => check('emit', 'demo:event', bad)).not.toThrow()
        expect(messages()).toEqual([
            '[mmgisAPI] emit "demo:event": could not be checked: boom',
        ])
    })

    test('a report that throws reaches the caller every time', () => {
        report.mockImplementation((message) => {
            throw new Error(message)
        })
        expect(() => check('emit', 'demo:nope')).toThrow('is not declared')
        expect(() => check('emit', 'demo:nope')).toThrow('is not declared')
    })
})

describe('hook', () => {
    test('calls made before the checker is installed are checked when it is', () => {
        awaitBusCheck()
        checkBus('emit', 'demo:nope')
        installBusCheck(check)
        expect(report).toHaveBeenCalledTimes(1)
    })

    test('at most 500 calls are kept', () => {
        const seen = vi.fn()
        awaitBusCheck()
        for (let i = 0; i < 600; i++) checkBus('emit', 'demo:event', { n: i })
        installBusCheck(seen)
        expect(seen).toHaveBeenCalledTimes(500)
        expect(seen).toHaveBeenLastCalledWith('emit', 'demo:event', { n: 499 })
    })

    test('nothing is kept unless a checker is awaited', () => {
        checkBus('emit', 'demo:nope')
        installBusCheck(check)
        expect(report).not.toHaveBeenCalled()
    })
})

describe('plugin declarations that cannot be read', () => {
    const build = (config: object) => {
        const check = createBusCheck({
            channels,
            pluginConfigs: [config, { id: 'known', events: { said: { doc } } }],
            report,
        })
        check('emit', 'plugin:known:said')
        return report.mock.calls.flat()
    }

    test('a broken entry is reported with its plugin, and the others still count', () => {
        const [message, ...rest] = build({ id: 'broken', events: { s: null } })
        expect(message).toMatch(/^\[mmgisAPI\] plugin "broken": its channels could not be read: /)
        expect(rest).toEqual([])
    })

    test('a plugin with nothing in `events` is fine', () => {
        expect(build({ id: 'empty', events: null })).toEqual([])
    })

    test('an unknown type name is reported', () => {
        expect(build({ id: 'typo', events: { s: { type: 'TimeWindw', doc } } })).toEqual([
            '[mmgisAPI] plugin "typo": "s" has the unknown type "TimeWindw", so it is not checked',
        ])
    })
})
