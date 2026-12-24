import { expect, test } from '@playwright/test'
import { groupChunks, type ChunkInfo, type Visit } from '../../vite-plugins/groupChunks'

// Which chunks of the production build go together (vite-plugins/groupChunks.ts): a visit may load
// up to 10 KB for nothing to save a request.

const KB = 1000
const chunk = (name: string, size: number, imports: string[] = [], staysAlone = false) =>
  ({ name, size: size * KB, imports, staysAlone } satisfies ChunkInfo)
const visit = (...chunks: string[]): Visit => ({ chunks: new Set(chunks), weight: 1 })

/** The groups as sorted lists of names. */
const group = (chunks: ChunkInfo[], visits: Visit[]) =>
  groupChunks(chunks, visits, 10 * KB)
    .map((names) => names.sort().join('+'))
    .sort()

test('chunks every visit loads together become one, whatever their size', () => {
  expect(
    group(
      [chunk('a', 500), chunk('b', 1), chunk('c', 300)],
      [visit('a', 'b'), visit('a', 'b', 'c')],
    ),
  ).toEqual(['a+b', 'c'])
})

test('a small chunk goes with one that not every page needs, a big one does not', () => {
  const visits = [visit('shared', 'extra'), visit('shared', 'extra'), visit('shared')]
  expect(group([chunk('shared', 50), chunk('extra', 5)], visits)).toEqual(['extra+shared'])
  expect(group([chunk('shared', 50), chunk('extra', 50)], visits)).toEqual(['extra', 'shared'])
})

test('a page does not get a big chunk through what a small one imports', () => {
  const chunks = [chunk('shared', 50), chunk('extra', 5, ['library']), chunk('library', 200)]
  const visits = [
    visit('shared', 'extra', 'library'),
    visit('shared', 'extra', 'library'),
    visit('shared'),
  ]
  expect(group(chunks, visits)).toEqual(['extra+library', 'shared'])
})

test('groups never import each other in a circle', () => {
  // a and c would go together, but b sits between them: a imports b, b imports c
  const chunks = [chunk('a', 1, ['b']), chunk('b', 400, ['c']), chunk('c', 1)]
  const visits = [visit('a', 'b', 'c'), visit('b', 'c'), visit('b', 'c'), visit('c')]
  const groups = group(chunks, visits)
  expect(groups).not.toContain('a+c')
})

test('a chunk with its own stylesheet stays as it is', () => {
  expect(group([chunk('a', 1), chunk('styled', 1, [], true)], [visit('a', 'styled')])).toEqual([
    'a',
    'styled',
  ])
})
