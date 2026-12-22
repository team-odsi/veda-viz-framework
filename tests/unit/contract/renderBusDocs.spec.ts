import { describe, expect, test } from 'vitest'
import { z } from 'zod'

import { command, event, none } from '../../../src/essence/mmgisAPI/contract/define'
import { LayerId, TimeWindow, TYPES } from '../../../src/essence/mmgisAPI/contract/types'
import {
    blockIds,
    findBlocks,
    renderBlock,
    renderOldNames,
    renderConnections,
    renderTable,
    renderTypes,
    replaceBlocks,
} from './renderBusDocs'

const channels = {
    'demo:second': event({ payload: none, doc: 'Second.' }),
    'demo:first': event({ payload: z.object({ id: LayerId }), doc: 'First.' }),
    'demo:get': command({
        params: LayerId.optional(),
        result: LayerId.nullable(),
        doc: 'Get it',
    }),
    'map:click': event({ payload: z.unknown(), doc: 'A click.', local: true }),
    'map:comparison:enabled': event({ payload: TimeWindow, doc: 'Started.' }),
    'plugin:old:get': command({ params: none, result: none, doc: 'Classic.', legacy: true }),
}

const pluginConfigs = [
    { dirName: 'Classic', config: { name: 'Classic' } },
    {
        dirName: 'MyChart',
        config: {
            id: 'my-chart',
            events: {
                drawn: { payload: "{ mode: 'a' | 'b' }", doc: 'Uses a | b.\nTwice.' },
                cleared: { doc: 'Cleared.' },
                picked: { type: 'FeatureSelection', doc: 'Picked.' },
            },
            commands: {
                fetch: { type: 'FeatureSelection', result: 'boolean', doc: 'Fetch.' },
                read: { params: 'none', result: '{ a } | null', doc: 'Read.' },
            },
        },
    },
]

const data = { channels, pluginConfigs }
const lines = (...rows: string[]) => rows.join('\n')

describe('renderTable', () => {
    test('lists the events of a domain by name', () => {
        expect(renderTable('demo', 'event', data)).toBe(
            lines(
                '| Event | Payload | Description |',
                '|-------|---------|-------------|',
                '| `demo:first` | `{ id: LayerId }` | First. |',
                '| `demo:second` | none | Second. |'
            )
        )
    })

    test('lists the commands of a domain, with pipes escaped', () => {
        expect(renderTable('demo', 'command', data)).toBe(
            lines(
                '| Provider | Params | Returns | Description |',
                '|----------|--------|---------|-------------|',
                '| `demo:get` | `LayerId` (optional) | `LayerId \\| null` | Get it |'
            )
        )
    })

    test('says which channels only bundled plugins can use', () => {
        expect(renderTable('map', 'event', data)).toContain(
            '| `map:click` | `any` | Bundled plugins only. A click. |'
        )
    })

    test('keeps comparison channels out of the map table', () => {
        expect(renderTable('map', 'event', data)).not.toContain('map:comparison')
        expect(renderTable('comparison', 'event', data)).toContain(
            '| `map:comparison:enabled` | `TimeWindow` | Started. |'
        )
    })

    test('lists the events a plugin declares', () => {
        expect(renderTable('plugin:my-chart', 'event', data)).toBe(
            lines(
                '| Event | Payload | Description |',
                '|-------|---------|-------------|',
                '| `plugin:my-chart:cleared` | none | Cleared. |',
                "| `plugin:my-chart:drawn` | `{ mode: 'a' \\| 'b' }` | Uses a \\| b. Twice. |",
                '| `plugin:my-chart:picked` | `FeatureSelection` | Picked. |'
            )
        )
    })

    test("reads a plugin command's type as its params", () => {
        const table = renderTable('plugin:my-chart', 'command', data)
        expect(table).toContain(
            '| `plugin:my-chart:fetch` | `FeatureSelection` | `boolean` | Fetch. |'
        )
        expect(table).toContain('| `plugin:my-chart:read` | none | `{ a } \\| null` | Read. |')
    })

    test('lists plugin channels that core declares under the plugin', () => {
        expect(renderTable('plugin:old', 'command', data)).toContain(
            '| `plugin:old:get` | none | none | Classic. |'
        )
    })

    test('leaves a pipe that is already escaped alone', () => {
        const escaped = { 'demo:x': event({ payload: none, doc: 'a \\| b' }) }
        expect(renderTable('demo', 'event', { channels: escaped, pluginConfigs: [] })).toContain(
            '| a \\| b |'
        )
    })

    test('refuses a domain with nothing to list', () => {
        expect(() => renderTable('nope', 'event', data)).toThrow('No event channels in "nope"')
        expect(() => renderTable('comparison', 'command', data)).toThrow('"comparison"')
    })
})

describe('renderTypes', () => {
    test('shows the shape of each type, naming the types inside it', () => {
        const types = {
            Pick: z.object({ id: LayerId, at: LayerId.nullable() }).meta({ id: 'Pick' }),
            Name: z.string().meta({ id: 'Name' }),
        }
        expect(renderTypes(types)).toBe(
            lines(
                '| Type | Shape |',
                '|------|-------|',
                '| `Name` | `string` |',
                '| `Pick` | `{ id: LayerId, at: LayerId \\| null }` |'
            )
        )
    })

    test('never describes a shared type as itself', () => {
        for (const row of renderTypes(TYPES).split('\n').slice(2)) {
            const [, name, shape] = row.match(/^\| (\S+) \| (.+) \|$/) as string[]
            expect(shape).not.toBe(name)
        }
    })
})

describe('blocks', () => {
    const page = lines(
        'Intro',
        '<!-- bus:demo:event -->',
        'stale',
        '<!-- /bus -->',
        'Middle',
        '<!-- bus:plugin:my-chart:command -->',
        '<!-- /bus -->',
        '<!-- bus:types -->',
        '<!-- /bus -->',
        'End',
        ''
    )

    test('finds each block with its id and content', () => {
        expect(findBlocks(page)).toEqual([
            { id: 'demo:event', body: 'stale' },
            { id: 'plugin:my-chart:command', body: '' },
            { id: 'types', body: '' },
        ])
    })

    test('replaces what is between the markers and nothing else', () => {
        expect(replaceBlocks(page, (id) => `$& ${id}\nrow`)).toBe(
            lines(
                'Intro',
                '<!-- bus:demo:event -->',
                '',
                '$& demo:event',
                'row',
                '',
                '<!-- /bus -->',
                'Middle',
                '<!-- bus:plugin:my-chart:command -->',
                '',
                '$& plugin:my-chart:command',
                'row',
                '',
                '<!-- /bus -->',
                '<!-- bus:types -->',
                '',
                '$& types',
                'row',
                '',
                '<!-- /bus -->',
                'End',
                ''
            )
        )
    })

    test('replacing twice changes nothing more', () => {
        const once = replaceBlocks(page, (id) => renderBlock(id, data))
        expect(replaceBlocks(once, (id) => renderBlock(id, data))).toBe(once)
    })

    test('keeps CRLF line endings', () => {
        const crlf = page.replaceAll('\n', '\r\n')
        const result = replaceBlocks(crlf, () => 'a\nb')
        expect(result).toBe(replaceBlocks(page, () => 'a\nb').replaceAll('\n', '\r\n'))
        expect(findBlocks(result)[0]).toEqual({ id: 'demo:event', body: 'a\nb' })
    })

    test('refuses a block that is never closed', () => {
        const open = lines('<!-- bus:a:event -->', 'x', '<!-- bus:b:event -->', '<!-- /bus -->')
        expect(() => findBlocks(open)).toThrow('<!-- bus:a:event --> has no <!-- /bus -->')
        expect(() => replaceBlocks('<!-- bus:a:event -->', () => '')).toThrow('bus:a:event')
    })

    test('renders the block an id asks for', () => {
        expect(renderBlock('demo:event', data)).toBe(renderTable('demo', 'event', data))
        expect(renderBlock('plugin:my-chart:command', data)).toBe(
            renderTable('plugin:my-chart', 'command', data)
        )
        expect(renderBlock('types', data)).toBe(renderTypes(TYPES))
        expect(() => renderBlock('demo:state', data)).toThrow('demo:state')
    })

    test('lists old names with what they are called now', () => {
        const aliases = { 'b:old': { to: 'b:current' }, 'a:old': { to: 'a:current' } }
        expect(renderOldNames(aliases).split('\n').slice(2)).toEqual([
            '| `a:old` | `a:current` |',
            '| `b:old` | `b:current` |',
        ])
    })

    test('lists the blocks that together show every channel once', () => {
        expect(blockIds(data)).toEqual([
            'comparison:event',
            'demo:command',
            'demo:event',
            'map:event',
            'old-names',
            'plugin:my-chart:command',
            'plugin:my-chart:event',
            'plugin:old:command',
            'types',
        ])
    })
})

describe('renderConnections', () => {
    const use = (name: string, role: string, owner: string) => ({
        name,
        role,
        owner,
        file: `src/essence/Tools/${owner}/x.js`,
        line: 1,
    })
    const page = renderConnections({
        channels: { 'demo:first': channels['demo:first'], 'demo:get': channels['demo:get'] },
        pluginConfigs,
        uses: [
            use('demo:first', 'emits', 'core'),
            use('demo:first', 'listens', 'Timeline'),
            use('demo:first', 'listens', 'AOI'),
            use('demo:first', 'listens', 'AOI'),
            use('demo:get', 'provides', 'core'),
            use('demo:get', 'requests', 'Card'),
            use('plugin:my-chart:getVars', 'requests', 'Card'),
        ],
        unresolved: [
            { file: 'src/essence/Tools/B/b.js', line: 9, text: 'mmgisEmit(event, {\n    a: 1 })' },
            { file: 'src/essence/Tools/B/b.js', line: 12, text: 'mmgisEmit(event, null)' },
            { file: 'src/essence/Tools/A/a.js', line: 3, text: 'mmgisOn(\n    events.ready,\n    f)' },
            { file: 'src/essence/Tools/C/c.js', line: 3, text: 'mmgisEmit(action)' },
        ],
    })

    test('is a page of the docs site', () => {
        expect(page.startsWith('---\nlayout: page\n')).toBe(true)
        expect(page).toContain('\nparent: Main\ngrand_parent: JavaScript API\nnav_order: 2\n---\n')
        expect(page.endsWith('\n')).toBe(true)
    })

    test('names each side of a channel once, in order', () => {
        expect(page).toContain(
            lines(
                '| Channel | Emitted or provided by | Used by |',
                '|---------|------------------------|---------|',
                '| `demo:first` | core | AOI, Timeline |',
                '| `demo:get` | core | Card |',
                '| `plugin:my-chart:cleared` | none | none |'
            )
        )
    })

    test('includes a name that is used without a declaration', () => {
        expect(page).toContain('| `plugin:my-chart:getVars` | none | Card |')
    })

    test('lists calls whose channel is only known at run time, without line numbers', () => {
        expect(page).toContain(
            lines(
                '- `src/essence/Tools/A/a.js`: `mmgisOn(events.ready, …)`',
                '- `src/essence/Tools/B/b.js`: `mmgisEmit(event, …)`',
                '- `src/essence/Tools/C/c.js`: `mmgisEmit(action)`',
                ''
            )
        )
        expect(page.match(/B\/b\.js/g)).toHaveLength(1)
    })

    test('leaves the list out when every name is known', () => {
        const none = renderConnections({ ...data, uses: [], unresolved: [] })
        expect(none).not.toContain('## Names chosen at run time')
    })
})
