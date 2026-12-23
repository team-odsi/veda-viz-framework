import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { readPluginConfigs } from './readPluginConfigs'
import { blockIds, findBlocks, renderBlock, renderConnections, replaceBlocks } from './renderBusDocs'
import { scanRepo } from './scanBus'

const DOCS = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../docs/pages/APIs/JavaScript/Main'
)
const REFERENCE = path.join(DOCS, 'Event-Bus-API.md')
const CONNECTIONS = path.join(DOCS, 'Event-Bus-Connections.md')
const STALE = 'out of date: run npm run docs:bus'

const data = { channels: CHANNELS, pluginConfigs: readPluginConfigs() }
const withTables = (page: string) => replaceBlocks(page, (id) => renderBlock(id, data))

/** Wrappers around the bus: they pass on whatever name their caller gives. */
const WRAPPER = /\/adapters\/(mmgisAPI|useMMGIS|whenMMGIS)|\/mmgisAPI\/mmgisAPI\.js$/
const { uses, unresolved } = scanRepo()
const connections = renderConnections({
    ...data,
    uses,
    unresolved: unresolved.filter(({ file }) => !WRAPPER.test(file)),
})

if (process.env.UPDATE_BUS_DOCS) {
    writeFileSync(REFERENCE, withTables(readFileSync(REFERENCE, 'utf8')))
    writeFileSync(CONNECTIONS, connections)
}

const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')

describe('event bus docs', () => {
    test('the reference shows every channel and type exactly once', () => {
        const ids = findBlocks(read(REFERENCE)).map(({ id }) => id)
        expect(ids.sort()).toEqual(blockIds(data))
    })

    test('the tables match the declarations', () => {
        const page = read(REFERENCE)
        expect(page, STALE).toBe(withTables(page))
    })

    test('the connection page matches the source', () => {
        expect(read(CONNECTIONS), STALE).toBe(connections)
    })
})
