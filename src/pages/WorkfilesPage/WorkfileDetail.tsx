import ayonClient from '@/ayon'
import { Section, Panel } from '@ynput/ayon-react-components'
import { PathField } from '@containers/fieldFormat'
import NoEntityFound from '@components/NoEntityFound'
import AttributeTable from '@containers/attributeTable'
import { useState } from 'react'
import { useAppSelector } from '@state/store'
import { useGetWorkfileByIdQuery, useGetWorkfileListQuery } from '@queries/getWorkfiles'
import { useGetSiteRootsQuery } from '@queries/customRoots'
import SiteDropdown from '@containers/SiteDropdown'
import { getCurrentPlatform, getEntityTypeIcon, replaceRoot } from '@shared/util'
import { useProjectContext } from '@shared/context'
import * as Styled from './WorkfileDetail.styled'

const WorkfileDetail = () => {
  const { projectName } = useProjectContext()
  const focusedWorkfiles = useAppSelector((state) => state.context.focused.workfiles)
  const taskIds = useAppSelector((state) => state.context.focused.tasks)
  const [selectedSite, setSelectedSite] = useState<string | null>(null)

  const firstFocusedWorkfile = focusedWorkfiles[0]

  const { data, isLoading } = useGetWorkfileByIdQuery(
    { projectName, id: firstFocusedWorkfile },
    { skip: !firstFocusedWorkfile },
  )

  // the workfile list's query with the same args, so it comes from the cache:
  // the prompt stays muted while there is no workfile to pick
  const { data: taskWorkfiles = [], isFetching: isFetchingWorkfiles } = useGetWorkfileListQuery(
    { projectName, taskIds },
    { skip: !taskIds.length },
  )
  const noWorkfilesToPick = !taskIds.length || (!isFetchingWorkfiles && !taskWorkfiles.length)

  // the server resolves a site's roots for the site's platform, so the path is for that platform
  const site = ayonClient.settings?.sites?.find((s) => s.id === selectedSite)
  const platform = site?.platform || getCurrentPlatform()
  const { currentData: rootsData = {} } = useGetSiteRootsQuery({
    projectName,
    siteId: selectedSite,
    platform,
  })

  let path = data?.path
  if (Object.keys(rootsData).length) {
    path = replaceRoot(path, rootsData)
    if (path && platform === 'windows') path = path.replace(/\//g, '\\')
  }

  if (!firstFocusedWorkfile) {
    return (
      <Section>
        <Panel style={{ flex: 1, position: 'relative' }}>
          <NoEntityFound
            type="workfile"
            label="Select a workfile to see its details"
            muted={noWorkfilesToPick}
          />
        </Panel>
      </Section>
    )
  }

  return (
    <Section>
      <Panel style={{ flex: 1, overflow: 'auto' }}>
        {isLoading ? (
          <div>Loading...</div>
        ) : (
          <>
            <Styled.WorkfileThumbnail
              projectName={projectName}
              entityType="workfile"
              entityId={firstFocusedWorkfile}
              icon={getEntityTypeIcon('workfile')}
            />

            <Styled.Attributes>
              <AttributeTable
                entityType="workfile"
                data={data?.attrib || {}}
                additionalData={[
                  {
                    title: 'Path for site',
                    value: (
                      <SiteDropdown value={selectedSite} onChange={setSelectedSite} allowNull />
                    ),
                  },
                  {
                    title: 'Path',
                    value: <PathField value={path} />,
                  },
                ]}
              />
            </Styled.Attributes>
          </>
        )}
      </Panel>
    </Section>
  )
}

export default WorkfileDetail
