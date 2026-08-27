import { useEffect, useMemo, useState } from 'react'
import { Bell, Download, RotateCcw, Save, ShieldCheck, Store, Trash2, Truck } from 'lucide-react'
import { clearNotificationSeenState, defaultAdminSettings, exportAdminSettings, loadAdminSettings, resetAdminSettings, saveAdminSettings } from '../lib/settingsStorage'
import { useAuth } from '../context/AuthContext'

const Settings = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [settings, setSettings] = useState(defaultAdminSettings)
  const [saved, setSaved] = useState(false)
  const [status, setStatus] = useState('')
  const canEdit = isSuperAdmin || hasPermission('settings', 'edit')

  useEffect(() => {
    setSettings(loadAdminSettings())
  }, [])

  const summary = useMemo(() => ([
    { label: 'Store email', value: settings.storeEmail, icon: Store },
    { label: 'Free shipping threshold', value: `GHc${settings.freeShippingMin}`, icon: Truck },
    { label: 'Notifications', value: `${settings.orderNotifications ? 'Orders' : 'No orders'} / ${settings.contactNotifications ? 'Contacts' : 'No contacts'} / ${settings.visitNotifications ? 'Visits' : 'No visits'}`, icon: Bell },
    { label: 'COD', value: settings.cashOnDeliveryEnabled ? 'Enabled' : 'Disabled', icon: ShieldCheck },
  ]), [settings])

  const updateField = (name, value) => {
    if (!canEdit) return
    setSettings((current) => ({ ...current, [name]: value }))
    setSaved(false)
    setStatus('')
  }

  const handleSave = (e) => {
    e.preventDefault()
    if (!canEdit) {
      setStatus('You do not have permission to edit settings.')
      return
    }
    saveAdminSettings(settings)
    setSaved(true)
    setStatus('Settings saved locally for this admin workspace.')
    setTimeout(() => setSaved(false), 2000)
  }

  const resetDefaults = () => {
    if (!canEdit) {
      setStatus('You do not have permission to reset settings.')
      return
    }
    setSettings(defaultAdminSettings)
    resetAdminSettings()
    setSaved(false)
    setStatus('Settings reset to defaults.')
  }

  const clearNotificationHistory = () => {
    if (!canEdit) {
      setStatus('You do not have permission to reset notification counters.')
      return
    }
    clearNotificationSeenState()
    setStatus('Notification counters were reset. New live orders and contacts will appear as unread again.')
  }

  const downloadBackup = () => {
    exportAdminSettings(settings)
    setStatus('Settings backup downloaded.')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Settings</h1>
          <p className="text-sm text-gray-500">Manage store identity, fulfillment defaults, and admin notification preferences.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={downloadBackup}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <Download size={16} />
            Export
          </button>
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RotateCcw size={16} />
            Reset defaults
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        {summary.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-orange-50 text-orange-500">
                <Icon size={18} />
              </div>
              <div className="text-sm text-gray-500">{card.label}</div>
              <div className="mt-1 text-sm font-bold text-gray-800">{card.value}</div>
            </div>
          )
        })}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Store Information</h2>
          <div className="flex flex-col gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Store Name</label>
              <input
                type="text"
                value={settings.storeName}
                onChange={(e) => updateField('storeName', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Store Description</label>
              <textarea
                value={settings.storeDescription}
                onChange={(e) => updateField('storeDescription', e.target.value)}
                disabled={!canEdit}
                rows={3}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 resize-none disabled:bg-gray-100"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Contact Email</label>
                <input
                  type="email"
                  value={settings.storeEmail}
                  onChange={(e) => updateField('storeEmail', e.target.value)}
                  disabled={!canEdit}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={settings.storePhone}
                  onChange={(e) => updateField('storePhone', e.target.value)}
                  disabled={!canEdit}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Support reply target (hours)</label>
              <input
                type="number"
                value={settings.supportReplyHours}
                onChange={(e) => updateField('supportReplyHours', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Commerce Settings</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Currency</label>
              <select
                value={settings.currency}
                onChange={(e) => updateField('currency', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              >
                <option value="GHS">GHS (GHc)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (EUR)</option>
                <option value="GBP">GBP (GBP)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Tax Rate (%)</label>
              <input
                type="number"
                value={settings.taxRate}
                onChange={(e) => updateField('taxRate', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Free Shipping Minimum</label>
              <input
                type="number"
                value={settings.freeShippingMin}
                onChange={(e) => updateField('freeShippingMin', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Low Stock Threshold</label>
              <input
                type="number"
                value={settings.lowStockThreshold}
                onChange={(e) => updateField('lowStockThreshold', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Standard Shipping SLA (days)</label>
              <input
                type="number"
                value={settings.standardShippingDays}
                onChange={(e) => updateField('standardShippingDays', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Express Shipping SLA (days)</label>
              <input
                type="number"
                value={settings.expressShippingDays}
                onChange={(e) => updateField('expressShippingDays', e.target.value)}
                disabled={!canEdit}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Operations & Notifications</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              ['orderNotifications', 'Order notifications', 'Receive alerts for new storefront orders'],
              ['contactNotifications', 'Contact notifications', 'Receive alerts for new support messages'],
              ['visitNotifications', 'Visit notifications', 'Receive alerts when visitors browse the storefront'],
              ['marketingEmails', 'Marketing digests', 'Receive weekly performance digest emails'],
              ['cashOnDeliveryEnabled', 'Cash on delivery', 'Allow customers to place cash-on-delivery orders'],
            ].map(([key, label, help]) => (
              <label key={key} className="flex items-start justify-between gap-4 rounded-xl border border-gray-200 p-4">
                <div>
                  <div className="text-sm font-semibold text-gray-800">{label}</div>
                  <div className="text-xs text-gray-500 mt-1">{help}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={(e) => updateField(key, e.target.checked)}
                  disabled={!canEdit}
                  className="mt-1 h-4 w-4 accent-orange-500"
                />
              </label>
            ))}
          </div>
          <div className="mt-4">
            <label className="block text-sm font-semibold text-gray-700 mb-1">Maintenance / store notice</label>
            <textarea
              value={settings.maintenanceMessage}
              onChange={(e) => updateField('maintenanceMessage', e.target.value)}
              disabled={!canEdit}
              rows={3}
              placeholder="Optional note for internal operations or future maintenance messaging."
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-orange-500 resize-none disabled:bg-gray-100"
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={clearNotificationHistory}
              disabled={!canEdit}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Trash2 size={16} />
              Reset notification counters
            </button>
          </div>
        </div>

        {status ? <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{status}</div> : null}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={!canEdit}
            className="bg-orange-500 text-white font-semibold px-6 py-2.5 rounded-lg hover:bg-orange-600 transition flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={18} />
            {saved ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default Settings
