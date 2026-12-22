import { useState, useMemo } from 'react'
import { toast } from 'react-toastify'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { TablePanel, Button, Spacer, Section, Toolbar } from '@ynput/ayon-react-components'
import ServiceDialog from './NewServiceDialog'
import ServiceDetailsPanel from './ServiceDetailsPanel'
import { RecordsTable } from '@shared/containers'
import { confirmDelete } from '@shared/util'
import styled from 'styled-components'
import { useListServicesQuery } from '@queries/services/getServices'
import { useDeleteServiceMutation, usePatchServiceMutation } from '@queries/services/updateServices'
import { confirmDialog } from 'primereact/confirmdialog'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'

// the size of the status pills in the project tables
const StatusBadge = styled.span`
  display: inline-block;
  padding: 1px 6px;
  border-radius: var(--border-radius-m);
  line-height: 20px;
  white-space: nowrap;
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);

  &.running {
    background-color: var(--md-sys-color-tertiary-container);
    color: var(--md-sys-color-on-tertiary-container);
  }

  &.not-running,
  &.unreachable {
    background-color: var(--md-sys-color-error-container);
    color: var(--md-sys-color-on-error-container);
  }

  &.stopping {
    background-color: var(--md-sys-color-warning-container);
    color: var(--md-sys-color-on-warning-container);
  }
`

const formatStatus = (rowData) => {
  if (rowData.lastSeenDelta === undefined || rowData.lastSeenDelta === null)
    return <StatusBadge>Unknown</StatusBadge>
  if (rowData.lastSeenDelta > 10000)
    return <StatusBadge className="unreachable">Worker unreachable</StatusBadge>

  if (rowData.data?.error) {
    const errMessage = rowData.data.error
    return (
      <StatusBadge className="unreachable" data-tooltip={errMessage}>
        Error
      </StatusBadge>
    )
  }

  if (!rowData.shouldRun)
    return rowData.isRunning ? (
      <StatusBadge className="stopping">Stopping</StatusBadge>
    ) : (
      <StatusBadge className="disabled">Disabled</StatusBadge>
    )

  return rowData.isRunning ? (
    <StatusBadge className="running">Running</StatusBadge>
  ) : (
    <StatusBadge className="not-running">Not running</StatusBadge>
  )
}

const COLUMNS = [
  {
    id: 'name',
    header: 'Service name',
    accessorKey: 'name',
    size: 170,
    meta: { listTableGrow: true },
  },
  { id: 'addonName', header: 'Addon name', accessorKey: 'addonName', size: 110, minSize: 100 },
  {
    id: 'addonVersion',
    header: 'Addon version',
    accessorKey: 'addonVersion',
    size: 120,
    minSize: 110,
  },
  { id: 'service', header: 'Service', accessorKey: 'service', size: 110 },
  { id: 'hostname', header: 'Host', accessorKey: 'hostname', size: 110 },
  {
    id: 'variant',
    header: 'Settings variant',
    accessorFn: ({ data }) => data?.env?.AYON_DEFAULT_SETTINGS_VARIANT,
    size: 130,
    minSize: 120,
  },
  {
    id: 'status',
    header: 'Status',
    accessorKey: 'isRunning',
    size: 160,
    minSize: 130,
    cell: ({ row }) => formatStatus(row.original),
  },
]

const detailsMinWidth = 450
const detailsMaxWidth = '40vw'
const detailsMaxMaxWidth = 700

const ServicesPage = () => {
  const [showServiceDialog, setShowServiceDialog] = useState(false)
  const [editingService, setEditingService] = useState(null)
  const [selectedServices, setSelectedServices] = useState([])

  const { data: servicesData, isLoading } = useListServicesQuery(undefined, {
    pollingInterval: 2000,
  })
  const services = useMemo(() => servicesData?.services || [], [servicesData])

  const [deleteService] = useDeleteServiceMutation()

  const deleteSelected = (selected) => {
    confirmDelete({
      label: 'Services',
      accept: async () => {
        const promises = selected.map((serviceName) => {
          return deleteService({ name: serviceName }).unwrap()
        })

        try {
          await Promise.all(promises)
          toast.success(`Services deleted`)
        } catch (error) {
          toast.error(error.data?.detail || 'Unable to delete services')
        }
      },
      showToasts: false,
    })
  }

  const [patchService] = usePatchServiceMutation()

  const toggleShouldRun = async (selected, shouldRun) => {
    const promises = selected.map((serviceName) => {
      return patchService({ serviceName, patchServiceRequestModel: { shouldRun } }).unwrap()
    })

    try {
      await Promise.all(promises)
      toast.success(`Services ${shouldRun ? 'started' : 'stopped'}`)
    } catch (error) {
      toast.error(error.data?.detail || 'Unable to stop/start services')
    }
  }

  const handleEditService = (service) => {
    // Check if the service is running (shouldRun is true)
    if (service.shouldRun) {
      confirmDialog({
        message: 'The service must be stopped before editing. Do you want to stop it now?',
        header: 'Stop service',
        acceptLabel: 'Yes, stop service',
        rejectLabel: 'No, cancel',
        accept: async () => {
          try {
            // Stop the service
            await patchService({
              serviceName: service.name,
              patchServiceRequestModel: { shouldRun: false },
            }).unwrap()

            toast.success('Service stopped')

            // Set small timeout to ensure service has time to update its status
            setEditingService({ ...service, shouldRun: false })
            setShowServiceDialog(true)
          } catch (error) {
            toast.error(`Unable to stop service: ${error.data?.detail || error.message}`)
          }
        },
        reject: () => {
          // Do nothing, dialog will close
        },
      })
    } else {
      // If service is already stopped, open edit dialog directly
      setEditingService(service)
      setShowServiceDialog(true)
    }
  }

  const handleCloseDialog = () => {
    setShowServiceDialog(false)
    setEditingService(null)
  }

  const selection = useMemo(
    () => services.filter((i) => selectedServices.includes(i.name)),
    [selectedServices, services],
  )

  const selectedService = useMemo(() => {
    if (selection.length === 0) return null
    return selection[0]
  }, [selection])

  const getMenuItems = (_e, { selectedRows }) => {
    const isSingleService = selectedRows.length === 1

    return [
      {
        label: 'Start selected',
        command: () => toggleShouldRun(selectedRows, true),
        icon: 'check',
      },
      {
        label: 'Stop selected',
        command: () => toggleShouldRun(selectedRows, false),
        icon: 'cancel',
      },
      {
        label: 'Edit service',
        disabled: !isSingleService,
        command: () => handleEditService(services.find((s) => s.name === selectedRows[0])),
        icon: 'edit',
      },
      {
        label: 'Delete selected',
        command: () => deleteSelected(selectedRows),
        danger: true,
        icon: 'delete',
      },
    ]
  }

  // Generate dynamic title based on selected service
  const pageTitle = useMemo(() => {
    if (selectedService && selectedService.addonName) {
      return `Services • ${selectedService.addonName} • AYON`
    }
    return 'Services • AYON'
  }, [selectedService])

  return (
    <>
      <DocumentTitle title={pageTitle} />
      <main>
        {showServiceDialog && (
          <ServiceDialog onHide={handleCloseDialog} editService={editingService} />
        )}
        <Section>
          <Toolbar>
            <Button
              icon="add"
              label="New service"
              onClick={() => {
                setEditingService(null)
                setShowServiceDialog(true)
              }}
            />
            <Spacer />
          </Toolbar>
          <Splitter
            layout="horizontal"
            style={{ flex: 1, overflow: 'hidden' }}
            stateKey="services-splitter"
            gutterSize={selectedService ? 4 : 0}
          >
            <SplitterPanel size={70}>
              <TablePanel style={{ height: '100%' }}>
                <RecordsTable
                  ariaLabel="Services"
                  data={services}
                  columns={COLUMNS}
                  getRowId={(service) => service.name}
                  isLoading={isLoading}
                  emptyMessage="No services"
                  enableSorting
                  multiSelection
                  selectedRows={selection.map((service) => service.name)}
                  onSelectedRowsChange={setSelectedServices}
                  rowContextMenuBuilders={[getMenuItems]}
                />
              </TablePanel>
            </SplitterPanel>
            {selectedService ? (
              <SplitterPanel size={50}>
                <ServiceDetailsPanel
                  service={selectedService}
                  onClose={() => setSelectedServices([])}
                  onEdit={handleEditService}
                />
              </SplitterPanel>
            ) : (
              <SplitterPanel style={{ maxWidth: 0 }} />
            )}
          </Splitter>
        </Section>
      </main>
    </>
  )
}

export default ServicesPage
