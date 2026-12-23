import { useState, useMemo, useCallback, type MouseEvent } from 'react'
import { toast } from 'react-toastify'
import { DataTable } from 'primereact/datatable'
import { Column } from 'primereact/column'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { TablePanel, Button, Spacer, Section, Toolbar } from '@ynput/ayon-react-components'
import ServiceDialog from './NewServiceDialog'
import ServiceDetailsPanel from './ServiceDetailsPanel'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import type { ServiceModel } from '@shared/api'
import { confirmDelete } from '@shared/util'
import styled from 'styled-components'
import { useListServicesQuery } from '@queries/services/getServices'
import { useDeleteServiceMutation, usePatchServiceMutation } from '@queries/services/updateServices'
import { confirmDialog } from '@shared/components/ConfirmDialog'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'

// the size of the status pills in the project tables
const StatusBadge = styled.span`
  display: inline-block;
  padding: 1px 6px;
  border-radius: var(--border-radius-m);
  line-height: 20px;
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

const formatStatus = (rowData: ServiceModel) => {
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

const ServicesPage = () => {
  const [showServiceDialog, setShowServiceDialog] = useState(false)
  const [editingService, setEditingService] = useState<ServiceModel | null>(null)
  const [selectedServices, setSelectedServices] = useState<string[]>([])

  const { data: servicesData } = useListServicesQuery(undefined, {
    pollingInterval: 2000,
  })
  const { services = [] } = servicesData || {}

  const [deleteService] = useDeleteServiceMutation()

  const deleteSelected = (selected: string[]) => {
    confirmDelete({
      label: 'Services',
      accept: async () => {
        const patches = selected ? selected : selectedServices

        const promises = patches.map((serviceName) => {
          return deleteService({ name: serviceName }).unwrap()
        })

        try {
          await Promise.all(promises)
          toast.success(`Services deleted`)
        } catch (error: any) {
          toast.error(error.data?.detail || 'Unable to delete services')
        }
      },
      showToasts: false,
    })
  }

  const [patchService] = usePatchServiceMutation()

  const toggleShouldRun = async (selected: string[], shouldRun: boolean) => {
    const patches = selected ? selected : selectedServices

    const promises = patches.map((serviceName) => {
      return patchService({ serviceName, patchServiceRequestModel: { shouldRun } }).unwrap()
    })

    try {
      await Promise.all(promises)
      toast.success(`Services ${shouldRun ? 'started' : 'stopped'}`)
    } catch (error: any) {
      toast.error(error.data?.detail || 'Unable to stop/start services')
    }
  }

  const handleEditService = (service: ServiceModel) => {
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
          } catch (error: any) {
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

  const selection = useMemo(() => {
    if (!services) return []
    return services.filter((i) => selectedServices.includes(i.name))
  }, [selectedServices, services])

  const selectedService = useMemo(() => {
    if (selection.length === 0) return null
    return selection[0]
  }, [selection])

  const getCtxMenuItems = useCallback(
    (data: ServiceModel) => {
      const serviceName = data.name

      const services = selectedServices.includes(serviceName) ? selectedServices : [serviceName]
      const isSingleService = services.length === 1
      const singleService = isSingleService ? services[0] : null

      const serviceObj = isSingleService
        ? servicesData?.services?.find((s) => s.name === singleService)
        : null

      return [
        {
          label: 'Start selected',
          disabled: !services.length,
          command: () => toggleShouldRun(services, true),
          icon: 'check',
        },
        {
          label: 'Stop selected',
          disabled: !services.length,
          command: () => toggleShouldRun(services, false),
          icon: 'cancel',
        },
        {
          label: 'Edit service',
          disabled: !isSingleService,
          command: () => serviceObj && handleEditService(serviceObj),
          icon: 'edit',
        },
        {
          label: 'Delete selected',
          disabled: !services.length,
          command: () => deleteSelected(services),
          danger: true,
          icon: 'delete',
        },
      ]
    },
    [selectedServices, servicesData?.services],
  )

  const [ctxMenuShow] = useCreateContextMenu([])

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
                <DataTable
                  value={services}
                  scrollable
                  scrollHeight="flex"
                  dataKey="name"
                  className="standard-rows"
                  selectionMode="multiple"
                  selection={selection}
                  onContextMenu={(e) =>
                    ctxMenuShow(
                      e.originalEvent as MouseEvent,
                      getCtxMenuItems(e.data as ServiceModel),
                    )
                  }
                  onSelectionChange={(e) => setSelectedServices(e.value.map((i) => i.name))}
                  onContextMenuSelectionChange={(e) => {
                    // the type is the selection's, the value is the clicked row
                    const { name } = e.value as unknown as ServiceModel
                    if (!selectedServices.includes(name)) setSelectedServices([name])
                  }}
                >
                  <Column field="name" header="Service name" sortable />
                  <Column field="addonName" header="Addon name" sortable />
                  <Column field="addonVersion" header="Addon version" sortable />
                  <Column field="service" header="Service" sortable />
                  <Column field="hostname" header="Host" sortable />
                  <Column
                    field="data.env.AYON_DEFAULT_SETTINGS_VARIANT"
                    header="Settings variant"
                    sortable
                  />
                  <Column
                    field="isRunning"
                    header="Status"
                    body={formatStatus}
                    style={{ maxWidth: 130 }}
                    sortable
                  />
                </DataTable>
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
