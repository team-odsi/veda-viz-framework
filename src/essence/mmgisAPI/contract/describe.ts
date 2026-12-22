import { z } from 'zod'

import { none } from './define'

type JsonSchema = {
    $ref?: string
    type?: string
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
    return item.includes(' | ') && !item.startsWith('{') ? `(${item})[]` : `${item}[]`
}

const describeNode = (node: JsonSchema): string => {
    if (node.$ref) return node.$ref.split('/').pop() as string
    if (node.const !== undefined) return literal(node.const)
    if (node.enum) return node.enum.map(literal).join(' | ')
    const options = node.anyOf ?? node.oneOf
    if (options) return [...new Set(options.map(describeNode))].join(' | ')
    if (node.type === 'object') return describeObject(node)
    if (node.type === 'array') return describeArray(node)
    return node.type ?? 'any'
}

/** Short, TypeScript-like text for a schema, using the names of shared types. */
export const describeSchema = (schema: z.ZodType): string => {
    if (schema === none) return 'none'
    if (schema instanceof z.ZodOptional) {
        return `${describeSchema(schema.unwrap() as z.ZodType)} (optional)`
    }
    const name = schema.meta()?.id
    if (name) return name
    return describeNode(z.toJSONSchema(schema, { unrepresentable: 'any' }) as JsonSchema)
}
