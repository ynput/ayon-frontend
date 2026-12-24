import type { Plugin } from 'vite'

/**
 * Drops the indentation and comments of the CSS in styled-components templates and the indentation
 * of GraphQL documents, for the production build. The minifier leaves strings alone, so all of it
 * was downloaded.
 */

type Node = { type: string; start: number; end: number; [key: string]: any }

const minifyCss = (css: string) => {
  // strings first, so what looks like a comment in one stays
  const withoutComments = css.replace(
    /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\*[^]*?\*\//g,
    (match) => (match.startsWith('/*') ? '' : match),
  )
  // a `// comment` ends with its line
  if (/(^|[^:])\/\//.test(withoutComments)) return withoutComments.replace(/\s*\n\s*/g, '\n')
  return withoutComments.replace(/\s*\n\s*/g, '\n').replace(/([;{}])\n/g, '$1')
}

// the indentation inside a block string is part of its value
const minifyGraphql = (document: string) =>
  document.includes('"""') ? document : document.replace(/\s*\n\s*/g, '\n')

const rootName = (node: Node): string | undefined => {
  while (node.type !== 'Identifier') {
    if (node.type === 'MemberExpression') node = node.object
    else if (node.type === 'CallExpression') node = node.callee
    else return undefined
  }
  return node.name
}

const walk = (node: any, visit: (node: Node) => void): void => {
  if (Array.isArray(node)) return node.forEach((child) => walk(child, visit))
  if (!node || typeof node.type !== 'string') return
  visit(node)
  for (const key in node) if (typeof node[key] === 'object') walk(node[key], visit)
}

export const minifyTemplates = (): Plugin => ({
  name: 'ayon:minify-templates',
  apply: 'build',
  enforce: 'post',
  transform(code, id) {
    const hasCss = code.includes('styled-components') && code.includes('`')
    const hasGraphql = code.includes('TypedDocumentString(`')
    if ((!hasCss && !hasGraphql) || /\.css(\?|$)/.test(id)) return null

    const ast = this.parse(code) as unknown as Node
    const styled = new Set<string>()
    for (const statement of ast.body as Node[])
      if (statement.type === 'ImportDeclaration' && statement.source.value === 'styled-components')
        for (const { local } of statement.specifiers) styled.add(local.name)

    const changes: { start: number; end: number; text: string }[] = []
    const shorten = (template: Node, minify: (text: string) => string) => {
      for (const { start, end } of template.quasis) {
        const text = minify(code.slice(start, end))
        if (text.length < end - start) changes.push({ start, end, text })
      }
    }
    walk(ast, (node) => {
      if (node.type === 'TaggedTemplateExpression') {
        const root = rootName(node.tag)
        if (root && styled.has(root)) shorten(node.quasi, minifyCss)
      } else if (
        node.type === 'NewExpression' &&
        node.callee.name === 'TypedDocumentString' &&
        node.arguments[0]?.type === 'TemplateLiteral'
      )
        shorten(node.arguments[0], minifyGraphql)
    })
    if (!changes.length) return null

    let result = ''
    let position = 0
    for (const { start, end, text } of changes.sort((a, b) => a.start - b.start)) {
      result += code.slice(position, start) + text
      position = end
    }
    return { code: result + code.slice(position), map: null }
  },
})
