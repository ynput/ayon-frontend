// Where an inbox message happened, for the title of a system notification or a toast:
// "project · folder / task", "project · folder / product v002" for a version.

export type NotificationEntity = {
  type: string
  name: string
  label?: string | null
}

const display = ({ name, label }: NotificationEntity) => label || name

export const getNotificationTitle = (
  project?: string | null,
  origin?: NotificationEntity | null,
  parents: NotificationEntity[] = [],
): string => {
  const parts: string[] = parents.filter((p) => p.type !== 'product').map(display)
  if (origin) {
    const product = parents.find((p) => p.type === 'product')
    parts.push(product ? `${display(product)} ${display(origin)}` : display(origin))
  }
  const path = parts.join(' / ')
  if (project && path) return `${project} · ${path}`
  return project || path || 'New AYON message'
}
