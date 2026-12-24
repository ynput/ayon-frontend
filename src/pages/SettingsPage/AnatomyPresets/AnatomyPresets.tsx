import { useEffect, useState, useMemo } from 'react'

import { copyToClipboard } from '@shared/util'
import type { Anatomy, AnatomyPresetListItem } from '@shared/api'
import { usePaste } from '@context'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'

import { toast } from 'react-toastify'

import PresetNameDialog from './PresetNameDialog'

import {
  Spacer,
  Button,
  Section,
  Toolbar,
  ScrollPanel,
  SaveButton,
} from '@ynput/ayon-react-components'

import { useGetAnatomyPresetsQuery } from '@queries/anatomy/getAnatomy'
import PresetList from './PresetList'
import AnatomyEditor from '@containers/AnatomyEditor'
import {
  useDeleteAnatomyPresetMutation,
  useUpdateAnatomyPresetMutation,
  useRenameAnatomyPresetMutation,
  useSetPrimaryPresetMutation,
} from '@queries/anatomy/updateAnatomy'
import { confirmDelete } from '@shared/util'

// stable while the presets load
const NO_PRESETS: AnatomyPresetListItem[] = []

interface NameDialogConfig {
  isOpen: boolean
  title: string
  placeholder: string
  initialValue: string
  onSubmit: (name: string) => void
}

const AnatomyPresets = () => {
  const [formData, setFormData] = useState<Anatomy | null>(null)
  const [selectedPreset, setSelectedPreset] = useState('_')

  const [isChanged, setIsChanged] = useState(false)

  const { requestPaste } = usePaste()

  const [dialogConfig, setDialogConfig] = useState<NameDialogConfig>({
    isOpen: false,
    title: '',
    placeholder: '',
    initialValue: '',
    onSubmit: () => {},
  })

  //
  // Hooks
  //

  // get presets lists data
  const { data, isLoading } = useGetAnatomyPresetsQuery(undefined)
  const presetList: AnatomyPresetListItem[] = data || NO_PRESETS

  useEffect(() => {
    // preselect primary preset if there is one
    // otherwise select default preset
    if (isLoading) return
    const primaryPreset = presetList.find((p) => p.primary)
    if (primaryPreset) {
      setSelectedPreset(primaryPreset.name)
    } else {
      setSelectedPreset('_')
    }
  }, [presetList.length])

  const isSelectedPrimary = useMemo(() => {
    // the built-in default is not in the list, it is primary when no preset is
    if (selectedPreset === '_') return presetList.every((p) => !p.primary)
    // find preset in list
    const preset = presetList.find((p) => p.name === selectedPreset)
    return preset && preset.primary
  }, [selectedPreset, presetList])

  //
  // Actions
  //

  // RTK Query updateAnatomy.js mutations
  const [updatePreset, { isLoading: isUpdating }] = useUpdateAnatomyPresetMutation()
  const [deletePreset] = useDeleteAnatomyPresetMutation()
  const [renamePreset] = useRenameAnatomyPresetMutation()
  const [updatePrimaryPreset] = useSetPrimaryPresetMutation()

  // SAVE PRESET
  const savePreset = (presetName: string) => {
    // the editor fills the form as soon as the preset has loaded
    if (!formData) return
    updatePreset({ presetName, anatomy: formData })
      .unwrap()
      .then(() => {
        setSelectedPreset(presetName)
        toast.info(`Preset ${presetName} saved`)
      })
      .catch((err) => {
        toast.error(err.message)
      })
  }

  // DELETE PRESET
  const handleDeletePreset = (presetName: string, isPrimary?: boolean) => {
    confirmDelete({
      label: `Preset: ${presetName}`,
      accept: async () => {
        await deletePreset({ presetName }).unwrap()
        if (isPrimary) {
          setSelectedPreset('_')
        }
      },
    })
  }

  // SET PRIMARY PRESET
  const setPrimaryPreset = (presetName = '_') => {
    // if name is not provided, set primary preset to "_"
    // this is used to unset the primary preset
    updatePrimaryPreset({ presetName })
      .unwrap()
      .then(() => {
        if (presetName !== '_') {
          toast.info(`Preset ${presetName} set as primary`)
        } else {
          toast.info(`Preset set to built in default`)
        }
      })
      .catch((err) => {
        toast.error(err.message)
      })
  }

  const onPasteAnatomy = async () => {
    const pastedContent = await requestPaste()
    if (!pastedContent) {
      toast.error('No content to paste')
      return
    }
    let value
    try {
      value = JSON.parse(pastedContent)
    } catch {
      toast.error('Invalid JSON')
      return
    }
    setFormData(value)
    setIsChanged(true)
  }

  //
  // Dialog name dialog
  //

  const openCreatePresetDialog = () => {
    setDialogConfig({
      isOpen: true,
      title: 'Create new preset',
      placeholder: 'Preset name',
      initialValue: '',
      onSubmit: (name) => {
        savePreset(name)
      },
    })
  }

  const openRenamePresetDialog = (currentName: string) => {
    setDialogConfig({
      isOpen: true,
      title: 'Rename preset',
      placeholder: 'New preset name',
      initialValue: currentName,
      onSubmit: (newName) => {
        renamePreset({ presetName: currentName, renamePresetModel: { name: newName } })
          .unwrap()
          .then(() => {
            setSelectedPreset(newName)
            toast.info(`Preset renamed to ${newName}`)
          })
          .catch(() => {
            toast.error('Unable to rename preset')
          })
      },
    })
  }

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, isOpen: false }))
  }

  //
  // Render
  //

  return (
    <main>
      <PresetNameDialog
        isOpen={dialogConfig.isOpen}
        title={dialogConfig.title}
        placeholder={dialogConfig.placeholder}
        initialValue={dialogConfig.initialValue}
        onSubmit={(value: string) => {
          dialogConfig.onSubmit(value)
          closeDialog()
        }}
        onClose={closeDialog}
      />

      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        stateKey="anatomy-presets-splitter"
        stateStorage="local"
      >
        <SplitterPanel size={22} style={{ display: 'flex', minWidth: 200, maxWidth: 600 }}>
          <Section>
            <PresetList
              selectedPreset={selectedPreset}
              setSelectedPreset={setSelectedPreset}
              onSetPrimary={setPrimaryPreset}
              onDelete={handleDeletePreset}
              onRename={(name: string) => openRenamePresetDialog(name)}
              isLoading={isLoading}
              presetList={presetList}
            />
          </Section>
        </SplitterPanel>
        <SplitterPanel size={78} style={{ display: 'flex', minWidth: 400 }}>
          <Section>
            <Toolbar>
              <Button
                label="Copy anatomy"
                icon="content_copy"
                onClick={() => {
                  copyToClipboard(JSON.stringify(formData, null, 2))
                }}
              />
              <Button label="Paste anatomy" icon="content_paste" onClick={onPasteAnatomy} />

              <Spacer />
              <Button
                label="Set as primary"
                icon="flag"
                disabled={isSelectedPrimary}
                onClick={() => setPrimaryPreset(selectedPreset)}
              />
              <Button
                label="Delete preset"
                icon="delete"
                disabled={selectedPreset === '_'}
                onClick={() => handleDeletePreset(selectedPreset, isSelectedPrimary)}
              />
              <Button
                label="Save as a new preset"
                icon="add"
                onClick={openCreatePresetDialog}
                variant={selectedPreset === '_' ? 'filled' : 'surface'}
              />

              <SaveButton
                label="Save current preset"
                saving={isUpdating}
                active={isChanged && selectedPreset !== '_'}
                onClick={() => savePreset(selectedPreset)}
                variant={selectedPreset === '_' ? 'surface' : 'filled'}
              />
            </Toolbar>

            <ScrollPanel style={{ flexGrow: 1 }}>
              <AnatomyEditor
                formData={formData}
                setFormData={setFormData}
                preset={selectedPreset}
                projectName={undefined}
                savedAt={undefined}
                setIsChanged={setIsChanged}
              />
            </ScrollPanel>
          </Section>
        </SplitterPanel>
      </Splitter>
    </main>
  )
}

export default AnatomyPresets
