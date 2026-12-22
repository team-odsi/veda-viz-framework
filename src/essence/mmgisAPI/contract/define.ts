import { z } from 'zod'

type Common = {
    /** One or two sentences for the generated reference. */
    doc: string
    /** The payload or answer cannot be copied into another window, so only
     *  plugins bundled with the app can use this channel. */
    local?: true
    /** Owned by a classic tool. */
    legacy?: true
}

/** A notification: something happened. Anyone may listen, nobody answers. */
export type EventDef = Common & { kind: 'event'; payload: z.ZodType }

/** A request with one provider and one answer. */
export type CommandDef = Common & {
    kind: 'command'
    params: z.ZodType
    result: z.ZodType
}

export type ChannelDef = EventDef | CommandDef

export const event = (def: Omit<EventDef, 'kind'>): EventDef => ({ kind: 'event', ...def })

export const command = (def: Omit<CommandDef, 'kind'>): CommandDef => ({
    kind: 'command',
    ...def,
})

/** For a channel that carries no payload, params or answer. */
export const none: z.ZodType = z.undefined()
