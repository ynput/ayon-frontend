import { parseAllAttribs } from '@shared/api'
import { groupResult } from '@shared/util'

// a task of the TasksByFolder query
export interface TaskNode {
  id: string
  name: string
  label?: string | null
  taskType: string
  assignees: string[]
  active: boolean
  status: string
  tags: string[]
  allAttrib: string
  folder: { id: string; name: string; label?: string | null; path: string }
}

export interface TaskData {
  id: string
  name: string
  label?: string | null
  folderId: string
  folderName: string
  folderPath: string
  taskType: string
  isMine: 'yes' | ''
  active: boolean
  status: string
  tags: string[]
  assignees: string[]
  attrib: Record<string, unknown>
}

export interface TaskGroup {
  key: string
  data: TaskData
  // tasks of the same name: `data` then has only the name
  children?: { key: string; data: TaskData }[]
}

export const parseTasksList = (
  edges: { node: TaskNode }[] | undefined,
  userName: string,
): TaskGroup[] => {
  const tasks: TaskData[] = (edges ?? [])
    .map(({ node }) => node)
    .sort((a, b) => (a.label || a.name).localeCompare(b.label || b.name))
    .map(({ folder, allAttrib, ...task }) => ({
      id: task.id,
      name: task.name,
      label: task.label,
      folderId: folder.id,
      folderName: folder.label || folder.name,
      folderPath: folder.path,
      taskType: task.taskType,
      isMine: task.assignees.includes(userName) ? 'yes' : '',
      active: task.active,
      status: task.status,
      tags: task.tags,
      assignees: task.assignees,
      attrib: parseAllAttribs(allAttrib),
    }))

  // groupResult has no types of its own
  return groupResult(tasks as never[], 'name') as unknown as TaskGroup[]
}

export default parseTasksList
