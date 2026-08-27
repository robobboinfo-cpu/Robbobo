const STORAGE_KEY = 'robbobo_admin_local_session'

export const DEV_ADMIN_EMAIL = 'robobboinfo@gmail.com'
export const LIVE_ADMIN_EMAILS = ['robobboinfo@gmail.com', 'kwakumireku@yahoo.com']
export const DEV_ADMIN_PASSWORD = 'admin123'

export const isAllowedAdminEmail = (email) =>
  LIVE_ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase())

const ADMIN_USER = {
  id: 'local-admin',
  email: DEV_ADMIN_EMAIL,
  name: 'Robbobo Admin',
  role: 'admin',
  localFallback: true,
}

const isLocalHost = () => {
  if (typeof window === 'undefined') return false
  return ['localhost', '127.0.0.1'].includes(window.location.hostname)
}

export const isLocalAdminFallbackAllowed = () => {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) return true
  return isLocalHost()
}

const getStorage = () => (typeof window !== 'undefined' ? window.localStorage : null)

export const getLocalAdminSession = () => {
  if (!isLocalAdminFallbackAllowed()) return null
  const storage = getStorage()
  if (!storage) return null
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) || 'null')
    return isAllowedAdminEmail(parsed?.email) ? parsed : null
  } catch {
    return null
  }
}

export const setLocalAdminSession = (email = DEV_ADMIN_EMAIL) => {
  if (!isLocalAdminFallbackAllowed()) return null
  const normalizedEmail = String(email || '').trim().toLowerCase()
  const fallbackUser = { ...ADMIN_USER, email: normalizedEmail }
  const storage = getStorage()
  if (!storage) return fallbackUser
  storage.setItem(STORAGE_KEY, JSON.stringify(fallbackUser))
  return fallbackUser
}

export const clearLocalAdminSession = () => {
  const storage = getStorage()
  if (!storage) return
  storage.removeItem(STORAGE_KEY)
}

export const loginLocalAdmin = ({ email, password }) => {
  if (!isLocalAdminFallbackAllowed()) {
    return { success: false, message: 'Local fallback login is disabled here. Use the real Supabase admin password.' }
  }

  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (!isAllowedAdminEmail(normalizedEmail) || password !== DEV_ADMIN_PASSWORD) {
    return { success: false, message: 'Invalid admin email or password.' }
  }

  return { success: true, user: setLocalAdminSession(normalizedEmail), localFallback: true }
}
