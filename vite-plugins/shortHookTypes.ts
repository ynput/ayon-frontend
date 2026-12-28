import ts from 'typescript'

const RTK = 'import("@reduxjs/toolkit/query/react")'

// The endpoint of a hook stands in the hook's written out type, as one of these definitions. `args`
// are the places of the types that the short name takes.
const HOOKS = [
  // QueryDefinition<Arg, BaseQuery, Tags, Result, ...>
  {
    hook: /^useLazy\w+Query$/,
    definition: 'QueryDefinition',
    name: 'TypedUseLazyQuery',
    args: [3, 0, 1],
  },
  // InfiniteQueryDefinition<Arg, Page, BaseQuery, Tags, Result, ...>
  {
    hook: /^use\w+InfiniteQuery$/,
    definition: 'InfiniteQueryDefinition',
    name: 'TypedUseInfiniteQuery',
    args: [4, 0, 1, 2],
  },
  { hook: /^use\w+Query$/, definition: 'QueryDefinition', name: 'TypedUseQuery', args: [3, 0, 1] },
  {
    hook: /^use\w+Mutation$/,
    definition: 'MutationDefinition',
    name: 'TypedUseMutation',
    args: [3, 0, 1],
  },
]

// `import("@reduxjs/toolkit/query").QueryDefinition<...>` or, where it is imported, `QueryDefinition<...>`
const typeName = (node: ts.Node) => {
  const name = ts.isImportTypeNode(node)
    ? node.qualifier
    : ts.isTypeReferenceNode(node)
    ? node.typeName
    : undefined
  return name && ts.isIdentifier(name) ? name.text : undefined
}

// the type arguments of the first type with this name inside `node`
const findTypeArguments = (node: ts.Node, name: string): ts.NodeArray<ts.TypeNode> | undefined =>
  typeName(node) === name
    ? (node as ts.NodeWithTypeArguments).typeArguments
    : ts.forEachChild(node, (child) => findTypeArguments(child, name))

/**
 * TypeScript can't name the type of an RTK Query hook in a declaration file, so it writes it out:
 * 5 to 70 KB for each hook, half of the published shared package. This puts back RTK's name for the
 * same type: `TypedUseQuery<Result, Arg, BaseQuery>`. Other declarations stay as they are.
 */
export const shortHookTypes = (declarations: string) => {
  if (!declarations.includes('@reduxjs/toolkit/query')) return declarations

  const file = ts.createSourceFile('file.d.ts', declarations, ts.ScriptTarget.Latest)
  const variables = file.statements
    .filter(ts.isVariableStatement)
    .flatMap(({ declarationList }) => [...declarationList.declarations])

  let result = declarations
  // from the end, so the positions before it stay right
  for (const { name, type } of variables.reverse()) {
    // RTK's hooks take the shape of the result as a type parameter: `<R extends ...>(...) => ...`.
    // Our own hooks with a name like theirs don't.
    const isRtkHook = !!type && ts.isFunctionTypeNode(type) && type.typeParameters?.length === 1
    if (!isRtkHook || !ts.isIdentifier(name)) continue
    const kind = HOOKS.find(({ hook }) => hook.test(name.text))
    const definition = kind && findTypeArguments(type, kind.definition)
    if (!kind || !definition) continue
    const args = kind.args.map((index) => definition[index].getText(file))
    const short = `${RTK}.${kind.name}<${args.join(', ')}>`
    result = result.slice(0, type.getStart(file)) + short + result.slice(type.end)
  }
  return result
}
