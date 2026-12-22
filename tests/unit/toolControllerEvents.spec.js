import { afterEach, beforeEach, expect, test, vi } from 'vitest'
vi.mock('../../src/essence/Basics/Viewer_/Viewer_', () => ({ default: {} }))
vi.mock('../../src/pre/tools', () => ({ toolModules: {}, toolConfigs: {} }))

import ToolController_ from '../../src/essence/Basics/ToolController_/ToolController_'
import { mmgisAPI } from '../../src/essence/mmgisAPI/mmgisAPI'

const tool = { make: () => {}, destroy: () => {} }
let stop

/** What the page event and the bus event say, side by side. */
const listen = (domEvent, busEvent) => {
    const page = []
    const bus = []
    const onPage = (event) => page.push(event.detail)
    document.addEventListener(domEvent, onPage)
    const off = mmgisAPI.on(busEvent, (payload) => bus.push(payload))
    stop = () => {
        document.removeEventListener(domEvent, onPage)
        off()
    }
    return { page, bus }
}

beforeEach(() => {
    ToolController_.activeTool = tool
    ToolController_.activeToolName = 'DrawTool'
})
afterEach(() => {
    stop()
    ToolController_.activeTool = null
    ToolController_.activeToolName = null
})

test('a tool change names the tool on the bus and carries it in the page event', () => {
    const { page, bus } = listen('toolChange', 'tool:changed')
    ToolController_.announceActiveTool()
    expect(bus).toEqual([{ toolName: 'DrawTool' }])
    expect(page).toEqual([{ activeTool: tool, activeToolName: 'DrawTool' }])
})

test('closing the last tool announces no name', () => {
    ToolController_.activeToolName = null
    const { bus } = listen('toolChange', 'tool:changed')
    ToolController_.announceActiveTool()
    expect(bus).toEqual([{ toolName: null }])
})

test('a separated tool opening is announced in both places', () => {
    const { page, bus } = listen('toggleSeparatedTool', 'tool:separatedToggled')
    ToolController_.announceSeparatedTool('LegendTool', true)
    expect(bus).toEqual([{ toolName: 'LegendTool', visible: true }])
    expect(page).toEqual([{ toggledToolName: 'LegendTool', visible: true }])
})
