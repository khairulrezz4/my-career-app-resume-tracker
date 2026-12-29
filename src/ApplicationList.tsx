import { Marks, StatusSelect, type ViewProps } from './ApplicationParts'
import { sortApplications } from './domain'

export function ApplicationList({ applications, now, onOpen, onStatus }: ViewProps) {
  return (
    <table className="list">
      <thead>
        <tr>
          <th scope="col">Company</th>
          <th scope="col">Role</th>
          <th scope="col">Status</th>
          <th scope="col">Date applied</th>
          <th scope="col">Next action</th>
        </tr>
      </thead>
      <tbody>
        {sortApplications(applications, now).map((application) => (
          <tr key={application.id} data-status={application.status}>
            <th scope="row">
              <button type="button" className="open" onClick={() => onOpen(application.id)}>
                {application.company}
              </button>
              <Marks application={application} now={now} />
            </th>
            <td>{application.role}</td>
            <td>
              <StatusSelect application={application} onStatus={onStatus} />
            </td>
            <td>{application.date_applied}</td>
            <td>
              {application.next_action}
              {application.next_action_due && <span className="due">Due {application.next_action_due}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
