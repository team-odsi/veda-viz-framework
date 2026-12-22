import { toolConfigs } from '../../../pre/tools'
import { CHANNELS } from './channels'
import { createBusCheck } from './check'
import { installBusCheck } from './hook'

/** Loaded only by development builds: checks the bus and logs what is wrong. */
installBusCheck(
    createBusCheck({
        channels: CHANNELS,
        pluginConfigs: Object.values(toolConfigs),
        report: (message) => console.error(message),
    })
)
