import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

import { readPluginConfigs } from './readPluginConfigs'

/**
 * Finds every call on the event bus in the source, by reading syntax trees.
 * The channel declarations are checked against what this returns.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SOURCE_DIR = 'src/essence'
const SHARED_CLIENT = 'src/essence/Tools/_shared/adapters/mmgisAPI.ts'

const METHOD_ROLES = {
    emit: 'emits',
    on: 'listens',
    provide: 'provides',
    request: 'requests',
    hasHandler: 'requests',
}

const CLIENT_ROLES = {
    mmgisEmit: 'emits',
    mmgisOn: 'listens',
    mmgisProvide: 'provides',
    mmgisRequest: 'requests',
    mmgisRequestIfProvided: 'requests',
    mmgisHasHandler: 'requests',
    useMMGISEvent: 'listens',
    useMMGISHandlerReady: 'requests',
    whenMMGISHandlerReady: 'requests',
}

/** At least one colon, which jQuery and map engine events never have. */
const BUS_NAME = /^[a-z]+(:[A-Za-z0-9_-]+)+$/
/** Events of Leaflet plugins, which are heard on maps and shapes. */
const LEAFLET_NAME = /^(draw|editable|mouse):/
const SCOPED_NAME = /^[A-Za-z0-9_-]+$/

const unwrap = (node) => {
    let current = node
    while (
        current &&
        (ts.isAsExpression(current) ||
            ts.isParenthesizedExpression(current) ||
            ts.isNonNullExpression(current) ||
            ts.isSatisfiesExpression(current))
    ) {
        current = current.expression
    }
    return current
}

const walk = (node, visit) => {
    visit(node)
    ts.forEachChild(node, (child) => walk(child, visit))
}

const isFunction = (node) =>
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node)

/** The enclosing function that takes `name` as a parameter, and its position. */
const findParameter = (node, name) => {
    for (let current = node.parent; current; current = current.parent) {
        if (!isFunction(current)) continue
        const index = current.parameters.findIndex(
            (p) => ts.isIdentifier(p.name) && p.name.text === name
        )
        if (index !== -1) return { fn: current, index }
    }
    return null
}

/** The name a function is called by, when it is declared or held in a const. */
const functionName = (fn) => {
    if (ts.isFunctionDeclaration(fn)) return fn.name?.text ?? null
    const { parent } = fn
    return ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)
        ? parent.name.text
        : null
}

const isExported = (node) => {
    const statement = ts.isVariableDeclaration(node) ? node.parent.parent : node
    return (
        ts.canHaveModifiers(statement) &&
        (ts.getModifiers(statement) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    )
}

const ownerOf = (file) => file.match(/^src\/essence\/Tools\/([^/]+)\//)?.[1] ?? 'core'

/** Parses a file and indexes its constants, functions and imports. */
const readModule = ({ path: file, text }) => {
    const kind = /\.tsx?$/.test(file)
        ? file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
        : ts.ScriptKind.JSX
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
    const constants = new Map()
    const functions = new Map()
    const imports = new Map()
    walk(source, (node) => {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
            if (!constants.has(node.name.text)) constants.set(node.name.text, node.initializer)
        }
        if (isFunction(node)) {
            const name = functionName(node)
            if (name) functions.set(name, node)
        }
        if (ts.isImportDeclaration(node)) {
            const from = node.moduleSpecifier.text
            const bindings = node.importClause?.namedBindings
            if (bindings && ts.isNamedImports(bindings)) {
                for (const item of bindings.elements) {
                    const imported = (item.propertyName ?? item.name).text
                    imports.set(item.name.text, { from, imported, node: item })
                }
            }
        }
    })
    return { file, source, owner: ownerOf(file), constants, functions, imports }
}

export const scanSource = (files, pluginIds) => {
    const modules = new Map(files.map((f) => [f.path, readModule(f)]))

    const resolveImport = (module, from) => {
        if (!from.startsWith('.')) return null
        const base = path.posix.join(path.posix.dirname(module.file), from)
        const candidates = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.js']
        return candidates.map((end) => modules.get(base + end)).find(Boolean) ?? null
    }

    /** Where an identifier's value is written, following imports. */
    const lookUp = (identifier, module) => {
        const name = identifier.text
        if (findParameter(identifier, name)) return null
        if (module.constants.has(name)) return { node: module.constants.get(name), module }
        const imported = module.imports.get(name)
        const target = imported && resolveImport(module, imported.from)
        const node = target?.constants.get(imported.imported)
        return node ? { node, module: target } : null
    }

    /** Every string an expression can be, or null when that is not knowable. */
    const resolve = (expression, module, depth = 0) => {
        const node = unwrap(expression)
        if (!node || depth > 10) return null
        const again = (next, inModule = module) => resolve(next, inModule, depth + 1)
        const join = (left, right) =>
            left && right && left.flatMap((l) => right.map((r) => l + r))

        if (ts.isStringLiteralLike(node)) return [node.text]
        if (ts.isTemplateExpression(node)) {
            return node.templateSpans.reduce(
                (text, span) => join(join(text, again(span.expression)), [span.literal.text]),
                [node.head.text]
            )
        }
        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
            return join(again(node.left), again(node.right))
        }
        if (ts.isConditionalExpression(node)) {
            const [yes, no] = [again(node.whenTrue), again(node.whenFalse)]
            return yes && no && [...yes, ...no]
        }
        if (ts.isIdentifier(node)) {
            const found = lookUp(node, module)
            return found && again(found.node, found.module)
        }
        if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
            const found = lookUp(node.expression, module)
            const object = found && unwrap(found.node)
            if (!object || !ts.isObjectLiteralExpression(object)) return null
            const member = object.properties.find(
                (p) => ts.isPropertyAssignment(p) && p.name.text === node.name.text
            )
            return member ? again(member.initializer, found.module) : null
        }
        return null
    }

    /** Receivers holding a plugin-scoped handle, with the ids they carry. */
    const scopedHandles = (module) => {
        const handles = new Map()
        walk(module.source, (node) => {
            let target
            let value
            if (ts.isVariableDeclaration(node)) [target, value] = [node.name, node.initializer]
            else if (
                ts.isBinaryExpression(node) &&
                node.operatorToken.kind === ts.SyntaxKind.EqualsToken
            ) {
                ;[target, value] = [node.left, node.right]
            }
            if (!value) return
            walk(value, (inner) => {
                if (!ts.isCallExpression(inner)) return
                const callee = unwrap(inner.expression)
                const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.text
                if (name !== 'forPlugin' && name !== 'mmgisForPlugin') return
                const ids = resolve(inner.arguments[0], module)
                if (ids) handles.set(target.getText(module.source), ids[0])
            })
        })
        return handles
    }

    const scanModule = (module) => {
        const uses = []
        const pending = []
        const handles = scopedHandles(module)
        /** fn node -> [{ index, role, scope }]: parameters passed on as a name. */
        const forwarders = new Map()
        const at = (node) =>
            module.source.getLineAndCharacterOfPosition(node.getStart(module.source)).line + 1

        const scopeOf = (receiver) => {
            const text = receiver.getText(module.source)
            if (handles.has(text)) return handles.get(text)
            if (!text.endsWith('.api') || module.owner === 'core') return null
            return pluginIds[module.owner] ?? module.owner.toLowerCase()
        }

        const holdsBus = (receiver) => {
            const text = receiver.getText(module.source)
            if (/\bmmgisAPI\b/.test(text)) return true
            const value = ts.isIdentifier(receiver) && module.constants.get(receiver.text)
            return Boolean(value) && /^(window\.)?mmgisAPI$/.test(value.getText(module.source))
        }

        /** What a call does on the bus, before its name is known. */
        const readCall = (node) => {
            const callee = unwrap(node.expression)
            if (ts.isIdentifier(callee)) {
                const role = CLIENT_ROLES[callee.text]
                if (role) return [{ index: 0, role, scope: null, known: true }]
                const fn = module.functions.get(callee.text)
                return fn ? (forwarders.get(fn) ?? []) : []
            }
            if (!ts.isPropertyAccessExpression(callee)) return []
            const role = Object.hasOwn(METHOD_ROLES, callee.name.text)
                ? METHOD_ROLES[callee.name.text]
                : null
            if (!role) return []
            const scope = scopeOf(callee.expression)
            return [{ index: 0, role, scope, known: scope !== null || holdsBus(callee.expression) }]
        }

        const calls = []
        walk(module.source, (node) => ts.isCallExpression(node) && calls.push(node))

        // A forwarder may call another forwarder, so repeat until none is found.
        for (let found = true; found; ) {
            found = false
            for (const call of calls) {
                for (const { index, role, scope, known } of readCall(call)) {
                    const name = unwrap(call.arguments[index])
                    if (!known || !name || !ts.isIdentifier(name)) continue
                    const parameter = findParameter(name, name.text)
                    if (!parameter || !functionName(parameter.fn)) continue
                    const list = forwarders.get(parameter.fn) ?? []
                    if (list.some((f) => f.index === parameter.index && f.role === role)) continue
                    forwarders.set(parameter.fn, [
                        ...list,
                        { index: parameter.index, role, scope, known: true },
                    ])
                    found = true
                }
            }
        }

        /** Forwarders something in this file calls with a name that resolves. */
        const used = new Set()
        for (const call of calls) {
            for (const { index, role, scope, known } of readCall(call)) {
                const argument = call.arguments[index]
                if (!argument) continue
                const names = resolve(argument, module)
                if (!names) {
                    if (known) pending.push({ call, argument: unwrap(argument) })
                    continue
                }
                const callee = unwrap(call.expression)
                const fn = ts.isIdentifier(callee) && module.functions.get(callee.text)
                for (const name of names) {
                    const isScoped = scope !== null && SCOPED_NAME.test(name)
                    const full = isScoped ? `plugin:${scope}:${name}` : name
                    if (!BUS_NAME.test(full)) continue
                    if (!known && LEAFLET_NAME.test(full)) continue
                    if (fn) used.add(fn)
                    uses.push({
                        name: full,
                        role,
                        owner: module.owner,
                        file: module.file,
                        line: at(call),
                        call,
                    })
                }
            }
        }

        const unresolved = pending
            .filter(({ argument }) => {
                const parameter =
                    ts.isIdentifier(argument) && findParameter(argument, argument.text)
                return !(parameter && used.has(parameter.fn))
            })
            .map(({ call }) => ({
                file: module.file,
                line: at(call),
                text: call.getText(module.source),
            }))
        return { uses, unresolved }
    }

    const results = new Map([...modules].map(([file, module]) => [file, scanModule(module)]))

    /** Exported client function -> the bus calls made anywhere inside it. */
    const clientUses = new Map()
    const client = modules.get(SHARED_CLIENT)
    if (client) {
        for (const use of results.get(SHARED_CLIENT).uses) {
            for (let node = use.call.parent; node; node = node.parent) {
                if (!isFunction(node)) continue
                const name = functionName(node)
                const holder = ts.isFunctionDeclaration(node) ? node : node.parent
                if (!name || !isExported(holder)) continue
                clientUses.set(name, [...(clientUses.get(name) ?? []), use])
            }
        }
    }

    const uses = []
    const unresolved = []
    for (const [file, result] of results) {
        const module = modules.get(file)
        unresolved.push(...result.unresolved)
        if (file === SHARED_CLIENT) continue
        uses.push(...result.uses.map(({ call, ...use }) => use))
        for (const { from, imported, node } of module.imports.values()) {
            if (resolveImport(module, from) !== client || !client) continue
            const line =
                module.source.getLineAndCharacterOfPosition(node.getStart(module.source)).line + 1
            for (const { name, role } of clientUses.get(imported) ?? []) {
                uses.push({ name, role, owner: module.owner, file, line })
            }
        }
    }
    return { uses, unresolved }
}

/** Plugins installed into a checkout, which are not part of this repository. */
const INSTALLED_PLUGINS = /^src\/essence\/[^/]*(Plugin|Private)-Tools/

export const isSource = (file) =>
    /\.(jsx?|tsx?)$/.test(file) &&
    !/\.(spec|test|d)\.[jt]sx?$/.test(file) &&
    !/(^|\/)(__tests__|__mocks__)\//.test(file) &&
    !INSTALLED_PLUGINS.test(file)

let repoScan

/** Scans the app's own source. The result is kept, since it takes a second. */
export const scanRepo = () => {
    if (repoScan) return repoScan
    const files = readdirSync(path.join(ROOT, SOURCE_DIR), { recursive: true })
        .map((name) => path.posix.join(SOURCE_DIR, name.split(path.sep).join('/')))
        .filter(isSource)
        .map((file) => ({ path: file, text: readFileSync(path.join(ROOT, file), 'utf8') }))
        // Reading syntax is the slow part, and most files never touch the bus.
        .filter(({ text }) => /mmgis|\bapi\b|:[a-zA-Z]/i.test(text))
    const pluginIds = Object.fromEntries(
        readPluginConfigs().map(({ dirName, config }) => [dirName, config.id])
    )
    repoScan = scanSource(files, pluginIds)
    return repoScan
}
