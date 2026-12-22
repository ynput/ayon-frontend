import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'url'
import path from 'path'
import { existsSync, realpathSync } from 'fs'
import { federation } from '@module-federation/vite'
import { dependencies } from './package.json'
import { lodashEs } from './vite-plugins/lodashEs'
import { pureModules } from './vite-plugins/pureModules'
import { redirectImports } from './vite-plugins/redirectImports'
import { splitPrimeReactCss } from './vite-plugins/splitPrimeReactCss'

const CLAUDE_DIR = fileURLToPath(new URL('./.claude', import.meta.url))

// shared/ installs nothing of its own: its imports resolve from the root node_modules.
// A leftover shared/node_modules gives shared code its own copy of packages (two React
// contexts, e.g. "useDndMonitor must be used within a children of <DndContext>").
if (existsSync(fileURLToPath(new URL('./shared/node_modules', import.meta.url)))) {
  console.warn(
    '\x1b[33mshared/node_modules exists: delete it, all packages come from the root node_modules.\x1b[0m',
  )
}

export default ({ mode }) => {
  Object.assign(process?.env, loadEnv(mode, process?.cwd(), ''))

  let SERVER_URL = 'http://localhost:5000'

  // use .env if valid
  if (process?.env?.SERVER_URL) {
    SERVER_URL = process.env.SERVER_URL
  }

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
      lodashEs(['src', 'shared/src']),
      pureModules(['src', 'shared/src', 'addon/src']),
      splitPrimeReactCss(),
      redirectImports([
        // the date picker (and the date-fns it brings) loads with the first date field
        {
          source: 'react-datepicker',
          importer: /@ynput\/ayon-react-components\//,
          to: 'src/lazy/LazyDatePicker.tsx',
        },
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
        // parts of primereact's tables that AYON doesn't use (paginator, column filters, header tooltips)
        ...[
          'primereact/paginator',
          'primereact/dropdown',
          'primereact/tooltip',
          'primereact/button',
          'primereact/inputtext',
        ].map((source) => ({
          source,
          importer: /\/primereact\/(datatable|treetable)\//,
          to: 'src/lazy/primereactUnusedTableParts.ts',
        })),
      ]),
      federation({
        name: 'host',
        remotes: {},
        exposes: {},
        filename: 'remoteEntry.js',
        // the host has no remotes at build time, and addon servers don't publish types to download
        dts: false,
        shared: {
          react: {
            singleton: true,
            requiredVersion: dependencies.react,
          },
          'react-dom': {
            singleton: true,
            requiredVersion: dependencies['react-dom'],
          },
          '@ynput/ayon-react-components': {
            singleton: true,
            // @module-federation/vite 1.23 resolves a file path for packages without a `require`
            // export condition, and vite then serves that dist unbundled, so its CJS deps break.
            // The bare name keeps it pre-bundled.
            import: '@ynput/ayon-react-components',
          },
          // @reduxjs/toolkit, react-redux and @ynput/ayon-frontend-shared are provided to addons
          // at runtime instead, see src/remote/hostSharedModules.ts
        },
      }),
      react(),
    ],
    optimizeDeps: {
      // react and react-dom are CJS: federation's shared-module wrappers make vite misdetect them
      // as ESM during the scan, which forces an extra full reload once the real optimization finishes.
      // @ynput/ayon-react-components is ESM with no default export, so it must not be listed here.
      needsInterop: ['react', 'react-dom'],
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
        output: {
          // Ensure chunks don't have hardcoded base URLs
          manualChunks: undefined,
          // merge chunks under 20 KB into the chunks they always load with, where that adds no
          // code that runs: lazy loading otherwise makes pages load ~150 tiny chunks
          experimentalMinChunkSize: 20_000,
        },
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
        {
          find: '@ynput/ayon-frontend-shared/ContextMenu',
          replacement: fileURLToPath(
            new URL('./shared/src/containers/ContextMenu', import.meta.url),
          ),
        },
        {
          find: '@ynput/ayon-frontend-shared/Feed',
          replacement: fileURLToPath(new URL('./shared/src/containers/Feed', import.meta.url)),
        },
        {
          find: '@ynput/ayon-frontend-shared/api',
          replacement: fileURLToPath(new URL('./shared/src/api', import.meta.url)),
        },
        {
          find: '@ynput/ayon-frontend-shared/components',
          replacement: fileURLToPath(new URL('./shared/src/components', import.meta.url)),
        },
        {
          find: '@ynput/ayon-frontend-shared/context',
          replacement: fileURLToPath(new URL('./shared/src/context', import.meta.url)),
        },
        {
          find: '@ynput/ayon-frontend-shared/hooks',
          replacement: fileURLToPath(new URL('./shared/src/hooks', import.meta.url)),
        },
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
