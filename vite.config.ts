import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'url'
import path from 'path'
import { existsSync, realpathSync } from 'fs'
import { directImports } from './vite-plugins/directImports'
import { groupPageChunks, type PageVisit } from './vite-plugins/groupChunks'
import { iconFont } from './vite-plugins/iconFont'
import { lodashEs } from './vite-plugins/lodashEs'
import { minifyTemplates } from './vite-plugins/minifyTemplates'
import { prismLanguages } from './vite-plugins/prismLanguages'
import { pureModules } from './vite-plugins/pureModules'
import { redirectImports } from './vite-plugins/redirectImports'
import { sharedFromSource } from './vite-plugins/sharedFromSource'
import { splitModules } from './vite-plugins/splitModules'
import { splitPrimeReactCss } from './vite-plugins/splitPrimeReactCss'

// the entries of @ynput/ayon-frontend-shared that packages in node_modules import (the player)
const SHARED_ENTRIES = Object.fromEntries(
  Object.entries({
    ContextMenu: './shared/src/containers/ContextMenu',
    Feed: './shared/src/containers/Feed',
    api: './shared/src/api',
    components: './shared/src/components',
    context: './shared/src/context',
    hooks: './shared/src/hooks',
  }).map(([entry, dir]) => [entry, fileURLToPath(new URL(dir, import.meta.url))]),
)

const CLAUDE_DIR = fileURLToPath(new URL('./.claude', import.meta.url))

// shared/ installs nothing of its own: its imports resolve from the root node_modules.
// A leftover shared/node_modules gives shared code its own copy of packages (two React
// contexts, e.g. "useDndMonitor must be used within a children of <DndContext>").
if (existsSync(fileURLToPath(new URL('./shared/node_modules', import.meta.url)))) {
  console.warn(
    '\x1b[33mshared/node_modules exists: delete it, all packages come from the root node_modules.\x1b[0m',
  )
}

const PROJECT_PAGE = 'src/pages/ProjectPage/ProjectPage'
const DASHBOARD_PAGE = 'src/pages/UserDashboardPage/index'

// what decides which chunks go together: the pages people open most, with the parts they load
const PAGE_VISITS: PageVisit[] = [
  { weight: 10, modules: [DASHBOARD_PAGE, 'UserDashboardTasks/UserTasksContainer'] },
  { weight: 5, modules: [DASHBOARD_PAGE, 'src/pages/ProjectsPage/ProjectsPage'] },
  { weight: 10, modules: [PROJECT_PAGE, 'src/pages/ProjectOverviewPage/index'] },
  { weight: 10, modules: [PROJECT_PAGE, 'src/pages/VersionsProductsPage/index'] },
  { weight: 10, modules: [PROJECT_PAGE, 'src/pages/ProjectListsPage/index'] },
  { weight: 5, modules: [PROJECT_PAGE, 'src/pages/WorkfilesPage/index'] },
  { weight: 5, modules: [PROJECT_PAGE, 'src/pages/TasksProgressPage/index'] },
  { weight: 5, modules: ['src/pages/InboxPage/index'] },
  // what every page loads next, when the server has addons
  {
    weight: 10,
    modules: ['src/remote/federationHost', 'src/remote/hostSharedEntries', 'src/remote/shared/arc'],
  },
]

export default ({ mode }) => {
  Object.assign(process?.env, loadEnv(mode, process?.cwd(), ''))

  let SERVER_URL = 'http://localhost:5000'

  // use .env if valid
  if (process?.env?.SERVER_URL) {
    SERVER_URL = process.env.SERVER_URL
  }

  const pageChunks = groupPageChunks({
    pages: PAGE_VISITS,
    startWeight: 60,
    partWeight: 1,
    requestCost: 10_000,
  })

  // https://vitejs.dev/config/
  return defineConfig({
    server: {
      watch: {
        // worktrees live under .claude/worktrees: any tsconfig.json added or changed there
        // makes vite invalidate every module and fully reload the page.
        // Anchored to this project's own .claude folder (not a '**/.claude/**' glob), because
        // a worktree's own path contains .claude and would then ignore every file.
        ignored: (file: string) => file === CLAUDE_DIR || file.startsWith(CLAUDE_DIR + path.sep),
      },
      fs: {
        // worktrees can symlink node_modules to the main checkout. Vite serves files by their
        // real path, so allow those too, or fonts and other assets in node_modules get a 403.
        // In a normal checkout the real paths are inside the workspace and this changes nothing.
        allow: [
          searchForWorkspaceRoot(process.cwd()),
          ...(existsSync('node_modules') ? [realpathSync('node_modules')] : []),
        ],
      },
      proxy: {
        '/api': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/ws': {
          target: SERVER_URL,
          changeOrigin: true,
          ws: true,
        },
        '^.*/ws$': {
          target: SERVER_URL,
          changeOrigin: true,
          ws: true,
        },
        '/addons': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/graphql': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/graphiql': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/docs': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/openapi.json': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/static': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        '/openapi': {
          target: SERVER_URL,
          changeOrigin: true,
        },
        // documents applications discover the server's authorization server by
        '/.well-known': {
          target: SERVER_URL,
          changeOrigin: true,
        },
      },
    },
    plugins: [
      // @rjsf's ES modules import `lodash/get`
      lodashEs(['src', 'shared/src'], [/\/@rjsf\/\w+\/lib\//]),
      directImports(['src', 'shared/src', 'addon/src']),
      prismLanguages(),
      pureModules(['src', 'shared/src', 'addon/src']),
      minifyTemplates(),
      splitPrimeReactCss(),
      iconFont(),
      splitModules([
        /\/@ynput\/ayon-react-components\/dist\/ayon-react-components\.es\.js$/,
        /\/@reduxjs\/toolkit\/dist\/.*\.modern\.mjs$/,
        /\/immer\/dist\/immer\.mjs$/,
        /\/react-redux\/dist\/react-redux\.mjs$/,
        /\/react-router\/dist\/development\/.*\.mjs$/,
        /\/@dnd-kit\/\w+\/dist\/\w+\.esm\.js$/,
        /\/@tanstack\/table-core\/build\/lib\/index\.mjs$/,
        /\/react-toastify\/dist\/react-toastify\.esm\.mjs$/,
        /\/match-sorter\/dist\/match-sorter\.esm\.js$/,
      ]),
      redirectImports([
        // the scrollbars of the dropdown lists load after start up
        {
          source: 'overlayscrollbars-react',
          importer: /@ynput\/ayon-react-components\//,
          to: 'src/lazy/LazyOverlayScrollbars.tsx',
        },
        // the player's six lodash functions instead of all of lodash
        { source: 'lodash', importer: /@ynput\/ayon-player\//, to: 'src/lazy/playerLodash.ts' },
        // the code editor highlights with the app's prism instead of rehype and every refractor language
        ...['index', 'shortcuts'].map((file) => ({
          source: './utils',
          importer: new RegExp(`/@uiw/react-textarea-code-editor/esm/${file}\\.js$`),
          to: 'src/lazy/textareaCodeEditorUtils.ts',
        })),
      ]),
      react(),
      pageChunks.plugin,
    ],
    optimizeDeps: {
      rolldownOptions: { plugins: [sharedFromSource(SHARED_ENTRIES)] },
    },
    experimental: {
      // URLs in js (module preload lists, imported assets) resolve against import.meta.url
      renderBuiltUrl: (_filename: string, { hostType }: { hostType: string }) =>
        hostType === 'js' ? { relative: true } : undefined,
    },
    build: {
      target: 'chrome89',
      // A lazy chunk's static imports download with it, in parallel: without this each level of
      // imports is another round trip (pages split into many chunks are ~12 levels deep).
      // The preload URLs are relative to the importing chunk (renderBuiltUrl below), so no base
      // URL is written into the chunks.
      modulePreload: { polyfill: false },
      // Use hash for better cache invalidation
      rollupOptions: {
        // Rolldown puts chunks that pages share into the chunk of one of them otherwise
        experimental: {
          chunkOptimization: { mergeCommonChunks: false, avoidRedundantChunkLoads: true },
        },
        treeshake: { propertyReadSideEffects: false, unknownGlobalSideEffects: false },
        output: pageChunks.output,
      },
    },
    resolve: {
      alias: [
        { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
        {
          find: '@containers',
          replacement: fileURLToPath(new URL('./src/containers', import.meta.url)),
        },
        { find: '@hooks', replacement: fileURLToPath(new URL('./src/hooks', import.meta.url)) },
        {
          find: '@components',
          replacement: fileURLToPath(new URL('./src/components', import.meta.url)),
        },
        { find: '@api', replacement: fileURLToPath(new URL('./src/api', import.meta.url)) },
        {
          find: '@types',
          replacement: fileURLToPath(new URL('./src/types', import.meta.url)),
        },
        {
          find: '@queries',
          replacement: fileURLToPath(new URL('./src/services', import.meta.url)),
        },
        { find: '@pages', replacement: fileURLToPath(new URL('./src/pages', import.meta.url)) },
        { find: '@context', replacement: fileURLToPath(new URL('./src/context', import.meta.url)) },
        { find: '@state', replacement: fileURLToPath(new URL('./src/features', import.meta.url)) },
        { find: '@helpers', replacement: fileURLToPath(new URL('./src/helpers', import.meta.url)) },
        {
          find: '@shared',
          replacement: fileURLToPath(new URL('./shared/src', import.meta.url)),
        },
        // the addon API is built from source, like @shared; addons get this copy at runtime
        {
          find: /^@ynput\/ayon-addon$/,
          replacement: fileURLToPath(new URL('./addon/src/index.ts', import.meta.url)),
        },
        {
          find: /^@ynput\/ayon-addon\/manifest$/,
          replacement: fileURLToPath(new URL('./addon/src/manifest.ts', import.meta.url)),
        },
        {
          find: /^@ynput\/ayon-addon\/host$/,
          replacement: fileURLToPath(new URL('./addon/src/host.ts', import.meta.url)),
        },
        // @ynput/ayon-player externalises these — point them at the local shared source
        // so the player shares our React contexts instead of getting a second copy
        ...Object.entries(SHARED_ENTRIES).map(([entry, dir]) => ({
          find: `@ynput/ayon-frontend-shared/${entry}`,
          replacement: dir,
        })),
      ],
      // @ynput/ayon-player asks for a newer styled-components, which yarn installs nested —
      // two stylesheet managers on the same data-styled attribute break rehydration
      dedupe: [
        'styled-components',
        'react',
        'react-dom',
        // lexical relies on single instances (node classes, editor context)
        'lexical',
        '@lexical/clipboard',
        '@lexical/code',
        '@lexical/code-prism',
        '@lexical/history',
        '@lexical/link',
        '@lexical/list',
        '@lexical/markdown',
        '@lexical/react',
        '@lexical/rich-text',
        '@lexical/selection',
        '@lexical/utils',
        // languages are registered on the one prism instance lexical highlights with
        'prismjs',
      ],
    },
  })
}
