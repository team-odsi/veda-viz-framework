import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { createBusCheck } from '../../../src/essence/mmgisAPI/contract/check'
import { installBusCheck } from '../../../src/essence/mmgisAPI/contract/hook'
import { readInstalledPluginConfigs, readPluginConfigs } from './readPluginConfigs'

const problems = []

const strictCheck = createBusCheck({
    channels: CHANNELS,
    pluginConfigs: [...readPluginConfigs(), ...readInstalledPluginConfigs()].map(
        ({ config }) => config
    ),
    report: (message) => {
        problems.push(message)
        throw new Error(message)
    },
})

/** What has been reported since the last call. */
export const takeBusProblems = () => problems.splice(0)

/** From here on, anything undeclared sent over the real event bus throws. */
export const installStrictBusCheck = () => installBusCheck(strictCheck)

/** Wraps a test that uses made-up names or malformed payloads on purpose. */
export const withoutBusCheck = (run) => async () => {
    installBusCheck(null)
    try {
        await run()
    } finally {
        installStrictBusCheck()
    }
}
