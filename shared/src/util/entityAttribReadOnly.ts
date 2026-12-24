import { confirmDialog } from '../components/ConfirmDialog'

type AttribInfo = { name?: string; builtin?: boolean | null } | undefined

// version built-ins describe published data: only admins edit them, after a warning
export const isEntityAttribProtected = (entityType: string | undefined, attrib: AttribInfo) =>
  entityType === 'version' && !!attrib?.builtin && attrib.name !== 'description'

export const isEntityAttribLocked = (
  entityType: string | undefined,
  attrib: AttribInfo,
  isAdmin = false,
) => !isAdmin && isEntityAttribProtected(entityType, attrib)

export type ProtectedAttribEdit = { entityType?: string; entityId: string; attrib: string }

type AttribField = { name: string; builtin?: boolean | null; data?: { title?: string | null } }

// the shared dialog ignores a second request while open
let isConfirmOpen = false

// Resolves true when nothing protected is edited or the user accepts the warning
export const confirmProtectedAttribEdits = (
  edits: ProtectedAttribEdit[],
  attribFields: AttribField[],
): Promise<boolean> => {
  const findField = (attrib: string) => attribFields.find((field) => field.name === attrib)
  const protectedEdits = edits.filter((edit) =>
    isEntityAttribProtected(edit.entityType, findField(edit.attrib)),
  )
  if (!protectedEdits.length) return Promise.resolve(true)
  if (isConfirmOpen) return Promise.resolve(false)

  const versionCount = new Set(protectedEdits.map((edit) => edit.entityId)).size
  const titles = [...new Set(protectedEdits.map((edit) => edit.attrib))].map(
    (attrib) => findField(attrib)?.data?.title || attrib,
  )
  const versions = versionCount === 1 ? '1 version' : `${versionCount} versions`

  isConfirmOpen = true
  return new Promise((resolve) => {
    const settle = (accepted: boolean) => {
      isConfirmOpen = false
      resolve(accepted)
    }
    confirmDialog({
      header: 'Change published version data?',
      message: `You are changing ${titles.join(', ')} on ${versions}. These values describe what was published, so changing them can break loaders and the pipeline.`,
      acceptLabel: 'Change',
      rejectLabel: 'Cancel',
      acceptClassName: 'button-danger',
      style: { minWidth: 400, maxWidth: 600 },
      accept: () => settle(true),
      reject: () => settle(false),
      onHide: () => settle(false),
    })
  })
}
