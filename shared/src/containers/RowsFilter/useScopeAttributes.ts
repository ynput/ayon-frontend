import { useContext, useMemo } from 'react'
import { useGlobalContext } from '@shared/context'
import { ProjectDataContext } from '@shared/containers/ProjectTreeTable/context/project-data'
import type { AttributeModel } from '@shared/api'

/** The attributes of an entity type that the user can read (in the project, on a project's page) */
export const useScopeAttributes = (
  scope: NonNullable<AttributeModel['scope']>[number],
): AttributeModel[] => {
  const { attributes: globalAttributes } = useGlobalContext()
  const attributes = useContext(ProjectDataContext)?.attribFields ?? globalAttributes

  return useMemo(
    () => attributes.filter((attribute) => attribute.scope?.includes(scope)),
    [attributes, scope],
  )
}
