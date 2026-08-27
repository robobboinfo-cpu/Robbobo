import { supabaseConfigError } from './supabase'

const LOCAL_ACTIVITY_KEY = 'robbobo_admin_activity_logs'
const ACTIVITY_TABLE = 'admin_activity_logs'
const ACTIVITY_RPC = 'create_admin_activity_log'

const getStorage = () => (typeof window !== 'undefined' ? window.localStorage : null)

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

const randomId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `activity-${Date.now()}-${Math.random().toString(16).slice(2)}`)

const normalizeActivity = (item = {}) => ({
  id: item.id || randomId(),
  actorUserId: item.actorUserId || item.actor_user_id || '',
  actorEmail: String(item.actorEmail || item.actor_email || '').trim().toLowerCase(),
  actorName: item.actorName || item.actor_name || '',
  roleKey: item.roleKey || item.role_key || '',
  action: item.action || 'viewed page',
  entityType: item.entityType || item.entity_type || 'page',
  entityId: item.entityId || item.entity_id || '',
  pageKey: item.pageKey || item.page_key || '',
  description: item.description || '',
  metadata: item.metadata || {},
  createdAt: item.createdAt || item.created_at || new Date().toISOString(),
})

export const loadLocalAdminActivityLogs = () => {
  const raw = readJson(LOCAL_ACTIVITY_KEY, [])
  return Array.isArray(raw) ? raw.map((item) => normalizeActivity(item)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) : []
}

export const saveLocalAdminActivityLogs = (items) => {
  const normalized = (Array.isArray(items) ? items : []).map((item) => normalizeActivity(item)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 500)
  writeJson(LOCAL_ACTIVITY_KEY, normalized)
}

export const fetchAdminActivityLogs = async (supabase, { limit = 200 } = {}) => {
  if (!supabase || supabaseConfigError) return loadLocalAdminActivityLogs().slice(0, limit)
  const { data, error } = await supabase.from(ACTIVITY_TABLE).select('*').order('created_at', { ascending: false }).limit(limit)
  if (error) throw error
  return (data || []).map((item) => normalizeActivity(item))
}

export const recordAdminActivity = async (supabase, activity) => {
  const normalized = normalizeActivity(activity)
  const localItems = [normalized, ...loadLocalAdminActivityLogs()].slice(0, 500)
  saveLocalAdminActivityLogs(localItems)

  if (!supabase || supabaseConfigError) return normalized

  const payload = {
    id: normalized.id,
    actor_user_id: normalized.actorUserId || null,
    actor_email: normalized.actorEmail || null,
    actor_name: normalized.actorName || null,
    role_key: normalized.roleKey || null,
    action: normalized.action,
    entity_type: normalized.entityType,
    entity_id: normalized.entityId || null,
    page_key: normalized.pageKey || null,
    description: normalized.description || null,
    metadata: normalized.metadata || {},
    created_at: normalized.createdAt,
  }

  const { error } = await supabase.rpc(ACTIVITY_RPC, {
    p_id: payload.id,
    p_actor_user_id: payload.actor_user_id,
    p_actor_email: payload.actor_email,
    p_actor_name: payload.actor_name,
    p_role_key: payload.role_key,
    p_action: payload.action,
    p_entity_type: payload.entity_type,
    p_entity_id: payload.entity_id,
    p_page_key: payload.page_key,
    p_description: payload.description,
    p_metadata: payload.metadata,
    p_created_at: payload.created_at,
  })
  if (error) throw error
  return normalized
}

export const buildActivitySummary = (users = [], logs = []) => {
  const latestByActor = new Map()

  logs.forEach((log) => {
    const keys = [log.actorUserId, log.actorEmail].filter(Boolean)
    keys.forEach((key) => {
      if (!latestByActor.has(key)) latestByActor.set(key, log)
    })
  })

  return users.map((user) => {
    const latest = latestByActor.get(user.id) || latestByActor.get(String(user.email || '').toLowerCase()) || null
    const fallbackActivity = user.lastActivityAt ? normalizeActivity({
      actorUserId: user.id,
      actorEmail: user.email,
      actorName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Admin staff',
      roleKey: user.roleKey,
      action: user.lastActivityAction || 'viewed page',
      entityType: 'page',
      pageKey: user.lastPageKey || '',
      description: user.lastActivityDescription || '',
      createdAt: user.lastActivityAt,
    }) : null
    const resolved = latest || fallbackActivity
    return {
      ...user,
      lastActivity: resolved,
      lastActivityAt: resolved?.createdAt || user.lastActivityAt || null,
    }
  })
}
