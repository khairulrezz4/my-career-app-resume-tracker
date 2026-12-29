import { type Application, isOverdue, needsFollowUp, STATUSES, type Status } from './domain'

export interface ViewProps {
  applications: Application[]
  now: Date
  onOpen: (id: string) => void
  onStatus: (id: string, status: Status) => void
}

export function Marks({ application, now }: { application: Application; now: Date }) {
  return (
    <>
      {isOverdue(application, now) && <span className="mark overdue">Overdue</span>}
      {needsFollowUp(application, now) && <span className="mark follow-up">Follow up</span>}
    </>
  )
}

export function StatusSelect({
  application,
  onStatus,
}: {
  application: Application
  onStatus: ViewProps['onStatus']
}) {
  return (
    <select
      aria-label={`Status of ${application.company}, ${application.role}`}
      value={application.status}
      onChange={(event) => onStatus(application.id, event.target.value as Status)}
    >
      {STATUSES.map((status) => (
        <option key={status}>{status}</option>
      ))}
    </select>
  )
}
