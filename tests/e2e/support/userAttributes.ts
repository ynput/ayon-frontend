import { AyonApi } from './api'

type UserAttribute = {
  name: string
  title: string
  type: string
  enumResolver?: string
  enum?: { value: string; label: string }[]
}

/** Runs `test` on a server with these attributes of users, and removes them again */
export const withUserAttributes = async (
  api: AyonApi,
  attributes: UserAttribute[],
  test: () => Promise<void>,
) => {
  try {
    for (const { name, ...data } of attributes) {
      await api.put(`/api/attributes/${name}`, { position: 1000, scope: ['user'], data })
    }
    await test()
  } finally {
    // the test can have deleted some
    const { attributes: existing } = await api.get('/api/attributes')
    for (const { name } of attributes) {
      if (existing.some((attribute: any) => attribute.name === name)) {
        await api.delete(`/api/attributes/${name}`)
      }
    }
  }
}
