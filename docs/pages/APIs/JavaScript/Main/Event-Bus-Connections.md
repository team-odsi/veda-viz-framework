---
layout: page
title: Event Bus Connections
permalink: /apis/javascript/event-bus-connections
parent: Main
grand_parent: JavaScript API
nav_order: 2
---

# Event Bus Connections

Who sends and who uses each channel of the [Event Bus](/MMGIS/apis/javascript/event-bus), read from the source code. This page is generated: run `npm run docs:bus` to update it.

`core` is the app itself. Any other name is a directory in `src/essence/Tools`; `_shared` there is code that several plugins use. `none` means that nothing in this repository does it under a fixed name. A plugin may still do it under a name chosen at run time (listed at the end), and so may a mission or an outside page.

| Channel | Emitted or provided by | Used by |
|---------|------------------------|---------|
| `app:copyText` | core | _shared |
| `app:getBranding` | core | Title |
| `app:getMissionPath` | core | Card, LayerFilterThemes, MapControl, Title |
| `app:isMobile` | core | Card, LayerManager, Timeline |
| `feature:active` | core | none |
| `globe:getMouse` | core | none |
| `globe:getZoom` | core | none |
| `layer:cogColormapChange` | LayerManager | none |
| `layer:cogRescaleChange` | LayerManager | none |
| `layer:listedChange` | core | LayerManager |
| `layer:opacityChange` | LayerManager | LayerManager |
| `layer:refreshStatusChange` | LayerManager | Comparison, LayerManager |
| `layer:runChange` | core | LayerManager |
| `layer:viewportLoaded` | core | FeaturePopup |
| `layer:visibilityChange` | LayerManager, Layers | Comparison, LayerManager, Timeline |
| `layers:addLayer` | core | AddTempLayer |
| `layers:configChanged` | core | LayerManager, Timeline |
| `layers:dataCoverageChanged` | core | LayerManager |
| `layers:getAll` | core | FetchStats, LayerManager |
| `layers:getAllConfigs` | core | Comparison, FeaturePopup, LayerFilter, LayerManager, Timeline, _shared |
| `layers:getAllOpacities` | core | LayerManager, _shared |
| `layers:getBounds` | core | LayerManager |
| `layers:getCogCapabilities` | core | LayerManager |
| `layers:getColormapColors` | core | LayerManager |
| `layers:getColormaps` | core | LayerManager |
| `layers:getConfig` | core | FetchStats, FetchTimeseries |
| `layers:getDataCoverage` | core | LayerManager, _shared |
| `layers:getLegend` | core | _shared |
| `layers:getListed` | core | LayerManager |
| `layers:getLoadStatus` | core | none |
| `layers:getOpacity` | core | none |
| `layers:getOrder` | core | LayerManager, Timeline, _shared |
| `layers:getRuns` | core | LayerManager |
| `layers:getTemporalExtent` | core | FetchTimeseries, Timeline, _shared |
| `layers:getTiTilerUrl` | core | none |
| `layers:getTree` | core | LayerManager, Timeline |
| `layers:getVisible` | core | Comparison, FetchStats, LayerManager, Timeline, _shared |
| `layers:isVisible` | core | none |
| `layers:listChanged` | core | FeaturePopup, LayerFilter, LayerManager |
| `layers:loadStatusChanged` | core | AddTempLayer |
| `layers:orderChanged` | core | LayerManager, Timeline |
| `layers:refresh` | core | none |
| `layers:removeLayer` | core | none |
| `layers:resetColormap` | core | LayerManager |
| `layers:setColormap` | core | LayerManager |
| `layers:setGroupOpacity` | core | LayerManager |
| `layers:setListed` | core | LayerFilter |
| `layers:setOpacity` | core | LayerManager |
| `layers:setOrder` | core | LayerManager |
| `layers:setRun` | core | LayerManager |
| `layers:toggle` | core | LayerManager |
| `layers:toggleGroup` | core | LayerManager |
| `layers:updateConfig` | core | none |
| `legend:made` | Legend | none |
| `map:addOverlay` | core | none |
| `map:basemapGroupsChanged` | core | MapControl |
| `map:click` | core | MapControl |
| `map:comparison:disable` | core | Comparison |
| `map:comparison:disabled` | core | none |
| `map:comparison:dividerMoved` | core | none |
| `map:comparison:enable` | core | Comparison |
| `map:comparison:enabled` | core | none |
| `map:comparison:getState` | core | none |
| `map:comparison:layoutChanged` | core | none |
| `map:comparison:setDividerPosition` | core | none |
| `map:comparison:setLabels` | core | Comparison |
| `map:comparison:setLayout` | core | none |
| `map:comparison:setLeftSide` | core | none |
| `map:comparison:setRightSide` | core | none |
| `map:comparison:sidesUpdated` | core | none |
| `map:createLayer` | core | AOI, FeaturePopup, MapControl |
| `map:disableDrawing` | core | AOI |
| `map:drawcancel` | core | AOI |
| `map:drawcomplete` | core | AOI |
| `map:drawstart` | core | AOI |
| `map:drawvertex` | core | AOI |
| `map:enableDrawing` | core | AOI |
| `map:featureClick` | core | AOI, FeaturePopup |
| `map:finishDrawing` | core | AOI |
| `map:fitBounds` | core | AOI, LayerFilter, LayerManager, MapControl |
| `map:getBasemap` | core | MapControl, core |
| `map:getBasemapGroups` | core | MapControl, core |
| `map:getBasemapStyles` | core | MapControl, core |
| `map:getBounds` | core | AOI |
| `map:getCenter` | core | none |
| `map:getEngineType` | core | FeaturePopup |
| `map:getScreenshot` | core | _shared |
| `map:getViewState` | core | _shared |
| `map:getZoom` | core | FeaturePopup |
| `map:hasLayer` | core | none |
| `map:hidePopup` | core | AOI, FeaturePopup |
| `map:isDrawing` | core | none |
| `map:latLngToContainerPoint` | core | core |
| `map:mousemove` | core | MapControl |
| `map:move` | core | none |
| `map:movePopup` | core | FeaturePopup |
| `map:moveend` | core | AOI |
| `map:panTo` | core | none |
| `map:queryRenderedFeatures` | core | FeaturePopup |
| `map:removeLayer` | core | AOI, FeaturePopup, MapControl |
| `map:removeOverlay` | core | MapControl |
| `map:setBasemap` | core | MapControl, core |
| `map:setBasemapGroupVisible` | core | MapControl, core |
| `map:setCursor` | core | MapControl |
| `map:setLabel` | core | MapControl |
| `map:setView` | core | none |
| `map:showPopup` | core | AOI, FeaturePopup |
| `map:writeCoordinateURL` | core | _shared |
| `map:zoomIn` | core | MapControl, core |
| `map:zoomOut` | core | MapControl, core |
| `panels:changed` | core | LayerFilterThemes, core |
| `panels:getAll` | core | LayerFilterThemes |
| `panels:hide` | core | LayerFilterThemes, _shared, core |
| `panels:setState` | core | core |
| `panels:show` | core | LayerFilterThemes, _shared |
| `plugin:aoi:analysisAOIReady` | AOI | Chart, FetchStats |
| `plugin:aoi:areaDrawn` | AOI | none |
| `plugin:aoi:drawingCancelled` | AOI | none |
| `plugin:aoi:drawingCleared` | AOI | none |
| `plugin:aoi:getCurrentSelection` | AOI | none |
| `plugin:comparison:startWithDates` | Timeline | Comparison |
| `plugin:comparison:startWithLayer` | LayerManager | Comparison |
| `plugin:draw:getActiveFeature` | Draw | none |
| `plugin:draw:getFilesOn` | Draw | none |
| `plugin:feature-popup:*` | none | none |
| `plugin:fetch-stats:analysisProgress` | FetchStats | AOI |
| `plugin:fetch-stats:analysisReady` | FetchStats | AOI, Chart |
| `plugin:fetch-stats:analysisSkipped` | FetchStats | AOI |
| `plugin:fetch-timeseries:fetch` | none | FetchTimeseries |
| `plugin:fetch-timeseries:seriesCleared` | none | none |
| `plugin:fetch-timeseries:seriesReady` | none | none |
| `plugin:info:getCurrentFeature` | Info | none |
| `plugin:info:showFeature` | Info | none |
| `plugin:layerfilter:changed` | LayerFilter | none |
| `plugin:layerfilterthemes:selectedThemeChanged` | LayerFilterThemes | LayerFilter |
| `plugin:layermanager:ready` | LayerManager | none |
| `plugin:layermanager:refresh` | LayerManager | none |
| `plugin:layers:populateCogScale` | Layers | none |
| `plugins:changed` | core | none |
| `plugins:getAll` | core | none |
| `plugins:hide` | core | AddTempLayer, FetchTimeseries, SeriesChart, _shared |
| `plugins:setState` | core | AOI, Chart, Comparison |
| `plugins:show` | core | Chart, Comparison, FetchTimeseries, LayerManager, SeriesChart, _shared |
| `time:changeRequested` | Comparison, Timeline, core | core |
| `time:changed` | core | Comparison, LayerManager, Timeline, core |
| `time:formatTime` | core | _shared |
| `time:getCurrent` | core | Comparison, LayerManager, Timeline, _shared |
| `time:getCurrentFormatted` | core | _shared |
| `time:getEnd` | core | Comparison, FetchTimeseries, Timeline |
| `time:getMode` | core | _shared |
| `time:getStart` | core | Comparison, FetchTimeseries, Timeline, _shared |
| `time:getTimeZone` | core | _shared |
| `time:isEnabled` | core | Comparison, FetchTimeseries, Timeline |
| `time:layersReloaded` | core | core |
| `time:set` | core | none |
| `tool:change` | core | AOI |
| `tool:getVars` | core | Card, LayerFilter, LayerManager, SeriesChart, ShareExport, Timeline, Title, _shared |
| `tool:toggleSeparated` | core | none |
| `websocket:change` | core | none |

## Names chosen at run time

These calls build the channel name while the app runs, often from the mission configuration, so the table cannot show what they connect to.

- `src/essence/Tools/FeaturePopup/FeaturePopupTool.js`: `mmgisEmit(event, …)`
- `src/essence/Tools/FeaturePopup/FeaturePopupTool.js`: `this._api?.emit(event, …)`
- `src/essence/Tools/FetchTimeseries/FetchTimeseriesTool.tsx`: `mmgisEmit(EVENTS.cleared, …)`
- `src/essence/Tools/FetchTimeseries/FetchTimeseriesTool.tsx`: `mmgisEmit(EVENTS.ready, …)`
- `src/essence/Tools/SeriesChart/MMGISSeriesChartAdapter.tsx`: `mmgisOn(events.cleared, …)`
- `src/essence/Tools/SeriesChart/MMGISSeriesChartAdapter.tsx`: `mmgisOn(events.ready, …)`
- `src/essence/Tools/_shared/actions/resolveAction.ts`: `mmgisEmit(action)`
- `src/essence/Tools/_shared/actions/resolveAction.ts`: `mmgisHasHandler(name)`
