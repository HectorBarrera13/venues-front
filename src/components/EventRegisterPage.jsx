import EventRegisterForm from './EventRegisterForm.jsx'
import useEventRegistration from '../hooks/useEventRegistration.js'

export default function EventRegisterPage() {
  const { submission, submit } = useEventRegistration()
  return <EventRegisterForm submission={submission} onSubmit={submit} />
}
