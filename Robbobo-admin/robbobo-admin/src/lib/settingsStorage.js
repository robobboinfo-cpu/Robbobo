const SETTINGS_STORAGE_KEY = 'rbb_admin_settings'
const STORAGE_KEY_ORDERS = 'rbb_admin_orders_seen_at'
const STORAGE_KEY_CONTACTS = 'rbb_admin_contacts_seen_at'
const STORAGE_KEY_VISITS = 'rbb_admin_visits_seen_at'

export const defaultAdminSettings = {
  storeName: 'Robbobo',
  storeEmail: 'support@robbobo.com',
  storePhone: '+233 20 000 0000',
  currency: 'GHS',
  taxRate: '5',
  freeShippingMin: '500',
  storeDescription: 'Robbobo is a single-store retail experience for electronics, fashion, home, beauty, and everyday essentials.',
  supportReplyHours: '24',
  lowStockThreshold: '10',
  orderNotifications: true,
  contactNotifications: true,
  visitNotifications: true,
  marketingEmails: false,
  cashOnDeliveryEnabled: true,
  standardShippingDays: '5',
  expressShippingDays: '2',
  maintenanceMessage: '',
}

export const loadAdminSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    return raw ? { ...defaultAdminSettings, ...JSON.parse(raw) } : defaultAdminSettings
  } catch {
    return defaultAdminSettings
  }
}

export const saveAdminSettings = (settings) => {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
}

export const resetAdminSettings = () => {
  localStorage.removeItem(SETTINGS_STORAGE_KEY)
}

export const exportAdminSettings = (settings) => {
  const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'robbobo-admin-settings.json'
  anchor.click()
  URL.revokeObjectURL(url)
}

export const clearNotificationSeenState = () => {
  localStorage.removeItem(STORAGE_KEY_ORDERS)
  localStorage.removeItem(STORAGE_KEY_CONTACTS)
  localStorage.removeItem(STORAGE_KEY_VISITS)
}
