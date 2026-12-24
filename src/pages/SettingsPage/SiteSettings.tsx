import { useState, useEffect } from 'react'
import { isEqual } from 'lodash'
import ayonClient from '@/ayon'
import { EmptyPlaceholder, EmptyPlaceholderFlexWrapper } from '@shared/components'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { toast } from 'react-toastify'
import { Section, Spacer, Panel, Toolbar, ScrollPanel, Button } from '@ynput/ayon-react-components'

import SettingsEditor from '@containers/SettingsEditor'
import SettingsAddonList, { type Addon } from '@containers/AddonSettings/SettingsAddonList'
import SiteList from '@containers/SiteList'

import { useGetSiteSettingsSchemaQuery, useGetSiteSettingsQuery } from '@queries/siteSettings'
import { useSetSiteSettingsMutation } from '@queries/siteSettings'

// the values of an addon's site settings form
type SiteSettingsData = Record<string, unknown>

interface SiteSettingsEditorProps {
  addonName: string
  addonVersion: string
  siteId: string
  // the edited values, null without changes
  onChange: (data: SiteSettingsData | null) => void
}

interface SaveError {
  detail?: string
  errors?: { loc: (string | number)[]; msg: string }[]
}

const SiteSettingsEditor = ({
  addonName,
  addonVersion,
  siteId,
  onChange,
}: SiteSettingsEditorProps) => {
  const [formData, setFormData] = useState<SiteSettingsData | null>(null)

  const { data: schema, isLoading: schemaLoading } = useGetSiteSettingsSchemaQuery({
    addonName,
    addonVersion,
  })

  const { data: originalData, isLoading: settingsLoading } = useGetSiteSettingsQuery({
    addonName,
    addonVersion,
    siteId,
  })

  useEffect(() => {
    if (!originalData) return
    setFormData(originalData)
  }, [originalData])

  // only edits count as changes, so Save stays disabled until something is changed
  useEffect(() => {
    onChange(formData && !isEqual(formData, originalData) ? formData : null)
  }, [formData])

  if (!(schema && originalData)) return 'Loading editor...'
  if (schemaLoading || settingsLoading) {
    return 'Loading...'
  }

  return (
    <SettingsEditor
      schema={{ ...schema, title: `${schema.title} (${siteId})` }}
      formData={formData}
      onChange={setFormData}
    />
  )
}

const SiteSettings = () => {
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([])
  const [selectedSites, setSelectedSites] = useState<string[]>([])
  const [newData, setNewData] = useState<Record<string, SiteSettingsData>>({})
  const [setSiteSettings] = useSetSiteSettingsMutation()

  const saveChanges = async () => {
    for (const key in newData) {
      const [addonName, addonVersion, siteId] = key.split('|')
      const data = newData[key]

      try {
        await setSiteSettings({
          addonName,
          addonVersion,
          siteId,
          data,
        }).unwrap()
      } catch (error: any) {
        const e: SaveError = error.data || error
        toast.error(
          <>
            <strong>Unable to save {addonName} settings</strong>
            <br />
            {!e.errors?.length && e.detail}
            {!!e.errors?.length && (
              <ul>
                {e.errors.map((error, i) => (
                  <li key={i}>
                    {error.loc.join('/')}: {error.msg}
                  </li>
                ))}
              </ul>
            )}
          </>,
        )
        return
      }
    }
    toast.success('Site settings saved')
    setNewData({})
  }

  const onChange = (
    addonName: string,
    addonVersion: string,
    siteId: string,
    data: SiteSettingsData | null,
  ) => {
    const key = `${addonName}|${addonVersion}|${siteId}|_`
    setNewData((newData) => {
      if (data) newData[key] = data
      else delete newData[key]
      return { ...newData }
    })
  }

  return (
    <main style={{ flexDirection: 'row', flexGrow: 1 }}>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        stateKey="site-settings-splitter"
        stateStorage="local"
      >
        <SplitterPanel size={22} style={{ display: 'flex', minWidth: 200, maxWidth: 600 }}>
          <Section>
            <SettingsAddonList
              selectedAddons={selectedAddons}
              setSelectedAddons={setSelectedAddons}
              siteSettings={true}
            />
            <SiteList
              value={selectedSites}
              onChange={setSelectedSites}
              style={{ maxHeight: 300 }}
              multiselect={true}
            />
          </Section>
        </SplitterPanel>
        <SplitterPanel size={78} style={{ display: 'flex', minWidth: 400 }}>
          <Section>
            <Toolbar>
              <Spacer />
              <Button
                label="Save changes"
                icon="check"
                onClick={() => saveChanges()}
                disabled={!Object.keys(newData).length}
              />
            </Toolbar>

            {(selectedSites.length && selectedAddons.length && (
              <ScrollPanel style={{ flexGrow: 1 }}>
                {selectedAddons.map((addon) => {
                  return selectedSites.map((siteId) => {
                    return (
                      <Panel
                        key={`${addon.name}|${addon.version}|${siteId}`}
                        style={{ flexGrow: 0 }}
                        className="transparent nopad"
                      >
                        <SiteSettingsEditor
                          addonName={addon.name}
                          addonVersion={addon.version}
                          siteId={siteId}
                          onChange={(data) => onChange(addon.name, addon.version, siteId, data)}
                        />
                      </Panel>
                    )
                  })
                })}
              </ScrollPanel>
            )) || (
              <EmptyPlaceholderFlexWrapper>
                {!ayonClient.settings.sites?.length ? (
                  <EmptyPlaceholder
                    className="muted"
                    icon="computer"
                    message="Site settings become available once a launcher registers a site"
                  />
                ) : selectedSites.length ? (
                  <EmptyPlaceholder
                    icon="settings"
                    message="Select an addon to edit its settings"
                  />
                ) : (
                  <EmptyPlaceholder icon="computer" message="Select a site to edit its settings" />
                )}
              </EmptyPlaceholderFlexWrapper>
            )}
          </Section>
        </SplitterPanel>
      </Splitter>
    </main>
  )
}

export default SiteSettings
