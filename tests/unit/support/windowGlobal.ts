// Like browserGlobals, for modules that also use window as the global object, as in a page
// (shared/src/util/pubsub.ts stores PubSub on window and reads the global PubSub), and for
// requests sent through the api's client (it reads the token from localStorage).
const storage = new Map<string, string>()
Object.assign(globalThis, {
  window: globalThis,
  location: { origin: 'http://localhost' },
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
  },
})

// the client requests relative urls, which only a page resolves
const NodeRequest = globalThis.Request
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === 'string' ? new URL(input, 'http://localhost') : input, init)
  }
} as typeof Request
