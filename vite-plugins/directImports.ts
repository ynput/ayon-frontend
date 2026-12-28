import { readFileSync } from 'fs'
import path from 'path'
import type { Plugin } from 'vite'

/**
 * Makes our own modules import from the file that declares something, not through a barrel.
 *
 * Rolldown puts everything reachable through a barrel (`@shared/api`, `@shared/components`, ...)
 * in the chunk of its first importer, also what that importer doesn't use. One import in the start
 * up code then loads the queries of every page at start up. Rollup followed the used exports only.
 *
 * Only files with nothing but imports and exports count as a barrel. A file that does more (a query
 * file that adds tags to generated endpoints and passes their hooks on) is where the import ends.
 */

type Node = { type: string; start: number; end: number; [key: string]: any }
/** an export: the name in the file that declares it, and that file */
interface Target {
  file: string
  name: string
}
interface Exports {
  /** what the file declares itself */
  own: Set<string>
  /** what it passes on by name, and from where */
  passedOn: Map<string, { source: string; name: string }>
  /** `export * from` */
  stars: string[]
}

const TYPE_ONLY = new Set(['TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'EmptyStatement'])

const importedName = (specifier: Node): string => {
  if (specifier.type === 'ImportDefaultSpecifier') return 'default'
  if (specifier.type === 'ImportNamespaceSpecifier') return '*'
  return specifier.imported.name ?? specifier.imported.value
}

/** What a file exports, or null when it isn't only imports and exports: then it declares it all. */
export const readBarrel = (ast: Node): Exports | null => {
  const statements = (ast.body as Node[]).filter(
    ({ type, exportKind, importKind }) =>
      !TYPE_ONLY.has(type) && exportKind !== 'type' && importKind !== 'type',
  )
  const exports: Exports = { own: new Set(), passedOn: new Map(), stars: [] }
  const imported = new Map<string, { source: string; name: string }>()
  for (const statement of statements) {
    if (statement.type !== 'ImportDeclaration') continue
    // `import './file'` is there for what the file does
    if (!statement.specifiers.length) return null
    for (const specifier of statement.specifiers)
      imported.set(specifier.local.name, {
        source: statement.source.value,
        name: importedName(specifier),
      })
  }
  const passOn = (exported: string, from: { source: string; name: string } | undefined) => {
    if (from && from.name !== '*') exports.passedOn.set(exported, from)
    else exports.own.add(exported)
  }
  for (const statement of statements) {
    switch (statement.type) {
      case 'ImportDeclaration':
        break
      case 'ExportAllDeclaration':
        if (statement.exported) exports.own.add(statement.exported.name)
        else exports.stars.push(statement.source.value)
        break
      case 'ExportDefaultDeclaration':
        if (statement.declaration.type !== 'Identifier') return null
        passOn('default', imported.get(statement.declaration.name))
        break
      case 'ExportNamedDeclaration':
        if (statement.declaration) return null
        for (const { local, exported, exportKind } of statement.specifiers) {
          if (exportKind === 'type') continue
          passOn(
            exported.name,
            statement.source
              ? { source: statement.source.value, name: local.name }
              : imported.get(local.name),
          )
        }
        break
      default:
        return null
    }
  }
  return exports
}

export const directImports = (sourceDirs: string[]): Plugin => {
  const dirs = sourceDirs.map((dir) => path.resolve(dir) + path.sep)
  const isOurs = (id: string) => /\.[jt]sx?$/.test(id) && dirs.some((dir) => id.startsWith(dir))
  const barrels = new Map<string, Exports | null>()
  // names a file that isn't a barrel exports, to find them behind `export *`
  const declared = new Map<string, Set<string>>()

  return {
    name: 'ayon:direct-imports',
    apply: 'build',
    enforce: 'post',
    // kept between the outputs of a build: Rolldown transforms everything again for each
    watchChange() {
      barrels.clear()
      declared.clear()
    },
    async transform(code, id) {
      if (!isOurs(id)) return null
      const resolve = async (source: string, importer: string) =>
        (await this.resolve(source, importer))?.id

      const read = (file: string) => {
        if (barrels.has(file)) return barrels.get(file)!
        const lang = /x$/.test(file) ? 'tsx' : 'ts'
        const ast = this.parse(readFileSync(file, 'utf8'), { lang }) as unknown as Node
        const barrel = readBarrel(ast)
        barrels.set(file, barrel)
        if (!barrel) declared.set(file, exportedNames(ast))
        return barrel
      }

      const find = async (
        file: string,
        name: string,
        seen = new Set<string>(),
      ): Promise<Target | null> => {
        if (seen.has(file)) return null
        seen.add(file)
        const barrel = read(file)
        if (!barrel) return declared.get(file)!.has(name) ? { file, name } : null
        if (barrel.own.has(name)) return { file, name }
        const from = barrel.passedOn.get(name)
        if (from) {
          const next = await resolve(from.source, file)
          if (!next) return { file, name }
          // a package's export stays an import of the barrel's own source
          if (!isOurs(next)) return { file: next, name: from.name }
          return (await find(next, from.name, new Set())) ?? { file, name }
        }
        if (name === 'default') return null
        for (const star of barrel.stars) {
          const next = await resolve(star, file)
          const target = next && isOurs(next) && (await find(next, name, seen))
          if (target) return target
        }
        return null
      }

      const ast = this.parse(code) as unknown as Node
      let output = code
      for (const statement of (ast.body as Node[]).reverse()) {
        if (statement.type !== 'ImportDeclaration' || !statement.specifiers.length) continue
        if (statement.specifiers.some((s: Node) => s.type === 'ImportNamespaceSpecifier')) continue
        const source = await resolve(statement.source.value, id)
        if (!source || !isOurs(source) || !read(source)) continue
        const imports = await Promise.all(
          statement.specifiers.map(async (specifier: Node) => {
            const name = importedName(specifier)
            const target = await find(source, name)
            const from = target && target.file !== source ? target : null
            return `import { ${from?.name ?? name} as ${
              specifier.local.name
            } } from ${JSON.stringify(from?.file ?? statement.source.value)};`
          }),
        )
        output = output.slice(0, statement.start) + imports.join('') + output.slice(statement.end)
      }
      return output === code ? null : { code: output, map: null }
    },
  }
}

const exportedNames = (ast: Node) => {
  const names = new Set<string>()
  const addPattern = (node: Node | null) => {
    if (!node) return
    if (node.type === 'Identifier') names.add(node.name)
    else if (node.type === 'ObjectPattern')
      node.properties.forEach((p: Node) => addPattern(p.value ?? p.argument))
    else if (node.type === 'ArrayPattern') node.elements.forEach(addPattern)
    else if (node.type === 'AssignmentPattern') addPattern(node.left)
  }
  for (const statement of ast.body as Node[]) {
    if (statement.type === 'ExportDefaultDeclaration') names.add('default')
    if (statement.type === 'ExportAllDeclaration' && statement.exported)
      names.add(statement.exported.name)
    if (statement.type !== 'ExportNamedDeclaration') continue
    const { declaration, specifiers } = statement
    if (declaration?.declarations) declaration.declarations.forEach((d: Node) => addPattern(d.id))
    else if (declaration?.id) names.add(declaration.id.name)
    specifiers.forEach((s: Node) => names.add(s.exported.name))
  }
  return names
}
