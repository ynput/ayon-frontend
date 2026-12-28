import { createPortal } from 'react-dom'
import * as Styled from './projectMenu.styled'
import { useAppDispatch, useAppSelector } from '@state/store'
import { useGetProjectFoldersQuery, useSetFrontendPreferencesMutation } from '@shared/api'
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { ExpandedState } from '@tanstack/react-table'
import { Section } from '@ynput/ayon-react-components'
import SearchInput from '@components/SearchInput'
import { useLocalStorage } from '@shared/hooks'
import { useShortcutsContext } from '@context'
import { useProjectSelectDispatcher } from './hooks/useProjectSelectDispatcher'
import { updateUserPreferences as updateUserPreferencesAction } from '@state/user'
import { useProjectDefaultTab } from '@hooks/useProjectDefaultTab'
import { useLocation, useNavigate } from 'react-router-dom'
import { BUILT_IN_VIEWS } from '@containers/Navigation/pins/types'
import {
  ProjectsTable,
  buildProjectsTableData,
  parseProjectFolderRowId,
} from '@shared/containers/ProjectsTable'
import { useGlobalContext, usePowerpack } from '@shared/context'

type TableRows = ReturnType<typeof buildProjectsTableData>
type ExpandedRows = Record<string, boolean>

interface ProjectMenuProps {
  isOpen: boolean
  onHide: () => void
}

const ProjectMenu = ({ isOpen, onHide }: ProjectMenuProps) => {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const location = useLocation()
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [oldPinned, setOldPinned] = useLocalStorage<string[]>('projectMenu-pinned', [])
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')

  // disable
  const { setAllowed } = useShortcutsContext()

  useEffect(() => {
    if (isOpen) {
      // open only allow project menu shortcuts (block all others)
      setAllowed(['1', '0', '9', '8'])
    } else {
      // close allow all shortcuts
      setAllowed([])
      // clear search
      setSearch('')
    }
  }, [isOpen, setAllowed])

  useEffect(() => {
    if (isOpen) menuRef.current?.focus()
  }, [menuRef.current, isOpen])

  const username = useAppSelector((state) => state.user?.name)
  const pinnedState =
    useAppSelector((state) => state.user?.data?.frontendPreferences?.pinnedProjects) || []
  // merge pinned from user and local storage
  const pinned: string[] = [...new Set([...pinnedState, ...oldPinned])]
  const { powerLicense } = usePowerpack()
  const {
    projects: { active: projects },
  } = useGlobalContext()

  const { data: folders = [] } = useGetProjectFoldersQuery()
  const projectTree = useMemo(
    () => buildProjectsTableData(projects, folders, true, powerLicense),
    [projects, folders, powerLicense],
  )
  const [handleProjectSelectionDispatches] = useProjectSelectDispatcher()
  const { getDefaultTab } = useProjectDefaultTab()

  // Auto-expand all folders in the tree
  const autoExpandedState = useMemo(() => {
    const expandAll = (nodes: TableRows) => {
      const expanded: ExpandedRows = {}
      nodes.forEach((node) => {
        if (node.data?.isFolder) {
          expanded[node.id] = true
          if (node.subRows && node.subRows.length > 0) {
            Object.assign(expanded, expandAll(node.subRows))
          }
        }
      })
      return expanded
    }
    return expandAll(projectTree)
  }, [projectTree])

  // Table state for readonly table
  const [expanded, setExpanded] = useState<ExpandedState>({})

  const [updateUserPreferences] = useSetFrontendPreferencesMutation()

  const updatePinned = async (pinnedProjects: string[]) => {
    try {
      // update in local redux state
      dispatch(updateUserPreferencesAction({ pinnedProjects }))

      // update user preferences
      await updateUserPreferences({
        userName: username,
        patchData: { pinnedProjects: pinnedProjects },
      }).unwrap()

      // if local storage had pinned, remove it
      if (oldPinned.length > 0) {
        setOldPinned([])
        // remove local storage
        localStorage.removeItem('projectMenu-pinned')
      }

      return true
    } catch {
      return false
    }
  }

  // Filter projects by search and track which folders should be expanded
  const { filteredProjectTree, foldersToExpand } = useMemo(() => {
    if (!search) return { filteredProjectTree: projectTree, foldersToExpand: new Set<string>() }

    const foldersToExpand = new Set<string>()

    const searchLower = search.toLowerCase()
    const filterNodes = (nodes: TableRows) => {
      return nodes.reduce<TableRows>((acc, node) => {
        if (node.data?.isFolder) {
          const filteredChildren = filterNodes(node.subRows || [])
          if (filteredChildren.length > 0) {
            // Mark this folder for expansion since it has matching children
            foldersToExpand.add(node.id)
            acc.push({ ...node, subRows: filteredChildren })
          }
        } else if (
          node.name?.toLowerCase().includes(searchLower) ||
          node.label?.toLowerCase().includes(searchLower)
        ) {
          acc.push(node)
        }
        return acc
      }, [])
    }

    return {
      filteredProjectTree: filterNodes(projectTree),
      foldersToExpand,
    }
  }, [projectTree, search])

  // Update expanded state when search results change
  useEffect(() => {
    if (search && foldersToExpand.size > 0) {
      const expandedState: ExpandedRows = {}
      foldersToExpand.forEach((folderId) => {
        expandedState[folderId] = true
      })
      setExpanded((prev) => {
        // Only update if keys are different
        const prevKeys = Object.keys(prev).sort().join(',')
        const newKeys = Object.keys(expandedState).sort().join(',')
        return prevKeys !== newKeys ? expandedState : prev
      })
    } else if (!search) {
      // When not searching, auto-expand all folders
      setExpanded((prev) => {
        // Only update if keys are different
        const prevKeys = Object.keys(prev).sort().join(',')
        const newKeys = Object.keys(autoExpandedState).sort().join(',')
        return prevKeys !== newKeys ? autoExpandedState : prev
      })
    }
  }, [search, foldersToExpand, autoExpandedState])

  const handleHide = useCallback(() => {
    onHide()
    // close search if it was open
    setSearchOpen(false)
    // clear search
    setSearch('')
  }, [onHide])

  const handleSettingsClick = useCallback(
    (projectId: string) => {
      handleHide()
      navigate('/manageProjects/projectSettings?project=' + projectId)
    },
    [handleHide, navigate],
  )

  const onProjectSelect = useCallback(
    (projectName: string) => {
      handleHide()

      handleProjectSelectionDispatches(projectName)

      setSearchOpen(false)

      // if projects/[project] is null, projects/[projectName]/defaultTab, else projects/[projectName]/[module]
      const defaultTab = getDefaultTab()
      const pathSegments = location.pathname.split('/')
      const currentModule = pathSegments[3]
      // a built-in view (Task progress) exists in every project: stay on its tab
      const viewId = new URLSearchParams(location.search).get('view')
      const builtIn = BUILT_IN_VIEWS.find((v) => v.id === viewId && v.module === currentModule)
      const link = !location.pathname.includes('projects')
        ? `/projects/${projectName}/${defaultTab}`
        : builtIn
        ? `/projects/${projectName}/${builtIn.module}?view=${builtIn.id}`
        : `/projects/${projectName}/${currentModule || defaultTab}`

      navigate(link)
    },
    [
      handleHide,
      handleProjectSelectionDispatches,
      getDefaultTab,
      location.pathname,
      location.search,
      navigate,
    ],
  )

  const handleRowSelectionChange = (newSelection: Record<string, boolean>) => {
    const selectedIds = Object.keys(newSelection).filter((id) => newSelection[id])
    if (selectedIds.length > 0) {
      const selectedId = selectedIds[0]
      // Check if the selected item is a folder - if so, don't navigate
      const isFolder = parseProjectFolderRowId(selectedId)
      if (!isFolder) {
        onProjectSelect(selectedId)
      }
    }
  }

  const handleSearchClick = (e: MouseEvent) => {
    e.stopPropagation()
    setSearchOpen(true)
  }
  const focusElement = useCallback((element?: Element | null) => {
    if (element instanceof HTMLElement) {
      element.focus()
    }
  }, [])

  const getSibling = useCallback((element: Element, direction: 'next' | 'prev'): Element | null => {
    const sibling =
      direction === 'next' ? element.nextElementSibling : element.previousElementSibling
    return sibling?.tagName === 'HR' ? getSibling(sibling, direction) : sibling
  }, [])

  const handleArrowKeys = useCallback(
    (e: KeyboardEvent) => {
      const { key, shiftKey } = e
      const direction = key === 'ArrowUp' || (key === 'Tab' && shiftKey) ? 'prev' : 'next'
      const edgeElement = direction === 'next' ? 'firstElementChild' : 'lastElementChild'

      if (['ArrowDown', 'ArrowUp'].includes(key) || key === 'Tab') {
        e.preventDefault()
        const focused = document.activeElement

        if (focused && focused.className.includes('project-item')) {
          const sibling = getSibling(focused, direction)
          focusElement(sibling || focused.parentElement?.[edgeElement])
        } else {
          const edgeItem = menuRef.current?.querySelector(`.project-item`)
          focusElement(edgeItem)
        }
      }
    },
    [getSibling, focusElement],
  )

  // if we start typing, open the search automatically
  const handleKeyPress = useCallback(
    (e: KeyboardEvent) => {
      //  open search on letter
      if (e.key?.length === 1 && !searchOpen) {
        setSearchOpen(true)
      }

      // close search on escape
      // close menu on escape (if search is not open)
      if (e.key === 'Escape') {
        if (searchOpen && search.length > 0) {
          setSearchOpen(false)
          setSearch('')
        } else {
          handleHide()
        }
      }
      // pick top result on enter and search
      else if (e.key === 'Enter') {
        // get id of focused item
        const id = e.target instanceof Element && e.target.id

        if (id) {
          // select project
          onProjectSelect(id)
        } else if (searchOpen && search.length > 0 && filteredProjectTree.length > 0) {
          // select top result
          const topResult = filteredProjectTree[0]
          if (topResult && !topResult.data?.isFolder) {
            onProjectSelect(topResult.name)
          }
        }
      } else if (e.key === 'Backspace') {
        if (searchOpen && search.length > 0) {
          // focus on search input
          focusElement(searchRef.current)
        }
      } else handleArrowKeys(e)
    },
    [searchOpen, search, filteredProjectTree, handleHide, onProjectSelect, handleArrowKeys],
  )
  // Add event listeners
  useEffect(() => {
    if (isOpen) {
      window.addEventListener('keydown', handleKeyPress)
    } else {
      window.removeEventListener('keydown', handleKeyPress)
    }

    // Remove event listeners on cleanup
    return () => {
      window.removeEventListener('keydown', handleKeyPress)
    }
  }, [handleKeyPress, isOpen])

  if (!isOpen) return null

  // the switcher drops down from the context pill's project name
  const anchor = document.getElementById('context-pill')?.getBoundingClientRect()
  const top = (anchor?.bottom ?? 48) + 4
  const width = Math.min(380, window.innerWidth - 16)
  const style = {
    left: Math.max(8, Math.min(anchor?.left ?? 8, window.innerWidth - width - 8)),
    top,
    width,
    height: `min(640px, calc(100vh - ${top + 16}px))`,
  }

  return createPortal(
    <>
      <Styled.Overlay onClick={handleHide} />
      <Styled.ProjectSidebar
        ref={menuRef}
        className="project-menu"
        style={style}
        aria-label="Switch project"
        role="complementary"
        tabIndex={-1}
      >
        <div className="project-menu-content">
          <Section>
            {!searchOpen ? (
              <Styled.Search icon="search" variant="text" onClick={handleSearchClick} />
            ) : (
              <SearchInput
                placeholder="Search projects"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
                ref={searchRef}
              />
            )}

            <Styled.All>
              <h3>Projects</h3>
              <ProjectsTable
                data={filteredProjectTree}
                isLoading={false}
                rowSelection={{}}
                onRowSelectionChange={handleRowSelectionChange}
                rowPinning={pinned}
                onRowPinningChange={(newPinning) => {
                  const pinnedProjects = newPinning?.top || []
                  updatePinned(pinnedProjects)
                }}
                expanded={expanded}
                setExpanded={setExpanded}
                multiSelect={false}
                readonly={false}
                selection={[]}
                onSettingsClick={handleSettingsClick}
                containerClassName="menu-list"
                pinnedOnlyOnTop
              />
            </Styled.All>
          </Section>
        </div>
      </Styled.ProjectSidebar>
    </>,
    document.body,
  )
}

export default ProjectMenu
