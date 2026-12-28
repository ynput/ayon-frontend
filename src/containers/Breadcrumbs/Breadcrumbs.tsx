import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { Icon } from '@ynput/ayon-react-components'
import * as Styled from './Breadcrumbs.styled'

import { toast } from 'react-toastify'
import { copyToClipboard, parseUri } from '@shared/util'
import { URL_PARAM_ID, useURIContext } from '@shared/context'
import { useGetProjectQuery } from '@shared/api'
import { Module, ModulePath } from '@pages/ProjectManagerPage/mappers'
import { PROJECT_ICON } from '@pages/ProjectsPage/constants'
import clsx from 'clsx'

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const parseQueryParams = (query: string): Record<string, string> => {
  if (!query) return {}

  const params: Record<string, string> = {}
  const urlParams = new URLSearchParams(query)

  urlParams.forEach((value, key) => {
    params[key] = decodeURIComponent(value)
  })

  return params
}

const getSettingsScopeLabel = (query: string): string => {
  return query?.includes('project') ? 'Project manager' : 'Studio settings'
}

const getSettingsPathname = ({ project, site }: { project?: string; site?: string }): string => {
  if (project) return ModulePath[site ? Module.siteSettings : Module.projectSettings]
  return site ? '/settings/site' : '/settings/studio'
}

// pages whose details panel opens context entities (DetailsPanelContext) from the uri
const ENTITY_MODULES = ['overview', 'tasks', 'browser', 'products']

const canShowEntity = (projectName: string, pathname: string): boolean => {
  if (pathname.startsWith('/dashboard/tasks')) return true
  const module = pathname.split('/')[3]
  return pathname.startsWith(`/projects/${projectName}/`) && ENTITY_MODULES.includes(module)
}

// the uri state is in-memory only, so a full reload must carry it in the url
const getUriTargetUrl = (uri: string, location: Location): string | null => {
  const { type, settings, entity } = parseUri(uri)

  if (type === 'settings' && settings) {
    const params = new URLSearchParams()
    params.set(URL_PARAM_ID, uri)
    if (settings.project) params.set('project', settings.project)
    return `${getSettingsPathname(settings)}?${params}`
  }

  // the details panel has no product resolution
  if (type !== 'entity' || !entity?.projectName || entity.entityType === 'product') return null

  const stay = canShowEntity(entity.projectName, location.pathname)
  const params = new URLSearchParams(stay ? location.search : '')
  params.set(URL_PARAM_ID, uri)
  params.set('project', entity.projectName)
  const pathname = stay ? location.pathname : `/projects/${entity.projectName}/overview`
  return `${pathname}?${params}`
}

const getPathnameLabel = (pathname: string): string => {
  const pageTitle = pathname.split('/')[1]

  if (pageTitle?.includes('settings')) return 'Studio settings'
  if (pageTitle?.includes('manageProjects')) return 'Project manager'

  return ''
}

// TODO(YN-0581 / issue #1940): swap project-name crumb to project label (label || name).
const uri2crumbs = (uri: string = '', pathname: string): string[] => {
  const [scope, pathAndQuery = ''] = (uri || '').split('://')
  const [path, query] = pathAndQuery.split('?')
  const crumbs: string[] = path.split('/').filter(Boolean)

  // Add scope-based label
  if (scope?.includes('ayon+settings')) {
    crumbs.unshift(getSettingsScopeLabel(query))
  } else if (scope?.includes('ayon+entity')) {
    crumbs.unshift('Project')
  } else {
    const pathnameLabel = getPathnameLabel(pathname)
    if (pathnameLabel) {
      crumbs.unshift(pathnameLabel)
    } else {
      crumbs.unshift(...pathname.slice(1).split('/').filter(Boolean).map(upperFirst))
    }
  }

  // Add query parameter breadcrumbs
  const queryParams = parseQueryParams(query)
  const queryLevels = ['product', 'task', 'workfile', 'version', 'representation']

  queryLevels.forEach((level) => {
    if (queryParams[level]) {
      crumbs.push(queryParams[level])
    }
  })

  return crumbs
}

interface CrumbContext {
  project?: string
  path: string[]
}

// what the pill shows: the project (the switcher), then the path to the selected entity, or the
// crumbs of another URI; the sidebar and the tabs say which page this is
const getCrumbContext = (uri: string, pathname: string): CrumbContext => {
  const [, root, projectName] = pathname.split('/')
  const project = root === 'projects' && projectName ? decodeURIComponent(projectName) : undefined
  if (uri.startsWith('ayon+entity')) {
    const [, entityProject, ...path] = uri2crumbs(uri, pathname)
    return { project: entityProject, path }
  }
  return { project, path: uri ? uri2crumbs(uri, pathname) : [] }
}

// the path with `cut` levels left out: the middle ones first, then the first; the last stays
const collapsePath = (path: string[], cut: number): string[] => {
  if (!cut) return path
  const middle = path.slice(1, -1)
  const last = path[path.length - 1]
  return cut <= middle.length ? [path[0], '…', ...middle.slice(cut), last] : ['…', last]
}

interface ProjectThumbProps {
  projectName: string
  /** changes when a new thumbnail is uploaded (the image is cached for an hour) */
  updatedAt?: string
}

// the project's thumbnail, or a placeholder with the project icon when it has none (the server
// answers a 1px image); the image is hidden until it has loaded, so an empty one never shows
const ProjectThumb = ({ projectName, updatedAt }: ProjectThumbProps) => {
  const [state, setState] = useState<'loading' | 'shown' | 'empty'>('loading')
  return (
    <Styled.Thumb>
      {state === 'empty' ? (
        <Icon icon={PROJECT_ICON} />
      ) : (
        <img
          src={`/api/projects/${encodeURIComponent(projectName)}/thumbnail${
            updatedAt ? `?updatedAt=${encodeURIComponent(updatedAt)}` : ''
          }`}
          alt=""
          className={state}
          onLoad={(e) => setState(e.currentTarget.naturalWidth <= 1 ? 'empty' : 'shown')}
          onError={() => setState('empty')}
        />
      )}
    </Styled.Thumb>
  )
}

interface BreadcrumbsProps {
  /** opens the project switcher; without it the project name is plain text */
  onProjectsClick?: () => void
  projectsOpen?: boolean
}

const Breadcrumbs = ({ onProjectsClick, projectsOpen }: BreadcrumbsProps) => {
  const location = window.location

  const [localUri, setLocalUri] = useState<string>('')
  const [editMode, setEditMode] = useState<boolean>(false)
  // addon settings clear it with null
  const uri = useURIContext().uri ?? ''

  const inputRef = useRef<HTMLInputElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)

  // keep localUri in sync with real uri
  useEffect(() => {
    setLocalUri(uri)
  }, [uri])

  // when editing, focus and select all text
  useEffect(() => {
    if (!editMode) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editMode])

  const goThere = (e?: React.SyntheticEvent) => {
    e?.preventDefault()
    setEditMode(false)

    const target = getUriTargetUrl(localUri.trim(), location)
    if (!target) {
      toast.warning('Unsupported URI')
      setLocalUri(uri)
      return
    }

    // full load so every page reads the new uri fresh on mount
    location.assign(target)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setEditMode(false)
      setLocalUri(uri)
    }
  }

  const { project, path } = getCrumbContext(uri, location.pathname)
  // the project page has it already (ProjectContext); an upload refetches it
  const { data: projectData } = useGetProjectQuery(
    { projectName: project ?? '' },
    { skip: !project },
  )
  const thumb = project && (
    <ProjectThumb
      key={`${project}-${projectData?.updatedAt}`}
      projectName={project}
      updatedAt={projectData?.updatedAt}
    />
  )
  const fullText = [project, ...path].filter(Boolean).join(' / ')

  // the whole path when the bar has room for it; otherwise levels from the middle go, one at a
  // time, until it fits (the full path is in the tooltip)
  const [cut, setCut] = useState(0)
  const [room, setRoom] = useState(0)
  const measured = useRef('')
  useEffect(() => {
    if (!slotRef.current) return
    const observer = new ResizeObserver(([entry]) => setRoom(Math.round(entry.contentRect.width)))
    observer.observe(slotRef.current)
    return () => observer.disconnect()
  }, [])
  const hasSwitcher = !!onProjectsClick
  useLayoutEffect(() => {
    // a new path, other room or the text back from editing: start again from the whole path
    const key = `${fullText}|${room}|${hasSwitcher}|${editMode}`
    if (measured.current !== key) {
      measured.current = key
      if (cut) return setCut(0)
    }
    const text = textRef.current
    if (text && text.scrollWidth > text.clientWidth && cut < path.length - 1) setCut(cut + 1)
  }, [fullText, room, hasSwitcher, editMode, cut, path.length])
  const shownPath = collapsePath(path, cut)

  return (
    <Styled.Slot ref={slotRef}>
      <Styled.Group>
        <Styled.Pill id="context-pill">
          {onProjectsClick ? (
            <Styled.ProjectButton
              onClick={onProjectsClick}
              className={clsx({ open: projectsOpen, choose: !project })}
              aria-haspopup="dialog"
              aria-expanded={!!projectsOpen}
              data-tooltip={project ? 'Switch project' : undefined}
              data-tooltip-delay={500}
            >
              {thumb || <Icon icon={PROJECT_ICON} />}
              <strong>{project || 'Choose a project'}</strong>
              <Icon icon="expand_more" />
            </Styled.ProjectButton>
          ) : (
            project && (
              <Styled.ProjectButton as="span" style={{ cursor: 'default' }}>
                {thumb}
                <strong>{project}</strong>
              </Styled.ProjectButton>
            )
          )}
          {editMode ? (
            <Styled.Form onSubmit={goThere}>
              <input
                value={localUri}
                placeholder="Go to URI..."
                onChange={(e) => setLocalUri(e.target.value)}
                onBlur={() => setEditMode(false)}
                onKeyDown={handleKeyDown}
                ref={inputRef}
                aria-label="URI"
              />
              <Styled.PillButton icon="arrow_forward" onMouseDown={goThere} variant="text" />
            </Styled.Form>
          ) : (
            !!shownPath.length && (
              <Styled.Display
                onClick={() => setEditMode(true)}
                data-tooltip={`${fullText} (click to edit the URI)`}
                data-tooltip-delay={500}
              >
                <Styled.Text ref={textRef}>
                  {project && '/ '}
                  {shownPath.join(' / ')}
                </Styled.Text>
              </Styled.Display>
            )
          )}
        </Styled.Pill>
        {/* no path to click: the room after the pill opens the URI field, named while you point */}
        {!editMode && !shownPath.length && (
          <Styled.UriHint type="button" onClick={() => setEditMode(true)}>
            Go to URI…
          </Styled.UriHint>
        )}
        {/* shown while you point at the pill (the path itself opens the URI field) */}
        {!editMode && !!localUri && (
          <Styled.Actions>
            {localUri && (
              <Styled.PillButton
                icon="content_copy"
                onClick={() => copyToClipboard(localUri)}
                variant="text"
                data-tooltip="Copy URI"
              />
            )}
          </Styled.Actions>
        )}
      </Styled.Group>
    </Styled.Slot>
  )
}

export default Breadcrumbs
