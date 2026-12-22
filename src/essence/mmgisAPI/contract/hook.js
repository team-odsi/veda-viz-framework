/**
 * What the event bus calls on every use. It does nothing until a checker is
 * installed, so the bus itself needs neither the checker nor the schemas.
 */

/** Enough for startup, without growing forever if no checker arrives. */
const MAX_WAITING = 500

let check = null
let waiting = null

/** Keep the calls made from here on, for a checker that is still loading. */
export const awaitBusCheck = () => {
    waiting = waiting || []
}

/** Use this checker, starting with the calls that were kept. Null removes it. */
export const installBusCheck = (nextCheck) => {
    const kept = waiting || []
    check = nextCheck
    waiting = null
    if (check) kept.forEach((call) => check(...call))
}

export const checkBus = (op, name, data) => {
    if (check) check(op, name, data)
    else if (waiting && waiting.length < MAX_WAITING) waiting.push([op, name, data])
}
