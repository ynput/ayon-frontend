import { expect, test } from '@playwright/test'
import { downloadActionFile, openActionUrl } from '../../shared/src/util/openActionUrl'

test('outside AYON, an action opens its pages and files on the server', () => {
  const opened: string[] = []
  const host = { serverUrl: 'https://studio.ayon.app', openUrl: (url: string) => opened.push(url) }

  openActionUrl('/projects/demo/reviews?review=1', false, host)
  openActionUrl('https://example.com/ticket/1', true, host)
  downloadActionFile('/api/addons/demo/1.0.0/report.csv', host)

  expect(opened).toEqual([
    'https://studio.ayon.app/projects/demo/reviews?review=1',
    'https://example.com/ticket/1',
    'https://studio.ayon.app/api/addons/demo/1.0.0/report.csv',
  ])
})
