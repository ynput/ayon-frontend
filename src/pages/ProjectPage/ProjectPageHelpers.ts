// modules rendered by this repo, they don't need to wait for addon remote modules to load
export const BUILT_IN_MODULES = [
  'overview',
  'tasks',
  'browser',
  'products',
  'lists',
  'reviews',
  'workfiles',
]

export const PROJECT_TAB_OWNERS = {
  scheduler: 'planner',
  reports: 'reports',
  reviews: 'review',
} as const
