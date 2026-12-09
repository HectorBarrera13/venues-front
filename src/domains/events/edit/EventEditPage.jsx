import useEventEdit from './useEventEdit.js'
import EventEditForm from './EventEditForm.jsx'

export default function EventEditPage({ eventId }) {
  const {
    event,
    detailsForm,
    detailsSubmission,
    detailsDirty,
    catalogue,
    selectedVenueId,
    mapState,
    mapUpgraded,
    zoneRows,
    venueSubmission,
    venueDirty,
    salesForm,
    salesSubmission,
    salesDirty,
    hasUnsavedChanges,
    scheduleSubmission,
    initialLoading,
    eventError,
    eventStatus,
    isForbidden,
    allowed,
    locked,
    retryLoad,
    updateDetailsField,
    selectVenue,
    updateZonePrice,
    updateSalesField,
    reloadCatalogue,
    reloadMap,
    submitDetails,
    submitVenue,
    submitSalesWindow,
    submitSchedule,
  } = useEventEdit(eventId)

  if (initialLoading) {
    return (
      <section className="event-edit-workspace" aria-busy="true" role="status">
        <p className="sr-only">Cargando evento para edición…</p>
        <div className="skeleton-card">
          <div className="skeleton-line skeleton-line--short" />
          <div className="skeleton-line skeleton-line--title" />
          <div className="skeleton-line" />
        </div>
        <div className="skeleton-card">
          <div className="skeleton-line skeleton-line--title" />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
        </div>
      </section>
    )
  }

  if (!allowed || isForbidden) {
    return (
      <section className="state-panel state-panel--error" role="alert">
        <div className="state-panel-inner">
          <h1>No tienes permiso para editar este evento</h1>
          <p>Solo el organizador que creó el evento puede modificarlo.</p>
          <a className="primary-button" href="/events">
            Volver a mis eventos
          </a>
        </div>
      </section>
    )
  }

  if (eventError) {
    if (eventStatus === 404) {
      return (
        <section className="state-panel state-panel--error" role="alert">
          <div className="state-panel-inner">
            <h1>Evento no encontrado</h1>
            <p>El evento solicitado no existe o fue retirado del sistema.</p>
            <a className="primary-button" href="/events">
              Volver a mis eventos
            </a>
          </div>
        </section>
      )
    }

    return (
      <section className="state-panel state-panel--error" role="alert">
        <div className="state-panel-inner">
          <h1>No pudimos cargar el evento</h1>
          <p>{eventError}</p>
          <div className="state-panel-actions">
            <button type="button" className="primary-button" onClick={retryLoad}>
              Reintentar
            </button>
            <a className="secondary-button" href="/events">
              Volver a mis eventos
            </a>
          </div>
        </div>
      </section>
    )
  }

  return (
    <EventEditForm
      eventId={eventId}
      event={event}
      locked={locked}
      detailsForm={detailsForm}
      detailsSubmission={detailsSubmission}
      detailsDirty={detailsDirty}
      catalogue={catalogue}
      selectedVenueId={selectedVenueId}
      mapState={mapState}
      mapUpgraded={mapUpgraded}
      zoneRows={zoneRows}
      venueSubmission={venueSubmission}
      venueDirty={venueDirty}
      salesForm={salesForm}
      salesSubmission={salesSubmission}
      salesDirty={salesDirty}
      hasUnsavedChanges={hasUnsavedChanges}
      scheduleSubmission={scheduleSubmission}
      onChangeDetailsField={updateDetailsField}
      onSelectVenue={selectVenue}
      onChangeZonePrice={updateZonePrice}
      onChangeSalesField={updateSalesField}
      onReloadCatalogue={reloadCatalogue}
      onReloadMap={reloadMap}
      onSubmitDetails={submitDetails}
      onSubmitVenue={submitVenue}
      onSubmitSalesWindow={submitSalesWindow}
      onSubmitSchedule={submitSchedule}
    />
  )
}
