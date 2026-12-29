import { expect, test } from '../fixtures'
import { fakeRemote } from '../support/fakeRemote'

// What addons get from AYON (src/remote/hostSharedModules.ts). Heavy components of the shared
// entries download when they first render (src/remote/shared/).

test('an addon renders a heavy shared component in the React of AYON', async ({ page }) => {
  await fakeRemote(
    page,
    'e2e_sharing',
    `[{
      slot: 'app.service',
      id: 'editor',
      label: 'E2E editor',
      component: async () => {
        const { createElement: h, useRef, useEffect } = await shared('react')
        const { MarkdownEditor } = await shared('@ynput/ayon-frontend-shared/components')
        const { useGlobalContext } = await shared('@ynput/ayon-frontend-shared/context')
        const { Icon } = await shared('@ynput/ayon-react-components')
        return { default: () => {
          // throws with a second React, or with contexts that aren't the app's
          const { user } = useGlobalContext()
          const editor = useRef(null)
          useEffect(() => { window.e2eEditor = editor })
          return h('div', { id: 'e2e-shared' },
            h(Icon, { icon: 'edit' }),
            h('b', null, user?.name),
            h(MarkdownEditor, { ref: editor, value: 'From **an addon**' }),
          )
        } }
      },
    }]`,
  )
  await page.goto('/account')

  const shared = page.locator('#e2e-shared')
  // the editor's toolbar has icons too
  await expect(shared.locator('.icon').first()).toHaveText('edit')
  await expect(shared.locator('b').first()).not.toBeEmpty()
  await expect(shared.locator('[contenteditable] strong')).toHaveText('an addon')
  // the ref reaches the editor
  await expect
    .poll(() => page.evaluate(() => (window as any).e2eEditor.current?.getMarkdown()))
    .toBe('From **an addon**')
})
