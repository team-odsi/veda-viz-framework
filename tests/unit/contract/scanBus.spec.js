import { describe, expect, test } from 'vitest'

import { isSource, scanRepo, scanSource } from './scanBus'

const CLIENT = 'src/essence/Tools/_shared/adapters/mmgisAPI.ts'

/** Scans the given files and drops line numbers, which few tests care about. */
const scan = (files, pluginIds = {}) => {
    const { uses, unresolved } = scanSource(
        Object.entries(files).map(([path, text]) => ({ path, text })),
        pluginIds
    )
    return {
        uses: uses.map(({ name, role, owner }) => `${owner} ${role} ${name}`),
        unresolved: unresolved.map(({ text }) => text),
    }
}

const tool = (dir, text, rest = {}) => ({ [`src/essence/Tools/${dir}/${dir}Tool.js`]: text, ...rest })
const core = (text) => ({ 'src/essence/Basics/Map_/Map_.js': text })

describe('scanSource', () => {
    test.each([
        ['emit', 'emits'],
        ['on', 'listens'],
        ['provide', 'provides'],
        ['request', 'requests'],
        ['hasHandler', 'requests'],
    ])('reads mmgisAPI.%s', (method, role) => {
        const files = core(`window.mmgisAPI?.${method}?.('map:thing', f)`)
        expect(scan(files).uses).toEqual([`core ${role} map:thing`])
    })

    test.each([
        ['mmgisEmit', 'emits'],
        ['mmgisOn', 'listens'],
        ['mmgisProvide', 'provides'],
        ['mmgisRequest', 'requests'],
        ['mmgisRequestIfProvided', 'requests'],
        ['mmgisHasHandler', 'requests'],
        ['useMMGISEvent', 'listens'],
        ['useMMGISHandlerReady', 'requests'],
        ['whenMMGISHandlerReady', 'requests'],
    ])('reads the shared client function %s', (fn, role) => {
        expect(scan(tool('Timeline', `${fn}('time:thing', f)`)).uses).toEqual([
            `Timeline ${role} time:thing`,
        ])
    })

    test('reports the file and line of a use', () => {
        const [path, text] = Object.entries(core(`const a = 1\nmmgisAPI.emit('map:thing')`))[0]
        expect(scanSource([{ path, text }], {}).uses).toEqual([
            { name: 'map:thing', role: 'emits', owner: 'core', file: path, line: 2 },
        ])
    })

    test('ignores jQuery and engine events', () => {
        const files = core(`$('#x').on('click', f); engine.on('moveend', f); el.on('a b:c', f)`)
        expect(scan(files)).toEqual({ uses: [], unresolved: [] })
    })

    test('ignores Leaflet events that have a colon', () => {
        const files = core(`Map_.map.on('draw:created', f); shape.on('editable:drag', f)`)
        expect(scan(files).uses).toEqual([])
        expect(scan(core(`mmgisAPI.on('draw:created', f)`)).uses).toEqual([
            'core listens draw:created',
        ])
    })

    test('resolves a constant, a template and a concatenation', () => {
        const files = tool(
            'Demo',
            `const ID = 'demo'
             const NAME = \`plugin:\${ID}:go\`
             mmgisEmit(NAME); mmgisOn('plugin:' + ID + ':stop', f)`
        )
        expect(scan(files).uses).toEqual([
            'Demo emits plugin:demo:go',
            'Demo listens plugin:demo:stop',
        ])
    })

    test('resolves both sides of a conditional name', () => {
        expect(scan(core(`mmgisAPI.emit(x ? 'map:a' : 'map:b')`)).uses).toEqual([
            'core emits map:a',
            'core emits map:b',
        ])
    })

    test('follows constants and object members through imports', () => {
        const files = tool(
            'Demo',
            `import { NAMES, ONE as FIRST } from './names'
             mmgisOn(NAMES.two, f); mmgisOn(FIRST, f)`,
            {
                'src/essence/Tools/Demo/names.ts': `export const ONE = 'map:one'
                    export const NAMES = { two: 'map:two' } as const`,
            }
        )
        expect(scan(files).uses).toEqual(['Demo listens map:two', 'Demo listens map:one'])
    })

    test('names a scoped call after the plugin it belongs to', () => {
        const files = tool(
            'Popup',
            `const PLUGIN_ID = 'popup'
             this._api = mmgisForPlugin(PLUGIN_ID)
             this._api?.emit('shown', 1)
             const scoped = window.mmgisAPI.forPlugin('other')
             scoped.provide('getThing', f)`
        )
        expect(scan(files).uses).toEqual([
            'Popup emits plugin:popup:shown',
            'Popup provides plugin:other:getThing',
        ])
    })

    test('names a call on an injected handle after the tool directory', () => {
        const files = tool('Draw', `DrawTool.api.provide('getFilesOn', f)`)
        expect(scan(files, { Draw: 'draw' }).uses).toEqual(['Draw provides plugin:draw:getFilesOn'])
    })

    test('treats a local forwarder as the call it forwards to', () => {
        const files = tool(
            'AOI',
            `const api = window.mmgisAPI
             const subscribe = (event, handler) => { const off = api.on(event, handler) }
             subscribe('map:drawstart', f)
             const reEmit = (from, to) => { engine.on(from, (p) => window.mmgisAPI.emit(to, p)) }
             reEmit('move', 'map:move')`
        )
        expect(scan(files)).toEqual({
            uses: ['AOI listens map:drawstart', 'AOI emits map:move'],
            unresolved: [],
        })
    })

    test('gives the calls of an exported client function to the files importing it', () => {
        const files = {
            [CLIENT]: `const BUS = { show: 'panels:show' } as const
                const command = async (name: string, p: unknown) => mmgisRequestIfProvided(name, p)
                export const mmgisShowPanel = (id: string) => command(BUS.show, { id })
                export const mmgisGetZoom = () => mmgisRequest('map:getZoom')`,
            'src/essence/Tools/Card/adapters/go.ts': `import { mmgisShowPanel } from '../../_shared/adapters/mmgisAPI'`,
        }
        expect(scan(files)).toEqual({ uses: ['Card requests panels:show'], unresolved: [] })
    })

    test('lists a bus call whose name is only known at run time', () => {
        const files = tool('Demo', `export function run(action) { mmgisEmit(action) }`)
        expect(scan(files)).toEqual({ uses: [], unresolved: ['mmgisEmit(action)'] })
    })
})

describe('the repository', () => {
    test('has no other bus calls whose name is only known at run time', () => {
        const files = [...new Set(scanRepo().unresolved.map(({ file }) => file))].sort()
        expect(files).toEqual([
            // Building an event name from the plugin id is what these helpers do.
            'src/essence/Tools/FetchTimeseries/FetchTimeseriesTool.tsx',
            // The mission configures which event a popup button or trigger names.
            'src/essence/Tools/FeaturePopup/FeaturePopupTool.js',
            // The mission configures which plugins the chart draws from.
            'src/essence/Tools/SeriesChart/MMGISSeriesChartAdapter.tsx',
            // The mission configures the action a button runs.
            'src/essence/Tools/_shared/actions/resolveAction.ts',
            // These define the bus and the clients that pass names through to it.
            'src/essence/Tools/MapControl/adapters/mmgisAPI.ts',
            'src/essence/Tools/_shared/adapters/mmgisAPI.ts',
            'src/essence/Tools/_shared/adapters/useMMGISEvent.ts',
            'src/essence/Tools/_shared/adapters/useMMGISHandlerReady.ts',
            'src/essence/Tools/_shared/adapters/whenMMGISHandlerReady.ts',
            'src/essence/mmgisAPI/mmgisAPI.js',
        ].sort())
    })
})

describe('files that are scanned', () => {
    test.each([
        ['src/essence/Tools/AOI/AOITool.js', true],
        ['src/essence/Acme-Plugin-Tools/Acme/AcmeTool.js', false],
        ['src/essence/My-Private-Tools/Mine/MineTool.js', false],
        ['src/essence/Tools/AOI/__tests__/a.spec.ts', false],
    ])('%s: %s', (file, expected) => {
        expect(isSource(file)).toBe(expected)
    })
})
