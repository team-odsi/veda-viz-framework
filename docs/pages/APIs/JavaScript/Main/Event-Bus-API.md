---
layout: page
title: Event Bus API
permalink: /apis/javascript/event-bus
parent: Main
grand_parent: JavaScript API
nav_order: 1
---

# Event Bus API

The MMGIS Event Bus provides a lightweight pub/sub and request/response system for plugin communication. It enables decoupled communication between tools, modules, and external integrations.

## Overview

The Event Bus is built on [mitt](https://github.com/developit/mitt) and exposes two communication patterns:

1. **Pub/Sub (Events)**: Fire-and-forget event broadcasting
2. **Request/Response (Providers)**: Ask for something and get a promise of the answer

All methods are available on `window.mmgisAPI`.

---

## Pub/Sub API

### `mmgisAPI.on(event, handler)`

Subscribe to an event.

**Parameters:**
- `event` (string): Event name using namespace:action format
- `handler` (function): Callback function receiving event data

**Returns:** Unsubscribe function

```javascript
// Subscribe to layer visibility changes
const unsubscribe = window.mmgisAPI.on('layer:visibilityChange', (data) => {
    console.log(`Layer ${data.layerName} is now ${data.visible ? 'visible' : 'hidden'}`)
})

// Later, unsubscribe when done
unsubscribe()
```

### `mmgisAPI.off(event, handler)`

Unsubscribe from an event (alternative to using the returned unsubscribe function).

**Parameters:**
- `event` (string): Event name
- `handler` (function): The same handler function passed to `on()`

```javascript
function myHandler(data) {
    console.log(data)
}

window.mmgisAPI.on('tool:changed', myHandler)

// Later
window.mmgisAPI.off('tool:changed', myHandler)
```

### `mmgisAPI.emit(event, data)`

Emit an event to all subscribers. Emitting the name of a command also calls its provider and drops the answer, which is how a button configured in a mission runs one. Use `request` when you need the answer.

**Parameters:**
- `event` (string): Event name
- `data` (any): Data to pass to subscribers

```javascript
// Emit a custom event from your plugin
window.mmgisAPI.emit('plugin:myPlugin:dataUpdated', {
    timestamp: Date.now(),
    values: [1, 2, 3]
})
```

---

## Request/Response API

### `mmgisAPI.provide(name, handler)`

Register a provider that responds to requests.

**Parameters:**
- `name` (string): Provider name using namespace:action format
- `handler` (function): Handler function that returns data (can be async)

**Returns:** Cleanup function to remove the provider

```javascript
// Register a provider in your plugin
const cleanup = window.mmgisAPI.provide('plugin:myPlugin:getData', (params) => {
    return {
        value: params.id * 2,
        timestamp: Date.now()
    }
})

// Later, remove the provider
cleanup()
```

### `mmgisAPI.request(name, params)`

Request data from a provider.

**Parameters:**
- `name` (string): Provider name
- `params` (any): Parameters to pass to the provider

**Returns:** Promise resolving to the provider's response

**Throws:** Error if no provider is registered for the name

```javascript
// Request data from a provider
try {
    const center = await window.mmgisAPI.request('map:getCenter')
    console.log(`Map center: ${center.lat}, ${center.lng}`)
} catch (err) {
    console.error('Provider not available:', err.message)
}
```

### `mmgisAPI.hasHandler(name)`

Check if a provider is registered.

**Parameters:**
- `name` (string): Provider name

**Returns:** boolean

```javascript
if (window.mmgisAPI.hasHandler('map:getCenter')) {
    const center = await window.mmgisAPI.request('map:getCenter')
}
```

This asks whether this build of core offers the capability, not whether core is
currently in a state to serve it. The panel and plugin providers, for instance,
register at page load and read `true` with no layout mounted at all. Use it to
guard against a core too old to know the name; read the request's own answer —
an empty listing, or a `layout-inactive` refusal — for whether there is
anything there right now.

---

## Plugin Scoped API

A scoped API prefixes event and provider names with `plugin:{pluginId}:`, so a plugin cannot use another's names by mistake.

In the classic layout, MMGIS injects it into each tool as `this.api`, with a `pluginId` derived from the tool's module name (e.g., `DrawTool` → `draw`). In the modern layout, a plugin calls `window.mmgisAPI.forPlugin(id)` itself, with the `id` from its `config.json`.

> **Note:** Each plugin must have a unique ID. Multiple instances of the same plugin in a mission are not currently supported. If two plugins share the same ID, their events and providers will collide. This constraint is not currently enforced at runtime but may be in a future version.

In the classic layout, the scoped API is available on `this.api` in your tool's `initialize()` and `make()` functions:

```javascript
const MyTool = {
    initialize() {
        // this.api is automatically available
        this.api.provide('getData', () => this.data)
    },

    make() {
        this.api.emit('ready', { timestamp: Date.now() })
    }
}
```

### Scoped `emit(event, data)`

Emit an event with auto-prefixed name.

```javascript
const api = window.mmgisAPI.forPlugin('myPlugin')

// This emits 'plugin:myPlugin:dataUpdated'
api.emit('dataUpdated', { value: 42 })

// Subscribers listen using the full path
window.mmgisAPI.on('plugin:myPlugin:dataUpdated', (data) => {
    console.log(data.value) // 42
})
```

### Scoped `provide(name, handler)`

Register a provider with auto-prefixed name.

**Returns:** Cleanup function

```javascript
const api = window.mmgisAPI.forPlugin('myPlugin')

// This registers 'plugin:myPlugin:getData'
const cleanup = api.provide('getData', (params) => {
    return { result: params.input * 2 }
})

// Callers request using the full path
const data = await window.mmgisAPI.request('plugin:myPlugin:getData', { input: 21 })
console.log(data.result) // 42

// Later, remove the provider
cleanup()
```

### Metadata Properties

The scoped API also exposes metadata:

```javascript
const api = window.mmgisAPI.forPlugin('myPlugin')

console.log(api.pluginId) // 'myPlugin'
console.log(api.prefix)   // 'plugin:myPlugin:'
```

`api.getVars()` answers the plugin's variables from the mission configuration. The same answer is available to others as `plugin:<id>:getVars`.

### Complete Plugin Example

```javascript
// MyPluginTool.js - a classic tool, so ToolController injects this.api
const MyPluginTool = {
    _cleanups: [],

    initialize() {
        // this.api is available here (auto-injected)
        // Register providers (auto-prefixed to 'plugin:myplugin:getData')
        this._cleanups.push(
            this.api.provide('getData', () => this.data),
            this.api.provide('setData', (newData) => { this.data = newData })
        )

        // Subscribe to events (use full paths via mmgisAPI)
        this._cleanups.push(
            window.mmgisAPI.on('layer:visibilityChange', this.handleLayerChange.bind(this))
        )
    },

    make() {
        // this.api also available here
        this.api.emit('ready', { timestamp: Date.now() })
    },

    destroy() {
        this._cleanups.forEach(fn => fn())
        this._cleanups = []
    },

    notifyUpdate() {
        // Emit events (auto-prefixed to 'plugin:myplugin:updated')
        this.api.emit('updated', { timestamp: Date.now() })
    }
}
```

---

## Available Events

### Map Events

<!-- bus:map:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `map:basemapGroupsChanged` | `{ groups: BasemapGroup[] }` | A basemap group was shown or hidden, or a basemap with other groups was chosen |
| `map:click` | `{ lat: number, lng: number, latlng: LatLng, containerPoint?: { x: number, y: number } }` | The map was clicked, away from any drawing in progress |
| `map:drawcancel` | `{ shape: 'point' \| 'linestring' \| 'polygon' \| 'rectangle' \| 'circle' }` | A drawing session ended without a finished feature |
| `map:drawcomplete` | `{ feature: Feature }` | A drawing was finished. No `map:drawcancel` follows |
| `map:drawstart` | `{ shape: 'point' \| 'linestring' \| 'polygon' \| 'rectangle' \| 'circle' }` | A drawing session started |
| `map:drawvertex` | `{ shape: 'point' \| 'linestring' \| 'polygon' \| 'rectangle' \| 'circle', vertices: LatLngLike[] }` | A vertex was placed. A rectangle or circle reports only its first corner or centre |
| `map:featureClick` | `{ feature: Feature \| null, layerId?: LayerId, latlng?: LatLng, pixel?: { x: number, y: number } }` | The map was clicked. `feature` is null for empty space, where deck.gl leaves the other fields out. Its `properties` are empty for a deck.gl layer whose data is not GeoJSON |
| `map:mousemove` | `{ lat: number, lng: number, latlng: LatLng, containerPoint?: { x: number, y: number } }` | The pointer moved over the map |
| `map:move` | `{ longitude: number, latitude: number, zoom: number, bearing: number, pitch: number }` | The view is changing. `bearing` and `pitch` are 0 on Leaflet |
| `map:moveend` | `{ longitude: number, latitude: number, zoom: number, bearing: number, pitch: number }` | The view stopped changing. `bearing` and `pitch` are 0 on Leaflet |

<!-- /bus -->

### Comparison Events

<!-- bus:comparison:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `map:comparison:disabled` | `{}` | Comparison mode was turned off |
| `map:comparison:dividerMoved` | `{ position: number, x: number }` | The divider was dragged. `position` is a fraction of the map width, `x` is in pixels |
| `map:comparison:enabled` | `{ leftLayers: LayerId[], rightLayers: LayerId[], leftDate: DateTime \| null, rightDate: DateTime \| null, leftLabel: string, rightLabel: string, layout: 'swipe' \| 'sideBySide' }` | Comparison mode was turned on, or its sides were replaced while on |
| `map:comparison:layoutChanged` | `{ layout: 'swipe' \| 'sideBySide' }` | The comparison layout changed |
| `map:comparison:sidesUpdated` | `{ side: 'left' \| 'right', layers: LayerId[], date: DateTime \| null, label: string }` | One side's layers, date or label were replaced |

<!-- /bus -->

### Layer Events

<!-- bus:layer:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `layer:visibilityChange` | `{ layerName: LayerId, visible: boolean, layer?: any }` | Bundled plugins only. A layer was switched on or off in the Layers or Layer Manager panel. Only the Layers panel sends `layer`, the live layer object |

<!-- /bus -->

<!-- bus:layers:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `layers:configChanged` | `{ layerId: LayerId, layerName: LayerId, keys: string[] }` | A layer's configuration changed. `keys` names the settings that did |
| `layers:dataCoverageChanged` | `{ layerId: LayerId, layerName: LayerId, outOfDataRange: boolean, kind: 'continuous' \| 'sparse' \| null, spans: { start: EpochMs, end: EpochMs, at?: EpochMs, unit?: 'year' \| 'month' \| 'day' \| 'hour' }[] \| null, requestedWindow: { start: EpochMs, end: EpochMs } \| null, periodic: boolean }` | Whether a layer has data at the current time changed, or its data coverage did |
| `layers:listChanged` | none | A layer was added, removed or changed while the mission was running |
| `layers:listedSetChanged` | `{ listed: Record<string, boolean> }` | The layers shown in layer lists changed. `listed` holds `false` for each hidden layer; one that is absent is shown |
| `layers:loadStatusChanged` | `{ layerId: LayerId, layerName: LayerId, status: string, message: string \| null }` | A layer loaded for the first time, or failed before ever loading |
| `layers:opacityChanged` | `{ layerId: LayerId, opacity: number }` | A layer was set to another opacity, by a panel, a plugin or core |
| `layers:orderChanged` | `{ order: LayerId[] }` | Fired after the draw order changes: a reorder, or a layer added or removed. `order` lists layer UUIDs top first |
| `layers:runChanged` | `{ layerId: LayerId, run: string, start?: DateTime \| null, end?: DateTime \| null }` | A layer was pinned to another model run, whose data covers `start` to `end` |
| `layers:viewportLoaded` | `{ layerId: LayerId }` | deck.gl only. Fired when every tile a vector tile layer draws for the view has loaded, each time that set of tiles changes. Until then the map may draw coarser parent tiles in their place, whose positions are less precise |

<!-- /bus -->

```javascript
window.mmgisAPI.on('layer:visibilityChange', ({ layerName, visible }) => {
    console.log(`${layerName} visibility: ${visible}`)
})
```

### Tool Events

<!-- bus:tool:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `tool:changed` | `{ toolName: string \| null }` | Another tool was opened from the toolbar, or the open one was closed |
| `tool:separatedToggled` | `{ toolName: string, visible: boolean }` | A tool outside the toolbar was opened or closed |

<!-- /bus -->

```javascript
window.mmgisAPI.on('tool:changed', ({ toolName }) => {
    console.log(`Active tool: ${toolName}`)
})
```

### Feature Events

<!-- bus:feature:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `feature:activeChanged` | `{ feature: Feature \| null, layerId: LayerId \| null }` | A feature was selected on the map, or the selection was cleared, which leaves both fields null |

<!-- /bus -->

```javascript
window.mmgisAPI.on('feature:activeChanged', ({ feature, layerId }) => {
    // Null when the selection is cleared.
    if (feature == null) return
    console.log(`Selected feature in ${layerId}:`, feature.properties)
})
```

### Time Events

<!-- bus:time:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `time:changed` | `TimeWindow` | Fired after a time change is committed, carrying the new committed state. Pairs with `time:setWindow` |
| `time:layersReloaded` | `{ reloadedLayers: string[] }` | Layers were reloaded for a new time |

<!-- /bus -->

```javascript
window.mmgisAPI.on('time:changed', ({ startTime, currentTime, endTime }) => {
    console.log(`Time range: ${startTime} - ${endTime}`)
})

// Ask core to move the current time. Core commits it and broadcasts the
// result on 'time:changed' — including back to the plugin that asked.
await window.mmgisAPI.request('time:setWindow', {
    startTime: '2024-01-01T00:00:00.000Z',
    endTime: '2024-12-31T23:59:59.000Z',
    currentTime: '2024-06-15T12:00:00.000Z'
})
```

### Legend Events

<!-- bus:legend:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `legend:made` | `{ made: true }` | The Legend tool drew its legends |

<!-- /bus -->

```javascript
window.mmgisAPI.on('legend:made', () => {
    console.log('The Legend tool has drawn its legends')
})
```

### Panel and Plugin Events

<!-- bus:panels:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `panels:changed` | `{ panels: PanelInfo[] }` | Fired whenever the panel layout changes — a panel registered or unregistered, changed state, lost a tool, or was resized — and once with an empty listing when the layout is torn down |

<!-- /bus -->

<!-- bus:plugins:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugins:changed` | `{ plugins: PluginInfo[] }` | Fired whenever a plugin is shown, hidden, loaded or unloaded by command, once after a batch of plugins loads with the layout, and once with an empty listing when the layout is torn down |

<!-- /bus -->

`panels` carries the same listing [`panels:getAll`](#panel-and-plugin-providers)
returns, and `plugins` the same listing `plugins:getAll` returns, so there is
nothing to re-request. Setting something to the state it already holds is a
quiet no-op — no event fires.

Tearing a layout down — a mission swap, for instance — fires each event once
more, carrying an empty listing. The bus outlives the layout, so a plugin that
subscribed is still subscribed after the panels and plugins it was following
are gone; the empty listing is what tells it so. Only that final listing goes
out, never the intermediate half-dismantled layouts, and a request made from
here on agrees with it: `panels:getAll` and `plugins:getAll` return empty
listings and every panel or plugin command refuses with `layout-inactive`.

So a subscriber cannot assume a panel or plugin it knows about is still in the
listing it receives:

```javascript
window.mmgisAPI.on('panels:changed', ({ panels }) => {
    const mine = panels.find((p) => p.id === 'left-panel')
    // Absent once the panel is unregistered, and once the layout is torn down.
    if (mine == null) return
    console.log(`left-panel is now ${mine.state}`)
})
```

A component that seeds from `panels:getAll` and also subscribes to
`panels:changed` must guard the seed so it cannot overwrite state an event
has already delivered — the request can resolve after a later event lands.

### WebSocket Events

<!-- bus:websocket:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `websocket:messageReceived` | `{ layer: string \| null, type: string \| null, data: any }` | Fired on WebSocket messages |

<!-- /bus -->

---

## Available Providers

### Map Providers

<!-- bus:map:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `map:addOverlay` | `{ id: string, latlng: LatLngLike, mount: any }` | `true` | Bundled plugins only. Anchor an HTML element to a coordinate. `mount` is a function given the element to fill |
| `map:createLayer` | `{ id: string, type: string }` | `true` | Add a layer to the map from GeoJSON or a URL, outside the mission configuration |
| `map:disableDrawing` | none | `true` | End the drawing session, dropping an unfinished shape |
| `map:enableDrawing` | `{ shape: 'point' \| 'linestring' \| 'polygon' \| 'rectangle' \| 'circle' }` | `true` | Start drawing a shape |
| `map:finishDrawing` | none | `boolean` | Finish the shape being drawn. `false` when it cannot be finished yet |
| `map:fitBounds` | `[LatLngLike, LatLngLike] \| { bounds: [LatLngLike, LatLngLike] \| { southWest: LatLngLike, northEast: LatLngLike }, options?: object }` | `true` | Fit map to bounds |
| `map:getBasemap` | none | `{ name: string } \| null` | The basemap style in use |
| `map:getBasemapGroups` | none | `BasemapGroup[]` | The named groups of basemap layers, with whether each is shown |
| `map:getBasemapStyles` | none | `{ name: string }[]` | The basemap styles the mission offers |
| `map:getBounds` | none | `{ southWest: LatLng, northEast: LatLng }` | Get map bounds |
| `map:getCenter` | none | `LatLng` | Get map center coordinates |
| `map:getEngineType` | none | `'leaflet' \| 'deckgl' \| null` | Which engine is drawing the map, for a plugin whose behaviour differs by engine. Null until the mission has built one |
| `map:getScreenshot` | none | `{ blob: any, mimeType: string, extension: string, width: number, height: number }` | A picture of the map as a PNG `Blob` with its size. Fails when no map is loaded |
| `map:getViewState` | none | `{ missionName: string \| null, time: string \| null, center: LatLng \| null, zoom: number \| null }` | The mission, time, centre and zoom in view. Fields are `null` until loaded |
| `map:getZoom` | none | `number` | Get current zoom level |
| `map:hasLayer` | `{ id: string }` | `boolean` | Whether the map holds a layer with this id |
| `map:hidePopup` | none | `true` | Take the current card down, resolving its request with `{ action: 'closed' }` |
| `map:isDrawing` | none | `boolean` | Whether a drawing session is on |
| `map:latLngToContainerPoint` | `LatLng \| null` (optional) | `{ x: number, y: number } \| null` | Where a coordinate is on screen, in pixels from the top left of the map |
| `map:movePopup` | `{ latlng?: LatLng \| null }` | `boolean` | Re-anchor the open card without reopening it: its `map:showPopup` request stays pending. `false` when no card is open or `latlng` is not a finite pair |
| `map:panTo` | `LatLngLike` | `true` | Pan map to coordinates |
| `map:queryRenderedFeatures` | `{ latlng: LatLng, radius?: number, layers?: LayerId[] }` | `{ feature: Feature, layerId?: LayerId \| null }[]` | The features drawn within `radius` pixels of a map coordinate (only the topmost one when `radius` is omitted), optionally limited to the given layer ids, each as plain GeoJSON. A vector tile feature's geometry is as precise as the tile it was drawn from, so the same point read at a higher zoom lands closer to its true position |
| `map:removeLayer` | `{ id: string }` | `true` | Remove a layer made with `map:createLayer` |
| `map:removeOverlay` | `{ id: string }` | `true` | Remove what `map:addOverlay` or `map:setLabel` put on the map |
| `map:setBasemap` | `string` | `boolean` | Switch to the basemap style with this name. `false` when there is none, or the map engine cannot switch |
| `map:setBasemapGroupVisible` | `{ id: string, visible?: boolean }` | `boolean` | Show or hide a basemap group. `false` when it is unknown or the map engine cannot |
| `map:setCursor` | `{ cursor: string \| null }` | `true` | Show a CSS cursor over the map. `null` goes back to the usual one, whichever plugin set the cursor |
| `map:setLabel` | `{ id: string, latlng: LatLngLike, text: string }` | `true` | Show a line of text at a coordinate. Another call with the same `id` replaces it, and `map:removeOverlay` takes it down |
| `map:setView` | `{ center: LatLngLike, zoom?: number }` | `boolean` | Set map view |
| `map:showPopup` | `MapPopupRequest` | `{ action: 'primary' \| 'secondary' \| 'dismiss' \| 'closed' }` | Show a map-anchored card, replacing any current one. Answers only once it closes. `latlng` is required, and so is one of `title` (text) and `html` (sanitized); each action carries a `label`, and focus lands on the first one when the card opens |
| `map:writeCoordinateURL` | none | `string \| null` | The current view as a complete share URL. `null` until the mission has loaded |
| `map:zoomIn` | none | `boolean` | Zoom in one level. `false` at the closest zoom |
| `map:zoomOut` | none | `boolean` | Zoom out one level. `false` at the farthest zoom |

<!-- /bus -->

```javascript
// Get current map state
const center = await window.mmgisAPI.request('map:getCenter')
const zoom = await window.mmgisAPI.request('map:getZoom')
const bounds = await window.mmgisAPI.request('map:getBounds')

// Modify map view
await window.mmgisAPI.request('map:setView', {
    center: { lat: 45, lng: -120 },
    zoom: 10
})

await window.mmgisAPI.request('map:fitBounds', [
    [44, -121],
    [46, -119]
])

await window.mmgisAPI.request('map:panTo', { lat: 45, lng: -120 })

// Pending until the card closes — hold onto it rather than awaiting inline.
window.mmgisAPI.request('map:showPopup', {
    latlng: { lat: 45, lng: -120 },
    title: 'Crater A',
    html: '<p>Diameter: 12 km</p>',
    primaryAction: { label: 'Analyze' }
}).then(({ action }) => { if (action === 'primary') analyze() })
```

`map:showPopup` resolves `{ action }` once the card closes:

| `action` | Meaning |
|----------|---------|
| `'primary'` / `'secondary'` | That action's button was pressed |
| `'dismiss'` | The map library took the card down: its own close control, or a click on the map |
| `'closed'` | Code took it down: another `map:showPopup` replaced it, `map:hidePopup` retracted it, or the map was re-initialized |

### Comparison Providers

<!-- bus:comparison:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `map:comparison:disable` | none | none | Turn off comparison mode |
| `map:comparison:enable` | `{ leftLayers?: LayerId[], rightLayers?: LayerId[], leftDate?: DateTime \| null, rightDate?: DateTime \| null, leftLabel?: string, rightLabel?: string, layout?: 'swipe' \| 'sideBySide' }` | none | Turn on comparison mode. A side with a date draws at that date; one without follows the global time |
| `map:comparison:getState` | none | `{ enabled: boolean, layout: 'swipe' \| 'sideBySide', dividerPosition: number, left: { layerIds: LayerId[], date: DateTime \| null, label: string }, right: { layerIds: LayerId[], date: DateTime \| null, label: string } }` | The comparison as it stands |
| `map:comparison:setDividerPosition` | `number \| { position: number }` | none | Move the divider to a fraction of the map width, from 0 to 1 |
| `map:comparison:setLabels` | `{ left?: string, right?: string }` | none | Rename the sides. An omitted side keeps its label |
| `map:comparison:setLayout` | `'swipe' \| 'sideBySide' \| { layout: 'swipe' \| 'sideBySide' }` | none | Switch how the divider splits the map |
| `map:comparison:setLeftSide` | `{ layers?: LayerId[], date?: DateTime \| null, label?: string }` | none | Replace the layers, date and label of the left side |
| `map:comparison:setRightSide` | `{ layers?: LayerId[], date?: DateTime \| null, label?: string }` | none | Replace the layers, date and label of the right side |

<!-- /bus -->

### Layer Providers

<!-- bus:layers:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `layers:addLayer` | `{ name: string, type: string }` | none | Add a layer for this session, from a layer configuration. Fails when the name is taken |
| `layers:getAll` | none | `LayerId[]` | Get all layer names |
| `layers:getAllConfigs` | none | `Record<string, object>` | Every layer's configuration, by UUID. The answer is a copy |
| `layers:getAllOpacities` | none | `Record<string, number>` | Every layer's opacity, by UUID |
| `layers:getBounds` | `LayerId \| null` (optional) | `Bounds \| null \| Record<string, Bounds \| null>` | Where a layer sits on the map. Asking for every layer at once is slow. `null` when it is not known |
| `layers:getCogCapabilities` | `LayerId \| null` (optional) | `CogCapabilities \| null \| Record<string, CogCapabilities \| null>` | Whether a layer has a colormap, can change it, and has had it changed. Every layer when called with none |
| `layers:getColormapColors` | `{ layerId?: LayerId, layerUUID?: LayerId, colormap: string }` | `string[] \| null` | One ramp's colors as CSS strings, as the layer's sources define it (bundled ramp first, then its TiTiler); `_r` answers the ramp reversed. `null` for a ramp no source holds |
| `layers:getColormaps` | `LayerId` | `string[] \| null` | The colormap ramp names a layer can be offered, forward and `_r`-reversed: its TiTiler's `/colorMaps` list, or the bundled ramps when it has no TiTiler or the list cannot be read. `null` for an unknown layer |
| `layers:getConfig` | `LayerId` | `object \| null` | Get layer configuration. The answer is a copy: to change a layer, use `layers:updateConfig` |
| `layers:getDataCoverage` | `LayerId \| null` (optional) | `LayerDataCoverage \| null \| Record<string, LayerDataCoverage \| null>` | Whether a layer has data at the current time, and when it has data. Every layer when called with none |
| `layers:getLegend` | `LayerId \| null` (optional) | `LayerLegend \| null \| Record<string, LayerLegend \| null>` | Get a layer's resolved legend: `type` (`'gradient' \| 'categorical' \| 'text' \| 'none'`), `stops` (resolved CSS colors or null), `min`/`max` (numbers or null when unset), `unit` (`{ label }` or null), `swatches` (`{ color, label }[]` or null), and `colormap` (name or null). A layer whose legend fails to build answers `type: 'none'` |
| `layers:getListed` | none | `Record<string, boolean>` | Which layers are hidden from layer lists: `false` for each hidden one, and nothing for the rest |
| `layers:getLoadStatus` | `LayerId \| null` (optional) | `{ status: string, message: string \| null } \| null \| Record<string, { status: string, message: string \| null } \| null>` | Whether a layer has loaded, or every layer when called with none. `null` until it is known |
| `layers:getOpacity` | `LayerId` | `number` | A layer's opacity, from 0 to 1 |
| `layers:getOrder` | none | `LayerId[]` | Draw order as layer UUIDs, top first, headers excluded |
| `layers:getRuns` | `LayerId \| null` (optional) | `LayerRuns \| null \| Record<string, LayerRuns \| null>` | The model runs a layer offers and the one it is pinned to. `null` for a layer without runs; every layer that has them when called with none |
| `layers:getTemporalExtent` | `LayerId \| null` (optional) | `TemporalExtent \| null \| Record<string, TemporalExtent \| null>` | When the layer has data: `start`/`end` are ISO datetimes (or `null`) with `now`-style policies in `dataStartTime`/`dataEndTime` resolved at the moment of asking, and a periodic layer's `end` floored to its last step. `interval` is the layer's parsed `time.interval` as `{ years, months, weeks, days, hours, minutes, seconds }`, or `null` when it declares none or an unparseable one. `periodAnchor` is the ISO instant the layer's requested periods step from, or `null` when it requests none. Called without a layer, answers for every layer. A tile, vector or vector tile layer with an `interval` of an hour or more requests only the period holding the cursor, not the whole Time Control window, unless the layer lists Data Dates (`time.dataDates`): see `getLayerStartTime` in the Main JavaScript API |
| `layers:getTiTilerUrl` | `LayerId \| null` (optional) | `string \| null \| Record<string, string \| null>` | The TiTiler service a layer uses, or `null` when it has none. Every layer when called with none |
| `layers:getTree` | none | `LayerTreeNode[]` | The configured grouping in config order: each header is `{ kind: 'group', id, children }` and each other layer `{ kind: 'layer', id }`, with ids as layer UUIDs. A header's title, description and `expanded` setting are in its config: see `layers:getConfig` |
| `layers:getVisible` | none | `Record<string, boolean>` | Get visibility state of all layers. |
| `layers:isVisible` | `LayerId` | `boolean` | Whether a layer is on |
| `layers:refresh` | `{ layerId?: LayerId, layerUUID?: LayerId, options?: object }` | `any` | Redraw a layer with its current configuration. `false` when it cannot be refreshed |
| `layers:removeLayer` | `LayerId` | `boolean` | Remove a layer for this session. `false` for an unknown layer |
| `layers:resetColormap` | `LayerId` | `boolean` | Put a layer's ramp and bounds back to the ones it was configured with, undoing every `layers:setColormap`, and repaint it. A raster's runtime colormap fields are cleared, so a raster configured without a range paints without one again. `true` also for a layer already painting as configured; `false` for an unknown layer or one whose colormap cannot change |
| `layers:setColormap` | `{ layerId?: LayerId, layerUUID?: LayerId, colormap?: string \| null, min?: number \| null, max?: number \| null }` | `boolean` | Change a layer's ramp (`_r` for reversed), its bounds, or both, and repaint it. A raster takes them as its runtime colormap fields; a vector layer coloured by a colormap `style.colorBy` takes them into that setting. `false`, changing nothing, for a layer whose colormap cannot change, a ramp not in its `layers:getColormaps` list, an empty change, or a `min`/`max` that is not two numbers with `min < max` (sent with a ramp, the ramp is refused too) |
| `layers:setGroupOpacity` | `{ groupId: LayerId, opacity: number }` | `LayerId[] \| null` | Set one opacity in [0, 1] on every layer in a group, nested groups included. Returns the layer UUIDs set, or `null` for an unknown group or an opacity outside [0, 1] |
| `layers:setListed` | `{ updates: Record<string, boolean>, source?: string }` | `boolean` | Show or hide layers in layer lists, without switching them on or off |
| `layers:setOpacity` | `{ layerId?: LayerId, layerUUID?: LayerId, opacity: number }` | `boolean` | Set a layer's opacity. `false` for an unknown layer |
| `layers:setOrder` | `{ order: LayerId[] }` | `boolean` | Apply a full permutation of the draw order (UUIDs, or display names where the name is unique). Returns `false` and changes nothing if `order` is not an array or a layer is missing, unknown, or repeated. Each group from `layers:getTree` draws as one block: an order that splits a group is applied with the group placed where its top-most layer was asked to go, its layers in their requested order, so read `layers:getOrder` or `layers:orderChanged` for the order applied. Also returns `false` and changes nothing when placing the split groups that way leaves the order as it already stands; sending the current order itself returns `true`. On Leaflet, vectors always draw above rasters whatever the order says |
| `layers:setRun` | `{ layerId?: LayerId, layerUUID?: LayerId, run: string }` | `boolean` | Pin a layer to one of its model runs. `false` when it does not offer that run |
| `layers:toggle` | `LayerId` | `boolean \| null` | Toggle layer visibility |
| `layers:toggleGroup` | `LayerId` | `{ visible: boolean, changed: LayerId[] } \| null` | Switch a whole group, nested groups included. When any of its layers is on, turns them all off; otherwise turns every layer on. `changed` lists the layer UUIDs whose visibility changed. `null` for an unknown group |
| `layers:updateConfig` | `{ layerId?: LayerId, layerUUID?: LayerId, updates: object }` | `boolean` | Change settings in a layer's configuration for this session. Call `layers:refresh` to redraw it |

<!-- /bus -->

```javascript
// Get layer information
const allLayers = await window.mmgisAPI.request('layers:getAll')
const visibleLayers = await window.mmgisAPI.request('layers:getVisible')
const config = await window.mmgisAPI.request('layers:getConfig', 'myLayerName')
const legends = await window.mmgisAPI.request('layers:getLegend') // keyed by UUID

// Toggle a layer
const newState = await window.mmgisAPI.request('layers:toggle', 'myLayerName')

// Move the bottom layer to the top
const order = await window.mmgisAPI.request('layers:getOrder')
const applied = await window.mmgisAPI.request('layers:setOrder', {
    order: [order[order.length - 1], ...order.slice(0, -1)],
})
```

### Time Providers

<!-- bus:time:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `time:formatTime` | `string \| number \| null` (optional) | `string \| null` | A caller-supplied time rendered through that same mission format; `null` for a missing or unparseable time |
| `time:getCurrent` | none | `DateTime \| null` (optional) | Get current time |
| `time:getCurrentFormatted` | none | `string \| null` | Current time rendered through the mission's `time.format` (a d3 time format specifier such as `%Y-%m-%d`); `null` until time is enabled and seeded |
| `time:getEnd` | none | `DateTime \| null` (optional) | Get end time |
| `time:getMode` | none | `'range' \| 'point' \| null` | Mode of the bottom Time UI bar: `'range'` or `'point'` (in point mode `time:getStart` is the epoch, not a real start); `null` until time is enabled and seeded, and when the bar isn't mounted (mobile and the modern layout) |
| `time:getStart` | none | `DateTime \| null` (optional) | Get start time |
| `time:getTimeZone` | none | `string` | Name of the zone `time:getCurrentFormatted` and `time:formatTime` write in (`'UTC'`), for labelling the times they return |
| `time:isEnabled` | none | `boolean` | Whether the mission has time enabled. The getters below return `null` both when time is off and when it is on but not yet seeded |
| `time:set` | `{ startTime: string \| number, endTime: string \| number, isRelative?: boolean, timeOffset?: string \| number, currentTime?: string \| number \| null, customTimes?: any }` | `boolean` | Set time range. With `isRelative`, the times are offsets from now, in seconds or as `hh:mm:ss` |
| `time:setWindow` | `{ startTime: DateTime, endTime: DateTime, currentTime?: DateTime \| null }` | `boolean` | Set the time window, as ISO 8601 strings. It is committed, and `time:changed` fired, before the call returns. Without a `currentTime`, `endTime` is used. `false`, changing nothing, while time is disabled for the mission, or for a missing or unreadable time. Use `time:set` for times relative to now |

<!-- /bus -->

```javascript
// Get time state
const timeEnabled = await window.mmgisAPI.request('time:isEnabled')
const current = await window.mmgisAPI.request('time:getCurrent')
const start = await window.mmgisAPI.request('time:getStart')
const end = await window.mmgisAPI.request('time:getEnd')
const mode = await window.mmgisAPI.request('time:getMode') // 'range' | 'point' | null

// Set time range
await window.mmgisAPI.request('time:set', {
    startTime: '2024-01-01T00:00:00Z',
    endTime: '2024-12-31T23:59:59Z',
    currentTime: '2024-06-15T12:00:00Z'
})
```

### Globe Providers

<!-- bus:globe:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `globe:getMouse` | none | `LatLng \| null` | Get mouse position on globe |
| `globe:getZoom` | none | `number \| null` (optional) | Get globe zoom level |

<!-- /bus -->

```javascript
const mousePos = await window.mmgisAPI.request('globe:getMouse')
if (mousePos) {
    console.log(`Mouse at: ${mousePos.lat}, ${mousePos.lng}`)
}
```

### Panel and Plugin Providers

<!-- bus:panels:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `panels:getAll` | none | `PanelInfo[]` | Every panel in the layout, ordered by priority |
| `panels:hide` | `{ panelId: string }` | `CommandResult` | Collapse a panel without destroying its contents |
| `panels:setState` | `{ panelId: string, state: string }` | `CommandResult` | Move a panel to `collapsed`, `expanded`, `iconified` or `focused` |
| `panels:show` | `{ panelId: string }` | `CommandResult` | Restore a collapsed panel to its last visible state |

<!-- /bus -->

<!-- bus:plugins:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `plugins:getAll` | none | `PluginInfo[]` | Every plugin the layout knows, with its lifecycle state |
| `plugins:hide` | `{ pluginId: string }` | `CommandResult` | Hide a plugin, preserving its instance and state |
| `plugins:setState` | `{ pluginId: string, state: string }` | `CommandResult` | Move a plugin to `unloaded`, `hidden` or `visible` |
| `plugins:show` | `{ pluginId: string }` | `CommandResult` | Reveal a plugin, loading it first if it is unloaded |

<!-- /bus -->

Each `PanelInfo` carries what it takes to target one: `id`, `position`, current
`state`, and the `toolIds` it holds — which is how a plugin recognizes the panel
it lives in.
Each `PluginInfo` carries `id` and `state`.

`show` and `hide` are thin sugar over `setState` — they resolve a target state
rather than flipping whatever they find. `panels:show` restores the panel's
`lastVisibleState`; `plugins:show` resolves to `visible`, loading the plugin
first if it is unloaded. `panels:hide` and `plugins:hide` always target
`collapsed`/`hidden`.

`panels:show` only ever lifts a panel out of `collapsed`. Anything else already
counts as visible, so the panel is left exactly where it is and the result
reports `changed: false` — which is what stops it from moving a panel the user
expanded down to whatever smaller state the configuration defaults to.

`iconified` counts as visible under that rule, and every stock layout starts its
left panel there. So "reveal the panel I live in" is two steps, not one: show
it, then read the `state` the result carries and ask for a larger one if an
icon rail is not enough. Reading the result is the general pattern — `show`
reports where the panel actually ended up, which is not always where the caller
wanted it.

```javascript
const shown = await window.mmgisAPI.request('panels:show', { panelId: 'left-panel' })
if (shown.ok && shown.state === 'iconified') {
    await window.mmgisAPI.request('panels:setState', {
        panelId: 'left-panel',
        state: 'expanded',
    })
}
```

Every command returns a `CommandResult` rather than a bare boolean:

```ts
{ ok: true,  state: 'collapsed', changed: true }
{ ok: false, reason: 'not-found' | 'state-not-allowed' | 'no-visible-state'
                   | 'layout-inactive' | 'bad-request' | 'load-failed'
                   | 'transition-failed' }
```

`not-found` is an unknown id. `state-not-allowed` is a transition the panel's
own configuration forbids — a float panel refusing `iconified`, for example.
`no-visible-state` is a `panels:show` with no allowed state left to restore to.
`bad-request` is a malformed payload: a missing or non-string id, or a state
name outside the vocabulary in the table above. Note the difference between the
last two — a state that does not exist anywhere is `bad-request`, your mistake,
while a real state this particular target forbids is `state-not-allowed`. The
payload is judged first, so a command carrying both an unknown id and an
unrecognised state reports `bad-request`. `load-failed` is any `plugins:*` command
that must load an unloaded plugin first and fails to. `transition-failed` is
core failing to carry out a transition it accepted — distinct from
`not-found`, which means the id named nothing. `layout-inactive` covers
two cases a caller cannot distinguish — a core too old to have registered the
handler, or a core that has it but currently has no layout mounted — and
deliberately collapses them, since both mean the same thing to a caller: there
is nothing to command.

Commands name the state they want rather than flipping whatever they find, so a
control drawn from a listing read moments earlier still lands on the state the
click asked for, and a failed request is safe to retry. Asking for the state
something already holds succeeds with `changed: false` and broadcasts nothing.

```javascript
const panels = await window.mmgisAPI.request('panels:getAll')
const mine = panels.find((p) => p.toolIds.includes('myPlugin'))

const result = await window.mmgisAPI.request(
    mine.state === 'collapsed' ? 'panels:show' : 'panels:hide',
    { panelId: mine.id }
)
if (!result.ok) console.warn(`Refused: ${result.reason}`)
```

### Tool Providers

<!-- bus:tool:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `tool:getVars` | `string` | `object` | A tool's variables from the mission configuration, by the tool's name in lower case |

<!-- /bus -->

### App Providers

<!-- bus:app:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `app:copyText` | `string` | `boolean` | Copy text to the user's clipboard. `false` when it could not be copied |
| `app:getBranding` | none | `{ pagename: string \| null, mission: string \| null, name: string \| null, logoUrl: string \| null }` | The mission's titles and logo, as configured |
| `app:getMissionPath` | none | `string \| null` | Get current mission path |
| `app:isMobile` | none | `boolean` | Whether the app is in its mobile layout |

<!-- /bus -->

```javascript
const missionPath = await window.mmgisAPI.request('app:getMissionPath')
console.log(`Current mission: ${missionPath}`)
```

## Plugin Channels

Each plugin declares these in its own `config.json`. A plugin that declares `*` emits names chosen by the mission.

#### Area of Interest

<!-- bus:plugin:aoi:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:aoi:analysisAOIReady` | `{ feature: Feature }` | The user asked to analyse the chosen area |
| `plugin:aoi:areaDrawn` | `{ feature: Feature, source: 'search' \| 'draw' \| 'upload' \| 'inspect' }` | An area was chosen by search, drawing, upload or a click on a boundary |
| `plugin:aoi:drawingCancelled` | `{}` | The user pressed Cancel on the area |
| `plugin:aoi:drawingCleared` | `{}` | The chosen area was removed |

<!-- /bus -->

<!-- bus:plugin:aoi:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `plugin:aoi:getCurrentSelection` | none | `{ feature: Feature, source: string, label: string } \| null` | The chosen area, or null when there is none |

<!-- /bus -->

#### Comparison

<!-- bus:plugin:comparison:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:comparison:startWithDates` | `TimeWindow, or nothing` | Open the panel comparing dates |
| `plugin:comparison:startWithLayer` | `{ layerId: LayerId }` | Open the panel comparing layers, with this one on the left |

<!-- /bus -->

#### Feature Popup

<!-- bus:plugin:feature-popup:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:feature-popup:*` | `FeatureSelection` | A popup button was pressed. The mission names the event |

<!-- /bus -->

#### Fetch Stats

<!-- bus:plugin:fetch-stats:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:fetch-stats:analysisProgress` | `{ done: number, total: number }` | How many layers have answered so far. The first one, with `done` at 0, marks the start |
| `plugin:fetch-stats:analysisReady` | `{ analysisData: object }` | Every layer has answered. `analysisData` is keyed by layer display name |
| `plugin:fetch-stats:analysisSkipped` | `{ reason: 'no-eligible-layers' }` | Nothing was fetched, and why |

<!-- /bus -->

#### Fetch Timeseries

<!-- bus:plugin:fetch-timeseries:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:fetch-timeseries:fetch` | `FeatureSelection` | Fetch and chart the time series of a feature. Named by a mission's popup button |
| `plugin:fetch-timeseries:seriesCleared` | `{ chartId: string }` | The time series shown is no longer current |
| `plugin:fetch-timeseries:seriesReady` | `Chart` | A time series arrived |

<!-- /bus -->

#### Layer Filter

<!-- bus:plugin:layerfilter:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:layerfilter:changed` | `{ themeId: string, selections: object, matchedLayerUUIDs: LayerId[] }` | The filter selection changed. `selections` is keyed by filter id |

<!-- /bus -->

#### Layer Filter Themes

<!-- bus:plugin:layerfilterthemes:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:layerfilterthemes:selectedThemeChanged` | `{ themeId: string, initial?: boolean }` | A theme was selected. `initial` marks the one selected on load, before the user chose |

<!-- /bus -->

#### Layer Manager

<!-- bus:plugin:layermanager:event -->

| Event | Payload | Description |
|-------|---------|-------------|
| `plugin:layermanager:ready` | `{ timestamp: number }` | The panel is mounted |

<!-- /bus -->

<!-- bus:plugin:layermanager:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `plugin:layermanager:refresh` | none | `true` | Read the layers again and redraw the panel |

<!-- /bus -->

### Classic Tools

<!-- bus:plugin:draw:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `plugin:draw:getActiveFeature` | none | `Feature \| null` | Get active draw feature |
| `plugin:draw:getFilesOn` | none | `(string \| number)[]` | Get enabled draw files |

<!-- /bus -->

<!-- bus:plugin:info:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `plugin:info:getCurrentFeature` | none | `{ layerName: LayerId, feature: any } \| null` | Get currently displayed feature |
| `plugin:info:showFeature` | `{ layerName: LayerId, layer: any }` | `boolean` | Bundled plugins only. Show feature in InfoTool |

<!-- /bus -->

<!-- bus:plugin:layers:command -->

| Provider | Params | Returns | Description |
|----------|--------|---------|-------------|
| `plugin:layers:populateCogScale` | `LayerId` | `true` | Update COG scale UI |

<!-- /bus -->

---

## Shared Types

Names used in the tables above.

<!-- bus:types -->

| Type | Shape |
|------|-------|
| `BasemapGroup` | `{ id: string, name: string, state: 'on' \| 'off' \| 'mixed', children?: { id: string, name: string, state: 'on' \| 'off' \| 'mixed' }[] }` |
| `Bounds` | `[[number, number], [number, number]]` |
| `Chart` | `{ chartId: string, title: string, subtitle?: string, cadence?: 'hour' \| 'day' \| 'month' \| 'year', series: { id: string, label: string, points: { x: string \| number, y: number \| null }[], style?: 'line' \| 'area' \| 'bar', color?: string, unit?: string, displayLabel?: string, title?: string }[], meta?: { sourcePlugin?: string, layerName?: string, featureId?: string \| number } }` |
| `CogCapabilities` | `{ hasColormap: boolean, canChangeColormap: boolean, colormapModified?: boolean }` |
| `CommandResult` | `{ ok: true, state: 'collapsed' \| 'expanded' \| 'iconified' \| 'focused' \| 'unloaded' \| 'hidden' \| 'visible', changed: boolean } \| { ok: false, reason: 'bad-request' \| 'not-found' \| 'state-not-allowed' \| 'no-visible-state' \| 'layout-inactive' \| 'load-failed' \| 'transition-failed' }` |
| `DateTime` | `string` |
| `Duration` | `{ years: number, months: number, weeks: number, days: number, hours: number, minutes: number, seconds: number }` |
| `EpochMs` | `number` |
| `Feature` | `{ type: 'Feature', geometry: object \| null, properties: object \| null }` |
| `FeatureSelection` | `{ feature: Feature, layerId?: LayerId \| null, latlng?: LatLng \| null }` |
| `LatLng` | `{ lat: number, lng: number }` |
| `LatLngLike` | `LatLng \| [number, number] \| [number, number, number]` |
| `LayerDataCoverage` | `{ outOfDataRange: boolean, kind: 'continuous' \| 'sparse' \| null, spans: { start: EpochMs, end: EpochMs, at?: EpochMs, unit?: 'year' \| 'month' \| 'day' \| 'hour' }[] \| null, requestedWindow: { start: EpochMs, end: EpochMs } \| null, periodic: boolean }` |
| `LayerId` | `string` |
| `LayerLegend` | `{ type: 'gradient' \| 'categorical' \| 'text' \| 'none', stops: string[] \| null, min: number \| null, max: number \| null, unit: { label: string } \| null, swatches: { color: string, label: string }[] \| null, colormap: string \| null }` |
| `LayerRuns` | `{ runs: string[], selected: string \| null, step: string, leadRange: [number, number] \| null, lead: any }` |
| `LayerTreeNode` | `{ kind: 'group', id: LayerId, children: LayerTreeNode[] } \| { kind: 'layer', id: LayerId }` |
| `MapPopupRequest` | `{ latlng: LatLng, title?: string, html?: string, primaryAction?: { label: string }, secondaryAction?: { label: string } }` |
| `PanelInfo` | `{ id: string, position: string, state: 'collapsed' \| 'expanded' \| 'iconified' \| 'focused', toolIds: string[] }` |
| `PluginInfo` | `{ id: string, state: 'unloaded' \| 'hidden' \| 'visible' }` |
| `TemporalExtent` | `{ start: DateTime \| null, end: DateTime \| null, interval: Duration \| null, periodAnchor: DateTime \| null }` |
| `TimeWindow` | `{ startTime: DateTime \| null, endTime: DateTime \| null, currentTime: DateTime \| null }` |

<!-- /bus -->

---

## Event Naming Conventions

Channel names follow these rules:

- An event says what happened, in the past tense: `layers:orderChanged`. Pointer, camera and drawing events on the map keep the names map libraries use, such as `map:click` and `map:moveend`.
- A command is a verb, or `get…` for a read: `layers:setOrder`, `layers:getOrder`.
- Collections are plural (`layers:`, `panels:`, `plugins:`) and single things singular (`map:`, `time:`).
- Payloads are objects holding plain data. A layer is identified by `layerId`, its UUID. A command about one layer needs it, and also accepts `layerUUID` as the field name and a layer's display name as the value.
- Only the owner of a name emits or provides it. To change something you do not own, send a command.

The first part of a name says who owns it:

- **Core namespaces**: `map:`, `layers:`, `time:`, `globe:`, `panels:`, `plugins:`, `app:`, `tool:`, `feature:`, `legend:`, `websocket:`
- **Plugin namespaces**: `plugin:pluginName:`
- **Custom namespaces**: `custom:yourNamespace:`

Examples:
- `map:getCenter` - Core map provider
- `layers:orderChanged` - Core layer event
- `plugin:draw:getActiveFeature` - DrawTool plugin provider
- `custom:analytics:trackEvent` - Custom event for external integration

---

## Declaring a Channel

Every channel used in this repository is declared, with what it carries and what it is for. The tables on this page are written from those declarations, and [Event Bus Connections](/MMGIS/apis/javascript/event-bus-connections) lists who uses each one.

A plugin declares its channels in its `config.json`, next to its `id`:

```json
{
    "id": "myplugin",
    "events": {
        "picked": { "type": "FeatureSelection", "doc": "The user picked a feature" },
        "cleared": { "payload": "{ reason: string }", "doc": "The selection was removed" }
    },
    "commands": {
        "getPicked": { "result": "Feature | null", "doc": "The feature last picked" }
    }
}
```

- `type` names one of the [shared types](#shared-types), and what is sent is checked against it. For a command it describes the params.
- `payload`, `params` and `result` are text for these docs, and are not checked.

Restart the development server after changing a `config.json`, because it reads them only when it starts.

Core channels are declared in `src/essence/mmgisAPI/contract/channels/`. After changing a declaration, run `npm run docs:bus` to update the docs. The unit tests fail when a channel is used but not declared, or when the docs are out of date.

In development, a message that does not match its declaration is still delivered, and the browser console says what is wrong:

```
[mmgisAPI] emit "layers:orderChanged": order: Invalid input: expected array, received undefined
[mmgisAPI] emit "plugin:myplugin:picked": feature.onClick: cannot be copied to another window
```

Plugins are meant to run in their own iframes later, where only data that can be copied gets through. A core channel that cannot meet this yet is marked "Bundled plugins only" above. Names starting with `custom:` are never checked. Production builds check nothing.

---

## Config Action Strings

Some tools accept an action as a plain string in their mission configuration —
Title's action buttons, for instance — rather than wiring a handler in code.
These strings resolve through one shared resolver
(`src/essence/Tools/_shared/actions/resolveAction.ts`), so config authors read
the same request names documented above instead of a second, tool-specific
vocabulary.

| Form | Resolves to |
|------|-------------|
| `https://…` or `http://…` | Opens in a new tab (`noopener,noreferrer`) |
| `panels:show:<panelId>` / `panels:hide:<panelId>` | `request('panels:show' \| 'panels:hide', { panelId })` |
| `plugins:show:<pluginId>` / `plugins:hide:<pluginId>` | `request('plugins:show' \| 'plugins:hide', { pluginId })` |
| anything else | `emit(action)` as a plain event |

```javascript
// Title tool config
{
    "actionButtonLink": "panels:hide:left-panel"
}
```

Only these four single-target verbs are expressible as a config string —
`setState` takes both a target and a state, which a colon-delimited string has
no escaping rules for. A mission that needs a specific target state does it in
code, not config.

A target may itself contain colons; everything after the verb is taken as the
target whole, so `panels:hide:group:left` hides a panel literally named
`group:left`, not a group called `left`. Under a reserved namespace (`panels:`,
`plugins:`, `core:`, matched exactly — `Panels:hide:left` is not treated as a
core action), an unrecognized verb or a missing target is reported with
`console.warn` naming the supported actions, rather than silently falling
through to `emit` — a typo under a reserved namespace is a config mistake
worth surfacing, not a custom event.

`core:` is reserved outright: it defines no verbs, so any `core:<verb>:<target>`
string — including the `core:showPlugin:<id>`, `core:togglePanel`, and
`core:unloadPlugin` syntax some mission configs still use — is reported with
`console.warn` and the list of supported actions above, rather than falling
through to a plain `emit` that nothing listens for. There is no drop-in
replacement for every verb: panels only expose separate show/hide actions,
and unloading a plugin needs a state argument that a colon-delimited string
can't carry — those calls belong in code, not a config string.

A string with no colon at all has no namespace, so it resolves like any other
non-core action — a plain `emit` of exactly what was written. That is legal
but seldom what an author means: every tool publishes under
`plugin:<toolId>:`, so a bare word like `refresh` emits an event named
`refresh` that no tool listener is subscribed to. It is emitted anyway and
reported with `console.warn`, naming the fully qualified form instead —
otherwise the button looks wired up and does nothing.

---

## Best Practices

### 1. Always Unsubscribe

Store unsubscribe functions and call them during cleanup:

```javascript
const MyPlugin = {
    _unsubscribers: [],

    init() {
        this._unsubscribers.push(
            window.mmgisAPI.on('layer:visibilityChange', this.handleLayerChange),
            window.mmgisAPI.on('time:changed', this.handleTimeChange)
        )
    },

    destroy() {
        this._unsubscribers.forEach(unsub => unsub())
        this._unsubscribers = []
    }
}
```

### 2. Check Provider Availability

Use `hasHandler` before making requests to optional providers:

```javascript
if (window.mmgisAPI.hasHandler('plugin:optional:getData')) {
    const data = await window.mmgisAPI.request('plugin:optional:getData')
}
```

### 3. Handle Provider Re-initialization

When registering providers, clean up previous registrations:

```javascript
let _providerCleanups = []

function initProviders() {
    if (window.mmgisAPI) {
        // Clean up previous providers
        _providerCleanups.forEach(cleanup => cleanup())
        _providerCleanups = [
            window.mmgisAPI.provide('plugin:myPlugin:getData', handler1),
            window.mmgisAPI.provide('plugin:myPlugin:setData', handler2),
        ]
    }
}
```

### 4. Use the Scoped API for Your Own Names

Use the scoped API to emit events and provide handlers:

```javascript
const api = window.mmgisAPI.forPlugin('mytool')
api.emit('updated', data)            // -> 'plugin:mytool:updated'
api.provide('getData', () => myData) // -> 'plugin:mytool:getData'

// For subscribing/requesting, use mmgisAPI directly with full paths
window.mmgisAPI.on('layer:visibilityChange', handler)
window.mmgisAPI.request('plugin:draw:getActiveFeature')
```

See [Plugin Scoped API](#plugin-scoped-api) for full details.

### 5. Graceful Degradation

Check if `mmgisAPI` exists before using it:

```javascript
if (window.mmgisAPI) {
    window.mmgisAPI.on('layer:visibilityChange', handler)
}
```

---

## Migration from Legacy Patterns

### From `L_.subscribe*` / `L_.unsubscribe*`

```javascript
// Old pattern
L_.subscribeOnLayerToggle('MyPlugin', handler)
L_.unsubscribeOnLayerToggle('MyPlugin')

// New pattern
const unsub = window.mmgisAPI.on('layer:visibilityChange', handler)
unsub() // to unsubscribe
```

These are not the same: `layer:visibilityChange` fires only when a layer is switched in the Layers or Layer Manager panel, while `L_.subscribeOnLayerToggle` also hears changes made by core.

### From `document.addEventListener` with CustomEvents

```javascript
// Old pattern
document.addEventListener('toolChange', handler)
document.removeEventListener('toolChange', handler)

// New pattern
const unsub = window.mmgisAPI.on('tool:changed', handler)
unsub() // to unsubscribe
```

### From Direct `Map_.map.*` Calls

```javascript
// Old pattern
Map_.map.fitBounds(bounds)
Map_.map.panTo(coords)
const zoom = Map_.map.getZoom()

// New pattern
await window.mmgisAPI.request('map:fitBounds', bounds)
await window.mmgisAPI.request('map:panTo', coords)
const zoom = await window.mmgisAPI.request('map:getZoom')
```

---

## Backward Compatibility

The legacy patterns (`L_.subscribe*`, `document.addEventListener`, `Map_.map.*`) continue to work alongside the new Event Bus API. Both systems emit events in parallel during the transition period.

### Old Names

These names still work. A listener under an old name receives the payload that name had, and emitting one reaches listeners of the current name. The browser console says so once for each old name in use.

A listener of `*` hears current names only.

`layer:refreshStatusChange` asked panels to read their layers again. Emitting it still refreshes Layer Manager. Other panels follow `layers:listChanged`. A listener of the old name does not hear plugins that send the request `plugin:layermanager:refresh`.

Two names are gone: `layer:cogColormapChange` and `layer:cogRescaleChange`. Listen to `layers:configChanged` instead.

`time:changeRequested` is now a command. Emitting it still changes the time. A listener of it does not hear plugins that request `time:setWindow`, so listen to `time:changed` instead.

Listeners of `tool:change` and `feature:active` receive plain data only. The live tool and Leaflet layer are in the `toolChange` and `newActiveFeature` page events.

<!-- bus:old-names -->

| Old name | Current name |
|----------|--------------|
| `feature:active` | `feature:activeChanged` |
| `layer:listedChange` | `layers:listedSetChanged` |
| `layer:opacityChange` | `layers:opacityChanged` |
| `layer:refreshStatusChange` | `plugin:layermanager:refresh` |
| `layer:runChange` | `layers:runChanged` |
| `layer:viewportLoaded` | `layers:viewportLoaded` |
| `time:changeRequested` | `time:setWindow` |
| `tool:change` | `tool:changed` |
| `tool:toggleSeparated` | `tool:separatedToggled` |
| `websocket:change` | `websocket:messageReceived` |

<!-- /bus -->
