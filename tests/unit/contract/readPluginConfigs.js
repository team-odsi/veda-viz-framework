import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ESSENCE_DIR = path.resolve(HERE, '../../../src/essence')

const readConfigsIn = (toolsDir) =>
    readdirSync(toolsDir)
        .sort()
        .map((dirName) => ({ dirName, file: path.join(toolsDir, dirName, 'config.json') }))
        .filter(({ file }) => existsSync(file))
        .map(({ dirName, file }) => ({
            dirName,
            config: JSON.parse(readFileSync(file, 'utf8')),
        }))

/** The `config.json` of every plugin in this repo, with the directory it came from. */
export const readPluginConfigs = () => readConfigsIn(path.join(ESSENCE_DIR, 'Tools'))

/**
 * The same for plugins installed beside them, in the directories that
 * API/updateTools.js loads. They differ from one checkout to the next, so the
 * docs and the source scan leave them out.
 */
export const readInstalledPluginConfigs = (essenceDir = ESSENCE_DIR) =>
    readdirSync(essenceDir)
        .filter((name) => /Private-Tools|Plugin-Tools/.test(name))
        .map((name) => path.join(essenceDir, name))
        .filter((dir) => statSync(dir).isDirectory())
        .flatMap(readConfigsIn)
