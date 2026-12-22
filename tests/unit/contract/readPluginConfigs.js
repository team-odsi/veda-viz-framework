import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TOOLS_DIR = path.resolve(HERE, '../../../src/essence/Tools')

/** Every plugin's `config.json`, with the directory it came from. */
export const readPluginConfigs = () =>
    readdirSync(TOOLS_DIR)
        .sort()
        .map((dirName) => ({ dirName, file: path.join(TOOLS_DIR, dirName, 'config.json') }))
        .filter(({ file }) => existsSync(file))
        .map(({ dirName, file }) => ({
            dirName,
            config: JSON.parse(readFileSync(file, 'utf8')),
        }))
