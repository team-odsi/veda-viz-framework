import { z } from 'zod'

import { command, event, none, type ChannelDef } from '../define'
import { CommandResult, PanelInfo, PluginInfo } from '../types'

export const APP_CHANNELS: Record<string, ChannelDef> = {
    'panels:changed': event({
        doc:
            'Fired whenever the panel layout changes — a panel registered or ' +
            'unregistered, changed state, lost a tool, or was resized — and once with ' +
            'an empty listing when the layout is torn down',
        payload: z.strictObject({ panels: z.array(PanelInfo) }),
    }),
    'plugins:changed': event({
        doc:
            'Fired whenever a plugin is shown, hidden, loaded or unloaded by command, ' +
            'once after a batch of plugins loads with the layout, and once with an ' +
            'empty listing when the layout is torn down',
        payload: z.strictObject({ plugins: z.array(PluginInfo) }),
    }),
    'tool:change': event({
        doc: 'Fired when the active tool changes',
        local: true,
        payload: z.strictObject({ activeTool: z.unknown(), activeToolName: z.string().nullable() }),
    }),
    'tool:toggleSeparated': event({
        doc: 'A tool outside the toolbar was opened or closed',
        payload: z.strictObject({ toggledToolName: z.string(), visible: z.boolean() }),
    }),
    'feature:active': event({
        doc: 'A feature was selected on the map, or the selection was cleared',
        local: true,
        payload: z.strictObject({
            activeFeature: z
                .looseObject({
                    feature: z.unknown(),
                    layerName: z.string(),
                    layer: z.unknown(),
                })
                .nullable(),
        }),
    }),
    'legend:made': event({
        doc: 'The Legend tool drew its legends',
        payload: z.strictObject({ made: z.literal(true) }),
    }),
    'websocket:change': event({
        doc: 'Fired on WebSocket messages',
        payload: z.strictObject({
            layer: z.string().nullable(),
            type: z.string().nullable(),
            data: z.unknown(),
        }),
    }),
    'app:getMissionPath': command({
        doc: 'Get current mission path',
        params: none,
        result: z.string().nullable(),
    }),
    'app:getBranding': command({
        doc: "The mission's titles and logo, as configured",
        params: none,
        result: z.object({
            pagename: z.string().nullable(),
            mission: z.string().nullable(),
            name: z.string().nullable(),
            logoUrl: z.string().nullable(),
        }),
    }),
    'app:isMobile': command({
        doc: 'Whether the app is in its mobile layout',
        params: none,
        result: z.boolean(),
    }),
    'app:copyText': command({
        doc: "Copy text to the user's clipboard. `false` when it could not be copied",
        params: z.string(),
        result: z.boolean(),
    }),
    'tool:getVars': command({
        doc:
            "A tool's variables from the mission configuration, by the tool's name in " +
            'lower case',
        params: z.string(),
        result: z.looseObject({}),
    }),
    'panels:getAll': command({
        doc: 'Every panel in the layout, ordered by priority',
        params: none,
        result: z.array(PanelInfo),
    }),
    'panels:setState': command({
        doc: 'Move a panel to `collapsed`, `expanded`, `iconified` or `focused`',
        params: z.object({ panelId: z.string(), state: z.string() }),
        result: CommandResult,
    }),
    'panels:show': command({
        doc: 'Restore a collapsed panel to its last visible state',
        params: z.object({ panelId: z.string() }),
        result: CommandResult,
    }),
    'panels:hide': command({
        doc: 'Collapse a panel without destroying its contents',
        params: z.object({ panelId: z.string() }),
        result: CommandResult,
    }),
    'plugins:getAll': command({
        doc: 'Every plugin the layout knows, with its lifecycle state',
        params: none,
        result: z.array(PluginInfo),
    }),
    'plugins:setState': command({
        doc: 'Move a plugin to `unloaded`, `hidden` or `visible`',
        params: z.object({ pluginId: z.string(), state: z.string() }),
        result: CommandResult,
    }),
    'plugins:show': command({
        doc: 'Reveal a plugin, loading it first if it is unloaded',
        params: z.object({ pluginId: z.string() }),
        result: CommandResult,
    }),
    'plugins:hide': command({
        doc: 'Hide a plugin, preserving its instance and state',
        params: z.object({ pluginId: z.string() }),
        result: CommandResult,
    }),
}
