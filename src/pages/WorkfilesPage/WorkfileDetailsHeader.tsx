// Thumbnail, name and tags of a workfile, its web actions and, when the project has statuses for
// workfiles, its status. On the layout of the details panel's header.
import clsx from 'clsx'
import { toast } from 'react-toastify'
import { getTextColor } from '@ynput/ayon-react-components'
import type { Assignees, WorkfileModel } from '@shared/api'
import { UserImage, ValuePill } from '@shared/components'
import { StackedThumbnails } from '@shared/components/Thumbnail/StackedThumbnails'
import { Actions } from '@shared/containers/Actions'
import * as Header from '@shared/containers/DetailsPanel/components/DetailsPanelHeader/DetailsPanelHeader.styled'
import { useDetailsPanelContext, useProjectContext } from '@shared/context'
import { getEntityTypeIcon, getRequestErrorString } from '@shared/util'
import { useUpdateWorkfileMutation } from '@queries/workfiles/updateWorkfile'
import { HeaderLines, Name, StatusSlot, Tags } from './WorkfileDetailsPanel.styled'

interface WorkfileDetailsHeaderProps {
  projectName: string
  workfileId: string
  workfile?: WorkfileModel
  name: string
  users: Assignees
  isLoading: boolean
  // undefined: every field
  writableFields?: string[]
}

const WorkfileDetailsHeader = ({
  projectName,
  workfileId,
  workfile,
  name,
  users,
  isLoading,
  writableFields,
}: WorkfileDetailsHeaderProps) => {
  const { statuses: projectStatuses = [], tags: projectTags = [] } = useProjectContext()
  const { useSearchParams, useNavigate, bundleMode } = useDetailsPanelContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const [updateWorkfile] = useUpdateWorkfileMutation()

  const statuses = projectStatuses.filter((status) => status.scope?.includes('workfile'))
  const status = statuses.find((status) => status.name === workfile?.status)
  const canEditStatus = !writableFields || writableFields.includes('status')

  const handleStatusChange = async (value: string) => {
    try {
      await updateWorkfile({ projectName, workfileId, patch: { status: value } }).unwrap()
    } catch (error) {
      toast.error(getRequestErrorString(error) || 'Error updating the status')
    }
  }

  const author = users.find((user) => user.name === workfile?.createdBy)

  return (
    <Header.Grid>
      {/* a line of its own: workfile names are long */}
      <Name>{name || 'loading...'}</Name>
      <Header.Header className={clsx('titles', { loading: isLoading }, 'no-shimmer')}>
        <StackedThumbnails
          isLoading={isLoading}
          shimmer={isLoading}
          thumbnails={[
            {
              id: workfileId,
              type: 'workfile',
              icon: getEntityTypeIcon('workfile'),
              projectName,
              thumbnailHash: workfile?.thumbnailId ?? undefined,
            },
          ]}
        />
        <HeaderLines className={clsx({ loading: isLoading })}>
          <div className="sub-title">
            <span className="entity-type">Workfile{!!workfile?.tags?.length && ' ·'}</span>
            {!!workfile?.tags?.length && (
              <Tags>
                {workfile.tags.map((tag) => (
                  <ValuePill
                    key={tag}
                    variant="tinted"
                    label={tag}
                    color={projectTags.find(({ name }) => name === tag)?.color}
                  />
                ))}
              </Tags>
            )}
          </div>
          {workfile?.createdBy && (
            <div className="sub-title">
              <UserImage
                name={workfile.createdBy}
                fullName={author?.fullName || undefined}
                imageKey={author?.updatedAt as string | undefined}
                size={20}
              />
              <h3>{author?.fullName || workfile.createdBy}</h3>
            </div>
          )}
        </HeaderLines>
      </Header.Header>
      <Actions
        entities={workfile ? [{ id: workfileId, projectName }] : []}
        entityType="workfile"
        isLoadingEntity={isLoading}
        searchParams={searchParams}
        bundleMode={bundleMode}
        onSetSearchParams={setSearchParams}
        onNavigate={navigate}
      />
      {statuses.length > 0 && workfile && (
        <StatusSlot>
          <Header.StatusSelect
            value={workfile.status ? [workfile.status] : []}
            options={statuses}
            disableOpen={!canEditStatus}
            invert
            align="right"
            style={{ maxWidth: 'unset' }}
            onChange={(value) => handleStatusChange(String(value))}
            $textColor={getTextColor(status?.color || '#000')}
          />
        </StatusSlot>
      )}
    </Header.Grid>
  )
}

export default WorkfileDetailsHeader
