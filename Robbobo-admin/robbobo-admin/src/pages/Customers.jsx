import { useMemo, useState } from 'react'
import { Download, Mail, Search, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const customers = [
  { id: 1, name: 'John Smith', email: 'john@example.com', country: 'United States', orders: 5, totalSpent: 4250.00, joined: '2026-01-10' },
  { id: 2, name: 'Sarah Johnson', email: 'sarah@example.com', country: 'United Kingdom', orders: 3, totalSpent: 2800.00, joined: '2026-01-15' },
  { id: 3, name: 'Mike Chen', email: 'mike@example.com', country: 'Canada', orders: 7, totalSpent: 6100.00, joined: '2025-12-20' },
  { id: 4, name: 'Emma Wilson', email: 'emma@example.com', country: 'Australia', orders: 2, totalSpent: 1120.00, joined: '2026-02-05' },
  { id: 5, name: 'Ahmed Hassan', email: 'ahmed@example.com', country: 'Ghana', orders: 4, totalSpent: 3200.00, joined: '2026-01-22' },
  { id: 6, name: 'Lisa Park', email: 'lisa@example.com', country: 'South Korea', orders: 6, totalSpent: 5460.00, joined: '2025-12-28' },
]

const Customers = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [search, setSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const canEdit = isSuperAdmin || hasPermission('customers', 'view')
  const canExport = isSuperAdmin || hasPermission('customers', 'export')

  const filteredCustomers = useMemo(() => customers.filter((customer) => {
    const haystack = `${customer.name} ${customer.email} ${customer.country}`.toLowerCase()
    return haystack.includes(search.toLowerCase())
  }), [search])

  const exportCsv = () => {
    if (!canExport) return
    const headers = ['Name', 'Email', 'Country', 'Orders', 'Total Spent', 'Joined']
    const rows = filteredCustomers.map((customer) => [customer.name, customer.email, customer.country, customer.orders, customer.totalSpent.toFixed(2), customer.joined])
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Customers</h1>
          <p className="text-sm text-gray-500">{customers.length} registered customers</p>
        </div>
        {canExport ? (
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">
            <Download size={16} />
            Export CSV
          </button>
        ) : null}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2 w-full max-w-md">
          <Search size={18} className="text-gray-400" />
          <input type="text" placeholder="Search customers..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 outline-none text-sm" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-6 py-3 font-semibold">Customer</th>
                <th className="px-6 py-3 font-semibold">Country</th>
                <th className="px-6 py-3 font-semibold">Orders</th>
                <th className="px-6 py-3 font-semibold">Total Spent</th>
                <th className="px-6 py-3 font-semibold">Joined</th>
                <th className="px-6 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.map((customer) => (
                <tr key={customer.id} onClick={() => setSelectedCustomer(customer)} className="cursor-pointer border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center text-sm font-bold">
                        {customer.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-semibold text-gray-800">{customer.name}</p>
                        <p className="text-xs text-gray-400">{customer.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{customer.country}</td>
                  <td className="px-6 py-4 font-semibold">{customer.orders}</td>
                  <td className="px-6 py-4 font-semibold">${customer.totalSpent.toFixed(2)}</td>
                  <td className="px-6 py-4 text-gray-500">{customer.joined}</td>
                  <td className="px-6 py-4">
                    <button onClick={(event) => event.stopPropagation()} disabled={!canEdit} className="p-1.5 text-gray-400 hover:text-orange-500 hover:bg-orange-50 rounded-lg transition disabled:cursor-not-allowed disabled:opacity-50">
                      <Mail size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCustomer ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-800">{selectedCustomer.name}</h2>
                <p className="text-sm text-gray-500">{selectedCustomer.email}</p>
              </div>
              <button type="button" onClick={() => setSelectedCustomer(null)} className="text-gray-400 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
              <div className="rounded-xl border border-gray-200 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Country</div><div className="mt-2 text-sm font-semibold text-gray-800">{selectedCustomer.country}</div></div>
              <div className="rounded-xl border border-gray-200 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Joined</div><div className="mt-2 text-sm font-semibold text-gray-800">{selectedCustomer.joined}</div></div>
              <div className="rounded-xl border border-gray-200 bg-blue-50 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Orders</div><div className="mt-2 text-2xl font-bold text-blue-700">{selectedCustomer.orders}</div></div>
              <div className="rounded-xl border border-gray-200 bg-green-50 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Total Spent</div><div className="mt-2 text-2xl font-bold text-green-700">${selectedCustomer.totalSpent.toFixed(2)}</div></div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default Customers
