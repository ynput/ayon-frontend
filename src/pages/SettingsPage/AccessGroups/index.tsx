import { useState } from 'react'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import AccessGroupList from './AccessGroupList'
import AccessGroupDetail from './AccessGroupDetail'
import { AccessGroupObject } from '@shared/api'
import {
  EmptyPlaceholderFlex,
  EmptyPlaceholderFlexWrapper,
} from '@shared/components/EmptyPlaceholder'

type Props = {
  projectName?: string
  canCreateOrDelete?: boolean
}

const AccessGroups = ({ projectName, canCreateOrDelete }: Props) => {
  const [selectedAccessGroup, setSelectedAccessGroup] = useState<AccessGroupObject | null>(null)

  return (
    <main style={{ display: 'flex', flexGrow: 1 }}>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        stateKey="access-groups-splitter"
        stateStorage="local"
      >
        <SplitterPanel size={22} style={{ display: 'flex', minWidth: 200, maxWidth: 600 }}>
          <AccessGroupList
            canCreateOrDelete={canCreateOrDelete}
            projectName={projectName}
            selectedAccessGroup={selectedAccessGroup}
            onSelectAccessGroup={setSelectedAccessGroup}
          />
        </SplitterPanel>
        <SplitterPanel size={78} style={{ display: 'flex', minWidth: 400 }}>
          {selectedAccessGroup ? (
            <AccessGroupDetail
              projectName={projectName}
              accessGroupName={selectedAccessGroup.name}
            />
          ) : (
            <EmptyPlaceholderFlexWrapper>
              <EmptyPlaceholderFlex
                className="full"
                message="Select an access group to see its permissions"
                icon="group"
              />
            </EmptyPlaceholderFlexWrapper>
          )}
        </SplitterPanel>
      </Splitter>
    </main>
  )
}

export default AccessGroups
