// @ynput/ayon-frontend-shared/components for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/components/index'

export const ProjectPageLayoutHost = lazyExport(
  () => import('@shared/components/AddonLayout/AddonLayout'),
  'ProjectPageLayoutHost',
)
export const SlicerHost = lazyExport(
  () => import('@shared/components/AddonLayout/AddonLayout'),
  'SlicerHost',
)
export const AddonListPicker = lazyExport(
  () => import('@shared/components/AddonLayout/AddonListPicker'),
  'AddonListPicker',
)
export const ProjectListHost = lazyExport(
  () => import('@shared/components/AddonLayout/StudioPageLayout'),
  'ProjectListHost',
)
export const StudioPageLayoutHost = lazyExport(
  () => import('@shared/components/AddonLayout/StudioPageLayout'),
  'StudioPageLayoutHost',
)
export const AttributeEditor = lazyExport(
  () => import('@shared/components/AttributeEditor/AttributeEditor'),
  'AttributeEditor',
)
export const AttributeEditorForm = lazyExport(
  () => import('@shared/components/AttributeEditor/AttributeEditorForm'),
  'AttributeEditorForm',
)
export const AttributesTable = lazyExport(
  () => import('@shared/components/AttributeEditor/AttributesTable'),
  'AttributesTable',
)
export const AttributeEditorPanel = lazyExport(
  () => import('@shared/components/AttributeEditor/AttributeEditorPanel'),
  'AttributeEditorPanel',
)
export const DetailsPanelAttributesEditor = lazyExport(
  () => import('@shared/components/DetailsPanelAttributes/DetailsPanelAttributesEditor'),
  'DetailsPanelAttributesEditor',
)
export const DescriptionSection = lazyExport(
  () => import('@shared/components/DetailsPanelDetails/DescriptionSection'),
  'DescriptionSection',
)
export const DetailsPanelDetails = lazyExport(
  () => import('@shared/components/DetailsPanelDetails/DetailsPanelDetails'),
  'DetailsPanelDetails',
)
export const EnumEditor = lazyExport(
  () => import('@shared/components/EnumEditor/EnumEditor'),
  'EnumEditor',
)
export const EnumEditorItem = lazyExport(
  () => import('@shared/components/EnumEditor/EnumEditorItem'),
  'default',
)
export const FilmstripEntityCard = lazyExport(
  () => import('@shared/components/Filmstrip/FilmstripEntityCard'),
  'FilmstripEntityCard',
)
export const LinksManager = lazyExport(
  () => import('@shared/components/LinksManager/LinksManager'),
  'LinksManager',
)
export const ListAttributeForm = lazyExport(
  () => import('@shared/components/ListAttributeForm/ListAttributeForm'),
  'ListAttributeForm',
)
export const LoginPage = lazyExport(
  () => import('@shared/components/LoginPage/LoginPage'),
  'LoginPage',
)
export const MarkdownEditor = lazyExport(
  () => import('@shared/components/MarkdownEditor/MarkdownEditor'),
  'default',
)
export const AddColumnButton = lazyExport(
  () => import('@shared/components/ProjectTableSettings/AddColumnButton'),
  'AddColumnButton',
)
export const ColumnsSettings = lazyExport(
  () => import('@shared/components/ProjectTableSettings/ColumnsSettings'),
  'ColumnsSettings',
)
export const ColumnsSettingsWithContext = lazyExport(
  () => import('@shared/components/ProjectTableSettings/ColumnsSettings'),
  'ColumnsSettingsWithContext',
)
export const ProjectTableSettings = lazyExport(
  () => import('@shared/components/ProjectTableSettings/ProjectTableSettings'),
  'ProjectTableSettings',
)
export const ReviewablesList = lazyExport(
  () => import('@shared/components/ReviewablesList/ReviewablesList'),
  'default',
)
export const SimpleForm = lazyExport(
  () => import('@shared/components/SimpleForm/SimpleForm'),
  'SimpleForm',
)
export const SimpleFormDialog = lazyExport(
  () => import('@shared/components/SimpleFormDialog/SimpleFormDialog'),
  'SimpleFormDialog',
)

// The markdown editor's own parts (lexical nodes, commands, transformers) bring the whole editor and
// have to be there at once, so addons get them from @ynput/ayon-frontend-shared/MarkdownEditor.
const movedToEditor = (name: string) =>
  function () {
    throw new Error(`Import ${name} from '@ynput/ayon-frontend-shared/MarkdownEditor'`)
  } as never
export const $createMediaNode = movedToEditor('$createMediaNode')
export const $createMentionNode = movedToEditor('$createMentionNode')
export const $createYouTubeNode = movedToEditor('$createYouTubeNode')
export const $getMarkdown = movedToEditor('$getMarkdown')
export const $isMediaNode = movedToEditor('$isMediaNode')
export const $isMentionNode = movedToEditor('$isMentionNode')
export const $isYouTubeNode = movedToEditor('$isYouTubeNode')
export const $setMarkdown = movedToEditor('$setMarkdown')
export const INSERT_MENTION_TRIGGER_COMMAND = movedToEditor('INSERT_MENTION_TRIGGER_COMMAND')
export const MARKDOWN_TRANSFORMERS = movedToEditor('MARKDOWN_TRANSFORMERS')
export const MENTION = movedToEditor('MENTION')
export const MediaNode = movedToEditor('MediaNode')
export const MentionNode = movedToEditor('MentionNode')
export const YouTubeNode = movedToEditor('YouTubeNode')
export const toggleBlockFormat = movedToEditor('toggleBlockFormat')
