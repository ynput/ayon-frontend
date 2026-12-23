import { Page, WebSocketRoute } from '@playwright/test'
import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { OverviewPage } from '../pages/OverviewPage'
import { LIVE_UPDATE } from './live'

type Auth = { subscribe: string[]; project?: string }
type Connection = { route: WebSocketRoute; auth: Auth[] }

// The app's main websocket, passed on to the server until a test breaks it.
class MainSocket {
  readonly open = new Set<Connection>()
  // false: the server is down, or restarting
  serverUp = true

  constructor(readonly page: Page) {}

  async route() {
    await this.page.routeWebSocket(
      (url) => url.pathname === '/ws',
      (route) => {
        if (!this.serverUp) return void route.close()
        const server = route.connectToServer()
        const connection: Connection = { route, auth: [] }
        route.onMessage((message) => {
          const auth: Auth = JSON.parse(String(message))
          // thumbnails have a socket of their own to the same address
          if (auth.subscribe.join() !== 'thumbnail.updated') {
            connection.auth.push(auth)
            this.open.add(connection)
          }
          server.send(message)
        })
        server.onMessage((message) => {
          if (this.serverUp) route.send(message)
        })
        route.onClose(() => {
          this.open.delete(connection)
          void server.close()
        })
      },
    )
  }

  send(message: object) {
    this.open.forEach(({ route }) => route.send(JSON.stringify(message)))
  }

  async drop() {
    const dropped = [...this.open]
    this.open.clear()
    await Promise.all(dropped.map(({ route }) => route.close()))
  }

  async expectSubscribed(topic: string, project: string) {
    await expect
      .poll(
        () =>
          [...this.open].map(({ auth }) => {
            const last = auth[auth.length - 1]
            return last.project === project && last.subscribe.some((t) => topic.startsWith(t))
          }),
        { message: `one connection, subscribed to ${topic} events of ${project}`, timeout: 30_000 },
      )
      .toEqual([true])
  }
}

const openOverview = async (page: Page, api: AyonApi, projectName: string) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const socket = new MainSocket(page)
  await socket.route()
  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await expect(overview.cell('sh010', 'status')).toContainText('Not ready')
  await socket.expectSubscribed('entity.folder.status_changed', projectName)
  return { folder, socket, overview }
}

test.describe('websocket connection', () => {
  test('live updates come back after the connection drops', async ({ page, api, projectName }) => {
    const { folder, socket, overview } = await openOverview(page, api, projectName)

    await socket.drop()
    await socket.expectSubscribed('entity.folder.status_changed', projectName)
    await api.updateFolder(projectName, folder.id, { status: 'On hold' })

    await expect(overview.cell('sh010', 'status')).toContainText('On hold', LIVE_UPDATE)
  })

  test('a server restart covers the page until the server is back, then it loads again', async ({
    page,
    api,
    projectName,
  }) => {
    const { folder, socket, overview } = await openOverview(page, api, projectName)
    const restarting = page.getByText('Server restarting...')

    socket.serverUp = false
    socket.send({ topic: 'server.restart_requested' })
    await expect(restarting).toBeVisible()
    await socket.drop()
    // nobody tells the page about this one
    await api.updateFolder(projectName, folder.id, { status: 'On hold' })

    socket.serverUp = true
    await socket.expectSubscribed('entity.folder.status_changed', projectName)
    socket.send({ topic: 'server.started', status: 'finished' })

    await expect(restarting).toBeHidden()
    await expect(overview.cell('sh010', 'status')).toContainText('On hold')
  })
})
