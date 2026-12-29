import type { SupabaseClient } from '@supabase/supabase-js'
import type { Application, ApplicationInput, Contact, Note, Resume, Status, StatusChange } from './domain'

export interface AllData {
  applications: Application[]
  notes: Note[]
  contacts: Contact[]
  status_history: StatusChange[]
  resumes: Resume[]
}

export type ContactInput = Pick<Contact, 'name' | 'email' | 'phone' | 'job_title'>

export interface Api {
  loadAll(): Promise<AllData>
  saveApplication(id: string | null, input: ApplicationInput): Promise<void>
  setStatus(id: string, status: Status): Promise<void>
  deleteApplication(id: string): Promise<void>
  saveNote(id: string | null, applicationId: string, text: string): Promise<void>
  deleteNote(id: string): Promise<void>
  saveContact(id: string | null, applicationId: string, input: ContactInput): Promise<void>
  deleteContact(id: string): Promise<void>
  uploadResume(file: File, label: string): Promise<void>
  resumeLink(resume: Resume): Promise<string>
  deleteResume(resume: Resume): Promise<void>
}

type Table = 'applications' | 'notes' | 'contacts' | 'resumes'

const PAGE_SIZE = 1000
const MAX_RESUME_BYTES = 5_242_880
const LINK_SECONDS = 60
const RESUME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

export function createApi(client: SupabaseClient): Api {
  const files = client.storage.from('resumes')

  async function loadTable<T>(table: string): Promise<T[]> {
    const rows: T[] = []
    for (;;) {
      const { data, error } = await client
        .from(table)
        .select('*')
        .order('id')
        .range(rows.length, rows.length + PAGE_SIZE - 1)
      if (error) throw new Error(error.message)
      rows.push(...(data as T[]))
      if (data.length < PAGE_SIZE) return rows
    }
  }

  // The access rules hide a row without an error, so zero changed rows is a failure.
  function check(result: { data: unknown[] | null; error: { message: string } | null }): void {
    if (result.error) throw new Error(result.error.message)
    if (!result.data?.length) throw new Error('The change was not saved. Sign in again and retry.')
  }

  async function save(table: Table, id: string | null, values: object): Promise<void> {
    const query = id ? client.from(table).update(values).eq('id', id) : client.from(table).insert(values)
    check(await query.select('id'))
  }

  async function remove(table: Table, id: string): Promise<void> {
    check(await client.from(table).delete().eq('id', id).select('id'))
  }

  return {
    async loadAll() {
      const [applications, notes, contacts, status_history, resumes] = await Promise.all([
        loadTable<Application>('applications'),
        loadTable<Note>('notes'),
        loadTable<Contact>('contacts'),
        loadTable<StatusChange>('status_history'),
        loadTable<Resume>('resumes'),
      ])
      return { applications, notes, contacts, status_history, resumes }
    },
    saveApplication: (id, input) => save('applications', id, input),
    setStatus: (id, status) => save('applications', id, { status }),
    deleteApplication: (id) => remove('applications', id),
    saveNote: (id, application_id, text) => save('notes', id, { application_id, text }),
    deleteNote: (id) => remove('notes', id),
    saveContact: (id, application_id, input) => save('contacts', id, { application_id, ...input }),
    deleteContact: (id) => remove('contacts', id),

    async uploadResume(file, label) {
      const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
      const contentType = RESUME_TYPES[extension]
      if (!contentType) throw new Error('The resume must be a PDF or DOCX file.')
      if (file.size > MAX_RESUME_BYTES) throw new Error('The resume must not be larger than 5 MB.')
      if (file.size === 0) throw new Error('The resume file is empty.')
      const { data } = await client.auth.getSession()
      if (!data.session) throw new Error('Sign in again and retry.')
      const storage_path = `${data.session.user.id}/${crypto.randomUUID()}.${extension}`
      const upload = await files.upload(storage_path, file, { contentType })
      if (upload.error) throw new Error(upload.error.message)
      try {
        await save('resumes', null, { label, file_name: file.name, storage_path })
      } catch (error) {
        await files.remove([storage_path])
        throw error
      }
    },
    async resumeLink(resume) {
      const { data, error } = await files.createSignedUrl(resume.storage_path, LINK_SECONDS)
      if (error) throw new Error(error.message)
      return data.signedUrl
    },
    async deleteResume(resume) {
      const result = await client.from('resumes').delete().eq('id', resume.id).select('id')
      if (result.error?.code === '23503') throw new Error('This resume is in use by an application.')
      check(result)
      const { error } = await files.remove([resume.storage_path])
      if (error) throw new Error(error.message)
    },
  }
}
