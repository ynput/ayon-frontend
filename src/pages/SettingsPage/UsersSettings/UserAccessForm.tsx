import { useAppSelector } from '@state/store'
import { InputSwitch, FormLayout, FormRow, Icon, Button } from '@ynput/ayon-react-components'
import { SelectButton } from '@components/SelectButton/SelectButton'
import AccessGroupsDropdown from '@containers/AccessGroupsDropdown'
import type { AccessGroupObject } from '@shared/api'
import styled from 'styled-components'

const FormRowStyled = styled(FormRow)`
  .label {
    min-width: 160px;
  }
`

const NoteStyled = styled.span`
  margin: var(--padding-m) 0;
  padding: var(--padding-m);
  border-radius: var(--border-radius-m);
  background-color: var(--md-sys-color-secondary-container);

  gap: var(--base-gap-small);
  display: flex;
  align-items: center;
`

interface UserAccessFormData {
  userLevel?: string
  userActive?: boolean
  disablePasswordLogin?: boolean
  isGuest?: boolean
  isDeveloper?: boolean
  isStagingAllowed?: boolean
  defaultAccessGroups?: string[]
  // fields whose value differs between the selected users
  _mixedFields?: string[]
}

interface UserAccessFormProps {
  accessGroupsData?: AccessGroupObject[]
  formData?: UserAccessFormData | null
  onChange?: <K extends keyof UserAccessFormData>(key: K, value: UserAccessFormData[K]) => void
  disabled?: boolean
}

const UserAccessForm = ({
  accessGroupsData,
  formData,
  onChange,
  disabled,
}: UserAccessFormProps) => {
  const authenticatedUser = useAppSelector((state) => state.user.data)

  const userLevels = [
    { label: 'User', value: 'user' },
    { label: 'Manager', value: 'manager' },
  ]

  // only admins can
  if (authenticatedUser.isAdmin) {
    userLevels.push({ label: 'Admin', value: 'admin' })
  }

  const updateFormData: NonNullable<UserAccessFormProps['onChange']> = (key, value) => {
    onChange?.(key, value)
  }

  const isUser = formData?.userLevel === 'user'
  const isManager = formData?.userLevel === 'manager'

  const defaultAccessGroups = formData?.defaultAccessGroups || []

  const handleDefaultAccessGroupsChange = (value: string[]) => {
    updateFormData('defaultAccessGroups', value)
  }

  const isDeveloperSwitchDisabled = () =>
    isUser || isManager || !authenticatedUser.isAdmin || !formData?.userActive

  const getTooltip = () => {
    if (isUser) {
      return 'Users cannot be developers'
    }
    if (isManager) {
      return 'Managers cannot be developers'
    }
    if (authenticatedUser.isManager) {
      return 'Only admins can set developers'
    }

    return 'Developers have access to enhanced tools and features'
  }

  return (
    <>
      <b>Access</b>

      <FormLayout>
        <FormRowStyled label="Disable password">
          <InputSwitch
            checked={!!formData?.disablePasswordLogin}
            onChange={(e) => updateFormData('disablePasswordLogin', e.currentTarget.checked)}
          />
        </FormRowStyled>

        {formData?.isGuest && (
          <FormRowStyled label="Guest (legacy)">
            <Button
              label="Remove guest flag"
              onClick={() => updateFormData('isGuest', false)}
              variant="filled"
              icon="build_circle"
              data-tooltip={
                'Guest mode is deprecated and will be removed in future versions. Click the button to remove the flag and fix the user.'
              }
              data-tooltip-delay={0}
              style={{ width: 'fit-content' }}
            />
          </FormRowStyled>
        )}

        <FormRowStyled label="Developer">
          <div data-tooltip={getTooltip()} data-tooltip-delay={0} style={{ width: 'fit-content' }}>
            <InputSwitch
              checked={formData?.isDeveloper}
              onChange={(e) => updateFormData('isDeveloper', e.currentTarget.checked)}
              disabled={isDeveloperSwitchDisabled()}
              style={{
                opacity: disabled ? 0.5 : 1,
              }}
            />
          </div>
        </FormRowStyled>

        <FormRowStyled label="Staging access">
          <div
            data-tooltip={
              'Users can turn on staging mode to test staging bundles, like actions, before they are released.'
            }
            data-tooltip-delay={0}
            style={{ width: 'fit-content' }}
          >
            <InputSwitch
              checked={formData?.isStagingAllowed}
              onChange={(e) => updateFormData('isStagingAllowed', e.currentTarget.checked)}
              style={{
                opacity: disabled ? 0.5 : 1,
              }}
            />
          </div>
        </FormRowStyled>

        <FormRowStyled label="Access level">
          <SelectButton
            value={formData?.userLevel}
            onChange={(e) => updateFormData('userLevel', e.value)}
            options={userLevels}
            disabled={disabled}
          />
        </FormRowStyled>

        {isUser ? (
          <FormRowStyled
            label={'Default projects access'}
            data-tooltip={
              'When a new project is created, the user will automatically be added to the selected access groups. To grant a user the ability to manage project access for others, ensure an access group with those permissions is included here.'
            }
          >
            <AccessGroupsDropdown
              style={{ flexGrow: 1 }}
              selectedAccessGroups={defaultAccessGroups}
              setSelectedAccessGroups={handleDefaultAccessGroupsChange}
              placeholder={'Add access groups...'}
              isMultiple={formData?._mixedFields?.includes('defaultAccessGroups')}
              accessGroups={accessGroupsData}
            />
          </FormRowStyled>
        ) : (
          <NoteStyled>
            <Icon icon="info" />
            Admins, managers and services have full access to all projects.
          </NoteStyled>
        )}
      </FormLayout>
    </>
  )
}

export default UserAccessForm
