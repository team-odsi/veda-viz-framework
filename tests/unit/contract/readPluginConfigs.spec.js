import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

import { readInstalledPluginConfigs } from './readPluginConfigs'

let essenceDir
const addTool = (toolsDir, name) => {
    const dir = path.join(essenceDir, toolsDir, name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ id: name.toLowerCase() }))
}

beforeEach(() => {
    essenceDir = mkdtempSync(path.join(tmpdir(), 'essence-'))
})
afterEach(() => rmSync(essenceDir, { recursive: true }))

test('finds plugins in the directories the app installs them from', () => {
    addTool('Acme-Plugin-Tools', 'Acme')
    addTool('My-Private-Tools-2', 'Mine')
    addTool('Tools', 'Draw')
    mkdirSync(path.join(essenceDir, 'Acme-Plugin-Tools', 'NoConfig'))
    writeFileSync(path.join(essenceDir, 'Plugin-Tools.md'), '')
    const ids = readInstalledPluginConfigs(essenceDir).map(({ config }) => config.id)
    expect(ids.sort()).toEqual(['acme', 'mine'])
})
