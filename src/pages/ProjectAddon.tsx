import { useRef, useMemo, useEffect, useState } from 'react'
import { Section, Button, Dialog } from '@ynput/ayon-react-components'
import styled from 'styled-components'

import { useAppSelector } from '@state/store'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { useSlicerSplitter } from '@shared/containers/Slicer'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import FolderSlicer from '@containers/FolderSlicer'
import FolderDetailsPanel from '@containers/FolderDetailsPanel'
import TaskList from '@containers/TaskList'
import useAddonContextResend from '@hooks/useAddonContextResend'
import LoadingPage from './LoadingPage'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'

const AddonWrapper = styled.iframe`
  flex-grow: 1;
  background: 'transparent';
  border: 0;
  overflow: auto;

  /* a drag of a splitter goes on over the addon */
  .resizing & {
    pointer-events: none;
  }
`

// the slicer fills it and scrolls inside
const PickerFolders = styled.div`
  display: flex;
  flex: 1;
  min-width: 250px;
  height: 500px;
`

declare global {
  interface Window {
    // addons call it on their parent window
    modalRequest?: (requestType: RequestType, callback: PickerCallback) => void
  }
}

type RequestType = 'taskPicker' | 'folderPicker'
// the picked id, a list of ids with `multiple`, or null when the picker is closed
type PickerCallback = (value: string | string[] | null) => void

interface PickerProps {
  callback: PickerCallback
  multiple?: boolean
}

const TaskPicker = ({ callback, multiple }: PickerProps) => {
  const focusedTasks = useAppSelector((state) => state.context.focused.tasks)

  const errorMessage = useMemo(() => {
    if (multiple && !focusedTasks.length) return 'Please select at least one task'
    if (!multiple && focusedTasks.length !== 1) return 'Please select exactly one task'
  }, [focusedTasks])

  const footer = useMemo(() => {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={{ color: 'red' }}>{errorMessage}</span>
        <Button
          label="Select"
          icon="library_add_check"
          disabled={!focusedTasks.length}
          onClick={() => callback(multiple ? focusedTasks : focusedTasks[0])}
        />
      </div>
    )
  }, [errorMessage, focusedTasks])

  return (
    <Dialog
      header="Select task"
      size="lg"
      footer={footer}
      isOpen={true}
      onClose={() => callback(null)}
    >
      <div style={{ display: 'flex', flexDirection: 'row', height: 500, gap: 12 }}>
        <PickerFolders>
          <FolderSlicer />
        </PickerFolders>
        <TaskList style={{ flex: 0.75, minWidth: 250 }} />
      </div>
    </Dialog>
  )
}

const FolderPicker = ({ callback, multiple }: PickerProps) => {
  const focusedFolders = useAppSelector((state) => state.context.focused.folders)

  const errorMessage = useMemo(() => {
    if (multiple && !focusedFolders.length) return 'Please select at least one folder'
  }, [focusedFolders])

  const footer = useMemo(() => {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={{ color: 'red' }}>{errorMessage}</span>
        <Button
          label="Select"
          icon="library_add_check"
          disabled={!focusedFolders.length}
          onClick={() => callback(multiple ? focusedFolders : focusedFolders[0])}
        />
      </div>
    )
  }, [errorMessage, focusedFolders])

  return (
    <Dialog
      header="Select folder"
      size="lg"
      footer={footer}
      isOpen={true}
      onClose={() => callback(null)}
      style={{ maxHeight: 'unset' }}
    >
      <PickerFolders>
        <FolderSlicer />
      </PickerFolders>
    </Dialog>
  )
}

interface RequestModalProps extends Partial<PickerProps> {
  onClose: () => void
  requestType?: RequestType
}

const RequestModal = ({
  onClose,
  callback = () => {},
  requestType,
  ...props
}: RequestModalProps) => {
  const onSubmit: PickerCallback = (value) => {
    callback(value)
    onClose()
  }

  if (requestType === 'taskPicker') {
    return <TaskPicker {...props} callback={onSubmit} />
  }
  if (requestType === 'folderPicker') {
    return <FolderPicker {...props} callback={onSubmit} />
  }
  return null
}

interface ProjectAddonProps {
  addonName?: string
  addonVersion: string
  sidebar?: string
  addonTitle?: string
}

const ProjectAddon = ({ addonName, addonVersion, sidebar, addonTitle }: ProjectAddonProps) => {
  const addonRef = useRef<HTMLIFrameElement>(null)
  const [loading, setLoading] = useState(true)
  const [requestModal, setRequestModal] = useState<
    { callback: PickerCallback; requestType: RequestType } | undefined
  >()
  const [slicerSize, handleResizeEnd] = useSlicerSplitter()

  const context = useAppSelector((state) => state.context)
  const projectName = useAppSelector((state) => state.project.name)
  const userName = useAppSelector((state) => state.user.name)
  const focusedFolders = context.focused.folders
  const addonUrl = `${window.location.origin}/addons/${addonName}/${addonVersion}/frontend`

  // Modals are used to display unified interface for
  // picking entities and other tasks from the addon

  const modalRequest = (requestType: RequestType, callback: PickerCallback) => {
    setRequestModal({ callback, requestType })
  }

  //Switching between addons didn't update the loading state which affects the rest of the logic
  useEffect(() => {
    setLoading(true)
  }, [addonUrl])

  useEffect(() => {
    window.modalRequest = modalRequest
    return () => {
      window.modalRequest = undefined
    }
  }, [])

  // Push context to addon
  // This is done on every context change.
  // Context contains information on the current project, focused folders, logged in user etc.

  const pushContext = () => {
    const addonWnd = addonRef.current?.contentWindow
    addonWnd?.postMessage({
      scope: 'project',
      accessToken: localStorage.getItem('accessToken'),
      context: {
        ...context,
        projectName, //deprecated i guess
      },
      userName,
      projectName,
      addonName,
      addonVersion,
    })
  }

  // Push context on addon load and on every context change
  useEffect(() => {
    if (loading) {
      return
    }
    pushContext()
  }, [focusedFolders])

  // Push context to addon whenever explicitly requested
  useAddonContextResend(pushContext)

  const onAddonLoad = () => {
    setLoading(false)
    setTimeout(() => pushContext(), 20)
  }

  // Generate title for the project addon
  const pageTitle = `${addonTitle || addonName || 'Addon'} • ${projectName}`

  const addonFrame = (
    <Section style={{ height: '100%' }}>
      <RequestModal {...requestModal} onClose={() => setRequestModal(undefined)} />
      {loading && (
        <div style={{ position: 'absolute', inset: 0 }}>
          <LoadingPage style={{ position: 'absolute' }} />
        </div>
      )}
      <AddonWrapper
        style={{ opacity: loading ? 0 : 1 }}
        src={`${addonUrl}/?id=${window.senderId}`}
        ref={addonRef}
        onLoad={onAddonLoad}
      />
    </Section>
  )

  return (
    <main>
      <DocumentTitle title={pageTitle} />
      {/* the addon decides whether it has the sidebar */}
      {sidebar === 'hierarchy' ? (
        <Splitter
          layout="horizontal"
          style={{ width: '100%', height: '100%' }}
          onResizeEnd={handleResizeEnd}
        >
          <SplitterPanel size={slicerSize[0]} style={{ overflow: 'hidden' }}>
            <Section wrap>
              {/* a picker has the same slicer, over this one */}
              {!requestModal && <FolderSlicer />}
            </Section>
          </SplitterPanel>
          <SplitterPanel size={slicerSize[1]} style={{ overflow: 'hidden' }}>
            <DetailsPanelSplitter
              layout="horizontal"
              stateKey="project-addon-splitter-details"
              stateStorage="local"
              style={{ width: '100%', height: '100%' }}
            >
              <SplitterPanel size={70} style={{ overflow: 'hidden' }}>
                {addonFrame}
              </SplitterPanel>
              <SplitterPanel size={30} className="details" style={{ zIndex: 300, minWidth: 300 }}>
                <FolderDetailsPanel />
              </SplitterPanel>
            </DetailsPanelSplitter>
          </SplitterPanel>
        </Splitter>
      ) : (
        addonFrame
      )}
    </main>
  )
}

export default ProjectAddon
