import { useManageInboxItemMutation } from '@shared/api/queries/inbox/updateInbox'
import { ManageInboxItemFilter, ManageInboxItemRequest } from '@shared/api'

type Config = {
  isActive: boolean
  isImportant: boolean
}

const useUpdateInboxMessage = ({ isActive, isImportant }: Config) => {
  // update inbox message
  const [updateMessages] = useManageInboxItemMutation()

  const handleUpdateMessages = async (
    ids: NonNullable<ManageInboxItemRequest['ids']>,
    status: ManageInboxItemRequest['status'],
    projectName: ManageInboxItemRequest['projectName'],
    isActiveChange = false,
    isRead = false,
    isAll = false,
    itemFilter?: ManageInboxItemFilter,
  ) => {
    if (ids?.length > 0 || isAll) {
      // cacheKeyArgs are not used in the patch but are used to match the cache key to a query (for optimistic updates)
      const cacheKeyArgs = {
        active: isActive,
        important: isImportant,
        isActiveChange,
        isRead,
        onlyRead: itemFilter?.read === true,
        isAll,
      }
      // update the messages in the backend to toggle read status
      // we use optimistic updates inside updateMessages query
      try {
        await updateMessages({
          manageInboxItemRequest: {
            status: status,
            projectName: projectName,
            // an empty ids array matches nothing on the backend, the all path must omit it
            ids: isAll ? undefined : ids,
            itemFilter,
          },
          ...cacheKeyArgs,
        }).unwrap()
      } catch (error) {
        // console.error(error)
      }
    }
  }

  return handleUpdateMessages
}

export default useUpdateInboxMessage
