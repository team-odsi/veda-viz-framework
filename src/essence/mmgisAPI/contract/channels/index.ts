import type { ChannelDef } from '../define'
import { APP_CHANNELS } from './app'
import { CLASSIC_CHANNELS } from './classic'
import { LAYER_CHANNELS } from './layers'
import { MAP_CHANNELS } from './map'
import { TIME_CHANNELS } from './time'

/** Every channel core and the classic tools own, by its full name. */
export const CHANNELS: Record<string, ChannelDef> = {
    ...MAP_CHANNELS,
    ...LAYER_CHANNELS,
    ...TIME_CHANNELS,
    ...APP_CHANNELS,
    ...CLASSIC_CHANNELS,
}
