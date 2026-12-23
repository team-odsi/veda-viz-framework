import { describe, expect, test } from 'vitest'
import { z } from 'zod'

import { none } from '../../../src/essence/mmgisAPI/contract/define'
import { describeSchema, describeShape } from '../../../src/essence/mmgisAPI/contract/describe'
import {
    CommandResult,
    DateTime,
    EpochMs,
    FeatureSelection,
    LayerId,
    LayerTreeNode,
    PanelInfo,
    TYPES,
} from '../../../src/essence/mmgisAPI/contract/types'
import { COMMAND_REFUSAL_REASONS } from '../../../src/essence/Tools/_shared/adapters/mmgisAPI'

describe('describeSchema', () => {
    test('describes a payload using type names', () => {
        const s = z.strictObject({
            layerName: LayerId,
            visible: z.boolean(),
            at: DateTime.nullable(),
            note: z.string().optional(),
        })
        expect(describeSchema(s)).toBe(
            '{ layerName: LayerId, visible: boolean, at: DateTime | null, note?: string }'
        )
    })

    test.each([
        [none, 'none'],
        [z.unknown(), 'any'],
        [z.array(LayerId), 'LayerId[]'],
        [LayerId.optional(), 'LayerId (optional)'],
        [z.enum(['a', 'b']), "'a' | 'b'"],
        [z.string().nullable(), 'string | null'],
        [z.array(z.union([z.string(), z.number()])), '(string | number)[]'],
        [z.object({ at: EpochMs.optional() }), '{ at?: EpochMs }'],
        [z.record(z.string(), z.number()), 'Record<string, number>'],
    ])('describes %#', (schema, text) => expect(describeSchema(schema)).toBe(text))

    test('describes the shape behind a type name', () => {
        expect(describeShape(LayerId)).toBe('string')
        expect(describeShape(FeatureSelection)).toBe(
            '{ feature: Feature, layerId?: LayerId | null, latlng?: LatLng | null }'
        )
        expect(describeShape(EpochMs)).toBe('number')
        expect(describeShape(LayerTreeNode)).toBe(
            "{ kind: 'group', id: LayerId, children: LayerTreeNode[] } | { kind: 'layer', id: LayerId }"
        )
    })

    test('every shared type is registered under its own name', () => {
        for (const [name, schema] of Object.entries(TYPES)) {
            expect(describeSchema(schema)).toBe(name)
        }
    })
})

describe('shared types', () => {
    test('DateTime refuses text that is not a date', () => {
        expect(DateTime.safeParse('2024-01-01T00:00:00Z').success).toBe(true)
        expect(DateTime.safeParse('soon').success).toBe(false)
    })

    test.each(['collapsed', 'expanded', 'iconified', 'focused'])(
        'a panel can be %s',
        (state) => {
            const panel = { id: 'left', position: 'left', state, toolIds: [] }
            expect(PanelInfo.safeParse(panel).success).toBe(true)
        }
    )

    test.each(COMMAND_REFUSAL_REASONS)('a command can be refused as %s', (reason) => {
        expect(CommandResult.safeParse({ ok: false, reason }).success).toBe(true)
    })
})
