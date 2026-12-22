import { expect, test } from 'vitest'

import { checkBus } from '../../../src/essence/mmgisAPI/contract/hook'
import { takeBusProblems } from './strictBusCheck'

test('a problem is kept even when the code under test swallows the error', () => {
    try {
        checkBus('emit', 'swallowed:name')
    } catch {
        // What an isolated bus listener does.
    }
    expect(takeBusProblems()).toEqual(['[mmgisAPI] emit "swallowed:name": is not declared'])
    expect(takeBusProblems()).toEqual([])
})
