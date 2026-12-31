import { expect, test } from '@playwright/test'
import type { FolderRow } from '../../src/containers/TasksProgress/helpers/formatTaskProgressForTable'
import { getTaskTypeColumns } from '../../src/containers/TasksProgress/helpers/getTaskTypeColumns'

const cell = (taskType: string, tasks: number) => ({ taskType, tasks: Array(tasks).fill({}) })
const rows = (...list: object[]) => list as unknown as FolderRow[]

test('task type columns: project order, and the number of tasks most folders have', () => {
  const data = rows(
    { __isParent: true, Lighting: cell('Lighting', 9) },
    { _folder: 'sh010', Compositing: cell('Compositing', 1), Animation: cell('Animation', 3) },
    { _folder: 'sh020', Compositing: cell('Compositing', 2), Animation: cell('Animation', 1) },
    { _folder: 'sh030', Compositing: cell('Compositing', 1), Animation: null },
  )
  expect(getTaskTypeColumns(data, [{ name: 'Animation' }, { name: 'Compositing' }])).toEqual({
    taskTypeKeys: ['Animation', 'Compositing'],
    // a draw between 3 and 1 for Animation
    majorityTasksNumber: { Animation: 3, Compositing: 1 },
  })
  expect(getTaskTypeColumns([], [])).toEqual({ taskTypeKeys: [], majorityTasksNumber: {} })
})
