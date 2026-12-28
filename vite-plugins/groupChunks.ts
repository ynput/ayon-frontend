import type { Plugin, Rolldown } from 'vite'

/**
 * Puts the small chunks of the production build together by what the pages load.
 *
 * Rolldown makes a chunk for every set of lazy parts that share some code. With our many dialogs,
 * tabs and panels that is about 500 chunks, 200 for one page, and a browser asks for six at a time.
 * Its own options (`codeSplitting.minSize`, `chunkOptimization`) only look at sizes and entries, not
 * at which pages would load a chunk for nothing.
 *
 * So the app is written twice. The first time shows which chunks each visit loads. Then
 * `groupChunks` puts two chunks together as long as the requests that saves are worth more than the
 * code some visits load without using it, and the second time writes those groups. The result of
 * the first time is thrown away.
 */

/** What the first page load, a page or a lazy part downloads, and how often that happens. */
export interface Visit {
  chunks: Set<string>
  weight: number
}

export interface ChunkInfo {
  name: string
  size: number
  imports: string[]
  /** never goes with another chunk */
  staysAlone?: boolean
}

/**
 * Returns which chunks go together. `requestCost` is how many bytes a visit may load for nothing to
 * save one request.
 */
export const groupChunks = (
  chunks: ChunkInfo[],
  visits: Visit[],
  requestCost: number,
): string[][] => {
  const count = chunks.length
  const names = chunks.map(({ name }) => [name])
  const sizes = chunks.map(({ size }) => size)
  const indexOf = new Map(chunks.map(({ name }, i) => [name, i]))
  const imports = chunks.map(
    (chunk) =>
      new Set(chunk.imports.flatMap((name) => (indexOf.has(name) ? [indexOf.get(name)!] : []))),
  )
  const weights = visits.map(({ weight }) => weight)
  // chunk -> the visits that load it
  const visitors = chunks.map(({ name }) => visits.map((visit) => visit.chunks.has(name)))
  const alive = new Set(names.keys())

  const withImports = (chunk: number) => {
    const all = new Set([chunk])
    for (const node of all) for (const next of imports[node]) all.add(next)
    return all
  }
  // chunks that import each other in a circle can run before what they need is there
  const isImportedThroughOthers = (from: number, target: number) => {
    const seen = new Set([...imports[from]].filter((next) => next !== target))
    for (const node of seen) {
      if (imports[node].has(target)) return true
      for (const next of imports[node]) if (next !== from) seen.add(next)
    }
    return false
  }

  // What putting two chunks together costs in all visits, below zero is a gain. This one is quick
  // and never too high: it leaves out what the chunks import.
  const costs = new Float64Array(count * count).fill(Infinity)
  const pairIndex = (a: number, b: number) => (a < b ? a * count + b : b * count + a)
  const updateCosts = (a: number) => {
    for (const b of alive) {
      if (a === b || chunks[a].staysAlone || chunks[b].staysAlone) continue
      let [both, onlyA, onlyB] = [0, 0, 0]
      for (let v = 0; v < weights.length; v++) {
        if (visitors[a][v] && visitors[b][v]) both += weights[v]
        else if (visitors[a][v]) onlyA += weights[v]
        else if (visitors[b][v]) onlyB += weights[v]
      }
      costs[pairIndex(a, b)] = both
        ? sizes[b] * onlyA + sizes[a] * onlyB - requestCost * both
        : Infinity
    }
  }
  alive.forEach(updateCosts)

  // with what the chunks import: a visit that gets one of them for nothing gets that too
  const fullCost = (a: number, b: number) => {
    const [allA, allB] = [withImports(a), withImports(b)]
    let cost = 0
    for (let v = 0; v < weights.length; v++) {
      if (visitors[a][v] && visitors[b][v]) cost -= requestCost * weights[v]
      else if (visitors[a][v] || visitors[b][v])
        for (const node of visitors[a][v] ? allB : allA)
          if (!visitors[node][v]) cost += sizes[node] * weights[v]
    }
    return cost
  }

  for (;;) {
    let best = 0
    let pair: [number, number] | undefined
    for (const a of alive)
      for (const b of alive)
        if (a < b && costs[a * count + b] < best) {
          best = costs[a * count + b]
          pair = [a, b]
        }
    if (!pair) break
    const [a, b] = pair
    const cost =
      isImportedThroughOthers(a, b) || isImportedThroughOthers(b, a) ? Infinity : fullCost(a, b)
    if (cost > best) {
      costs[a * count + b] = cost
      continue
    }

    names[a].push(...names[b])
    sizes[a] += sizes[b]
    alive.delete(b)
    for (const next of imports[b]) imports[a].add(next)
    imports[a].delete(a)
    imports[a].delete(b)
    for (const node of alive) if (node !== a && imports[node].delete(b)) imports[node].add(a)

    const changed = new Set([a])
    const all = withImports(a)
    weights.forEach((_, v) => {
      if (!visitors[a][v] && !visitors[b][v]) return
      for (const node of all)
        if (!visitors[node][v]) {
          visitors[node][v] = true
          changed.add(node)
        }
    })
    changed.forEach(updateCosts)
  }
  return [...alive].map((chunk) => names[chunk])
}

export interface PageVisit {
  /** what it loads with `import()`, next to the start up code: paths without the extension */
  modules: string[]
  weight: number
}

interface GroupPageChunksOptions {
  pages: PageVisit[]
  /** how often the start up code loads, and any other lazy part */
  startWeight: number
  partWeight: number
  requestCost: number
}

/** Stops the build when chunks import each other in a circle: one could run before what it needs. */
const checkCircles = (bundle: Rolldown.OutputBundle) => {
  const done = new Set<string>()
  const visit = (name: string, path: string[]) => {
    if (path.includes(name))
      throw new Error(`groupPageChunks: circular chunks ${[...path, name].join(' -> ')}`)
    const file = bundle[name]
    if (done.has(name) || file?.type !== 'chunk') return
    file.imports.forEach((next) => visit(next, [...path, name]))
    done.add(name)
  }
  Object.keys(bundle).forEach((name) => visit(name, []))
}

export const groupPageChunks = ({
  pages,
  startWeight,
  partWeight,
  requestCost,
}: GroupPageChunksOptions) => {
  const groupOf = new Map<string, string>()
  // turns over with every output written
  let isSecondTime = true

  const readBundle = (bundle: Rolldown.OutputBundle) => {
    const chunks = Object.values(bundle).filter(
      (file): file is Rolldown.OutputChunk => file.type === 'chunk',
    )
    const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]))
    const load = (names: string[]) => {
      const loaded = new Set(names)
      for (const name of loaded)
        byName.get(name)?.imports.forEach((next) => byName.has(next) && loaded.add(next))
      return loaded
    }
    const start = load(chunks.filter((chunk) => chunk.isEntry).map((chunk) => chunk.fileName))
    const isPartOf = (chunk: Rolldown.OutputChunk, module: string) =>
      chunk.isDynamicEntry &&
      chunk.moduleIds.some((id) => id.replace(/\.\w+$/, '').endsWith(module))
    const visits: Visit[] = [
      { chunks: start, weight: startWeight },
      ...pages.map(({ modules, weight }) => {
        const names = modules.map((module) => {
          const chunk = chunks.find((chunk) => isPartOf(chunk, module))
          if (!chunk) throw new Error(`groupPageChunks: no lazy part ${module}, see vite.config.ts`)
          return chunk.fileName
        })
        return { chunks: load([...start, ...names]), weight }
      }),
      ...chunks
        .filter((chunk) => chunk.isDynamicEntry)
        .map((chunk) => ({ chunks: load([chunk.fileName]), weight: partWeight })),
    ]

    const groups = groupChunks(
      chunks.map((chunk) => ({
        name: chunk.fileName,
        size: chunk.code.length,
        imports: chunk.imports,
        // its stylesheet would load for nothing as well
        staysAlone: !chunk.isEntry && !!chunk.viteMetadata?.importedCss.size,
      })),
      visits,
      requestCost,
    )
    const taken = new Set<string>()
    for (const group of groups) {
      const largest = group
        .map((name) => byName.get(name)!)
        .sort((a, b) => b.code.length - a.code.length)[0]
      let name = largest.name
      for (let n = 2; taken.has(name); n++) name = `${largest.name}-${n}`
      taken.add(name)
      for (const file of group) for (const id of byName.get(file)!.moduleIds) groupOf.set(id, name)
    }
  }

  const plugin: Plugin = {
    name: 'ayon:group-page-chunks',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        isSecondTime = !isSecondTime
        if (isSecondTime) return checkCircles(bundle)
        groupOf.clear()
        readBundle(bundle)
        for (const file in bundle) delete bundle[file]
      },
    },
  }
  const output: Rolldown.OutputOptions[] = [
    {},
    {
      codeSplitting: {
        // the groups hold every module already. With this on, a group takes what it imports from
        // the other groups. (Its docs ask for `strictExecutionOrder`: that makes the start up code
        // five times as large, `checkCircles` is there instead.)
        includeDependenciesRecursively: false,
        groups: [{ name: (id) => groupOf.get(id) ?? null }],
      },
    },
  ]
  return { plugin, output }
}
