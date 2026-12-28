import type { ComponentType } from 'react'
import { lazyComponent } from '@shared/util/lazyComponent'

/** A module's component `name` as addons get it: its code downloads when it first renders. */
export const lazyExport = <M, K extends keyof M>(load: () => Promise<M>, name: K) =>
  lazyComponent(() => load().then((module) => module[name] as ComponentType<object>)) as M[K]
