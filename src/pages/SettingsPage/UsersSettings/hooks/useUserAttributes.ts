import { useMemo } from 'react'
import type { AttributeModel } from '@shared/api'
import { useGlobalContext } from '@shared/context'
import { useAttributeEnums } from '@shared/hooks/useAttributeEnums'

// they have a column of their own, or none on purpose
const EXCLUDED = ['fullName', 'email', 'avatarUrl', 'developerMode']

// the types and names the server can filter and sort by
const TYPES: AttributeModel['data']['type'][] = [
  'string',
  'integer',
  'float',
  'boolean',
  'datetime',
  'list_of_strings',
  'list_of_integers',
]
const NAME = /^[a-zA-Z_][a-zA-Z0-9_]*$/

/** The attributes with the user scope, with the options of the ones that have them */
export const useUserAttributes = () => {
  const {
    attributes,
    isLoading: { siteInfo: isLoading },
  } = useGlobalContext()

  const userAttributes = useMemo(
    () =>
      attributes.filter(
        ({ name, scope, data }) =>
          scope?.includes('user') &&
          !EXCLUDED.includes(name) &&
          TYPES.includes(data.type) &&
          NAME.test(name),
      ),
    [attributes],
  )

  return { attributes: useAttributeEnums(userAttributes), isLoading }
}
