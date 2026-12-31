import { useMemo } from 'react'
import {
  ActionContext,
  useGetActionsFromContextQuery,
  useListBundlesQuery,
  type BaseActionManifest,
} from '@shared/api'
import { getCurrentPlatform } from '@shared/util'
import type { BundleMode } from '@shared/util/getBundleMode'
import { useGlobalContext } from '@shared/context'

export interface ActionsTarget {
  entities: { id: string; projectName: string; entitySubType?: string }[]
  entityType: ActionContext['entityType']
  entitySubTypes?: string[]
  // the project's own actions, instead of the entities' ones
  projectActionsProjectName?: string
}

const NO_ACTIONS: BaseActionManifest[] = []

/** The actions addons offer for the entities, loaded when this mounts. */
export const useAvailableActions = ({
  entities,
  entityType,
  entitySubTypes,
  projectActionsProjectName,
  bundleMode,
}: ActionsTarget & { bundleMode: BundleMode }) => {
  const { user } = useGlobalContext()

  const context: ActionContext | null = useMemo(() => {
    // lets addons tailor actions to the client platform
    const currentPlatform = getCurrentPlatform()
    const platform = currentPlatform === 'other' ? undefined : currentPlatform

    if (projectActionsProjectName) {
      return {
        entityType: 'project',
        projectName: projectActionsProjectName,
        clientType: 'web',
        platform,
      }
    }
    if (!entities.length) return null
    if (!entities[0].projectName) return null

    // get a list of unique entity subtypes from loaded data
    const entitySubtypesLoaded = entities
      .filter((entity) => entity.entitySubType)
      .map((entity) => entity.entitySubType as string)
      .filter((value, index, self) => self.indexOf(value) === index && value)

    // try and use the passed in entitySubTypes, if not use the loaded ones
    const entitySubTypesToUse = entitySubTypes?.length ? entitySubTypes : entitySubtypesLoaded

    // all types except version/representation/workfile should have subtypes
    if (
      !entitySubTypesToUse?.length &&
      entityType !== 'version' &&
      entityType !== 'representation' &&
      entityType !== 'workfile'
    ) {
      console.warn('No entity subtypes found')
      return null
    }

    return {
      projectName: entities[0].projectName,
      entityType: entityType,
      entityIds: entities.map((entity) => entity.id),
      entitySubtypes: entitySubTypesToUse,
      clientType: 'web',
      platform,
    }
  }, [entities, entityType, entitySubTypes, projectActionsProjectName])

  // we must get the developers current dev bundle name
  const { data: bundlesData, isFetching: isFetchingBundles } = useListBundlesQuery(
    { archived: false },
    { skip: bundleMode !== 'developer' },
  )
  const bundles = bundlesData?.bundles || []
  // find isDev bundles and then match current username to activeUser, if not found then use the first isDev bundle
  const myDevBundleName = useMemo(() => {
    if (!bundles?.length) return null
    if (bundleMode !== 'developer') return null
    const devBundles = bundles.filter((bundle) => bundle.isDev)
    if (!devBundles.length) return null
    const myDevBundle = devBundles.find((bundle) => bundle.activeUser === user?.name)
    return myDevBundle?.name || devBundles[0].name
  }, [bundles, bundleMode, user?.name])
  const actionsVariant = useMemo(() => {
    if (bundleMode === 'developer') {
      return myDevBundleName || 'developer'
    }
    return bundleMode
  }, [bundleMode, myDevBundleName])

  const {
    // `data` has the previous entities' actions until the next ones are there, also after an error
    data,
    currentData,
    isFetching: isFetchingActions,
    isError,
  } = useGetActionsFromContextQuery(
    {
      mode: 'simple',
      variant: actionsVariant,
      actionContext: context as ActionContext,
    },
    { skip: !context },
  )

  return {
    context,
    // the previous ones while loading (see isFetchingActions), so buttons made of them, like the clip
    // chips of the Review addon, don't lose their icon in between
    actions: (isFetchingActions ? data : currentData)?.actions || NO_ACTIONS,
    actionsVariant,
    isFetchingActions,
    isFetchingBundles,
    isError,
  }
}
