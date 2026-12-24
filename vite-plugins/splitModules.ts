import { analyze } from 'eslint-scope'
import type { Plugin } from 'vite'

/**
 * Splits a library's single big file into its top level declarations, for the production build.
 *
 * Many packages ship one ES module (`ayon-react-components.es.js`, `rtk-query.modern.mjs`, ...).
 * Rollup puts a module in one chunk, with every export anything in the app uses. We hand whole
 * packages to addons (src/remote/hostSharedModules.ts), which uses every export, so all of each
 * package ended up in the start up code, and one page's table component in every other page's.
 *
 * This turns such a file into one small module per top level declaration, plus a facade under the
 * original id that re-exports them. Rollup then places each declaration where it is needed: what
 * the first screen uses in the start up chunk, a page's parts with the page, the rest with the
 * lazy chunk for addons. There is still one copy of everything, so contexts and `instanceof` work.
 *
 * How it stays correct:
 * - Declarations that need each other (also from inside their functions) stay in one module, in
 *   their original order. The modules therefore never import each other in a circle, and a
 *   declaration's dependencies always run before it.
 * - A variable and the code that assigns it stay together: an import can't be assigned. When a top
 *   level statement assigns it again, so does all code that reads it, which may need the old value.
 * - `X.displayName = ...`, `X.prototype.y = ...` stay with X. Other top level statements run
 *   before any export of the file is used, as before.
 *
 * Only for packages in the list of vite.config.ts: a declaration that nothing uses is dropped,
 * also when its value comes from a function call, so the file must be free of side effects.
 *
 * BUNDLE_DIET_DEBUG_SPLIT=1 logs what each file was split into.
 */

type Node = { type: string; start: number; end: number; [key: string]: any }

interface Unit {
  code: string
  start: number
  end: number
  names: string[]
  uses: Set<string>
  /** a statement that has to run, whatever is used */
  effect: boolean
}

export const PART = '?ayon-part='

const withRanges = (node: any): void => {
  if (Array.isArray(node)) return node.forEach(withRanges)
  if (!node || typeof node.type !== 'string') return
  node.range = [node.start, node.end]
  for (const key in node)
    if (key !== 'range' && typeof node[key] === 'object') withRanges(node[key])
}

const rootOf = (n: Node): string | null => {
  while (n?.type === 'MemberExpression') n = n.object
  return n?.type === 'Identifier' ? n.name : null
}

/**
 * The variable a statement belongs to: `X.a.b = ...`, `Object.assign(X, ...)`, a TypeScript enum's
 * `(function (X) { ... })(X || (X = {}))`, or a loop that fills X. Null when it could do more.
 */
const tiedVariable = (stmt: Node): string | null => {
  if (stmt.type === 'ForInStatement' || stmt.type === 'ForOfStatement') {
    const body = stmt.body.type === 'BlockStatement' ? stmt.body.body : [stmt.body]
    const names = new Set(
      body
        .filter((s: Node) => s.type !== 'VariableDeclaration')
        .map((s: Node) => (s.type === 'ExpressionStatement' ? tiedVariable(s) : null)),
    )
    return names.size === 1 ? ([...names][0] as string | null) : null
  }
  if (stmt.type !== 'ExpressionStatement') return null
  let e = stmt.expression
  // `condition && (x = ...)`
  if (e.type === 'LogicalExpression' && e.right.type === 'AssignmentExpression') e = e.right
  if (e.type === 'AssignmentExpression') return rootOf(e.left)
  if (e.type !== 'CallExpression') return null
  if (
    e.callee.type === 'MemberExpression' &&
    e.callee.object.name === 'Object' &&
    ['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf', 'freeze'].includes(
      e.callee.property.name,
    )
  )
    return rootOf(e.arguments[0])
  const [arg] = e.arguments
  if (
    /^(Arrow)?FunctionExpression$/.test(e.callee.type) &&
    e.arguments.length === 1 &&
    arg.type === 'LogicalExpression'
  )
    return rootOf(arg.left)
  return null
}

const runsCode = (node: any): boolean => {
  if (Array.isArray(node)) return node.some(runsCode)
  if (!node || typeof node.type !== 'string' || /Function/.test(node.type)) return false
  if (['CallExpression', 'TaggedTemplateExpression', 'NewExpression'].includes(node.type))
    return true
  return Object.values(node).some((value) => typeof value === 'object' && runsCode(value))
}

const statementParts = (stmt: Node): Node[] =>
  stmt.type === 'ExpressionStatement' && stmt.expression.type === 'SequenceExpression'
    ? stmt.expression.expressions.map((expression: Node) => ({
        type: 'ExpressionStatement',
        start: expression.start,
        end: expression.end,
        expression,
      }))
    : [stmt]

const isDevOnly = (stmt: Node, code: string) =>
  stmt.type === 'IfStatement' &&
  !stmt.alternate &&
  /^\s*(process\.env\.NODE_ENV\s*!==\s*["']production["']|["']production["']\s*!==\s*process\.env\.NODE_ENV)\s*$/.test(
    code.slice(stmt.test.start, stmt.test.end),
  )

export interface SplitResult {
  facade: string
  parts: string[]
  /** which part has to run, if any */
  effects: number | null
}

export const splitModule = (code: string, ast: Node, id: string): SplitResult | null => {
  withRanges(ast)
  const scopes = analyze(ast as any, { ecmaVersion: 2022, sourceType: 'module', ignoreEval: true })
  const moduleScope = scopes.globalScope!.childScopes[0]

  const units: Unit[] = []
  // local name -> the import statement that brings it
  const imports = new Map<string, string>()
  // exported name -> local name
  const exported = new Map<string, string>()
  const facade: string[] = []
  const add = (n: Node, unitCode: string, names: string[], effect = false) =>
    units.push({ code: unitCode, start: n.start, end: n.end, names, uses: new Set(), effect })
  const text = (n: Node) => code.slice(n.start, n.end)
  const nameOf = (n: Node): string => (n.type === 'Identifier' ? n.name : JSON.stringify(n.value))
  const patternNames = (p: Node): string[] => {
    switch (p.type) {
      case 'Identifier':
        return [p.name]
      case 'ObjectPattern':
        return p.properties.flatMap((x: Node) => patternNames(x.value ?? x.argument))
      case 'ArrayPattern':
        return p.elements.flatMap((x: Node | null) => (x ? patternNames(x) : []))
      case 'AssignmentPattern':
        return patternNames(p.left)
      case 'RestElement':
        return patternNames(p.argument)
      default:
        return []
    }
  }
  const addDeclaration = (d: Node): string[] => {
    if (d.type === 'VariableDeclaration') {
      return d.declarations.flatMap((v: Node) => {
        const names = patternNames(v.id)
        // Rollup only merges a small chunk into another when it sees that running it does nothing.
        // It can't tell for `styled.div`...`` or `memo(...)`: the wrapper says so, and the minifier
        // removes it again.
        const value = runsCode(v.init)
          ? `${text(v.id)} = /* @__PURE__ */ (() => (${text(v.init)}))()`
          : text(v)
        add(v, `${d.kind} ${value};`, names)
        return names
      })
    }
    add(d, text(d), [d.id.name])
    return [d.id.name]
  }

  for (const stmt of ast.body as Node[]) {
    switch (stmt.type) {
      case 'ImportDeclaration': {
        const source = JSON.stringify(stmt.source.value)
        if (!stmt.specifiers.length) add(stmt, text(stmt), [], true)
        for (const s of stmt.specifiers)
          imports.set(
            s.local.name,
            s.type === 'ImportDefaultSpecifier'
              ? `import ${s.local.name} from ${source};`
              : s.type === 'ImportNamespaceSpecifier'
              ? `import * as ${s.local.name} from ${source};`
              : `import { ${nameOf(s.imported)} as ${s.local.name} } from ${source};`,
          )
        break
      }
      case 'ExportNamedDeclaration':
        if (stmt.source) facade.push(text(stmt))
        else if (stmt.declaration)
          for (const name of addDeclaration(stmt.declaration)) exported.set(name, name)
        else for (const s of stmt.specifiers) exported.set(nameOf(s.exported), s.local.name)
        break
      case 'ExportAllDeclaration':
        facade.push(text(stmt))
        break
      case 'ExportDefaultDeclaration': {
        const d = stmt.declaration
        if (d.id) exported.set('default', addDeclaration(d)[0])
        else {
          let name = 'ayonDefaultExport'
          while (moduleScope.set.has(name)) name += '_'
          add(d, `const ${name} = ${text(d)};`, [name])
          exported.set('default', name)
        }
        break
      }
      case 'FunctionDeclaration':
      case 'ClassDeclaration':
      case 'VariableDeclaration':
        addDeclaration(stmt)
        break
      case 'EmptyStatement':
        break
      default:
        if (stmt.directive || isDevOnly(stmt, code)) break
        // `a.x = 1, b.y = 2`: each belongs to its own variable
        for (const part of statementParts(stmt)) {
          // a value nobody keeps (a bundled library's unused styled.div`...`)
          if (part.expression?.type === 'TaggedTemplateExpression') continue
          add(part, part === stmt ? text(stmt) : `${text(part)};`, [], true)
          // tied to the variable it changes, it only has to run when that is used
          const name = tiedVariable(part)
          if (name && !imports.has(name)) {
            units[units.length - 1].effect = false
            units[units.length - 1].names.push(`\0${name}`)
          }
        }
    }
  }
  if (units.length < 2) return null

  units.sort((a, b) => a.start - b.start)
  const unitAt = (pos: number) => {
    let lo = 0
    let hi = units.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (units[mid].start <= pos) lo = mid
      else hi = mid - 1
    }
    // the names in an `export { ... }` list are no use of them
    return pos < units[lo].end ? units[lo] : null
  }
  const declaredIn = new Map<string, number>()
  units.forEach((u, i) => u.names.forEach((n) => n[0] !== '\0' && declaredIn.set(n, i)))

  // units that have to stay together
  const parent = units.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const union = (a: number, b: number) => {
    parent[find(a)] = find(b)
  }
  units.forEach((u, i) => {
    for (const n of u.names) {
      const target = n[0] === '\0' ? declaredIn.get(n.slice(1)) : undefined
      if (target !== undefined) union(i, target)
      // a global (`window.x = ...`): has to run
      else if (n[0] === '\0') u.effect = true
    }
    u.names = u.names.filter((n) => n[0] !== '\0')
  })
  for (const variable of moduleScope.variables) {
    const isReassigned = variable.references.some(
      (ref) => ref.isWrite() && !ref.init && ref.from.variableScope === moduleScope,
    )
    for (const ref of variable.references) {
      const unit = unitAt((ref.identifier as any).start)
      if (!unit || !(declaredIn.has(variable.name) || imports.has(variable.name))) continue
      unit.uses.add(variable.name)
      const declaration = declaredIn.get(variable.name)
      if ((isReassigned || ref.isWrite()) && declaration !== undefined)
        union(units.indexOf(unit), declaration)
    }
  }
  const effectUnits = units.flatMap((u, i) => (u.effect ? [i] : []))
  effectUnits.forEach((i) => union(i, effectUnits[0]))

  // groups that need each other in a circle become one (Tarjan)
  const edges = new Map<number, Set<number>>()
  units.forEach((u, i) => {
    const from = find(i)
    if (!edges.has(from)) edges.set(from, new Set())
    for (const n of u.uses) {
      const to = declaredIn.has(n) ? find(declaredIn.get(n)!) : from
      if (to !== from) edges.get(from)!.add(to)
    }
  })
  const component = new Map<number, number>()
  {
    let counter = 0
    let count = 0
    const index = new Map<number, number>()
    const low = new Map<number, number>()
    const stack: number[] = []
    const onStack = new Set<number>()
    const visit = (root: number) => {
      const work: { v: number; it: Iterator<number> }[] = []
      const enter = (v: number) => {
        index.set(v, counter)
        low.set(v, counter++)
        stack.push(v)
        onStack.add(v)
        work.push({ v, it: edges.get(v)!.values() })
      }
      enter(root)
      while (work.length) {
        const { v, it } = work[work.length - 1]
        const next = it.next()
        if (!next.done) {
          const w = next.value
          if (!index.has(w)) enter(w)
          else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!))
          continue
        }
        work.pop()
        if (work.length) {
          const p = work[work.length - 1].v
          low.set(p, Math.min(low.get(p)!, low.get(v)!))
        }
        if (low.get(v) === index.get(v)) {
          let w: number
          do {
            w = stack.pop()!
            onStack.delete(w)
            component.set(w, count)
          } while (w !== v)
          count++
        }
      }
    }
    for (const v of edges.keys()) if (!index.has(v)) visit(v)
  }

  const partOf = (i: number) => component.get(find(i))!
  const groups: Unit[][] = []
  units.forEach((u, i) => (groups[partOf(i)] ??= []).push(u))
  const effects = effectUnits.length ? partOf(effectUnits[0]) : null
  const partOfName = new Map([...declaredIn].map(([name, i]) => [name, partOf(i)]))
  const partId = (k: number) => JSON.stringify(`${id}${PART}${k}`)

  // what the effects part needs must not wait for it
  const beforeEffects = new Set<number>()
  if (effects !== null) {
    const queue = [effects]
    for (const k of queue)
      for (const u of groups[k])
        for (const n of u.uses) {
          const p = partOfName.get(n)
          if (p !== undefined && !beforeEffects.has(p)) {
            beforeEffects.add(p)
            queue.push(p)
          }
        }
  }

  const parts = groups.map((group, k) => {
    const lines: string[] = []
    if (effects !== null && k !== effects && !beforeEffects.has(k))
      lines.push(`import ${partId(effects)};`)
    const external = new Map<number, Set<string>>()
    const importLines = new Set<string>()
    for (const u of group)
      for (const n of u.uses) {
        const p = partOfName.get(n)
        if (p === undefined) importLines.add(imports.get(n)!)
        else if (p !== k) external.set(p, (external.get(p) ?? new Set()).add(n))
      }
    lines.push(...importLines)
    for (const [p, names] of external)
      lines.push(`import { ${[...names].join(', ')} } from ${partId(p)};`)
    for (const u of group) lines.push(u.code)
    const names = group.flatMap((u) => u.names)
    if (names.length) lines.push(`export { ${names.join(', ')} };`)
    return lines.join('\n')
  })

  const importsExportedAgain = new Set<string>()
  for (const [name, local] of exported) {
    const p = partOfName.get(local)
    if (p !== undefined) facade.push(`export { ${local} as ${name} } from ${partId(p)};`)
    else {
      importsExportedAgain.add(imports.get(local)!)
      facade.push(`export { ${local} as ${name} };`)
    }
  }
  facade.unshift(...importsExportedAgain)
  if (effects !== null) facade.unshift(`import ${partId(effects)};`)
  return { facade: facade.join('\n'), parts, effects }
}

export const splitModules = (files: RegExp[]): Plugin => {
  const parts = new Map<string, { code: string; effect: boolean }>()
  return {
    name: 'ayon:split-modules',
    apply: 'build',
    enforce: 'pre',
    resolveId(source) {
      const part = parts.get(source)
      return part ? { id: source, moduleSideEffects: part.effect } : null
    },
    load(id) {
      const part = parts.get(id)
      return part ? { code: part.code, moduleSideEffects: part.effect, map: null } : null
    },
    transform(code, id) {
      if (id.includes(PART) || !files.some((file) => file.test(id))) return null
      const result = splitModule(code, this.parse(code) as unknown as Node, id)
      if (!result) return null
      result.parts.forEach((part, k) =>
        parts.set(`${id}${PART}${k}`, { code: part, effect: k === result.effects }),
      )
      if (process.env.BUNDLE_DIET_DEBUG_SPLIT) {
        const own = (part: string) => part.replace(/^import .*$/gm, '').trim()
        const sizes = result.parts.map((p) => own(p).length).sort((a, b) => b - a)
        this.warn(
          `${id.split('/node_modules/').pop()}: ${result.parts.length} parts, largest ${sizes
            .slice(0, 4)
            .join(', ')} of ${code.length}` +
            (result.effects === null
              ? ''
              : `\n  always runs: ${own(result.parts[result.effects])}`),
        )
      }
      return { code: result.facade, map: null, moduleSideEffects: false }
    },
  }
}
