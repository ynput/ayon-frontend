import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AssigneeSelect,
  Button,
  Dropdown,
  FormLayout,
  FormRow,
  InputText,
  SaveButton,
  Spacer,
} from '@ynput/ayon-react-components'
import SearchInput from '@components/SearchInput'
import { getCreateAnotherTooltip, getDialogKeyDown, parseAndFormatName } from '@shared/util'
import UserListTeams from '../UserListTeams'
import useSearchFilter from '@hooks/useSearchFilter'
import * as Styled from './CreateNewTeam.styled'
import type { Team, TeamUser, UpdateTeamsConfig } from '../TeamsPage.types'

interface CreateNewTeamProps {
  rolesList: string[]
  // resolves true once created
  onCreate: (team: Team, config?: UpdateTeamsConfig) => Promise<boolean>
  // what the form starts with
  createTeamOpen?: { duplicate?: string; subTitle?: string; roles?: string[]; name?: string }
  onClose: () => void
  teams?: Team[]
  users?: TeamUser[]
  isLoading?: boolean
  isUpdating?: boolean
  selectedTeams: string[]
}

const CreateNewTeam = ({
  rolesList,
  onCreate,
  createTeamOpen,
  onClose,
  teams = [],
  users = [],
  isLoading,
  isUpdating,
  selectedTeams,
}: CreateNewTeamProps) => {
  const [selectedUsers, setSelectedUsers] = useState<string[]>([])
  const rolesOptions = useMemo(() => rolesList.map((role) => ({ name: role })), [rolesList])
  const [nameForm, setNameForm] = useState('')
  const [rolesForm, setRolesForm] = useState<string[]>([])
  const nameRef = useRef<HTMLInputElement>(null)

  const [search, setSearch, searchedUsers] = useSearchFilter(
    ['name', 'attrib.fullName'],
    users,
    undefined,
  )

  // get data from open state or defaults
  const { duplicate, subTitle = '', roles = [], name = '' } = createTeamOpen || {}

  // set any initial state
  useEffect(() => {
    if (createTeamOpen) {
      setNameForm(name)
      setRolesForm(roles)
    }
  }, [createTeamOpen])

  //   create list of users names in object format
  const usersOptions = useMemo(
    () =>
      users.map((user) => ({
        name: user.name,
        fullName: user.attrib?.fullName,
        avatarUrl: user.name && `/api/users/${user.name}/avatar`,
      })),
    [users],
  )

  const duplicateTeam = (duplicate: string): Team => {
    const addedRoles = rolesForm.filter((role) => !roles.includes(role))
    const removedRoles = roles.filter((role) => !rolesForm.includes(role))

    const formatted = parseAndFormatName(nameForm)
    return {
      name: formatted,
      members: users
        .filter((user) => selectedUsers.includes(user.name))
        .map((user) => {
          const teamMember = user.teams[duplicate]
          const originalRoles = teamMember?.roles || []
          // remove any roles that were removed
          const newRoles = originalRoles.filter((role) => !removedRoles.includes(role))
          // add on any new roles
          newRoles.push(...addedRoles)

          return {
            name: user.name,
            roles: newRoles,
            leader: teamMember?.leader || false,
          }
        }),
    }
  }

  const createNewTeam = (): Team => {
    const formatted = parseAndFormatName(nameForm)
    const newTeam = {
      name: formatted,
      members: selectedUsers.map((name) => ({
        name,
        roles: rolesForm.filter((r) => r),
        leader: false,
      })),
    }

    return newTeam
  }

  // closeDialog = false (Shift+Enter): create it and keep the dialog open for the next team
  const handleSubmit = async (closeDialog = true) => {
    // first check team name is valid
    if (!nameForm) return

    const newTeam = duplicate ? duplicateTeam(duplicate) : createNewTeam()
    const created = await onCreate(newTeam, { keepOpen: !closeDialog })
    if (created && !closeDialog) {
      setNameForm('')
      nameRef.current?.focus()
    }
  }

  //   clears the form
  const handleClear = () => {
    setNameForm('')
    setSelectedUsers([])
    setRolesForm([])
  }

  const handleKeyDown = getDialogKeyDown(() => handleSubmit(), {
    onClose,
    disabled: !nameForm || isUpdating,
    onContinue: () => handleSubmit(false),
  })

  return (
    <Styled.StyledDialog
      onClose={onClose}
      style={{ height: '700px' }}
      isOpen
      header={'Create new team'}
      size="full"
      onKeyDown={handleKeyDown}
      footer={
        <>
          <Spacer />
          <Spacer />
          <Button
            onClick={handleClear}
            label="Clear"
            icon="close"
            style={{ flex: 1 }}
            disabled={!nameForm}
          />
          <SaveButton
            onClick={() => handleSubmit()}
            label="Create new team"
            style={{ flex: 1 }}
            active={!!nameForm}
            saving={isUpdating}
            {...getCreateAnotherTooltip()}
          />
        </>
      }
    >
      <Styled.Container direction="row">
        <Styled.Column>
          <SearchInput
            style={{ width: '100%' }}
            placeholder="Filter users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <UserListTeams
            selectedUsers={selectedUsers}
            onSelectUsers={(users) => setSelectedUsers(users)}
            userList={searchedUsers}
            isLoading={isLoading}
            selectedTeams={selectedTeams}
            showAllUsers={true}
            teams={teams}
            isFullSize={false}
          />
        </Styled.Column>
        <Styled.Column>
          <FormLayout>
            {subTitle && <h3>{subTitle}</h3>}
            <FormRow label="Team name">
              <InputText
                ref={nameRef}
                value={nameForm}
                onChange={(e) => setNameForm(e.target.value)}
                autoFocus
              />
            </FormRow>
            <FormRow label="Team members">
              <AssigneeSelect
                value={selectedUsers}
                options={usersOptions}
                onChange={setSelectedUsers}
                dataKey="name"
                valueTemplate={'tags'}
                widthExpand
                search
                searchFields={['name']}
                multiSelect
                emptyIcon={null}
                emptyMessage="Add Team Members..."
              />
            </FormRow>

            <FormRow label="Member roles">
              <Dropdown
                value={rolesForm}
                options={rolesOptions}
                onChange={setRolesForm}
                dataKey="name"
                valueTemplate={'tags'}
                search
                searchFields={['name']}
                editable
                multiSelect
                widthExpand
                placeholder={'Add member roles'}
                disabled={selectedUsers.length === 0}
              />
            </FormRow>
          </FormLayout>
        </Styled.Column>
      </Styled.Container>
    </Styled.StyledDialog>
  )
}

export default CreateNewTeam
