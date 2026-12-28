// @ynput/ayon-player imports six functions from 'lodash', which is CommonJS: all of lodash
// (~70 KB minified) came with the player. The production build gives it this module instead
// (vite.config.ts), whose own import becomes lodash-es, like all of ours.
export { mean, throttle, isEqual, groupBy, orderBy, debounce } from 'lodash'
