import { useMemo } from 'react'
import { createFeedMentionSource, type EditorAction } from '@shared/components/MarkdownEditor'
import { MOCK_PROJECT, MOCK_SUGGESTIONS, MOCK_TASK_TYPES } from './samples'

// mention source with mock users, teams, versions and tasks
export const useMockMentions = (isFolder = false) =>
  useMemo(
    () =>
      createFeedMentionSource({
        suggestions: MOCK_SUGGESTIONS,
        project: MOCK_PROJECT as any,
        taskTypes: MOCK_TASK_TYPES as any,
        entityType: isFolder ? 'folder' : 'task',
      }),
    [isFolder],
  )

export const MOCK_STATUSES = [
  { name: 'Not ready', icon: 'fiber_new', color: '#434a56' },
  { name: 'In progress', icon: 'play_arrow', color: '#3498db' },
  { name: 'Pending review', icon: 'visibility', color: '#ff9b0a' },
  { name: 'Approved', icon: 'task_alt', color: '#00f0b4' },
  { name: 'On hold', icon: 'back_hand', color: '#fa6e46' },
  { name: 'Omitted', icon: 'block', color: '#cb1a1a' },
]

// the status action of comments (`/` > Change status, or `/approved`)
export const MOCK_ACTIONS: EditorAction[] = [
  {
    type: 'status',
    label: 'Change status',
    icon: 'change_circle',
    keywords: ['state', 'approve', 'review'],
    title: 'Change status',
    noun: 'statuses',
    options: MOCK_STATUSES.map((status) => ({
      value: status.name,
      label: status.name,
      icon: status.icon,
      color: status.color,
      suffix: status.name === 'In progress' ? 'Current' : undefined,
    })),
  },
]

// stands in for uploading comment attachments: a local url after a short delay
export const mockUploadMedia = (file: File) =>
  new Promise<{ src: string; name: string; mime: string }>((resolve) =>
    setTimeout(
      () => resolve({ src: URL.createObjectURL(file), name: file.name, mime: file.type }),
      800,
    ),
  )
