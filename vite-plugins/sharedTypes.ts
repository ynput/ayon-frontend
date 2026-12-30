import { execFile } from 'child_process'
import {
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs'
import path from 'path'
import ts from 'typescript'
import type { Plugin } from 'vite'

const ROOT = path.resolve(__dirname, '..')

/**
 * `@shared/...` and relative imports as the published package needs them: relative, with the file's
 * extension. Stylesheet imports go. `file` is the declaration file's path in `dir`, the folder that
 * stands for `@shared`.
 */
export const relativeImports = (declarations: string, file: string, dir: string) => {
  let result = declarations.replace(/^import ['"][^'"]+\.s?css['"];?\r?\n/gm, '')

  // from the last one, so the positions of the others stay right
  const { importedFiles } = ts.preProcessFile(result)
  for (const { fileName, pos } of importedFiles.sort((a, b) => b.pos - a.pos)) {
    const target = fileName.startsWith('@shared/')
      ? path.join(dir, fileName.slice('@shared/'.length))
      : /^\.\.?(\/|$)/.test(fileName)
      ? path.resolve(dir, path.dirname(file), fileName)
      : undefined
    if (!target) continue

    const found = [`${target}.d.ts`, path.join(target, 'index.d.ts')].find((x) => existsSync(x))
    if (!found) throw new Error(`the types of ${file} import "${fileName}", which has no types`)

    const relative = path
      .relative(path.resolve(dir, path.dirname(file)), found)
      .split(path.sep)
      .join('/')
      .replace(/\.d\.ts$/, '.js')
    const specifier = relative.startsWith('.') ? relative : `./${relative}`
    // pos is the opening quote
    result = result.slice(0, pos + 1) + specifier + result.slice(pos + 1 + fileName.length)
  }
  return result
}

/** The sources that have no declaration file in `dir`. */
export const missingTypes = (sources: string[], dir: string) =>
  sources.filter((file) => !existsSync(path.join(dir, file.replace(/\.tsx?$/, '.d.ts'))))

// Its exit code says nothing here: it also reports the type errors that `yarn typecheck` knows
const runTypeScript = (args: string[]) =>
  new Promise<string>((resolve) => {
    const tsc = path.join(ROOT, 'node_modules/typescript-7/bin/tsc')
    execFile(
      process.execPath,
      [tsc, ...args],
      { cwd: ROOT, maxBuffer: Infinity },
      (_error, stdout, stderr) => resolve(stdout + stderr),
    )
  })

/**
 * The type declarations of the published shared package, one file per module, written by
 * TypeScript 7. Rolling them up into one file per entry took most of the build.
 */
export const sharedTypes = (): Plugin => {
  let outDir = ''
  return {
    name: 'shared-types',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir, 'types')
    },
    async writeBundle() {
      const cache = path.join(ROOT, 'node_modules/.cache')
      mkdirSync(cache, { recursive: true })
      const temp = mkdtempSync(path.join(cache, 'shared-types-'))
      try {
        const output = await runTypeScript([
          ...['-p', 'shared/tsconfig.json', '--emitDeclarationOnly', '--noEmitOnError', 'false'],
          // the package's types import @ynput/ayon-addon, whose source tsconfig.json points to
          ...['--rootDir', ROOT, '--outDir', temp, '--declarationDir', temp, '--pretty', 'false'],
        ])

        const dir = path.join(temp, 'shared/src')
        const sources = globSync('**/*.{ts,tsx}', { cwd: path.join(ROOT, 'shared/src') }).filter(
          (file) => !/\.d\.ts$|\.(test|stories)\./.test(file),
        )
        const missing = missingTypes(sources, dir)
        if (missing.length) {
          // a type that TypeScript can't write down: export it, or annotate what uses it
          const reasons = output.split('\n').filter((line) => missing.some((f) => line.includes(f)))
          throw new Error(`no types for ${missing.join(', ')}\n${reasons.join('\n') || output}`)
        }

        for (const source of sources) {
          const file = source.replace(/\.tsx?$/, '.d.ts')
          const declarations = readFileSync(path.join(dir, file), 'utf8')
          const target = path.join(outDir, file)
          mkdirSync(path.dirname(target), { recursive: true })
          writeFileSync(target, relativeImports(declarations, file, dir))
        }
      } finally {
        rmSync(temp, { recursive: true, force: true })
      }
    },
  }
}
