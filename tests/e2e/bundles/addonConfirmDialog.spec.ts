import { answerConfirm, expect, expectConfirm, test } from '../support/confirm'
import { fakeRemote } from '../support/fakeRemote'

// Addons call confirmDialog() of primereact/confirmdialog, which AYON shares with them.

test('an addon asks in the one dialog of AYON and gets the answer', async ({ page, server }) => {
  await fakeRemote(
    page,
    'e2e_asker',
    `[{
      slot: 'header.item',
      id: 'ask',
      label: 'E2E ask',
      icon: 'help',
      placement: 'left',
      run: async () => {
        const { confirmDialog } = await shared('primereact/confirmdialog')
        return { default: () => confirmDialog({
          header: 'Make it live?',
          message: 'The scenario goes live for everyone.',
          acceptLabel: 'Go live',
          rejectLabel: 'Not yet',
          accept: () => window.e2eAnswers.push('accept'),
          reject: () => window.e2eAnswers.push('reject'),
          onHide: (result) => window.e2eAnswers.push('hide:' + result),
        }) }
      },
    }]`,
  )
  await page.addInitScript(() => ((window as any).e2eAnswers = []))
  await page.goto('/account')
  const ask = page.getByRole('button', { name: /E2E ask/ })
  const answers = () => page.evaluate(() => (window as any).e2eAnswers.splice(0))

  for (const [answer, told] of [
    ['Not yet', ['reject', 'hide:reject']],
    ['Escape', ['hide:cancel']],
    ['close', ['hide:cancel']],
    ['Go live', ['accept', 'hide:accept']],
  ] as const) {
    await ask.click()
    // one dialog, not the addon's own next to it
    await expectConfirm(page, {
      header: 'Make it live?',
      message: 'The scenario goes live for everyone.',
      cancel: 'Not yet',
      confirm: 'Go live',
    })
    await answerConfirm(page, answer)
    expect(await answers()).toEqual(told)
  }
  await expect(page.getByRole('button', { name: 'User menu' })).toBeEnabled()
  expect(server.changes).toEqual([])
})
