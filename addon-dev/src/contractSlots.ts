// Slots of other addons: their contract packages (@ynput/ayon-addon-<addon>) mark themselves in
// their package.json with `"ayonAddon": { "slots": "./slots.js", "previews": "./previews.js" }`.
// `slots` is a plain JS module that exports the declarations as `slots` (`[]` when the addon has
// none) and, optionally, its sidebar groups as `sidebarGroups`; `previews` (optional) one that
// exports `previews`, the scenes the dev shell renders the slots in (contractPreviews.ts).
// `check` and `slots` read those of the addon's own dependencies, the dev shell imports them.
import { readFileSync, realpathSync } from 'fs'
import { createRequire } from 'module'
import path from 'path'
import { pathToFileURL } from 'url'
import { checkPreviews, validScenes } from './contractPreviews.js'
import { findPackageDir, importFromProject } from './project.js'

export interface ContractSlot {
  name: string
  version: number
  description?: string
  required: readonly string[]
  pieces: readonly string[]
  optionalPieces?: readonly string[]
  /** what developer mode's Show slots renders in the slot */
  example?: Record<string, unknown>
  /** the contract package it comes from */
  package: string
}

/** A sidebar group of another addon, from its contract package: pages can join it. */
export interface ContractSidebarGroup {
  id: string
  title?: string
  /** the contract package it comes from */
  package: string
}

export interface ContractSlots {
  slots: ContractSlot[]
  sidebarGroups: ContractSidebarGroup[]
  problems: { reason: string }[]
}

/** A contract package among the addon's dependencies, with the files its package.json names. */
export interface ContractPackage {
  name: string
  /** the module with the declarations (absolute, symlinks resolved) */
  slots?: string
  /** the module with the previews (absolute, symlinks resolved) */
  previews?: string
  /** the paths as package.json gives them */
  entries: { slots?: string; previews?: string }
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'))

// what JSON.stringify leaves unescaped but a <script> or a JS source can't take as is
const UNSAFE_IN_JS: Record<string, string> = {
  '<': '\\u003C',
  '>': '\\u003E',
  '/': '\\u002F',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
}

/** A value as a JS literal for generated code. */
export const jsLiteral = (value: unknown) =>
  JSON.stringify(value).replace(/[<>/\u2028\u2029]/g, (ch) => UNSAFE_IN_JS[ch])

/** The contract packages in the addon's dependencies and devDependencies. */
export const findContractPackages = (root: string) => {
  const pkg = readJson(path.join(root, 'package.json'))
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
  const packages: ContractPackage[] = []
  const problems: { reason: string }[] = []

  for (const name of names) {
    const dir = findPackageDir(root, name)
    if (!dir) continue
    const marker = readJson(path.join(dir, 'package.json')).ayonAddon
    if (marker === undefined) continue
    const contract: ContractPackage = { name, entries: {} }
    for (const key of ['slots', 'previews'] as const) {
      const entry = marker?.[key]
      if (entry === undefined) continue
      if (typeof entry !== 'string') {
        problems.push({ reason: `${name}: "ayonAddon.${key}" must be a path` })
        continue
      }
      contract.entries[key] = entry
      try {
        contract[key] = realpathSync(path.resolve(dir, entry))
      } catch {
        problems.push({ reason: `${name}: ${entry} ("ayonAddon.${key}") does not exist` })
      }
    }
    packages.push(contract)
  }
  return { packages, problems }
}

/**
 * The dev shell's /@ayon-addon/contracts module (standalone.ts): the declarations and previews,
 * imported by the page through Vite (previews are React components). By file path, so a contract
 * package needn't list them in its "exports". Each is a dynamic import: a broken file is reported
 * in the developer panel, not a blank page.
 */
export const contractsCode = (root: string, addonName: string) => {
  const { packages, problems } = findContractPackages(root)
  const load = (file?: string) =>
    file ? `() => import(${jsLiteral(file.split(path.sep).join('/'))})` : 'undefined'
  const contracts = packages
    .filter((contract) => contract.slots)
    .map(
      (contract) =>
        `{ package: ${jsLiteral(contract.name)}, entries: ${jsLiteral(contract.entries)}, ` +
        `slots: ${load(contract.slots)}, previews: ${load(contract.previews)} }`,
    )
  return [
    `// the contract packages of ${addonName}`,
    `export const contracts = [${contracts.join(', ')}]`,
    `export const contractProblems = ${jsLiteral(problems.map((p) => p.reason))}`,
  ].join('\n')
}

export const readContractSlots = async (root: string): Promise<ContractSlots> => {
  const found = findContractPackages(root)
  const result: ContractSlots = { slots: [], sidebarGroups: [], problems: [...found.problems] }

  for (const contract of found.packages) {
    if (!contract.slots) continue
    try {
      const module = await import(pathToFileURL(contract.slots).href)
      if (!Array.isArray(module.slots)) {
        throw new Error(`${contract.entries.slots} does not export a "slots" list`)
      }
      result.slots.push(...module.slots.map((slot: ContractSlot) => ({ ...slot, package: contract.name })))
      const groups: unknown = module.sidebarGroups
      if (groups !== undefined && !Array.isArray(groups)) {
        result.problems.push({ reason: `${contract.name}: "sidebarGroups" in ${contract.entries.slots} is not a list` })
      } else {
        for (const group of (groups || []) as { id?: unknown; title?: string }[]) {
          if (typeof group?.id === 'string') {
            result.sidebarGroups.push({ id: group.id, title: group.title, package: contract.name })
          }
        }
      }
    } catch (error) {
      result.problems.push({
        reason: `${contract.name}: its slots failed to load: ${(error as Error).message}`,
      })
    }
  }
  return result
}

export interface ContractPreviews {
  /** per contract package with previews: its scenes, and the slots each renders */
  previews: { package: string; scenes: { id: string; label: string; slots: string[] }[] }[]
  problems: { reason: string }[]
}

/**
 * A stand-in for a package `check` can't or needn't run in Node: every property, call, `new` and
 * tagged template gives another stand-in, so what a module does with it at the top (`styled.div`
 * with a template, `styled(Button)`, `class X extends Component`) works, and the scenes' metadata
 * comes out. Only rendering would need the real thing, and `check` renders nothing.
 */
export const stubModule = (): unknown => {
  const children = new Map<PropertyKey, unknown>()
  const get = (target: object, key: PropertyKey) => {
    if (key === '__esModule') return true
    // not a promise, and no primitive value: `${stub}` is ''
    if (key === 'then' || typeof key === 'symbol') return undefined
    if (key === 'toString' || key === 'valueOf') return () => ''
    if (key === 'prototype') return Reflect.get(target, key)
    if (!children.has(key)) children.set(key, stubModule())
    return children.get(key)
  }
  // Vite 8 (Rolldown) reads a required module through a copy: its own properties, of which a
  // stand-in has none, on an object with the module's prototype
  const prototype = new Proxy({}, { get })
  return new Proxy(function () {}, {
    get,
    getPrototypeOf: () => prototype,
    apply: () => stubModule(),
    construct: () => stubModule() as object,
  })
}

/**
 * The packages a previews module may import (as a contract package's peers or a bundle's
 * externals) that `check` stands in for in Node: the SDK, AYON's components and styles and the
 * DOM need a browser, and their CommonJS or ES builds don't all load here. React itself is
 * the real one, from where the module or the addon has it.
 */
export const BROWSER_PACKAGES = [
  '@ynput/ayon-addon',
  '@ynput/ayon-frontend-shared',
  '@ynput/ayon-react-components',
  'styled-components',
  'react-dom',
]

/**
 * A previews module in Node, for `ayon-addon check`: bundled with Vite (its own relative imports
 * included, in one chunk) to CommonJS, and run with `provided` for the packages named there (by
 * default stand-ins for `BROWSER_PACKAGES`, entries included). Other packages are required from
 * where the module is, else from the addon; one that is installed but doesn't load in Node gets a
 * stand-in too. One that is installed in neither place gets a stand-in and is listed in `missing`:
 * the dev shell's browser can't load it either. A previews.js that is itself a build of the
 * declaring addon's components, with React, the SDK, AYON's components and styled-components as
 * externals, loads the same way.
 */
export const loadPreviewsModule = async (
  root: string,
  file: string,
  provided: Record<string, unknown> = Object.fromEntries(BROWSER_PACKAGES.map((pkg) => [pkg, stubModule()])),
): Promise<{ previews?: unknown; missing: string[] }> => {
  const vite = await importFromProject<typeof import('vite')>(root, 'vite')
  const isPackage = (id: string) => !id.startsWith('.') && !path.isAbsolute(id) && !id.startsWith('\0')
  const output = await vite.build({
    root: path.dirname(file),
    configFile: false,
    logLevel: 'silent',
    build: {
      ssr: file,
      write: false,
      minify: false,
      rollupOptions: {
        external: isPackage,
        // a bundle's lazy chunks too: one module to run
        output: { format: 'cjs', exports: 'named', inlineDynamicImports: true },
      },
    },
  })
  const outputs = (Array.isArray(output) ? output : [output]) as {
    output: { type: string; isEntry?: boolean; code?: string }[]
  }[]
  const code = outputs.flatMap((o) => o.output).find((chunk) => chunk.type === 'chunk' && chunk.isEntry)?.code
  if (code === undefined) throw new Error(`could not build ${file}`)
  const fromModule = createRequire(file)
  const fromAddon = createRequire(path.join(root, 'package.json'))
  const stubs = new Map<string, unknown>()
  const missing = new Set<string>()
  const notInstalled = (error: unknown, id: string) =>
    (error as { code?: string }).code === 'MODULE_NOT_FOUND' &&
    String((error as Error).message).includes(`'${id}'`)
  const require = (id: string) => {
    const name = Object.keys(provided).find((pkg) => id === pkg || id.startsWith(`${pkg}/`))
    if (name) return provided[name]
    try {
      return fromModule(id)
    } catch (fromModuleError) {
      try {
        return fromAddon(id)
      } catch (fromAddonError) {
        if (notInstalled(fromModuleError, id) && notInstalled(fromAddonError, id)) missing.add(id)
        // needs a browser (or is missing, reported): the scenes' metadata doesn't depend on it
        if (!stubs.has(id)) stubs.set(id, stubModule())
        return stubs.get(id)
      }
    }
  }
  const module = { exports: {} as Record<string, unknown> }
  new Function('require', 'module', 'exports', code)(require, module, module.exports)
  return { previews: module.exports.previews, missing: [...missing] }
}

/** The previews of the contract packages, checked against the slots each one declares. */
export const readContractPreviews = async (
  root: string,
  slots: readonly ContractSlot[],
): Promise<ContractPreviews> => {
  const result: ContractPreviews = { previews: [], problems: [] }
  for (const contract of findContractPackages(root).packages) {
    if (!contract.previews) continue
    let module: { previews?: unknown; missing: string[] }
    try {
      module = await loadPreviewsModule(root, contract.previews)
    } catch (error) {
      result.problems.push({
        reason: `${contract.name}: its previews failed to load: ${(error as Error).message}`,
      })
      continue
    }
    result.problems.push(
      ...module.missing.map((id) => ({
        reason: `${contract.name}: its previews import ${id}, which is installed neither with it nor in the addon`,
      })),
    )
    const declared = slots.filter((slot) => slot.package === contract.name).map((slot) => slot.name)
    const problems = checkPreviews(module.previews, declared, contract.entries.previews)
    result.problems.push(
      ...problems.map(({ scene, reason }) => ({
        reason: `${contract.name} previews${scene ? `, ${scene}` : ''}: ${reason}`,
      })),
    )
    result.previews.push({
      package: contract.name,
      scenes: validScenes(module.previews, declared).map(({ id, label, slots: rendered }) => ({
        id,
        label,
        slots: rendered,
      })),
    })
  }
  return result
}
