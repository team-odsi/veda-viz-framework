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

export const ALIASES: Record<string, Alias> = {}

export const findAlias = (name: string): Alias | undefined =>
    Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : undefined

export const oldNamesOf = (name: string): string[] =>
    Object.keys(ALIASES).filter((old) => ALIASES[old].to === name)
