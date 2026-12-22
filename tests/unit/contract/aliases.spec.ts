import { describe, expect, test } from 'vitest'

import { ALIASES } from '../../../src/essence/mmgisAPI/contract/aliases'
import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { readPluginConfigs } from './readPluginConfigs'

const pluginChannels = readPluginConfigs().flatMap(({ config: { id, events, commands } }) =>
    Object.keys({ ...events, ...commands }).map((name) => `plugin:${id}:${name}`)
)
const declared = new Set([...Object.keys(CHANNELS), ...pluginChannels])
const commands = new Set([
    ...Object.keys(CHANNELS).filter((name) => CHANNELS[name].kind === 'command'),
    ...readPluginConfigs().flatMap(({ config }) =>
        Object.keys(config.commands ?? {}).map((name) => `plugin:${config.id}:${name}`)
    ),
])

describe('old names', () => {
    test('each leads to a declared channel', () => {
        const targets = Object.values(ALIASES).map(({ to }) => to)
        expect(targets.filter((name) => !declared.has(name))).toEqual([])
    })

    test('those that lead to a command say so', () => {
        const wrong = Object.keys(ALIASES).filter(
            (name) => Boolean(ALIASES[name].isCommand) !== commands.has(ALIASES[name].to)
        )
        expect(wrong).toEqual([])
    })

    test('none is still declared as a channel of its own', () => {
        expect(Object.keys(ALIASES).filter((name) => declared.has(name))).toEqual([])
    })
})

const FEATURE = { type: 'Feature', properties: {}, geometry: null }

/** What each old name carried, beside what its channel carries now. */
const PAYLOADS: Array<[string, unknown, unknown]> = [
    [
        'layer:opacityChange',
        { layerName: 'a', opacity: 0.5 },
        { layerId: 'a', opacity: 0.5 },
    ],
    ['layer:listedChange', { listed: { a: false } }, { listed: { a: false } }],
    [
        'layer:runChange',
        { layerName: 'a', run: 'r', start: null, end: null },
        { layerId: 'a', run: 'r', start: null, end: null },
    ],
    ['layer:viewportLoaded', { layerName: 'a' }, { layerId: 'a' }],
    ['tool:change', { activeToolName: 'DrawTool' }, { toolName: 'DrawTool' }],
    [
        'tool:toggleSeparated',
        { toggledToolName: 'LegendTool', visible: true },
        { toolName: 'LegendTool', visible: true },
    ],
    [
        'feature:active',
        { activeFeature: { feature: FEATURE, layerName: 'a' } },
        { feature: FEATURE, layerId: 'a' },
    ],
    ['feature:active', { activeFeature: null }, { feature: null, layerId: null }],
    [
        'websocket:change',
        { layer: 'a', type: 't', data: { b: 1 } },
        { layer: 'a', type: 't', data: { b: 1 } },
    ],
]

describe.each(PAYLOADS)('%s', (name, old, current) => {
    const { to, toNew = (data) => data, toOld = (data) => data } = ALIASES[name] ?? {}

    test('is sent on with the current payload', () => {
        expect(toNew(old)).toEqual(current)
        const channel = CHANNELS[to]
        expect(channel.kind === 'event' && channel.payload.safeParse(current).success).toBe(true)
    })

    test('is heard with the payload it always had', () => {
        expect(toOld(current)).toEqual(old)
    })
})
