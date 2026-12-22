import { z } from 'zod'

import { none } from './define'

type JsonSchema = {
    $ref?: string
    $defs?: Record<string, JsonSchema>
    type?: string | string[]
    const?: unknown
    enum?: unknown[]
    anyOf?: JsonSchema[]
    oneOf?: JsonSchema[]
    items?: JsonSchema
    prefixItems?: JsonSchema[]
    properties?: Record<string, JsonSchema>
    required?: string[]
    additionalProperties?: boolean | JsonSchema
}

const literal = (value: unknown): string =>
    typeof value === 'string' ? `'${value}'` : String(value)

const describeObject = (node: JsonSchema): string => {
    const keys = Object.entries(node.properties ?? {})
    const extra = node.additionalProperties
    if (keys.length === 0) {
        if (extra && typeof extra === 'object' && Object.keys(extra).length > 0) {
            return `Record<string, ${describeNode(extra)}>`
        }
        return extra === false ? '{}' : 'object'
    }
    const fields = keys.map(
        ([key, value]) =>
            `${key}${node.required?.includes(key) ? '' : '?'}: ${describeNode(value)}`
    )
    return `{ ${fields.join(', ')} }`
}

const describeArray = (node: JsonSchema): string => {
    if (node.prefixItems) return `[${node.prefixItems.map(describeNode).join(', ')}]`
    const item = describeNode(node.items ?? {})
    return / \| (?![^{]*})/.test(item) ? `(${item})[]` : `${item}[]`
}

const describeNode = (node: JsonSchema): string => {
    if (node.$ref) return node.$ref.split('/').pop() as string
    if (node.const !== undefined) return literal(node.const)
    if (node.enum) return node.enum.map(literal).join(' | ')
    const options = node.anyOf ?? node.oneOf
    if (options) return [...new Set(options.map(describeNode))].join(' | ')
    if (node.type === 'object') return describeObject(node)
    if (node.type === 'array') return describeArray(node)
    if (Array.isArray(node.type)) return node.type.join(' | ')
    return node.type ?? 'any'
}

const toNode = (schema: z.ZodType): JsonSchema =>
    z.toJSONSchema(schema, { unrepresentable: 'any' }) as JsonSchema

/** What a shared type looks like inside, where `describeSchema` gives its name. */
export const describeShape = (schema: z.ZodType): string => {
    const { $defs, ...node } = toNode(schema)
    // A type that contains itself is only a reference to its own definition.
    const own = node.$ref && $defs?.[node.$ref.split('/').pop() as string]
    return describeNode(own || node)
}

/** Short, TypeScript-like text for a schema, using the names of shared types. */
export const describeSchema = (schema: z.ZodType): string => {
    if (schema === none) return 'none'
    if (schema instanceof z.ZodOptional) {
        return `${describeSchema(schema.unwrap() as z.ZodType)} (optional)`
    }
    const name = schema.meta()?.id
    if (name) return name
    return describeNode(toNode(schema))
}
