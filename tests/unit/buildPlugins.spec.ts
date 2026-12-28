import { expect, test } from '@playwright/test'
import { rolldown } from 'rolldown'
import { parseAst } from 'rolldown/parseAst'
import { readBarrel } from '../../vite-plugins/directImports'
import { minifyTemplates } from '../../vite-plugins/minifyTemplates'
import { PART, splitModule } from '../../vite-plugins/splitModules'

// The production build takes modules apart (vite-plugins/splitModules.ts) and shortens templates
// (vite-plugins/minifyTemplates.ts). What the code does has to stay the same.

const LIBRARY = `export const x = 'x'; export const y = 'y'`

/** Bundles `code` like the build does, in one piece or split, and returns the bundle's code. */
const bundle = async (
  code: string,
  isSplit: boolean,
  entry = `import * as all from 'subject'; export default { ...all }`,
) => {
  const files: Record<string, string> = { entry, subject: code, library: LIBRARY }
  if (isSplit) {
    const split = splitModule(code, parseAst(code) as any, 'subject')
    expect(split, 'the snippet is split').not.toBeNull()
    files.subject = split!.facade
    split!.parts.forEach((part, k) => (files[`subject${PART}${k}`] = part))
  }
  const build = await rolldown({
    input: 'entry',
    plugins: [{ name: 'files', resolveId: (id) => id, load: (id) => files[id] }],
  })
  const { output } = await build.generate({ format: 'cjs', exports: 'named' })
  return output[0].code
}

/** The default export of a bundle. */
const run = (code: string) => {
  const exports: Record<string, any> = {}
  new Function('exports', code)(exports)
  return exports.default
}

const expectSameValues = async (code: string) => {
  const original = run(await bundle(code, false))
  expect(run(await bundle(code, true))).toEqual(original)
  return original
}

test('a value read before its variable changes stays the old one', async () => {
  const values = await expectSameValues(`
    let n = 0
    export const before = n
    n = 1
    export const after = n
    export const other = 'other'
  `)
  expect(values).toMatchObject({ before: 0, after: 1 })
})

test('functions share the variable they change', async () => {
  const code = `
    let count = 0
    export const add = () => ++count
    export function get() { return count }
    export const other = 'other'
  `
  for (const isSplit of [false, true]) {
    const { add, get } = run(await bundle(code, isSplit))
    add()
    add()
    expect(get()).toBe(2)
  }
})

test('code that needs each other, enums and fields set later keep working', async () => {
  await expectSameValues(`
    const isEven = (n) => n === 0 || isOdd(n - 1)
    const isOdd = (n) => n !== 0 && isEven(n - 1)
    export const even = isEven(10)
    export var Kind;
    (function (Kind) { Kind["A"] = "a"; Kind["B"] = "b" })(Kind || (Kind = {}))
    export const first = Kind.A
    const Box = { size: 1 }
    Box.label = 'box'
    export const label = Box.label
    export { Box }
  `)
})

test('every way to export works', async () => {
  const values = await expectSameValues(`
    import { x } from 'library'
    const ayonDefaultExport = 'a name the split uses too'
    const a = 1
    export { x as once, x as twice, a as renamed, ayonDefaultExport as named }
    export { y } from 'library'
    export default 2
  `)
  expect(values).toMatchObject({ once: 'x', twice: 'x', y: 'y', renamed: 1, default: 2 })
})

test('what nothing uses is left out', async () => {
  const code = `
    const create = (name) => ({ name })
    export const used = create('used')
    export const unused = create('unused')
  `
  const entry = `import { used } from 'subject'; export default used.name`
  const result = await bundle(code, true, entry)
  expect(run(result)).toBe('used')
  expect(result).not.toContain(`'unused'`)
})

const minify = (code: string): string => {
  const plugin = minifyTemplates() as any
  const result = plugin.transform.call({ parse: parseAst }, code, 'file.ts')
  return result?.code ?? code
}

test('styles lose their indentation and comments, not the text in quotes', () => {
  const styles = (css: string) =>
    minify(`import styled from 'styled-components'\nexport const A = styled.div\`${css}\``)

  expect(
    styles(`
      color: red; /* it's red */
      .a &:hover {
        margin: 0;
      }
    `),
  ).toContain('color: red;.a &:hover {margin: 0;}')
  expect(styles(`\n  content: "a/*b*/c";\n  background: url('/*.png');\n`)).toContain(
    `content: "a/*b*/c";background: url('/*.png');`,
  )
  // a line comment must not swallow the next line
  expect(styles(`\n  // note\n  color: red;\n`)).toMatch(/\/\/ note\ncolor: red;/)
})

test('GraphQL documents lose their indentation, not the one in a block string', () => {
  const document = (text: string) => minify(`new TypedDocumentString(\`${text}\`)`)
  expect(document(`query A {\n    project {\n      name\n    }\n}`)).toContain(
    `query A {\nproject {\nname\n}\n}`,
  )
  const block = `query A {\n  a(text: """\n    one\n      two\n  """)\n}`
  expect(document(block)).toContain(block)
})

test('imports skip a file that only passes exports on', () => {
  const barrel = readBarrel(
    parseAst(`
      import Default from './Default'
      export * from './all'
      export { a as b } from './named'
      export { Default }
    `) as any,
  )
  expect(barrel?.stars).toEqual(['./all'])
  expect(Object.fromEntries(barrel!.passedOn)).toEqual({
    b: { source: './named', name: 'a' },
    Default: { source: './Default', name: 'default' },
  })
})

// queries add tags and optimistic updates to generated endpoints and pass the hooks on
test('imports do not skip a file that also does something', () => {
  for (const code of [
    `import { api } from './generated'; api.enhanceEndpoints({}); export { useGet } from './generated'`,
    `import './setup'; export * from './all'`,
    `export * from './all'; export const own = 1`,
  ])
    expect(readBarrel(parseAst(code) as any), code).toBeNull()
})
