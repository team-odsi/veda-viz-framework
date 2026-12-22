/**
 * Earlier names of channels. Mission configs and pages outside this repo may
 * still use them, so the bus goes on accepting them. This file is part of the
 * production build: keep the schemas out of it.
 */

export type Alias = {
    /** The channel's current name. */
    to: string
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
    'layer:listedChange': { to: 'layers:listedSetChanged' },
    'layer:opacityChange': { to: 'layers:opacityChanged', ...layerIdRenamed },
    'layer:refreshStatusChange': { to: 'plugin:layermanager:refresh' },
    'layer:runChange': { to: 'layers:runChanged', ...layerIdRenamed },
    'layer:viewportLoaded': { to: 'layers:viewportLoaded', ...layerIdRenamed },
}

export const findAlias = (name: string): Alias | undefined =>
    Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : undefined

export const oldNamesOf = (name: string): string[] =>
    Object.keys(ALIASES).filter((old) => ALIASES[old].to === name)
