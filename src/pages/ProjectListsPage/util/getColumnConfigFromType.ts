type StringStringArray = [string[], string[]]
type FunctionType = (entityType?: string) => StringStringArray

// the folder attribute columns of task and version lists show the folders' values, read only
const FOLDER_ATTRIBUTES = 'folder_attrib'

export const getColumnConfigFromType: FunctionType = (entityType) => {
  switch (entityType) {
    case 'product':
    case 'folder':
      return [['assignees', 'subType'], []] as StringStringArray
    // a version's built-in attributes are locked per row by the table (isEntityAttribLocked)
    case 'version':
      return [['assignees', 'subType'], [FOLDER_ATTRIBUTES]] as StringStringArray
    case 'task':
      return [['subType'], [FOLDER_ATTRIBUTES]] as StringStringArray
    default:
      return [['subType'], []] as StringStringArray
  }
}
