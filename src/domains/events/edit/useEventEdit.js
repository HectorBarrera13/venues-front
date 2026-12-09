import { useEffect, useRef, useState } from 'react'
import useCurrentUser from '../../../hooks/useCurrentUser.js'
import eventsApiClient from '../../../services/EventsApiClient.js'
import venueApiClient from '../../../services/VenueApiClient.js'
import {
  createEventPatchPayload,
  createSalesWindowPayload,
  createVenuePricingPayload,
  EventValidationError,
  formatDatetimeForInput,
  isEventLocked,
  thousandthsToUsdInput,
} from '../../../services/eventRegistration.js'
import { canAccessRoute, canManageEvent } from '../../../auth/access.js'
import { getSession, goToSignIn } from '../../../auth/session.js'

export { formatDatetimeForInput }

const EMPTY_DETAILS = {
  name: '',
  artist: '',
  tour: '',
  support_acts: [],
  event_starts_at: '',
  doors_open_at: '',
  description: '',
  poster_url: '',
}

const EMPTY_SALES = {
  starts_at: '',
  ends_at: '',
}

const EMPTY_SECTION_STATE = {
  pending: false,
  error: '',
  fields: {},
  successMessage: '',
}

function detailsFromEvent(event) {
  return {
    name: event?.name || '',
    artist: event?.artist || '',
    tour: event?.tour || '',
    support_acts: Array.isArray(event?.support_acts) ? event.support_acts : [],
    event_starts_at: formatDatetimeForInput(event?.event_starts_at),
    doors_open_at: formatDatetimeForInput(event?.doors_open_at),
    description: event?.description || '',
    poster_url: event?.poster_url || '',
  }
}

function salesFromEvent(event) {
  return {
    starts_at: formatDatetimeForInput(event?.sales_window?.starts_at),
    ends_at: formatDatetimeForInput(event?.sales_window?.ends_at),
  }
}

function arraysEqual(left = [], right = []) {
  if (left.length !== right.length) return false
  return left.every((value, index) => value === right[index])
}

function isDetailsDirty(form, originalEvent) {
  if (!originalEvent) return false
  const baseline = detailsFromEvent(originalEvent)
  return (
    form.name.trim() !== baseline.name.trim()
    || form.artist.trim() !== baseline.artist.trim()
    || form.tour.trim() !== baseline.tour.trim()
    || !arraysEqual(form.support_acts, baseline.support_acts)
    || form.event_starts_at !== baseline.event_starts_at
    || form.doors_open_at !== baseline.doors_open_at
    || form.description.trim() !== baseline.description.trim()
    || form.poster_url.trim() !== baseline.poster_url.trim()
  )
}

function isSalesDirty(form, originalEvent) {
  if (!originalEvent) return false
  const baseline = salesFromEvent(originalEvent)
  return form.starts_at !== baseline.starts_at || form.ends_at !== baseline.ends_at
}

function buildZoneRows(mapZones = [], originalEvent = null, venueId = '', priceOverrides = {}) {
  const existingById = new Map(
    originalEvent?.venue_id === venueId && Array.isArray(originalEvent?.zones)
      ? originalEvent.zones.map((zone) => [zone.venue_zone_id, zone])
      : [],
  )
  return mapZones.map((zone) => {
    const existing = existingById.get(zone.id)
    const basePrice = existing?.price ? thousandthsToUsdInput(existing.price) : ''
    const priceInput = Object.hasOwn(priceOverrides, zone.id) ? priceOverrides[zone.id] : basePrice
    return {
      venue_zone_id: zone.id,
      name: zone.name || zone.id,
      basePrice,
      priceInput,
    }
  })
}

export default function useEventEdit(eventId) {
  const { currentUser } = useCurrentUser()
  const [loadVersion, setLoadVersion] = useState(0)
  const [isLoaded, setIsLoaded] = useState(false)
  const [eventError, setEventError] = useState('')
  const [eventStatus, setEventStatus] = useState(0)
  const [catalogue, setCatalogue] = useState({ venues: [], loading: true, error: '' })
  const [originalEvent, setOriginalEvent] = useState(null)
  const [lockedByServer, setLockedByServer] = useState(false)

  const [detailsForm, setDetailsForm] = useState(EMPTY_DETAILS)
  const [detailsSubmission, setDetailsSubmission] = useState(EMPTY_SECTION_STATE)

  const [selectedVenueId, setSelectedVenueId] = useState('')
  const [mapResult, setMapResult] = useState(null)
  const [mapReloadTick, setMapReloadTick] = useState(0)
  const [zonePriceOverrides, setZonePriceOverrides] = useState({})
  const [venueSubmission, setVenueSubmission] = useState(EMPTY_SECTION_STATE)

  const [salesForm, setSalesForm] = useState(EMPTY_SALES)
  const [salesSubmission, setSalesSubmission] = useState(EMPTY_SECTION_STATE)

  const [scheduleSubmission, setScheduleSubmission] = useState({ pending: false, error: '', successMessage: '' })

  const activeControllers = useRef(new Set())

  const token = currentUser?.token
  const allowed = canAccessRoute(currentUser, '/events')
  const initialLoading = allowed && Boolean(eventId) && !isLoaded
  const isForbidden = Boolean(originalEvent && !canManageEvent(currentUser, originalEvent))
  const locked = lockedByServer || isEventLocked(originalEvent)
  const mapKey = isLoaded && selectedVenueId ? `${token}|${selectedVenueId}|${mapReloadTick}` : ''

  useEffect(() => {
    const controllers = activeControllers.current
    return () => {
      for (const controller of controllers) controller.abort()
      controllers.clear()
    }
  }, [])

  useEffect(() => {
    if (!allowed || !eventId) return

    const controller = new AbortController()

    Promise.allSettled([
      eventsApiClient.getEvent(eventId, { signal: controller.signal }),
      venueApiClient.getVenues({ signal: controller.signal }),
    ]).then(([eventResult, venueResult]) => {
      if (controller.signal.aborted || getSession()?.token !== token) return

      if (venueResult.status === 'fulfilled') {
        setCatalogue({ venues: venueResult.value, loading: false, error: '' })
      } else {
        setCatalogue({ venues: [], loading: false, error: 'No pudimos cargar los recintos disponibles.' })
      }

      if (eventResult.status === 'fulfilled') {
        const loadedEvent = eventResult.value
        setOriginalEvent(loadedEvent)
        setEventError('')
        setEventStatus(200)
        setDetailsForm(detailsFromEvent(loadedEvent))
        setSelectedVenueId(loadedEvent.venue_id || '')
        setZonePriceOverrides({})
        setSalesForm(salesFromEvent(loadedEvent))
      } else {
        const error = eventResult.reason
        if (error.status === 401) {
          goToSignIn()
          return
        }
        setEventError(error.message || 'No pudimos cargar la información del evento.')
        setEventStatus(error.status || 500)
      }

      setIsLoaded(true)
    })

    return () => controller.abort()
  }, [allowed, eventId, token, loadVersion])

  useEffect(() => {
    if (!mapKey || !selectedVenueId) return

    const controller = new AbortController()

    venueApiClient.getMap(selectedVenueId, { signal: controller.signal })
      .then((map) => {
        if (controller.signal.aborted || getSession()?.token !== token) return
        setMapResult({
          key: mapKey,
          version: map?.version ?? null,
          zones: Array.isArray(map?.zones) ? map.zones : [],
          error: '',
        })
      })
      .catch((error) => {
        if (controller.signal.aborted || getSession()?.token !== token) return
        if (error.status === 401) {
          goToSignIn()
          return
        }
        const message = error.status === 404
          ? 'Este recinto todavía no tiene un mapa de asientos guardado.'
          : (error.message || 'No pudimos cargar las zonas del recinto.')
        setMapResult({ key: mapKey, version: null, zones: [], error: message })
      })

    return () => controller.abort()
  }, [mapKey, selectedVenueId, token])

  const currentMap = mapKey && mapResult?.key === mapKey ? mapResult : null
  const mapState = {
    version: currentMap?.version ?? null,
    loading: Boolean(mapKey && !currentMap),
    error: currentMap?.error || '',
  }
  const zoneRows = currentMap && !currentMap.error
    ? buildZoneRows(currentMap.zones, originalEvent, selectedVenueId, zonePriceOverrides)
    : []

  const detailsDirty = isDetailsDirty(detailsForm, originalEvent)
  const mapUpgraded = Boolean(
    originalEvent?.venue_id
    && originalEvent.venue_id === selectedVenueId
    && Number.isSafeInteger(originalEvent.venue_map_version)
    && Number.isSafeInteger(mapState.version)
    && mapState.version > originalEvent.venue_map_version,
  )
  const venueDirty = Boolean(
    originalEvent && (
      selectedVenueId !== (originalEvent.venue_id || '')
      || mapUpgraded
      || zoneRows.some((row) => row.priceInput.trim() !== row.basePrice.trim())
    ),
  )
  const salesDirty = isSalesDirty(salesForm, originalEvent)
  const hasUnsavedChanges = !locked && (detailsDirty || venueDirty || salesDirty)

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined
    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  function retryLoad() {
    setIsLoaded(false)
    setEventError('')
    setEventStatus(0)
    setLoadVersion((value) => value + 1)
  }

  function updateDetailsField(name, value) {
    setDetailsForm((previous) => ({ ...previous, [name]: value }))
    setDetailsSubmission((previous) => ({
      ...previous,
      error: '',
      successMessage: '',
      fields: { ...previous.fields, [name]: '' },
    }))
  }

  function selectVenue(venueId) {
    setSelectedVenueId(venueId)
    setZonePriceOverrides({})
    setVenueSubmission(EMPTY_SECTION_STATE)
  }

  function updateZonePrice(zoneId, priceInput) {
    setZonePriceOverrides((previous) => ({ ...previous, [zoneId]: priceInput }))
    setVenueSubmission((previous) => ({
      ...previous,
      error: '',
      successMessage: '',
      fields: { ...previous.fields, [`zone:${zoneId}`]: '' },
    }))
  }

  function updateSalesField(name, value) {
    setSalesForm((previous) => ({ ...previous, [name]: value }))
    setSalesSubmission((previous) => ({
      ...previous,
      error: '',
      successMessage: '',
      fields: { ...previous.fields, [name]: '' },
    }))
  }

  function reloadCatalogue() {
    setCatalogue((previous) => ({ ...previous, loading: true, error: '' }))
    venueApiClient.getVenues()
      .then((venues) => setCatalogue({ venues, loading: false, error: '' }))
      .catch((error) => setCatalogue({ venues: [], loading: false, error: error.message }))
  }

  function reloadMap() {
    setMapReloadTick((value) => value + 1)
  }

  async function runGuarded(controller, task) {
    activeControllers.current.add(controller)
    try {
      return await task()
    } finally {
      activeControllers.current.delete(controller)
    }
  }

  async function submitDetails(extraSupportAct = '') {
    if (detailsSubmission.pending || initialLoading || isForbidden || locked) return false
    const session = getSession()
    if (!canManageEvent(session, originalEvent)) {
      if (!session) goToSignIn()
      return false
    }

    const trimmedExtra = extraSupportAct.trim()
    const effectiveForm = trimmedExtra && !detailsForm.support_acts.some((act) => act.toLowerCase() === trimmedExtra.toLowerCase())
      ? { ...detailsForm, support_acts: [...detailsForm.support_acts, trimmedExtra] }
      : detailsForm

    const controller = new AbortController()
    setDetailsSubmission({ pending: true, error: '', fields: {}, successMessage: '' })

    try {
      const patch = createEventPatchPayload(effectiveForm, originalEvent)
      const updated = await runGuarded(controller, () => (
        eventsApiClient.updateEvent(eventId, patch, { signal: controller.signal })
      ))
      if (controller.signal.aborted || getSession()?.token !== session.token) return false
      setOriginalEvent(updated)
      setDetailsForm(detailsFromEvent(updated))
      setDetailsSubmission({
        pending: false,
        error: '',
        fields: {},
        successMessage: 'Detalles del espectáculo guardados.',
      })
      return true
    } catch (error) {
      if (controller.signal.aborted || getSession()?.token !== session.token) return false
      if (error.status === 401) { goToSignIn(); return false }
      if (error.status === 409) setLockedByServer(true)
      setDetailsSubmission({
        pending: false,
        error: error.message || 'No pudimos actualizar los detalles del evento.',
        fields: error instanceof EventValidationError ? error.fields : {},
        successMessage: '',
      })
      return false
    }
  }

  async function submitVenue() {
    if (venueSubmission.pending || initialLoading || isForbidden || locked || mapState.loading) return
    const session = getSession()
    if (!canManageEvent(session, originalEvent)) {
      if (!session) goToSignIn()
      return
    }

    const controller = new AbortController()
    setVenueSubmission({ pending: true, error: '', fields: {}, successMessage: '' })

    try {
      const payload = createVenuePricingPayload(selectedVenueId, zoneRows, {
        venues: catalogue.venues,
        isScheduled: originalEvent?.status === 'Scheduled',
      })
      const updated = await runGuarded(controller, () => (
        eventsApiClient.setEventVenue(eventId, payload, { signal: controller.signal })
      ))
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      setOriginalEvent(updated)
      setSelectedVenueId(updated.venue_id || '')
      setZonePriceOverrides({})
      setMapResult({
        key: mapKey,
        version: updated.venue_map_version ?? mapState.version,
        zones: (updated.zones || []).map((zone) => ({
          id: zone.venue_zone_id,
          name: zone.name || zone.venue_zone_id,
        })),
        error: '',
      })
      setVenueSubmission({
        pending: false,
        error: '',
        fields: {},
        successMessage: 'Recinto y precios por zona guardados.',
      })
    } catch (error) {
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      if (error.status === 401) { goToSignIn(); return }
      if (error.status === 409) setLockedByServer(true)
      setVenueSubmission({
        pending: false,
        error: error.message || 'No pudimos guardar el recinto y sus precios.',
        fields: error instanceof EventValidationError ? error.fields : {},
        successMessage: '',
      })
    }
  }

  async function submitSalesWindow() {
    if (salesSubmission.pending || initialLoading || isForbidden || locked) return
    const session = getSession()
    if (!canManageEvent(session, originalEvent)) {
      if (!session) goToSignIn()
      return
    }

    const controller = new AbortController()
    setSalesSubmission({ pending: true, error: '', fields: {}, successMessage: '' })

    try {
      const payload = createSalesWindowPayload(salesForm, originalEvent?.event_starts_at)
      const updated = await runGuarded(controller, () => (
        eventsApiClient.setSalesWindow(eventId, payload, { signal: controller.signal })
      ))
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      setOriginalEvent(updated)
      setSalesForm(salesFromEvent(updated))
      setSalesSubmission({
        pending: false,
        error: '',
        fields: {},
        successMessage: 'Ventana de venta guardada.',
      })
    } catch (error) {
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      if (error.status === 401) { goToSignIn(); return }
      if (error.status === 409) setLockedByServer(true)
      setSalesSubmission({
        pending: false,
        error: error.message || 'No pudimos guardar la ventana de venta.',
        fields: error instanceof EventValidationError ? error.fields : {},
        successMessage: '',
      })
    }
  }

  async function submitSchedule() {
    if (scheduleSubmission.pending || initialLoading || isForbidden || locked || hasUnsavedChanges) return
    const session = getSession()
    if (!canManageEvent(session, originalEvent)) {
      if (!session) goToSignIn()
      return
    }

    const controller = new AbortController()
    setScheduleSubmission({ pending: true, error: '', successMessage: '' })

    try {
      const updated = await runGuarded(controller, () => (
        eventsApiClient.scheduleEvent(eventId, { signal: controller.signal })
      ))
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      setOriginalEvent(updated)
      setScheduleSubmission({
        pending: false,
        error: '',
        successMessage: updated.published_at
          ? 'Evento programado y publicado.'
          : 'Evento programado correctamente.',
      })
    } catch (error) {
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      if (error.status === 401) { goToSignIn(); return }
      if (error.status === 409) setLockedByServer(true)
      setScheduleSubmission({
        pending: false,
        error: error.message || 'No pudimos programar el evento.',
        successMessage: '',
      })
    }
  }

  return {
    eventId,
    event: originalEvent,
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
  }
}
