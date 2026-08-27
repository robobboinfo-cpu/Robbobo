import { DEFAULT_ACL_ROLES, getRoleByKey, normalizePermissions, normalizeRoles, roleNameToKey } from './acl'

const LOCAL_ROLES_KEY = 'robbobo_admin_acl_roles'
const LOCAL_USERS_KEY = 'robbobo_admin_acl_users'
const STAFF_SESSION_KEY = 'robbobo_admin_staff_session'
const STAFF_TABLE = 'admin_acl_users'
const ROLE_TABLE = 'admin_acl_roles'
const AUTH_RPC = 'authenticate_admin_acl_user'

const getStorage = () => (typeof window !== 'undefined' ? window.localStorage : null)

const randomId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `acl-${Date.now()}-${Math.random().toString(16).slice(2)}`)

const readJson = (key, fallback) => {
  const storage = getStorage()
  if (!storage) return fallback
  try {
    const raw = storage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const writeJson = (key, value) => {
  const storage = getStorage()
  if (!storage) return
  storage.setItem(key, JSON.stringify(value))
}

export const slugifyHandle = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '.')
  .replace(/^\.+|\.+$/g, '')

export const buildGeneratedEmail = (firstName, lastName, existingEmails = [], domain = 'robbobo.com') => {
  const baseName = [slugifyHandle(firstName), slugifyHandle(lastName)].filter(Boolean).join('.')
  const seed = baseName || `staff.${Date.now()}`
  const used = new Set(existingEmails.map((email) => String(email || '').trim().toLowerCase()))
  let candidate = `${seed}@${domain}`
  let suffix = 2
  while (used.has(candidate)) {
    candidate = `${seed}${suffix}@${domain}`
    suffix += 1
  }
  return candidate
}

export const hashPassword = async (value) => {
  const normalized = String(value || '')
  const data = new TextEncoder().encode(normalized)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const normalizeUserRecord = (user, roles = DEFAULT_ACL_ROLES) => {
  const role = getRoleByKey(roles, user?.roleKey) || DEFAULT_ACL_ROLES[0]
  const customPermissions = user?.customPermissions ? normalizePermissions(user.customPermissions) : null
  return {
    id: user?.id || randomId(),
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    email: String(user?.email || '').trim().toLowerCase(),
    username: user?.username || '',
    roleKey: role.key,
    passwordHash: user?.passwordHash || '',
    customPermissions,
    permissions: normalizePermissions(customPermissions || role.permissions),
    isActive: user?.isActive !== false,
    lastActivityAt: user?.lastActivityAt || null,
    lastActivityAction: user?.lastActivityAction || '',
    lastActivityDescription: user?.lastActivityDescription || '',
    lastPageKey: user?.lastPageKey || '',
    createdAt: user?.createdAt || new Date().toISOString(),
    updatedAt: user?.updatedAt || new Date().toISOString(),
  }
}

export const loadLocalAclRoles = () => normalizeRoles(readJson(LOCAL_ROLES_KEY, DEFAULT_ACL_ROLES))

export const saveLocalAclRoles = (roles) => writeJson(LOCAL_ROLES_KEY, normalizeRoles(roles))

export const loadLocalAclUsers = (roles = DEFAULT_ACL_ROLES) => {
  const raw = readJson(LOCAL_USERS_KEY, [])
  return Array.isArray(raw) ? raw.map((user) => normalizeUserRecord(user, roles)) : []
}

export const saveLocalAclUsers = (users, roles = DEFAULT_ACL_ROLES) => {
  writeJson(LOCAL_USERS_KEY, users.map((user) => normalizeUserRecord(user, roles)))
}

export const getLocalStaffSession = () => readJson(STAFF_SESSION_KEY, null)

export const setLocalStaffSession = (session) => writeJson(STAFF_SESSION_KEY, session)

export const clearLocalStaffSession = () => {
  const storage = getStorage()
  if (!storage) return
  storage.removeItem(STAFF_SESSION_KEY)
}

export const fetchAclRoles = async (supabase) => {
  const { data, error } = await supabase.from(ROLE_TABLE).select('*').order('created_at', { ascending: true })
  if (error) throw error
  const roles = (data || []).map((role) => ({
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description || '',
    permissions: normalizePermissions(role.permissions),
    isSystem: Boolean(role.is_system),
  }))
  return normalizeRoles(roles)
}

export const seedAclRolesIfEmpty = async (supabase) => {
  const { count, error } = await supabase.from(ROLE_TABLE).select('*', { count: 'exact', head: true })
  if (error) throw error
  if ((count || 0) > 0) return false
  const payload = DEFAULT_ACL_ROLES.map((role) => ({
    key: role.key,
    name: role.name,
    description: role.description,
    permissions: role.permissions,
    is_system: Boolean(role.isSystem),
  }))
  const { error: insertError } = await supabase.from(ROLE_TABLE).insert(payload)
  if (insertError) throw insertError
  return true
}

export const fetchAclUsers = async (supabase, roles = DEFAULT_ACL_ROLES) => {
  const { data, error } = await supabase.from(STAFF_TABLE).select('*').order('created_at', { ascending: false })
  if (error) throw error
  return (data || []).map((user) => normalizeUserRecord({
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    username: user.username,
    roleKey: user.role_key,
    passwordHash: user.password_hash,
    customPermissions: user.custom_permissions,
    isActive: user.is_active,
    lastActivityAt: user.last_activity_at,
    lastActivityAction: user.last_activity_action,
    lastActivityDescription: user.last_activity_description,
    lastPageKey: user.last_page_key,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  }, roles))
}

export const upsertAclRole = async (supabase, role) => {
  const payload = {
    id: role.id,
    key: role.key || roleNameToKey(role.name),
    name: role.name,
    description: role.description || '',
    permissions: normalizePermissions(role.permissions),
    is_system: Boolean(role.isSystem),
    updated_at: new Date().toISOString(),
  }
  const { data, error } = await supabase.from(ROLE_TABLE).upsert([payload], { onConflict: 'key' }).select().single()
  if (error) throw error
  return {
    id: data.id,
    key: data.key,
    name: data.name,
    description: data.description || '',
    permissions: normalizePermissions(data.permissions),
    isSystem: Boolean(data.is_system),
  }
}

export const deleteAclRole = async (supabase, roleKey) => {
  const { error } = await supabase.from(ROLE_TABLE).delete().eq('key', roleKey)
  if (error) throw error
}

export const upsertAclUser = async (supabase, user, roles = DEFAULT_ACL_ROLES) => {
  const normalized = normalizeUserRecord(user, roles)
  const payload = {
    id: normalized.id,
    first_name: normalized.firstName,
    last_name: normalized.lastName,
    email: normalized.email,
    username: normalized.username,
    role_key: normalized.roleKey,
    password_hash: normalized.passwordHash,
    custom_permissions: normalized.customPermissions,
    is_active: normalized.isActive,
    last_activity_at: normalized.lastActivityAt || null,
    last_activity_action: normalized.lastActivityAction || null,
    last_activity_description: normalized.lastActivityDescription || null,
    last_page_key: normalized.lastPageKey || null,
    updated_at: new Date().toISOString(),
  }
  const { data, error } = await supabase.from(STAFF_TABLE).upsert([payload], { onConflict: 'email' }).select().single()
  if (error) throw error
  return normalizeUserRecord({
    id: data.id,
    firstName: data.first_name,
    lastName: data.last_name,
    email: data.email,
    username: data.username,
    roleKey: data.role_key,
    passwordHash: data.password_hash,
    customPermissions: data.custom_permissions,
    isActive: data.is_active,
    lastActivityAt: data.last_activity_at,
    lastActivityAction: data.last_activity_action,
    lastActivityDescription: data.last_activity_description,
    lastPageKey: data.last_page_key,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  }, roles)
}

export const deleteAclUser = async (supabase, id) => {
  const { error } = await supabase.from(STAFF_TABLE).delete().eq('id', id)
  if (error) throw error
}

export const authenticateAclUser = async (supabase, email, password) => {
  const passwordHash = await hashPassword(password)
  const { data, error } = await supabase.rpc(AUTH_RPC, {
    p_email: String(email || '').trim().toLowerCase(),
    p_password_hash: passwordHash,
  })
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  if (!row?.id) return null
  return {
    id: row.id,
    email: row.email,
    name: [row.first_name, row.last_name].filter(Boolean).join(' ') || row.username || 'Admin staff',
    firstName: row.first_name || '',
    lastName: row.last_name || '',
    username: row.username || '',
    role: row.role_key,
    roleKey: row.role_key,
    permissions: normalizePermissions(row.permissions || row.custom_permissions),
    authSource: 'staff',
  }
}
