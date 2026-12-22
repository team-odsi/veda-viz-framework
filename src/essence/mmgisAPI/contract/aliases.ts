/**
 * Earlier names of channels. Mission configs and pages outside this repo may
 * still use them, so the bus goes on accepting them. This file is part of the
 * production build: keep the schemas out of it.
 */

export type Alias = {
    /** The channel's current name. */
    to: string
    /** Set when that is a command, which can be requested but not listened to. */
    isCommand?: true
    /** Turns a payload sent under the old name into the current one. */
    toNew?: (payload: any) => unknown
    /** Turns a current payload into what listeners of the old name expect. */
    toOld?: (payload: any) => unknown
}

/** For a payload whose `layerName` is now `layerId`. */
const layerIdRenamed = {
    toNew: ({ layerName, ...rest }: any) => ({ layerId: layerName, ...rest }),
    toOld: ({ layerId, ...rest }: any) => ({ layerName: layerId, ...rest }),
}

export const ALIASES: Record<string, Alias> = {
    'feature:active': {
        to: 'feature:activeChanged',
        toNew: ({ activeFeature }) => ({
            feature: activeFeature?.feature ?? null,
            layerId: activeFeature?.layerName ?? null,
        }),
        toOld: ({ feature, layerId }) => ({
            activeFeature: feature && { feature, layerName: layerId },
        }),
    },
    'layer:listedChange': { to: 'layers:listedSetChanged' },
    'layer:opacityChange': { to: 'layers:opacityChanged', ...layerIdRenamed },
    'layer:refreshStatusChange': { to: 'plugin:layermanager:refresh', isCommand: true },
    'layer:runChange': { to: 'layers:runChanged', ...layerIdRenamed },
    'layer:viewportLoaded': { to: 'layers:viewportLoaded', ...layerIdRenamed },
    'time:changeRequested': { to: 'time:setWindow', isCommand: true },
    'tool:change': {
        to: 'tool:changed',
        toNew: ({ activeToolName }) => ({ toolName: activeToolName }),
        toOld: ({ toolName }) => ({ activeToolName: toolName }),
    },
    'tool:toggleSeparated': {
        to: 'tool:separatedToggled',
        toNew: ({ toggledToolName, visible }) => ({ toolName: toggledToolName, visible }),
        toOld: ({ toolName, visible }) => ({ toggledToolName: toolName, visible }),
    },
    'websocket:change': { to: 'websocket:messageReceived' },
}

export const findAlias = (name: string): Alias | undefined =>
    Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : undefined

export const oldNamesOf = (name: string): string[] =>
    Object.keys(ALIASES).filter((old) => ALIASES[old].to === name)
