import { describe, expect, test } from 'vitest'

import { ALIASES } from '../../../src/essence/mmgisAPI/contract/aliases'
import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { readPluginConfigs } from './readPluginConfigs'

const pluginChannels = readPluginConfigs().flatMap(({ config: { id, events, commands } }) =>
    Object.keys({ ...events, ...commands }).map((name) => `plugin:${id}:${name}`)
)
const declared = new Set([...Object.keys(CHANNELS), ...pluginChannels])

describe('old names', () => {
    test('each leads to a declared channel', () => {
        const targets = Object.values(ALIASES).map(({ to }) => to)
        expect(targets.filter((name) => !declared.has(name))).toEqual([])
    })

    test('none is still declared as a channel of its own', () => {
        expect(Object.keys(ALIASES).filter((name) => declared.has(name))).toEqual([])
    })
})
