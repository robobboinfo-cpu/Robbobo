import { createContext, useContext, useState, useEffect } from 'react'
import { supabase, supabaseConfigError } from '../lib/supabase'
import {
  authenticateAclUser,
  clearLocalStaffSession,
  getLocalStaffSession,
  setLocalStaffSession,
} from '../lib/aclStorage'
import {
  buildFullPermissions,
  canAccess,
} from '../lib/acl'
import {
  clearLocalAdminSession,
  DEV_ADMIN_EMAIL,
  DEV_ADMIN_PASSWORD,
  getLocalAdminSession,
  isLocalAdminFallbackAllowed,
  isAllowedAdminEmail,
  loginLocalAdmin,
} from '../lib/localAdminAuth'
import { recordAdminActivity } from '../lib/adminActivity'

const AuthContext = createContext()

export const useAuth = () => useContext(AuthContext)

const withTimeout = (promise, ms = 4000) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('Auth request timed out.')), ms)),
])

const normalizeUser = (session) => {
  const user = session?.user
  if (!user) return null
  const superAdmin = isAllowedAdminEmail(user.email)
  return {
    id: user.id,
    email: user.email,
    name: user.user_metadata?.name || user.user_metadata?.full_name || 'Admin',
    role: superAdmin ? 'super_admin' : (user.user_metadata?.role || 'user'),
    roleKey: superAdmin ? 'super_admin' : (user.user_metadata?.role || 'user'),
    permissions: superAdmin ? buildFullPermissions() : undefined,
    authSource: 'supabase',
  }
}

const isFetchStyleError = (error) => /fetch failed|failed to fetch|networkerror|network request/i.test(error?.message || '')

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authMode, setAuthMode] = useState('supabase')

  useEffect(() => {
    const resolveSessionUser = (session) => {
      const nextUser = normalizeUser(session)
      if (isAllowedAdminEmail(nextUser?.email)) {
        setAuthMode('supabase')
        clearLocalStaffSession()
        return nextUser
      }
      if (supabaseConfigError) {
        const staffSession = getLocalStaffSession()
        if (staffSession) {
          setAuthMode('staff')
          return staffSession
        }
        if (isLocalAdminFallbackAllowed()) {
          setAuthMode('local')
          return getLocalAdminSession()
        }
        setAuthMode('supabase')
        return null
      }
      clearLocalAdminSession()
      const staffSession = getLocalStaffSession()
      if (staffSession) {
        setAuthMode('staff')
        return staffSession
      }
      setAuthMode('supabase')
      return null
    }

    withTimeout(supabase.auth.getSession())
      .then(({ data: { session } }) => {
        setCurrentUser(resolveSessionUser(session))
        setLoading(false)
      })
      .catch(() => {
        if (isLocalAdminFallbackAllowed()) {
          setAuthMode('local')
          setCurrentUser(getLocalAdminSession())
          return
        }
        setAuthMode('supabase')
        setCurrentUser(null)
        setLoading(false)
      })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUser(resolveSessionUser(session))
    })

    return () => subscription.unsubscribe()
  }, [])

  const login = async (email, password) => {
    const normalizedEmail = String(email || '').trim().toLowerCase()
    clearLocalAdminSession()
    clearLocalStaffSession()

    try {
      if (isAllowedAdminEmail(normalizedEmail)) {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password })
        if (!error) {
          setAuthMode('supabase')
          return { success: true }
        }

        if (!(isFetchStyleError(error) || password === DEV_ADMIN_PASSWORD)) {
          const staffUser = await authenticateAclUser(supabase, normalizedEmail, password).catch(() => null)
          if (staffUser) {
            setAuthMode('staff')
            setCurrentUser(staffUser)
            setLocalStaffSession(staffUser)
            recordAdminActivity(supabase, {
              actorUserId: staffUser.id,
              actorEmail: staffUser.email,
              actorName: staffUser.name,
              roleKey: staffUser.roleKey,
              action: 'signed in',
              entityType: 'auth',
              entityId: staffUser.id,
              pageKey: 'login',
              description: `${staffUser.name} signed in to the admin dashboard.`,
            }).catch(() => {})
            return { success: true }
          }
          return { success: false, message: error.message }
        }

        const fallback = loginLocalAdmin({ email: normalizedEmail, password })
        if (fallback.success) {
          setAuthMode('local')
          setCurrentUser({
            ...fallback.user,
            role: 'super_admin',
            roleKey: 'super_admin',
            permissions: buildFullPermissions(),
            authSource: 'local',
          })
          return fallback
        }
      }

      const staffUser = await authenticateAclUser(supabase, normalizedEmail, password).catch(() => null)
      if (staffUser) {
        setAuthMode('staff')
        setCurrentUser(staffUser)
        setLocalStaffSession(staffUser)
        recordAdminActivity(supabase, {
          actorUserId: staffUser.id,
          actorEmail: staffUser.email,
          actorName: staffUser.name,
          roleKey: staffUser.roleKey,
          action: 'signed in',
          entityType: 'auth',
          entityId: staffUser.id,
          pageKey: 'login',
          description: `${staffUser.name} signed in to the admin dashboard.`,
        }).catch(() => {})
        return { success: true }
      }

      if (isAllowedAdminEmail(normalizedEmail)) {
        const fallback = loginLocalAdmin({ email: normalizedEmail, password })
        if (fallback.success) {
          setAuthMode('local')
          setCurrentUser({
            ...fallback.user,
            role: 'super_admin',
            roleKey: 'super_admin',
            permissions: buildFullPermissions(),
            authSource: 'local',
          })
          return fallback
        }
      }

      return { success: false, message: 'Invalid email or password.' }
    } catch (error) {
      const staffUser = await authenticateAclUser(supabase, normalizedEmail, password).catch(() => null)
      if (staffUser) {
        setAuthMode('staff')
        setCurrentUser(staffUser)
        setLocalStaffSession(staffUser)
        recordAdminActivity(supabase, {
          actorUserId: staffUser.id,
          actorEmail: staffUser.email,
          actorName: staffUser.name,
          roleKey: staffUser.roleKey,
          action: 'signed in',
          entityType: 'auth',
          entityId: staffUser.id,
          pageKey: 'login',
          description: `${staffUser.name} signed in to the admin dashboard.`,
        }).catch(() => {})
        return { success: true }
      }

      const fallback = loginLocalAdmin({ email: normalizedEmail, password })
      if (fallback.success) {
        setAuthMode('local')
        setCurrentUser({
          ...fallback.user,
          role: 'super_admin',
          roleKey: 'super_admin',
          permissions: buildFullPermissions(),
          authSource: 'local',
        })
        return fallback
      }
      return { success: false, message: 'Admin sign-in is unavailable right now. Please try again.' }
    }
  }

  const logout = async () => {
    if (currentUser?.authSource === 'staff') {
      recordAdminActivity(supabase, {
        actorUserId: currentUser.id,
        actorEmail: currentUser.email,
        actorName: currentUser.name,
        roleKey: currentUser.roleKey,
        action: 'signed out',
        entityType: 'auth',
        entityId: currentUser.id,
        pageKey: 'logout',
        description: `${currentUser.name} signed out of the admin dashboard.`,
      }).catch(() => {})
    }
    clearLocalAdminSession()
    clearLocalStaffSession()
    await supabase.auth.signOut()
    setAuthMode('supabase')
    setCurrentUser(null)
  }

  const hasPermission = (pageKey, action = 'view') => {
    if (!currentUser) return false
    if (currentUser.roleKey === 'super_admin' || isAllowedAdminEmail(currentUser.email)) return true
    return canAccess(currentUser.permissions, pageKey, action)
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#111827' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 32, height: 32, border: '3px solid #F97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
          <p style={{ color: '#9CA3AF', fontSize: 14 }}>Loading...</p>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        login,
        logout,
        authMode,
        isLiveSession: authMode === 'supabase',
        isSuperAdmin: currentUser?.roleKey === 'super_admin' || isAllowedAdminEmail(currentUser?.email),
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
