import { useMemo } from 'react'
import { toast } from 'react-toastify'
import {
  getMarkdownAction,
  type EditorAction,
  type MarkdownAction,
} from '@shared/components/MarkdownEditor'
import { useUpdateEntitiesMutation } from '@shared/api'
import type { UpdateEntitiesArgs, UpdateEntityOperation } from '@shared/api'
import { useScopedStatuses } from '@shared/hooks/useScopedStatuses'
import { useDetailsPanelContext } from '@shared/context/DetailsPanelContext'
import { getRequestErrorString } from '@shared/util'

// entity types whose status can be set from a comment
const STATUS_ENTITY_TYPES = ['folder', 'task', 'version']

interface UseCommentActionsProps {
  // the entities of the feed (details panel entity data)
  entities: any[]
  entityType?: string
  projectName: string
  // no actions, e.g. for guests
  disabled?: boolean
}

/**
 * Actions of a comment, run when it is submitted. They are part of the text, like mentions, e.g.
 * `[Approved](status:Approved)` sets the status of the feed's entities to Approved.
 * - `editorActions`: the actions for the editor (`/` > Change status, or `/approved`)
 * - `runActions`: run the actions of a submitted comment
 */
export const useCommentActions = ({
  entities,
  entityType = '',
  projectName,
  disabled,
}: UseCommentActionsProps) => {
  const { onUpdateEntity } = useDetailsPanelContext()
  const [updateEntities] = useUpdateEntitiesMutation()

  const canSetStatus = !disabled && STATUS_ENTITY_TYPES.includes(entityType) && !!entities.length
  const projectNames = entities.map((entity) => entity.projectName || projectName)
  const statuses = useScopedStatuses(projectNames, [entityType]) ?? []
  // a new array every render, memoize on the content
  const statusesKey = statuses.map((s) => `${s.name}|${s.icon}|${s.color}`).join()
  const currentStatuses = [...new Set(entities.map((entity) => entity.status))]
  const currentStatus = currentStatuses.length === 1 ? currentStatuses[0] : undefined

  const editorActions = useMemo<EditorAction[] | undefined>(() => {
    if (!canSetStatus || !statuses.length) return undefined
    return [
      {
        type: 'status',
        label: 'Change status',
        icon: 'change_circle',
        keywords: ['state', 'approve', 'review'],
        title: 'Change status',
        noun: 'statuses',
        options: statuses.map((status) => ({
          value: status.name,
          label: status.name,
          icon: status.icon,
          color: status.color,
          suffix: status.name === currentStatus ? 'Current' : undefined,
        })),
      },
    ]
  }, [canSetStatus, statusesKey, currentStatus])

  const setStatus = async ({ value }: MarkdownAction) => {
    if (!statuses.some((status) => status.name === value)) {
      toast.warn(`Status "${value}" is not available for this ${entityType}`)
      return
    }
    const type = entityType as UpdateEntitiesArgs['entityType']
    const operations: UpdateEntityOperation[] = entities
      .filter((entity) => entity.status !== value)
      .map((entity) => ({
        id: entity.id,
        projectName: entity.projectName || projectName,
        entityType: type,
        data: { status: value },
        currentAssignees: entity.task?.assignees || [],
        meta: { folderId: entity.folder?.id },
      }))
    if (!operations.length) return
    try {
      await updateEntities({ operations, entityType: type }).unwrap()
      onUpdateEntity?.({ operations, entityType })
    } catch (error) {
      toast.error(`Comment posted, but the status was not changed: ${getRequestErrorString(error)}`)
    }
  }

  /**
   * Run the actions of a submitted comment. One of each type, the last one wins. An edited
   * comment only runs the actions that changed.
   */
  const runActions = async (markdown: string, previousMarkdown?: string | null) => {
    if (!editorActions) return
    const status = getMarkdownAction(markdown, 'status')
    if (!status) return
    if (previousMarkdown && getMarkdownAction(previousMarkdown, 'status')?.value === status.value) {
      return
    }
    await setStatus(status)
  }

  return { editorActions, runActions }
}
