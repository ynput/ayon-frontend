import { expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'
import { missingTypes, relativeImports } from '../../vite-plugins/sharedTypes'

// The published shared package has one declaration file per module (vite-plugins/sharedTypes.ts).

const typesDir = (files: string[]) => {
  const dir = test.info().outputPath('types')
  for (const file of files) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), 'export {}\n')
  }
  return dir
}

test('imports of the package’s own files are relative, others stay', () => {
  const dir = typesDir(['util/date.d.ts', 'components/index.d.ts', 'components/Icon/Icon.d.ts'])
  const declarations = `import { formatDate } from '@shared/util/date';
import './Icon.scss';
import type { ReactNode } from 'react';
export * from './Icon';
export declare const all: typeof import("..");
/** import { formatDate } from '@shared/util/other' */
declare module '@shared/components' {
}
`
  expect(relativeImports(declarations, 'components/Icon/index.d.ts', dir))
    .toBe(`import { formatDate } from '../../util/date.js';
import type { ReactNode } from 'react';
export * from './Icon.js';
export declare const all: typeof import("../index.js");
/** import { formatDate } from '@shared/util/other' */
declare module '../index.js' {
}
`)
})

test('an import without types stops the build', () => {
  const dir = typesDir(['util/index.d.ts'])
  expect(() => relativeImports(`export * from './date'`, 'util/index.d.ts', dir)).toThrow(
    'the types of util/index.d.ts import "./date", which has no types',
  )
})

test('finds the sources that TypeScript wrote no types for', () => {
  const dir = typesDir(['util/date.d.ts', 'components/Icon.d.ts'])
  expect(missingTypes(['util/date.ts', 'components/Icon.tsx', 'components/Row.tsx'], dir)).toEqual([
    'components/Row.tsx',
  ])
})
