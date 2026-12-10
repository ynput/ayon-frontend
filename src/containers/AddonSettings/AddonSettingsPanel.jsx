import { useMemo, useEffect } from 'react'
import { useDispatch } from 'react-redux'

import {
  useGetAddonSettingsSchemaQuery,
  useGetAddonSettingsQuery,
  useGetAddonSettingsOverridesQuery,
} from '@queries/addonSettings'

import SettingsEditor from '@containers/SettingsEditor'
import { useURIContext } from '@shared/context'

const AddonSettingsPanel = ({
  addon,
  localData,
  changedKeys,
  projectName = null,
  searchText,
  filterKeys,
  siteId = null,
  onChange = () => {},
  onLoad = () => {},
  onSetChangedKeys = () => {},
  onSelect = () => {},
  updateAddonSchema = () => {},
  currentSelection = null,
  scrollRequest,
  context,
}) => {
  const dispatch = useDispatch()

  let settingsLevel = 'studio'
  if (projectName && projectName !== '_') {
    settingsLevel = 'project'
    if (siteId && siteId !== '_') {
      settingsLevel = 'site'
    }
  }

  const {
    data: schema,
    isLoading: schemaLoading,
    isSuccess,
    refetch: refetchSchema,
  } = useGetAddonSettingsSchemaQuery({
    addonName: addon.name,
    addonVersion: addon.version,
    variant: addon.variant,
    projectName,
    siteId,
  })

  useMemo(() => {
    if (isSuccess) {
      updateAddonSchema(addon.name, schema)
    }
  }, [addon.name, addon.version, isSuccess])

  const {
    //eslint-disable-next-line no-unused-vars
    data: originalData,
    isLoading: settingsLoading,
    refetch: refetchSettings,
  } = useGetAddonSettingsQuery({
    addonName: addon.name,
    addonVersion: addon.version,
    variant: addon.variant,
    projectName,
    siteId,
  })

  const {
    data: overrides,
    isLoading: overridesLoading,
    refetch: refetchOverrides,
  } = useGetAddonSettingsOverridesQuery({
    addonName: addon.name,
    addonVersion: addon.version,
    variant: addon.variant,
    projectName,
    siteId,
  })

  const reload = async (force = false) => {
    const [, , res] = await Promise.all([
      refetchSchema().unwrap(),
      refetchOverrides().unwrap(),
      refetchSettings().unwrap(),
    ])
    if (force || !localData) {
      onChange(res)
    }
    onLoad(res)
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line no-unused-vars
  }, [addon.name, addon.version, addon.variant, siteId, projectName])

  useEffect(() => {
    if (localData) return
    reload(true)
  }, [localData])

  const breadcrumbs = useMemo(() => {
    if (!currentSelection) return null
    if (currentSelection.addonString !== `${addon.name}@${addon.version}`) return null
    // with several sites open, only the panel of the selected site takes the selection
    if (currentSelection.siteId && currentSelection.siteId !== siteId) return null
    return currentSelection.path
  }, [currentSelection, siteId])

  const { setUri } = useURIContext()

  useEffect(() => {
    // with several addons open, only the one the selection is in names it in the uri
    if (currentSelection?.path && !breadcrumbs) return
    let uri = `ayon+settings://${addon.name}`
    //if (addon.version) uri += `:${addon.version}`
    if (currentSelection?.path) uri += `/${currentSelection.path.join('/')}`
    const params = new URLSearchParams()
    if (projectName) params.set('project', projectName)
    if (siteId && siteId !== '_') params.set('site', siteId)
    const query = params.toString()
    if (query) uri += `?${query}`
    setUri(uri)
  }, [currentSelection, breadcrumbs, addon.name, addon.version])

  useEffect(() => {
    return () => {
      setUri(null)
    }
  }, [])

  const onSetBreadcrumbs = (path) => {
    const fieldId = ['root', ...(path || [])].join('_')
    onSelect({
      addon,
      addonString: `${addon.name}@${addon.version}`,
      path,
      siteId,
      fieldId,
      hasOverride: overrides && overrides[fieldId] ? true : false,
    })
  }

  // Without data the form reports its schema defaults as a change (before the settings load, and
  // while they reload after a save). That is not an edit and must not replace the loaded settings.
  const onEditorChange = (data) => {
    if (localData) onChange(data)
  }

  const editor = useMemo(() => {
    // if (schemaLoading || settingsLoading || overridesLoading) return <>Loading...</>
    // if (!(schema && localData && overrides)) return <>Waiting for data...</>
    return (
      <SettingsEditor
        schema={schema}
        originalData={originalData}
        formData={localData}
        changedKeys={changedKeys}
        overrides={overrides}
        onChange={onEditorChange}
        onSetChangedKeys={onSetChangedKeys}
        onSetBreadcrumbs={onSetBreadcrumbs}
        breadcrumbs={breadcrumbs}
        scrollRequest={scrollRequest}
        level={settingsLevel}
        context={context}
      />
    )
  }, [
    schema,
    localData,
    overrides,
    breadcrumbs,
    scrollRequest,
    schemaLoading,
    settingsLoading,
    overridesLoading,
    searchText,
    filterKeys,
  ])

  // if (schemaLoading || settingsLoading || overridesLoading) {
  //   return `Loading... ${projectName}`
  // }

  // Without data the form shows schema defaults, which are not the settings. Its fields set their
  // own visibility, so the wrapper is transparent and inert rather than hidden.
  const ready = !schemaLoading && !settingsLoading && !overridesLoading && !!localData

  return (
    <div style={{ flexGrow: 0, opacity: ready ? undefined : 0 }} inert={ready ? undefined : ''}>
      {editor}
    </div>
  )
}

export default AddonSettingsPanel
