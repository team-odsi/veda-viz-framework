import { describe, expect, test } from 'vitest'

import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { TYPES } from '../../../src/essence/mmgisAPI/contract/types'
import { readPluginConfigs } from './readPluginConfigs'
import { scanRepo } from './scanBus'

const EVENT_ROLES = ['emits', 'listens']

const plugins = readPluginConfigs()
    .map(({ config }) => config)
    .filter(({ id }) => id)

/** Full channel name -> 'event' or 'command', for core and every plugin. */
const declared = new Map(Object.entries(CHANNELS).map(([name, { kind }]) => [name, kind]))
for (const { id, events = {}, commands = {} } of plugins) {
    // The bus itself provides this one for every plugin it hands an API to.
    declared.set(`plugin:${id}:getVars`, 'command')
    for (const name of Object.keys(events)) declared.set(`plugin:${id}:${name}`, 'event')
    for (const name of Object.keys(commands)) declared.set(`plugin:${id}:${name}`, 'command')
}

const { uses } = scanRepo()
const show = ({ name, role, file, line }) => `${name} (${role} at ${file}:${line})`

describe('channel declarations', () => {
    test('every name used in the source is declared', () => {
        expect(uses.filter(({ name }) => !declared.has(name)).map(show)).toEqual([])
    })

    test('every declared core channel is emitted or provided', () => {
        const sent = new Set(
            uses.filter(({ role }) => role === 'emits' || role === 'provides').map((u) => u.name)
        )
        expect(Object.keys(CHANNELS).filter((name) => !sent.has(name))).toEqual([])
    })

    test('every use matches its kind', () => {
        const wrong = uses.filter(({ name, role }) => {
            const kind = declared.get(name)
            return kind && (kind === 'event') !== EVENT_ROLES.includes(role)
        })
        expect(wrong.map(show)).toEqual([])
    })

    test('the channels that cannot cross an iframe are exactly these', () => {
        const local = Object.keys(CHANNELS).filter((name) => CHANNELS[name].local)
        expect(local.sort()).toEqual([
            'feature:active',
            'layer:visibilityChange',
            'map:addOverlay',
            'map:click',
            'map:featureClick',
            'map:mousemove',
            'map:move',
            'map:moveend',
            'plugin:info:showFeature',
            'tool:change',
        ])
    })

    test('every channel says what it is for', () => {
        expect(Object.keys(CHANNELS).filter((name) => !CHANNELS[name].doc.trim())).toEqual([])
    })
})

describe('plugin declarations', () => {
    test('ids are unique and well formed', () => {
        const ids = plugins.map(({ id }) => id)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids.filter((id) => !/^[a-z][a-z0-9-]*$/.test(id))).toEqual([])
    })

    test('entries say what they are for, and name only shared types', () => {
        const problems = []
        for (const { id, events = {}, commands = {} } of plugins) {
            for (const [name, entry] of Object.entries({ ...events, ...commands })) {
                if (!entry.doc?.trim()) problems.push(`${id}:${name} has no doc`)
                if (entry.type && !TYPES[entry.type]) {
                    problems.push(`${id}:${name} names an unknown type "${entry.type}"`)
                }
            }
        }
        expect(problems).toEqual([])
    })
})
