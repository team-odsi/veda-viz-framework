import { CHANNELS } from '../../../src/essence/mmgisAPI/contract/channels'
import { createBusCheck } from '../../../src/essence/mmgisAPI/contract/check'
import { installBusCheck } from '../../../src/essence/mmgisAPI/contract/hook'
import { readPluginConfigs } from './readPluginConfigs'

const strictCheck = createBusCheck({
    channels: CHANNELS,
    pluginConfigs: readPluginConfigs().map(({ config }) => config),
    report: (message) => {
        throw new Error(message)
    },
})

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
