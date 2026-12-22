import type { z } from 'zod'

import { ALIASES } from '../../../src/essence/mmgisAPI/contract/aliases'
import type { ChannelDef } from '../../../src/essence/mmgisAPI/contract/define'
import { describeSchema, describeShape } from '../../../src/essence/mmgisAPI/contract/describe'
import { TYPES } from '../../../src/essence/mmgisAPI/contract/types'

/**
 * Renders the event bus reference from the channel declarations: the tables
 * between the markers of a docs page, and the page of who uses each channel.
 */

type Kind = ChannelDef['kind']

/** A channel as a plugin's `config.json` declares it. */
export type PluginEntry = {
    /** Name of a shared type: an event's payload or a command's params. */
    type?: string
    payload?: string
    params?: string
    result?: string
    doc: string
}

export type PluginConfig = {
    dirName: string
    config: {
        id?: string
        events?: Record<string, PluginEntry>
        commands?: Record<string, PluginEntry>
    }
}

export type BusData = {
    channels: Record<string, ChannelDef>
    pluginConfigs: PluginConfig[]
}

/** The parts of a scanned bus call that the connection page needs. */
export type BusUse = { name: string; role: string; owner: string }
export type UnresolvedCall = { file: string; text: string }

type Row = {
    name: string
    kind: Kind
    /** What the channel carries: one cell for an event, two for a command. */
    shapes: string[]
    doc: string
}

const HEADERS: Record<Kind, string[]> = {
    event: ['Event', 'Payload', 'Description'],
    command: ['Provider', 'Params', 'Returns', 'Description'],
}

const NOTHING = 'none'

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** One line of text that cannot end its table cell early. */
const cell = (text: string): string =>
    text.replace(/\s+/g, ' ').trim().replace(/(?<!\\)\|/g, '\\|')

const table = (header: string[], rows: string[][]): string =>
    [
        `| ${header.join(' | ')} |`,
        `|${header.map((title) => '-'.repeat(title.length + 2)).join('|')}|`,
        ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
    ].join('\n')

/** Formats a shape as code, leaving words that are not part of it as prose. */
const shapeText = (shape: string): string => {
    if (shape === NOTHING) return shape
    const [, code, note] = shape.match(/^(.*?)( \(optional\))?$/s) as RegExpMatchArray
    return `\`${code}\`${note ?? ''}`
}

const coreRow = ([name, def]: [string, ChannelDef]): Row => ({
    name,
    kind: def.kind,
    shapes: (def.kind === 'event' ? [def.payload] : [def.params, def.result]).map(describeSchema),
    doc: def.local ? `Bundled plugins only. ${def.doc}` : def.doc,
})

const pluginRows = ({ config }: PluginConfig): Row[] => {
    const { id, events = {}, commands = {} } = config
    if (!id) return []
    return [
        ...Object.entries(events).map(([name, entry]) => ({
            name: `plugin:${id}:${name}`,
            kind: 'event' as const,
            shapes: [entry.type ?? entry.payload ?? NOTHING],
            doc: entry.doc,
        })),
        ...Object.entries(commands).map(([name, entry]) => ({
            name: `plugin:${id}:${name}`,
            kind: 'command' as const,
            shapes: [entry.type ?? entry.params ?? NOTHING, entry.result ?? NOTHING],
            doc: entry.doc,
        })),
    ]
}

/** Every declared channel, by name. */
const rowsOf = ({ channels, pluginConfigs }: BusData): Row[] =>
    [...Object.entries(channels).map(coreRow), ...pluginConfigs.flatMap(pluginRows)].sort(
        (a, b) => compare(a.name, b.name)
    )

/** The group of channels a name is documented with. */
const domainOf = (name: string): string => {
    const [prefix, second] = name.split(':')
    if (prefix === 'plugin') return `plugin:${second}`
    if (prefix === 'map' && second === 'comparison') return 'comparison'
    return prefix
}

/** The table of one domain's events or commands. */
export const renderTable = (domain: string, kind: Kind, data: BusData): string => {
    const rows = rowsOf(data).filter((row) => row.kind === kind && domainOf(row.name) === domain)
    if (rows.length === 0) throw new Error(`No ${kind} channels in "${domain}"`)
    return table(
        HEADERS[kind],
        rows.map(({ name, shapes, doc }) => [`\`${name}\``, ...shapes.map(shapeText), doc])
    )
}

/**
 * The table of shared types.
 */
export const renderTypes = (types: Record<string, z.ZodType>): string =>
    table(
        ['Type', 'Shape'],
        Object.entries(types)
            .sort(([a], [b]) => compare(a, b))
            .map(([name, schema]) => [
                `\`${name}\``,
                shapeText(describeShape(schema)),
            ])
    )

const BLOCK = /<!-- bus:(\S+) -->(.*?)<!-- \/bus -->/gs

/** Throws when a marker is missing its end, which would swallow what follows. */
const checkClosed = (text: string): void => {
    for (const part of text.split(/(?=<!-- bus:\S+ -->)/)) {
        const start = part.match(/^<!-- bus:\S+ -->/)
        if (start && !part.includes('<!-- /bus -->')) {
            throw new Error(`${start[0]} has no <!-- /bus -->`)
        }
    }
}

/** The marked blocks of a page, in order, with LF line endings. */
export const findBlocks = (text: string): { id: string; body: string }[] => {
    checkClosed(text)
    return [...text.matchAll(BLOCK)].map(([, id, body]) => ({
        id,
        body: body.replaceAll('\r\n', '\n').trim(),
    }))
}

/** Rewrites what is between the markers, in the line endings the page uses. */
export const replaceBlocks = (text: string, render: (id: string) => string): string => {
    checkClosed(text)
    const newline = text.includes('\r\n') ? '\r\n' : '\n'
    return text.replace(BLOCK, (_, id: string) =>
        [`<!-- bus:${id} -->`, '', ...render(id).split('\n'), '', '<!-- /bus -->'].join(newline)
    )
}

/** The earlier names of channels, and what each is called now. */
export const renderOldNames = (aliases: Record<string, { to: string }>): string =>
    table(
        ['Old name', 'Current name'],
        Object.keys(aliases)
            .sort(compare)
            .map((old) => [`\`${old}\``, `\`${aliases[old].to}\``])
    )

/** Renders the block with a marker's id: `types`, `old-names`, or `<domain>:<kind>`. */
export const renderBlock = (id: string, data: BusData): string => {
    if (id === 'types') return renderTypes(TYPES)
    if (id === 'old-names') return renderOldNames(ALIASES)
    const [, domain, kind] = id.match(/^(.+):(event|command)$/) ?? []
    if (!domain) throw new Error(`Unknown block "${id}"`)
    return renderTable(domain, kind as Kind, data)
}

/** The ids of the blocks that together show every channel and type once. */
export const blockIds = (data: BusData): string[] => {
    const ids = rowsOf(data).map(({ name, kind }) => `${domainOf(name)}:${kind}`)
    return [...new Set([...ids, 'types', 'old-names'])].sort()
}

const CONNECTIONS_INTRO = `---
layout: page
title: Event Bus Connections
permalink: /apis/javascript/event-bus-connections
parent: Main
grand_parent: JavaScript API
nav_order: 2
---

# Event Bus Connections

Who sends and who uses each channel of the [Event Bus](/MMGIS/apis/javascript/event-bus), read from the source code. This page is generated: run \`npm run docs:bus\` to update it.

\`core\` is the app itself. Any other name is a directory in \`src/essence/Tools\`; \`_shared\` there is code that several plugins use. \`none\` means that nothing in this repository does it under a fixed name. A plugin may still do it under a name chosen at run time (listed at the end), and so may a mission or an outside page.
`

const DYNAMIC_INTRO = `## Names chosen at run time

These calls build the channel name while the app runs, often from the mission configuration, so the table cannot show what they connect to.
`

/** A call cut down to what it calls and how it names the channel. */
const shortCall = (text: string): string => {
    const [, callee, name, more] = text.match(/^([^(]+)\(\s*([^,)]*)(,)?/) as RegExpMatchArray
    return `${callee}(${name.trim()}${more ? ', …' : ''})`
}

/** The whole connection page. */
export const renderConnections = ({
    uses,
    unresolved,
    ...data
}: BusData & { uses: BusUse[]; unresolved: UnresolvedCall[] }): string => {
    const owners = (name: string, roles: string[]): string => {
        const found = uses.filter((use) => use.name === name && roles.includes(use.role))
        return [...new Set(found.map(({ owner }) => owner))].sort(compare).join(', ') || NOTHING
    }
    const names = new Set([...rowsOf(data), ...uses].map(({ name }) => name))
    const connections = table(
        ['Channel', 'Emitted or provided by', 'Used by'],
        [...names]
            .sort(compare)
            .map((name) => [
                `\`${name}\``,
                owners(name, ['emits', 'provides']),
                owners(name, ['listens', 'requests']),
            ])
    )
    const dynamic = new Set(
        unresolved.map(({ file, text }) => `- \`${file}\`: \`${shortCall(text)}\``)
    )
    const sections = [CONNECTIONS_INTRO, `${connections}\n`]
    if (dynamic.size > 0) sections.push(DYNAMIC_INTRO, `${[...dynamic].sort(compare).join('\n')}\n`)
    return sections.join('\n')
}
