import path from 'path'
import { appendFileSync, writeFileSync } from 'fs'
import type { Plugin } from 'vite'
import { PART, splitModule } from './splitModules'

/**
 * Lets the production build drop our own modules that nothing uses.
 *
 * Most of src/ and shared/src/ is reached through barrels (`@shared/components`,
 * `@shared/containers`, ...). Rollup keeps every module a barrel re-exports when the module has
 * top level code it cannot prove pure, and `styled.div`...``, `createContext()`, `memo()` and
 * `forwardRef()` are such code. So one import from a barrel put the whole barrel, and every
 * library behind it, into the main bundle.
 *
 * For each module of ours this checks the top level statements. When there is nothing but
 * imports, exports and declarations whose values are functions, classes, literals, styled
 * components, contexts and the like, the module is marked side effect free. Rollup then leaves it
 * out when none of its exports are used (and the modules only it imports). A module with any other
 * top level code (a call we don't know, a bare `import './x.js'`, `api.injectEndpoints(...)`)
 * keeps its default handling and is bundled as before.
 *
 * BUNDLE_DIET_DEBUG=<file> writes the modules that stay side effectful, with the reason.
 */

// calls (and tagged templates) that only create a value, by the name the callee chain starts with
const PURE_CALL_ROOTS = new Set([
  // styled-components
  'styled',
  'css',
  'keyframes',
  'createGlobalStyle',
  // react
  'memo',
  'forwardRef',
  'createContext',
  'lazy',
  'React',
  // redux toolkit
  'createSlice',
  'createAction',
  'createSelector',
  'createEntityAdapter',
  'createAsyncThunk',
  'createApi',
  // other libraries
  'createColumnHelper',
  'createCommand',
  'createLinkMatcherWithRegExp',
  'PropTypes',
  // ours: they only work out a value
  'buildScopes',
  'generateDatePresetOptions',
  'getAttributeIcon',
  'getColumnLabel',
  'getDefaultShadow',
  'getEntityTypeIcon',
  'getPlatformShortcutKey',
  'lazyComponent',
  'wrapMode',
  // builtins
  'Intl',
  'Object',
  'Array',
  'Math',
  'JSON',
  'Number',
  'String',
  'Boolean',
  'Symbol',
  'Date',
  'RegExp',
  'parseInt',
  'parseFloat',
  'encodeURIComponent',
  'decodeURIComponent',
])
// methods that read and return a new value
const PURE_METHODS = new Set([
  'map',
  'filter',
  'reduce',
  'concat',
  'slice',
  'flat',
  'flatMap',
  'join',
  'find',
  'findIndex',
  'some',
  'every',
  'includes',
  'indexOf',
  'toLowerCase',
  'toUpperCase',
  'split',
  'replace',
  'replaceAll',
  'trim',
  'padStart',
  'padEnd',
  'keys',
  'values',
  'entries',
  'fromEntries',
  'freeze',
  'from',
  'isArray',
  'toString',
  'toFixed',
  'startsWith',
  'endsWith',
  'test',
  'charAt',
  'substring',
  'repeat',
  'sort',
  'attrs',
  'withConfig',
])
const PURE_CONSTRUCTORS = new Set([
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'Date',
  'RegExp',
  'Error',
  'URLSearchParams',
  'AbortController',
  'TextEncoder',
  // generated GraphQL documents
  'TypedDocumentString',
])
const STYLE_IMPORT = /\.(css|scss|sass|less)(\?.*)?$/

type Node = { type: string; start: number; end: number; [key: string]: any }

const rootName = (node: Node | null | undefined): string | null => {
  while (node) {
    if (node.type === 'Identifier') return node.name
    if (node.type === 'MemberExpression') node = node.object
    else if (node.type === 'CallExpression') node = node.callee
    else if (node.type === 'TaggedTemplateExpression') node = node.tag
    else return null
  }
  return null
}

const hasPureAnnotation = (code: string, node: Node) =>
  /\/\*\s*[@#]__PURE__\s*\*\/\s*\(?\s*$/.test(code.slice(Math.max(0, node.start - 40), node.start))

const makeChecker = (code: string, isGeneratedApi = false) => {
  const isPure = (node: Node | null | undefined): boolean => {
    if (!node) return true
    switch (node.type) {
      case 'Literal':
      case 'Identifier':
      case 'ThisExpression':
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
      case 'MetaProperty':
        return true
      case 'ClassExpression':
      case 'ClassDeclaration':
        return isPureClass(node)
      case 'TemplateLiteral':
        return node.expressions.every(isPure)
      case 'ArrayExpression':
        return node.elements.every(isPure)
      case 'ObjectExpression':
        return node.properties.every((p: Node) =>
          p.type === 'SpreadElement'
            ? isPure(p.argument)
            : (!p.computed || isPure(p.key)) && isPure(p.value),
        )
      case 'SpreadElement':
        return isPure(node.argument)
      case 'UnaryExpression':
        return node.operator !== 'delete' && isPure(node.argument)
      case 'BinaryExpression':
      case 'LogicalExpression':
        return isPure(node.left) && isPure(node.right)
      case 'ConditionalExpression':
        return isPure(node.test) && isPure(node.consequent) && isPure(node.alternate)
      case 'MemberExpression':
        return isPure(node.object) && (!node.computed || isPure(node.property))
      case 'ChainExpression':
        return isPure(node.expression)
      case 'SequenceExpression':
        return node.expressions.every(isPure)
      case 'NewExpression':
        return (
          (node.callee.type === 'Identifier'
            ? PURE_CONSTRUCTORS.has(node.callee.name)
            : rootName(node.callee) === 'Intl') && node.arguments.every(isPure)
        )
      case 'CallExpression':
      case 'TaggedTemplateExpression': {
        const args = node.type === 'CallExpression' ? node.arguments : node.quasi.expressions
        if (!args.every(isPure)) return false
        if (hasPureAnnotation(code, node)) return true
        const callee = node.type === 'CallExpression' ? node.callee : node.tag
        const root = rootName(callee)
        // the endpoints of a generated API are only reached through what the file exports
        if (isGeneratedApi && root === 'api' && callee.property?.name === 'injectEndpoints')
          return true
        if (root && PURE_CALL_ROOTS.has(root)) return isPureCallee(callee)
        // value.map(...), Object.keys(x).filter(...)
        if (
          callee.type === 'MemberExpression' &&
          !callee.computed &&
          callee.property.type === 'Identifier' &&
          PURE_METHODS.has(callee.property.name)
        )
          return isPure(callee.object)
        return false
      }
      default:
        return false
    }
  }
  // the chain before the final call: styled.div.attrs({...}), styled(Button).withConfig({...})
  const isPureCallee = (node: Node): boolean => {
    if (node.type === 'Identifier') return true
    if (node.type === 'MemberExpression')
      return isPureCallee(node.object) && (!node.computed || isPure(node.property))
    if (node.type === 'CallExpression')
      return node.arguments.every(isPure) && isPureCallee(node.callee)
    if (node.type === 'TaggedTemplateExpression')
      return node.quasi.expressions.every(isPure) && isPureCallee(node.tag)
    return false
  }
  const isPureClass = (node: Node): boolean =>
    (!node.superClass || isPure(node.superClass)) &&
    !node.decorators?.length &&
    node.body.body.every((m: Node) => {
      if (m.type === 'StaticBlock') return false
      if (m.computed && !isPure(m.key)) return false
      if (m.type === 'PropertyDefinition' && m.static) return isPure(m.value)
      return true
    })
  return isPure
}

/** why a module has to keep its top level side effects, or null when it has none we care about */
export const findSideEffect = (code: string, ast: Node, id = ''): string | null => {
  const isPure = makeChecker(code, id.includes('/api/generated/'))
  const declared = new Set<string>()
  for (const stmt of ast.body as Node[]) {
    const decl = stmt.type.startsWith('Export') && stmt.declaration ? stmt.declaration : stmt
    if (decl.type === 'FunctionDeclaration' || decl.type === 'ClassDeclaration') {
      if (decl.id) declared.add(decl.id.name)
    } else if (decl.type === 'VariableDeclaration') {
      for (const d of decl.declarations) if (d.id.type === 'Identifier') declared.add(d.id.name)
    }
  }
  const snippet = (n: Node) =>
    code.slice(n.start, Math.min(n.end, n.start + 100)).replace(/\s+/g, ' ')
  for (const stmt of ast.body as Node[]) {
    switch (stmt.type) {
      case 'ImportDeclaration':
        if (!stmt.specifiers.length && !STYLE_IMPORT.test(stmt.source.value)) return snippet(stmt)
        break
      case 'ExportAllDeclaration':
      case 'EmptyStatement':
      case 'FunctionDeclaration':
        break
      case 'ClassDeclaration':
        if (!isPure(stmt)) return snippet(stmt)
        break
      case 'VariableDeclaration':
        for (const d of stmt.declarations) if (!isPure(d.init)) return snippet(stmt)
        break
      case 'ExportNamedDeclaration': {
        const d = stmt.declaration
        if (!d || d.type === 'FunctionDeclaration') break
        if (d.type === 'ClassDeclaration' && isPure(d)) break
        if (d.type === 'VariableDeclaration' && d.declarations.every((x: Node) => isPure(x.init)))
          break
        return snippet(stmt)
      }
      case 'ExportDefaultDeclaration': {
        const d = stmt.declaration
        if (d.type === 'FunctionDeclaration' || isPure(d)) break
        return snippet(stmt)
      }
      case 'ExpressionStatement': {
        const e = stmt.expression
        if (stmt.directive) break
        // Component.displayName = 'x', Component.defaultProps = {...} on our own declarations
        if (
          e.type === 'AssignmentExpression' &&
          e.left.type === 'MemberExpression' &&
          e.left.object.type === 'Identifier' &&
          declared.has(e.left.object.name) &&
          isPure(e.right)
        )
          break
        return snippet(stmt)
      }
      default:
        return snippet(stmt)
    }
  }
  return null
}

export const pureModules = (sourceDirs: string[]): Plugin => {
  const dirs = sourceDirs.map((dir) => path.resolve(dir) + path.sep)
  const debugFile = process.env.BUNDLE_DIET_DEBUG
  if (debugFile) writeFileSync(debugFile, '')
  const parts = new Map<string, { code: string; effect: boolean }>()
  return {
    name: 'ayon:pure-modules',
    apply: 'build',
    enforce: 'post',
    resolveId(source) {
      const part = parts.get(source)
      return part ? { id: source, moduleSideEffects: part.effect } : null
    },
    load(id) {
      const part = parts.get(id)
      return part ? { code: part.code, moduleSideEffects: part.effect, map: null } : null
    },
    transform(code, id) {
      if (!/\.[jt]sx?$/.test(id) || !dirs.some((dir) => id.startsWith(dir))) return null
      let reason: string | null
      let ast: Node
      try {
        ast = this.parse(code) as unknown as Node
        reason = findSideEffect(code, ast, id)
      } catch (e) {
        reason = `parse error: ${(e as Error).message}`
      }
      if (reason) {
        if (debugFile) appendFileSync(debugFile, `${path.relative(process.cwd(), id)}\t${reason}\n`)
        return null
      }
      const split = splitModule(code, ast!, id)
      if (!split) return { moduleSideEffects: false }
      split.parts.forEach((part, k) =>
        parts.set(`${id}${PART}${k}`, { code: part, effect: k === split.effects }),
      )
      return { code: split.facade, map: null, moduleSideEffects: false }
    },
  }
}
