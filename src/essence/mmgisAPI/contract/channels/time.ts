import { z } from 'zod'

import { command, event, none, type ChannelDef } from '../define'
import { DateTime, TimeWindow } from '../types'

const Time = z.union([z.string(), z.number()])

export const TIME_CHANNELS: Record<string, ChannelDef> = {
    'time:changed': event({
        doc:
            'Fired after a time change is committed, carrying the new committed ' +
            'state. Pairs with `time:setWindow`',
        payload: TimeWindow,
    }),
    'time:setWindow': command({
        doc:
            'Set the time window, as ISO 8601 strings. It is committed, and ' +
            '`time:changed` fired, before the call returns. Without a ' +
            '`currentTime`, `endTime` is used. `false`, changing nothing, while ' +
            'time is disabled for the mission, or for a missing or unreadable time. ' +
            'Use `time:set` for times relative to now',
        params: z.strictObject({
            startTime: DateTime,
            endTime: DateTime,
            currentTime: DateTime.nullish(),
        }),
        result: z.boolean(),
    }),
    'time:layersReloaded': event({
        doc: 'Layers were reloaded for a new time',
        payload: z.strictObject({ reloadedLayers: z.array(z.string()) }),
    }),
    'time:isEnabled': command({
        doc:
            'Whether the mission has time enabled. The getters below return `null` ' +
            'both when time is off and when it is on but not yet seeded',
        params: none,
        result: z.boolean(),
    }),
    'time:getCurrent': command({
        doc: 'Get current time',
        params: none,
        result: DateTime.nullish(),
    }),
    'time:getStart': command({
        doc: 'Get start time',
        params: none,
        result: DateTime.nullish(),
    }),
    'time:getEnd': command({
        doc: 'Get end time',
        params: none,
        result: DateTime.nullish(),
    }),
    'time:getCurrentFormatted': command({
        doc:
            "Current time rendered through the mission's `time.format` (a d3 time " +
            'format specifier such as `%Y-%m-%d`); `null` until time is enabled and ' +
            'seeded',
        params: none,
        result: z.string().nullable(),
    }),
    'time:formatTime': command({
        doc:
            'A caller-supplied time rendered through that same mission format; `null` ' +
            'for a missing or unparseable time',
        params: z.union([z.string(), z.number()]).nullish(),
        result: z.string().nullable(),
    }),
    'time:getTimeZone': command({
        doc:
            'Name of the zone `time:getCurrentFormatted` and `time:formatTime` write ' +
            "in (`'UTC'`), for labelling the times they return",
        params: none,
        result: z.string(),
    }),
    'time:getMode': command({
        doc:
            "Mode of the bottom Time UI bar: `'range'` or `'point'` (in point mode " +
            '`time:getStart` is the epoch, not a real start); `null` until time is ' +
            "enabled and seeded, and when the bar isn't mounted (mobile and the " +
            'modern layout)',
        params: none,
        result: z.enum(['range', 'point']).nullable(),
    }),
    'time:set': command({
        doc:
            'Set time range. With `isRelative`, the times are offsets from now, in ' +
            'seconds or as `hh:mm:ss`',
        params: z.object({
            startTime: Time,
            endTime: Time,
            isRelative: z.boolean().optional(),
            timeOffset: Time.optional(),
            currentTime: Time.nullish(),
            customTimes: z.unknown().optional(),
        }),
        result: z.boolean(),
    }),
}
