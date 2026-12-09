import OrganizerEventList from './OrganizerEventList.jsx'
import useOrganizerEvents from '../hooks/useOrganizerEvents.js'

export default function OrganizerEventsPage() {
  const {
    changePage,
    changePerPage,
    changeStatusFilter,
    refresh,
    refreshVenues,
    ...view
  } = useOrganizerEvents()

  return (
    <OrganizerEventList
      {...view}
      onPageChange={changePage}
      onPerPageChange={changePerPage}
      onStatusFilterChange={changeStatusFilter}
      onRetry={refresh}
      onVenueRetry={refreshVenues}
    />
  )
}
