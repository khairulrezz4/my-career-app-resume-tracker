import type { DragEvent } from 'react'
import { Marks, StatusSelect, type ViewProps } from './ApplicationParts'
import { STATUSES, type Status, sortApplications } from './domain'

export function Board({ applications, now, onOpen, onStatus }: ViewProps) {
  const sorted = sortApplications(applications, now)

  function drop(event: DragEvent, status: Status) {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/plain')
    const card = applications.find((application) => application.id === id)
    if (card && card.status !== status) onStatus(id, status)
  }

  return (
    <div className="board">
      {STATUSES.map((status) => {
        const cards = sorted.filter((application) => application.status === status)
        return (
          <section
            key={status}
            aria-label={status}
            data-status={status}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => drop(event, status)}
          >
            <h2>
              {status} <span className="count">{cards.length}</span>
            </h2>
            <ul>
              {cards.map((application) => (
                <li
                  key={application.id}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData('text/plain', application.id)}
                >
                  <button type="button" className="open" onClick={() => onOpen(application.id)}>
                    {application.company}
                  </button>
                  <p>{application.role}</p>
                  <Marks application={application} now={now} />
                  {application.next_action && <p>{application.next_action}</p>}
                  {application.next_action_due && <p className="due">Due {application.next_action_due}</p>}
                  <StatusSelect application={application} onStatus={onStatus} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
