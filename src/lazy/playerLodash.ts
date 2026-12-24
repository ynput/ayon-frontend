// @ynput/ayon-player imports six functions from 'lodash', which is CommonJS: all of lodash
// (~70 KB minified) came with the player. The production build gives it this module instead
// (vite.config.ts). lodash's per-function modules keep the player's code apart from the app's
// lodash-es, so none of it moves into chunks the app loads anyway.
export { default as mean } from 'lodash/mean'
export { default as throttle } from 'lodash/throttle'
export { default as isEqual } from 'lodash/isEqual'
export { default as groupBy } from 'lodash/groupBy'
export { default as orderBy } from 'lodash/orderBy'
export { default as debounce } from 'lodash/debounce'
