import { z } from 'zod'

import { command, none, type ChannelDef } from '../define'
import { Feature, LayerId } from '../types'

export const CLASSIC_CHANNELS: Record<string, ChannelDef> = {
    'plugin:draw:getActiveFeature': command({
        doc: 'Get active draw feature',
        legacy: true,
        params: none,
        result: Feature.nullable(),
    }),
    'plugin:draw:getFilesOn': command({
        doc: 'Get enabled draw files',
        legacy: true,
        params: none,
        result: z.array(z.union([z.string(), z.number()])),
    }),
    'plugin:info:showFeature': command({
        doc: 'Show feature in InfoTool',
        legacy: true,
        local: true,
        params: z.object({ layerName: LayerId, layer: z.unknown() }),
        result: z.boolean(),
    }),
    'plugin:info:getCurrentFeature': command({
        doc: 'Get currently displayed feature',
        legacy: true,
        params: none,
        result: z.object({ layerName: LayerId, feature: z.unknown() }).nullable(),
    }),
    'plugin:layers:populateCogScale': command({
        doc: 'Update COG scale UI',
        legacy: true,
        params: LayerId,
        result: z.literal(true),
    }),
}
