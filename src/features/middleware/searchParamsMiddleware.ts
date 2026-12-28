import type { Middleware } from '@reduxjs/toolkit'

export interface SearchParamField {
  // the key of the action's payload
  state: string
  // the search param it is kept in
  key: string
  // instead of the payload's
  value?: unknown
}

// Keeps state in the url: an action whose type is in `types` writes the listed fields of its
// payload to their search params, and removes the param of an empty one.
const searchParamsMiddleware =
  (types: Record<string, SearchParamField[]>): Middleware =>
  () =>
  (next) =>
  (action: any) => {
    const matchedType = types[action.type]

    if (matchedType) {
      const urlParams = new URLSearchParams(window.location.search)
      matchedType.forEach(({ state, key, value }) => {
        if (!state || !key) return

        const newValue: unknown = value !== undefined ? value : action.payload?.[state]
        if (newValue === undefined) return

        urlParams.delete(key)
        if (Array.isArray(newValue)) newValue.forEach((val) => urlParams.append(key, val))
        else if (newValue === true) urlParams.set(key, 'true')
        else if (typeof newValue === 'string' && newValue) urlParams.set(key, newValue)
      })

      const paramsString = urlParams.toString()
      const newUrl = paramsString
        ? `${window.location.pathname}?${paramsString}`
        : window.location.pathname
      window.history.replaceState({}, '', newUrl)
    }

    return next(action)
  }
export default searchParamsMiddleware
