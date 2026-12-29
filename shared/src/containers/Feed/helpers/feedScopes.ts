import { uniqBy } from 'lodash'

export type FeedScope = 'version' | 'product' | 'folder' | 'task'

type ScopeEntity = { id: string; projectName: string }

/** versions with the entities they belong to, as useGetEntitiesDetailsPanelQuery returns them */
type VersionEntity = {
  id: string
  product?: { id?: string } | null
  folder?: { id?: string } | null
  task?: { id?: string } | null
}

/** What the versions belong to, by scope: several versions of one folder give it once. */
export const getScopeEntities = (versions: VersionEntity[], projectName: string) => {
  const parents = (key: 'product' | 'folder' | 'task'): ScopeEntity[] =>
    uniqBy(
      versions.flatMap((v) => (v[key]?.id ? [{ id: v[key].id, projectName }] : [])),
      'id',
    )
  return { product: parents('product'), folder: parents('folder'), task: parents('task') }
}
