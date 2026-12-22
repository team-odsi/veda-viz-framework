import React, { act } from 'react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'

import { mmgisAPI } from '../../../mmgisAPI/mmgisAPI'
import { useVisibleLayers, type VisibleLayers } from '../adapters/useVisibleLayers'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean })
    .IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let seen: VisibleLayers
let configs: Record<string, { type: string; display_name: string }>
let visible: Record<string, boolean>
let cleanups: Array<() => void>

const Probe = () => {
    seen = useVisibleLayers()
    return null
}
const titles = () => seen.layers.map(({ title }) => title)

beforeEach(async () => {
    ;(window as unknown as { mmgisAPI: unknown }).mmgisAPI = mmgisAPI
    configs = { a: { type: 'tile', display_name: 'A' }, b: { type: 'tile', display_name: 'B' } }
    visible = { a: true, b: false }
    cleanups = [
        mmgisAPI.provide('layers:getAllConfigs', () => configs),
        mmgisAPI.provide('layers:getVisible', () => visible),
    ]
    root = createRoot(document.createElement('div'))
    await act(async () => root.render(<Probe />))
    expect(titles()).toEqual(['A'])
})
afterEach(() => {
    act(() => root.unmount())
    cleanups.forEach((cleanup) => cleanup())
    delete (window as { mmgisAPI?: unknown }).mmgisAPI
})

test('follows layers switched on', async () => {
    visible = { a: true, b: true }
    await act(async () => {
        mmgisAPI.emit('layer:visibilityChange', { layerName: 'b', visible: true })
    })
    expect(titles()).toEqual(['A', 'B'])
})

test('follows layers added to the mission while it runs', async () => {
    configs = { ...configs, c: { type: 'vector', display_name: 'C' } }
    visible = { ...visible, c: true }
    await act(async () => {
        mmgisAPI.emit('layers:listChanged')
    })
    expect(titles()).toEqual(['A', 'C'])
})
