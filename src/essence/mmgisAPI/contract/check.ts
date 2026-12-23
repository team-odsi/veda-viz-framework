import { z } from 'zod'

import { command, event } from './define'
import type { ChannelDef } from './define'
import { TYPES } from './types'

/** What is being done on the bus. `answer` is a provider's resolved result. */
export type Op = 'emit' | 'on' | 'provide' | 'request' | 'answer'

export type BusCheck = (op: Op, name: string, data?: unknown) => void

type PluginEntry = { type?: string; doc?: string }

/** The parts of a plugin's `config.json` that declare its channels. */
type PluginConfig = {
    id?: string
    events?: Record<string, PluginEntry>
    commands?: Record<string, PluginEntry>
}

type Options = {
    channels: Record<string, ChannelDef>
    pluginConfigs: object[]
    report: (message: string) => void
}

const PLUGIN_PREFIX = 'plugin:'
const PLUGIN_VARS = /^plugin:[^:]+:getVars$/

/** Free for integrations to use, or provided for every plugin by the bus. */
const isAlwaysAllowed = (op: Op, name: string): boolean =>
    (op === 'on' && name === '*') || name.startsWith('custom:') || PLUGIN_VARS.test(name)

const declarePluginChannels = (
    declared: Map<string, ChannelDef>,
    { id, events, commands }: PluginConfig,
    report: Options['report']
) => {
    if (!id) return
    // Only a shared type can be checked; other payload text is for readers.
    const schemaOf = (name: string, { type }: PluginEntry) => {
        if (type && !Object.keys(TYPES).includes(type)) {
            report(
                `[mmgisAPI] plugin "${id}": "${name}" has the unknown type "${type}", so it is not checked`
            )
            return z.unknown()
        }
        return type ? TYPES[type] : z.unknown()
    }
    for (const [name, entry] of Object.entries(events ?? {})) {
        declared.set(
            `${PLUGIN_PREFIX}${id}:${name}`,
            event({ payload: schemaOf(name, entry), doc: entry.doc })
        )
    }
    for (const [name, entry] of Object.entries(commands ?? {})) {
        declared.set(
            `${PLUGIN_PREFIX}${id}:${name}`,
            command({ params: schemaOf(name, entry), result: z.unknown(), doc: entry.doc })
        )
    }
}

const at = (path: PropertyKey[], text: string): string =>
    path.length > 0 ? `${path.map(String).join('.')}: ${text}` : text

const describeIssue = (issue: z.core.$ZodIssue): string => {
    const alternatives = issue.code === 'invalid_union' ? issue.errors : []
    const text = alternatives
        .map((issues) => issues.map(describeIssue).join(' and '))
        .join(', or ')
    return at(issue.path, text || issue.message)
}

/**
 * Path of the first function, symbol or DOM object inside a value, or null.
 * `structuredClone` refuses these too, but does not say where they are, and
 * under jsdom it accepts DOM objects.
 */
const findUncopyable = (value: unknown, seen = new Set<unknown>()): string[] | null => {
    if (typeof value === 'function' || typeof value === 'symbol') return []
    if (typeof value !== 'object' || value === null) return null
    if (value instanceof Node || value instanceof Event) return []
    if (seen.has(value) || ArrayBuffer.isView(value)) return null
    seen.add(value)
    for (const [key, item] of Object.entries(value)) {
        const found = findUncopyable(item, seen)
        if (found) return [key, ...found]
    }
    return null
}

const canClone = (value: unknown): boolean => {
    if (typeof structuredClone !== 'function') return true
    try {
        structuredClone(value)
        return true
    } catch {
        return false
    }
}

const findCopyProblems = (value: unknown): string[] => {
    const path = findUncopyable(value) ?? (canClone(value) ? null : [])
    return path ? [at(path, 'cannot be copied to another window')] : []
}

const findKindProblem = (op: Op, name: string, { kind }: ChannelDef): string | null => {
    // Buttons set up in a mission trigger a plugin's command by emitting it.
    if (op === 'emit' && kind === 'command' && !name.startsWith(PLUGIN_PREFIX)) {
        return 'is a command, so it must be requested'
    }
    if (op === 'request' && kind === 'event') return 'is an event, so it cannot be requested'
    return null
}

const schemaFor = (op: Op, def: ChannelDef): z.ZodType => {
    if (def.kind === 'event') return def.payload
    return op === 'answer' ? def.result : def.params
}

/**
 * Builds the function that compares each use of the bus with what is declared.
 * Its own failures are reported like any other problem, so checking never
 * stops a message. An error thrown by `report` does reach whoever used the bus.
 */
export const createBusCheck = ({ channels, pluginConfigs, report }: Options): BusCheck => {
    const declared = new Map<string, ChannelDef>()
    pluginConfigs.forEach((config: PluginConfig) => {
        try {
            declarePluginChannels(declared, config, report)
        } catch (err) {
            const reason = err instanceof Error ? err.message : 'unknown error'
            report(`[mmgisAPI] plugin "${config.id}": its channels could not be read: ${reason}`)
        }
    })
    Object.entries(channels).forEach(([name, def]) => declared.set(name, def))

    const findDeclaration = (op: Op, name: string): ChannelDef | undefined => {
        const def = declared.get(name)
        if (def || (op !== 'emit' && op !== 'on')) return def
        // A plugin that declares the event "*" may emit any name of its own.
        return declared.get(name.replace(/^(plugin:[^:]+:).+$/, '$1*'))
    }

    const findProblems = (op: Op, name: string, data: unknown): string[] => {
        if (isAlwaysAllowed(op, name)) return []

        const def = findDeclaration(op, name)
        // The request that led to this answer has already been reported.
        if (op === 'answer' && def?.kind !== 'command') return []
        if (!def) {
            const hint = name.startsWith(PLUGIN_PREFIX)
                ? `; declare it under "events" or "commands" in the plugin's config.json`
                : ''
            return [`is not declared${hint}`]
        }
        if (op === 'on' || op === 'provide') return []

        const kindProblem = findKindProblem(op, name, def)
        if (kindProblem) return [kindProblem]

        const { error } = schemaFor(op, def).safeParse(data)
        return [
            ...(error ? error.issues.map(describeIssue) : []),
            ...(def.local ? [] : findCopyProblems(data)),
        ]
    }

    const reported = new Set<string>()
    const reportOnce = (op: Op, name: string, problem: string) => {
        // Digits are left out so that the same mistake at another array index,
        // or with another number in it, counts as the same problem.
        const side = op === 'answer' ? 'answer' : 'sent'
        const key = `${side} ${name} ${problem.replace(/\d+/g, '#')}`
        if (reported.has(key)) return
        report(`[mmgisAPI] ${op} "${name}": ${problem}`)
        // Marked last, so that a report that throws does so every time.
        reported.add(key)
    }

    return (op, name, data) => {
        let problems: string[]
        try {
            problems = findProblems(op, name, data)
        } catch (err) {
            const reason = err instanceof Error ? err.message : 'unknown error'
            problems = [`could not be checked: ${reason}`]
        }
        problems.forEach((problem) => reportOnce(op, String(name), problem))
    }
}
