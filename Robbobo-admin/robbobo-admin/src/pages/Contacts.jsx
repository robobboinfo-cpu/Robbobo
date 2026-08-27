import { useEffect, useMemo, useState } from 'react'
import { Download, Loader, Mail, MessageSquare, Phone, Search, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

const Contacts = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [contacts, setContacts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [selectedContact, setSelectedContact] = useState(null)
  const canEdit = isSuperAdmin || hasPermission('contacts', 'edit')
  const canExport = isSuperAdmin || hasPermission('contacts', 'export')

  useEffect(() => {
    const fetchContacts = async () => {
      setLoading(true)
      setError('')

      const { data, error: contactsError } = await supabase
        .from('contacts')
        .select('*')
        .order('created_at', { ascending: false })

      if (contactsError) {
        setContacts([])
        setError(contactsError.message || 'Failed to load contact submissions.')
      } else {
        setContacts(data || [])
      }

      setLoading(false)
    }

    fetchContacts()
  }, [])

  const filteredContacts = useMemo(() => contacts.filter((contact) => {
    const haystack = `${contact.name || ''} ${contact.email || ''} ${contact.subject || ''} ${contact.message || ''}`.toLowerCase()
    return haystack.includes(search.toLowerCase())
  }), [contacts, search])

  const exportCsv = () => {
    if (!canExport) {
      setError('You do not have permission to export contact submissions.')
      return
    }

    const headers = ['Name', 'Email', 'Phone', 'Category', 'Subject', 'Message', 'Created At']
    const rows = filteredContacts.map((contact) => [
      contact.name || '',
      contact.email || '',
      contact.phone || '',
      contact.category || '',
      contact.subject || '',
      contact.message || '',
      contact.created_at ? new Date(contact.created_at).toLocaleString() : '',
    ])
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `contacts-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Contacts</h1>
          <p className="text-sm text-gray-500">Review customer messages submitted from the storefront contact page.</p>
        </div>
        {canExport ? (
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">
            <Download size={16} />
            Export CSV
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Total submissions</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{contacts.length}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Latest inquiry</p>
          <p className="mt-2 text-sm font-semibold text-gray-800">{contacts[0]?.subject || 'No submissions yet'}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Categories</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{new Set(contacts.map((contact) => contact.category).filter(Boolean)).size}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2 w-full max-w-md">
          <Search size={18} className="text-gray-400" />
          <input type="text" placeholder="Search messages..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 outline-none text-sm" />
        </div>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      <div className="grid gap-4">
        {filteredContacts.map((contact) => (
          <article key={contact.id} onClick={() => setSelectedContact(contact)} className="cursor-pointer rounded-xl border border-gray-200 bg-white p-6 transition hover:border-orange-300 hover:shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="inline-flex rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-orange-700">
                  {contact.category || 'general'}
                </div>
                <h2 className="text-lg font-bold text-gray-800">{contact.subject || 'No subject'}</h2>
                <div className="flex flex-wrap gap-4 text-sm text-gray-500">
                  <span className="inline-flex items-center gap-2"><Mail size={14} /> {contact.email}</span>
                  <span className="inline-flex items-center gap-2"><Phone size={14} /> {contact.phone || 'No phone'}</span>
                  <span>{contact.created_at ? new Date(contact.created_at).toLocaleString() : 'No timestamp'}</span>
                </div>
              </div>
              <div className="rounded-lg bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-700">
                {contact.name || 'Unknown sender'}
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm leading-7 text-gray-700">
              <div className="mb-2 inline-flex items-center gap-2 font-semibold text-gray-800"><MessageSquare size={15} /> Message</div>
              <p className="m-0 line-clamp-4 whitespace-pre-wrap">{contact.message}</p>
            </div>
          </article>
        ))}
      </div>

      {selectedContact ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-800">{selectedContact.subject || 'Contact details'}</h2>
                <p className="text-sm text-gray-500">{selectedContact.created_at ? new Date(selectedContact.created_at).toLocaleString() : 'No timestamp'}</p>
              </div>
              <button type="button" onClick={() => setSelectedContact(null)} className="text-gray-400 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-5 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Sender</div>
                  <div className="mt-2 text-sm font-semibold text-gray-800">{selectedContact.name || 'Unknown sender'}</div>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Category</div>
                  <div className="mt-2 text-sm font-semibold text-gray-800">{selectedContact.category || 'General'}</div>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-gray-200 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Email</div>
                  <div className="mt-2 break-all text-sm text-gray-800">{selectedContact.email || 'No email'}</div>
                </div>
                <div className="rounded-xl border border-gray-200 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Phone</div>
                  <div className="mt-2 text-sm text-gray-800">{selectedContact.phone || 'No phone'}</div>
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-gray-800"><MessageSquare size={15} /> Message</div>
                <p className="whitespace-pre-wrap text-sm leading-7 text-gray-700">{selectedContact.message}</p>
              </div>
              {canEdit && selectedContact.email ? (
                <div className="flex justify-end">
                  <a href={`mailto:${selectedContact.email}?subject=${encodeURIComponent(`Re: ${selectedContact.subject || 'Your message to Robbobo'}`)}`} className="inline-flex items-center gap-2 rounded-lg border border-orange-300 px-4 py-2 text-sm font-semibold text-orange-600 hover:bg-orange-50">
                    <Mail size={15} />
                    Reply by email
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default Contacts
