import { toast } from 'react-toastify'
import { confirmDelete } from '@shared/util'
import { useDeleteWorkfileMutation } from '@queries/workfiles/deleteWorkfile'
import { useAppDispatch } from '@state/store'
import { setFocusedWorkfiles } from '@state/context'

export const useDeleteWorkfile = (projectName: string | null) => {
  const dispatch = useAppDispatch()
  const [deleteWorkfile] = useDeleteWorkfileMutation()

  return ({ id, name }: { id: string; name: string }) =>
    confirmDelete({
      label: name,
      accept: async () => {
        try {
          await deleteWorkfile({ projectName, workfileId: id }).unwrap()
          dispatch(setFocusedWorkfiles([]))
        } catch {
          toast.error('Error deleting workfile')
        }
      },
    })
}
