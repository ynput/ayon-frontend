import path from 'path'
import { expect, test } from '@playwright/test'
import ts from 'typescript'
import { shortHookTypes } from '../../vite-plugins/shortHookTypes'

// The published shared package has short types for the RTK Query hooks (vite-plugins/shortHookTypes.ts).
// These declarations come from TypeScript itself, so an update of TypeScript or RTK that writes the
// hooks differently shows up here.

const SOURCE = `
import { createApi, type BaseQueryFn } from '@reduxjs/toolkit/query/react'

export interface Query extends BaseQueryFn<string, unknown, { status: number }> {}
export type List = { id: string; label: string }

export const api = createApi({
  baseQuery: (async () => ({ data: null })) as Query,
  endpoints: (build) => ({
    getList: build.query<List, { id: string }>({ query: ({ id }) => id }),
    getLists: build.infiniteQuery<List[], { project: string }, number>({
      query: ({ queryArg }) => queryArg.project,
      infiniteQueryOptions: { initialPageParam: 0, getNextPageParam: () => undefined },
    }),
    updateList: build.mutation<void, List>({ query: ({ id }) => id }),
  }),
})

export const { useGetListQuery, useLazyGetListQuery, useGetListsInfiniteQuery, useUpdateListMutation } = api

export const useFirstListQuery = (options: { skip: boolean }) => useGetListQuery({ id: '1' }, options)
`

const emitDeclarations = (source: string) => {
  const file = path.resolve('tests/unit/shortHookTypes.source.ts')
  const options: ts.CompilerOptions = {
    strict: true,
    declaration: true,
    emitDeclarationOnly: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: [],
  }
  const host = ts.createCompilerHost(options)
  const { getSourceFile, fileExists } = host
  host.fileExists = (name) => name === file || fileExists(name)
  host.getSourceFile = (name, ...rest) =>
    name === file
      ? ts.createSourceFile(name, source, options.target!)
      : getSourceFile(name, ...rest)

  let declarations = ''
  ts.createProgram([file], options, host).emit(undefined, (_name, text) => (declarations = text))
  return declarations
}

/** The type written for the exported const `name`, on one line. */
const typeOf = (declarations: string, name: string) => {
  const file = ts.createSourceFile('file.d.ts', declarations, ts.ScriptTarget.Latest, true)
  return file.statements
    .filter(ts.isVariableStatement)
    .flatMap(({ declarationList }) => [...declarationList.declarations])
    .find((variable) => variable.name.getText() === name)
    ?.type?.getText()
    .replace(/\s+/g, ' ')
}

test('the types of RTK Query hooks get their short name', () => {
  const long = emitDeclarations(SOURCE)
  const short = shortHookTypes(long)
  const RTK = 'import("@reduxjs/toolkit/query/react")'

  expect(typeOf(short, 'useGetListQuery')).toBe(
    `${RTK}.TypedUseQuery<List, { id: string; }, Query>`,
  )
  expect(typeOf(short, 'useLazyGetListQuery')).toBe(
    `${RTK}.TypedUseLazyQuery<List, { id: string; }, Query>`,
  )
  expect(typeOf(short, 'useGetListsInfiniteQuery')).toBe(
    `${RTK}.TypedUseInfiniteQuery<List[], { project: string; }, number, Query>`,
  )
  expect(typeOf(short, 'useUpdateListMutation')).toBe(`${RTK}.TypedUseMutation<void, List, Query>`)
  expect(short.length).toBeLessThan(long.length / 4)
})

test('everything else keeps its type, also a hook that is only named like one of RTK', () => {
  const long = emitDeclarations(SOURCE)
  const short = shortHookTypes(long)

  for (const name of ['api', 'useFirstListQuery']) {
    expect(typeOf(long, name)).toBeTruthy()
    expect(typeOf(short, name)).toBe(typeOf(long, name))
  }
  const other = 'export declare const useListQuery: (id: string) => string;\n'
  expect(shortHookTypes(other)).toBe(other)
})
