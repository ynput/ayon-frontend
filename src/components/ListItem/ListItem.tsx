import { forwardRef, type HTMLAttributes, type MouseEvent } from 'react'
import * as Styled from './ListItem.styled'
import { Icon } from '@ynput/ayon-react-components'
import { EnumCellValue } from '@shared/containers/ProjectTreeTable/widgets/EnumCellValue'
import { getDueDate } from '@shared/util/dueDate'
import clsx from 'clsx'
import type { EnumItem } from '@shared/api'
import type { TransformedKanbanTask } from '@pages/UserDashboardPage/UserDashboardTasks/transformKanbanTasks'
import type { $Any } from '@types'

interface ListItemProps extends Omit<HTMLAttributes<HTMLLIElement>, 'onClick'> {
  task?: TransformedKanbanTask & $Any
  /** the row that says there are no tasks */
  none?: boolean
  isLast?: boolean
  isFirst?: boolean
  selected?: boolean
  selectedLength?: number
  statusesOptions?: $Any[]
  disabledStatuses?: string[]
  disabledProjectUsers?: string[]
  /** without an event when a dropdown of the row opens */
  onClick?: (event?: MouseEvent<HTMLLIElement>) => void
  onUpdate?: (field: string, value: $Any) => void
  allUsers?: $Any[]
  priorities?: $Any[]
  minWidths?: { folder?: number; task?: number }
  inView?: boolean
}

const ListItem = forwardRef<HTMLLIElement, ListItemProps>(
  (
    {
      task = {} as TransformedKanbanTask & $Any,
      none,
      isLast,
      isFirst,
      selected,
      selectedLength,
      statusesOptions,
      disabledStatuses,
      disabledProjectUsers,
      onClick,
      onUpdate,
      allUsers = [],
      priorities = [],
      className,
      minWidths = {},
      inView,
      ...props
    },
    ref,
  ) => {
    if (task.isLoading) {
      return <Styled.Item className="loading"></Styled.Item>
    }

    if (!inView) {
      return <Styled.Item ref={ref} tabIndex={0} id={task.id} className="placeholder"></Styled.Item>
    }

    if (none) return <Styled.Item className="none">No tasks found</Styled.Item>

    // path but with last /folderName removed
    const hoverPath = `${task.projectName}/${task.folderPath.split('/').slice(0, -1).join('/')}`

    const tags = task.tagsInfo || []

    const dueDate = getDueDate(task.dueDate)

    // opening a dropdown of the row selects it
    const onOpen = selected ? undefined : () => onClick?.()

    const listItemClass = clsx(className, {
      selected: selected,
      last: isLast,
      first: isFirst,
    })

    return (
      <Styled.Item
        className={listItemClass}
        tabIndex={0}
        id={task.id}
        onClick={onClick}
        ref={ref}
        {...props}
      >
        <Styled.ItemStatus
          value={task.status}
          options={statusesOptions}
          disabledValues={disabledStatuses}
          size="icon"
          onOpen={onOpen}
          multipleSelected={selectedLength}
          onChange={(v: string) => onUpdate?.('status', v)}
        />

        <Styled.ItemThumbnail
          projectName=""
          entityType=""
          entityId=""
          src={task.thumbnailUrl}
          filmstripUrl={task.filmstripUrl}
          icon={task.taskIcon}
        />

        {/* FOLDER LABEL */}
        <Styled.Folder className="folder" style={{ minWidth: minWidths.folder }}>
          {task.folderLabel || task.folderName}
        </Styled.Folder>

        {/* TASK ICON AND LABEL */}
        <Styled.Task className="task" style={{ minWidth: minWidths.task }}>
          <Styled.Name className="task-icon">
            <Icon icon={task.taskIcon} />
          </Styled.Name>
          <Styled.Name className="task-label">{task.label || task.name}</Styled.Name>
        </Styled.Task>

        <Styled.Tags
          className="tags"
          data-tooltip={tags.length ? tags.map((tag: EnumItem) => tag.label).join(', ') : undefined}
        >
          <EnumCellValue selectedOptions={tags} isMultiSelect isReadOnly />
        </Styled.Tags>

        {/* PATH SHOW ON HOVER */}
        <Styled.Path className="path">{hoverPath}</Styled.Path>

        <Styled.ItemAssignees
          options={allUsers}
          value={task.assignees}
          align="right"
          size={18}
          onOpen={onOpen}
          onChange={(v) => onUpdate?.('assignees', v)}
          disabledValues={disabledProjectUsers}
        />

        <Styled.PriorityEnumDropdown
          options={priorities}
          value={[task.priorityInfo?.value]}
          style={{ width: 22, height: 22 }}
          onOpen={onOpen}
          onChange={(v) => onUpdate?.('attrib', { priority: v[0] })}
          placeholder=""
        />

        <Styled.Date className={clsx({ late: dueDate.isLate })}>{dueDate.label}</Styled.Date>
        <Styled.Code>{task.projectCode}</Styled.Code>
      </Styled.Item>
    )
  },
)

ListItem.displayName = 'ListItem'

export default ListItem
