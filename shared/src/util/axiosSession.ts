// What the axios setup (axios.ts) asks the app for, kept free of axios so the app can set it at
// start up without loading axios.
let onUnauthorized: (() => void) | undefined

/** Called when an axios request answers 401 (the host goes back to the login page). */
export const setAxiosUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler
}

export const getAxiosUnauthorizedHandler = () => onUnauthorized
