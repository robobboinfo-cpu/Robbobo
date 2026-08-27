import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowLeft, KeyRound, List, Plus, RefreshCcw, Save, Search, Shield, Trash2, UserPlus, Users } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ACL_PAGE_DEFINITIONS, DEFAULT_ACL_ROLES, normalizePermissions, normalizeRoles, roleNameToKey } from '../lib/acl'
import {
  buildGeneratedEmail,
  deleteAclRole,
  deleteAclUser,
  fetchAclRoles,
  fetchAclUsers,
  hashPassword,
  loadLocalAclRoles,
  loadLocalAclUsers,
  saveLocalAclRoles,
  saveLocalAclUsers,
  seedAclRolesIfEmpty,
  slugifyHandle,
  upsertAclRole,
  upsertAclUser,
} from '../lib/aclStorage'
import { buildActivitySummary, fetchAdminActivityLogs, loadLocalAdminActivityLogs, recordAdminActivity } from '../lib/adminActivity'
import { supabase } from '../lib/supabase'

const blankRole = () => ({
  id: '',
  key: '',
  name: '',
  description: '',
  isSystem: false,
  permissions: normalizePermissions({}),
})

const blankUser = () => ({
  id: '',
  firstName: '',
  lastName: '',
  email: '',
  username: '',
  roleKey: 'graphic-designer',
  password: '',
  isActive: true,
})

const formatRelativeTime = (value) => {
  if (!value) return 'No activity yet'
  const diff = Date.now() - new Date(value).getTime()
  const minutes = Math.max(1, Math.floor(diff / 60000))
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(value).toLocaleString()
}

const SectionShell = ({ title, description, action, children }) => (
  <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6">
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-gray-800">{title}</h2>
        <p className="text-sm text-gray-500">{description}</p>
      </div>
      {action}
    </div>
    {children}
  </section>
)

const PagePermissionTable = ({ permissions, onToggle, disabled = false }) => (
  <div className="overflow-x-auto rounded-xl border border-gray-200">
    <table className="w-full text-sm">
      <thead>
        <tr className="bg-gray-50 text-left text-gray-500">
          <th className="px-4 py-3 font-semibold">Page</th>
          <th className="px-4 py-3 font-semibold">Privileges</th>
        </tr>
      </thead>
      <tbody>
        {ACL_PAGE_DEFINITIONS.map((page) => (
          <tr key={page.key} className="border-t border-gray-100 align-top">
            <td className="px-4 py-3 font-semibold text-gray-800">{page.label}</td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap gap-3">
                {page.actions.map((action) => (
                  <label
                    key={action}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${permissions?.[page.key]?.[action] ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-gray-200 bg-white text-gray-600'} ${disabled ? 'opacity-60' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(permissions?.[page.key]?.[action])}
                      onChange={() => onToggle(page.key, action)}
                      disabled={disabled}
                    />
                    {action}
                  </label>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

const AclManagement = () => {
  const { authMode, currentUser } = useAuth()
  const navigate = useNavigate()
  const { section = 'overview', staffId = '' } = useParams()

  const [roles, setRoles] = useState(DEFAULT_ACL_ROLES)
  const [users, setUsers] = useState([])
  const [roleDraft, setRoleDraft] = useState(blankRole())
  const [userDraft, setUserDraft] = useState(blankUser())
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [storageMode, setStorageMode] = useState('local')
  const [activityLogs, setActivityLogs] = useState([])
  const [staffSearch, setStaffSearch] = useState('')
  const [staffRoleFilter, setStaffRoleFilter] = useState('all')
  const [staffStatusFilter, setStaffStatusFilter] = useState('all')
  const [staffActivityFilter, setStaffActivityFilter] = useState('all')
  const [staffSort, setStaffSort] = useState('recent-activity')
  const [staffDateRange, setStaffDateRange] = useState('30d')
  const [profileDateRange, setProfileDateRange] = useState('30d')

  const roleOptions = useMemo(() => normalizeRoles(roles), [roles])
  const activeUsers = useMemo(() => users.filter((user) => user.isActive), [users])
  const visibleUsers = section === 'active-staff' ? activeUsers : users
  const isDedicatedSection = section !== 'overview'

  const roleLabelByKey = (roleKey) => roleOptions.find((role) => role.key === roleKey)?.name || roleKey

  const matchesDateRange = (value, range) => {
    if (range === 'all') return true
    if (!value) return false
    const diff = Date.now() - new Date(value).getTime()
    if (range === 'today') return diff <= 24 * 60 * 60 * 1000
    if (range === '7d') return diff <= 7 * 24 * 60 * 60 * 1000
    if (range === '30d') return diff <= 30 * 24 * 60 * 60 * 1000
    return true
  }

  const allUsersWithActivity = useMemo(() => buildActivitySummary(users, activityLogs), [users, activityLogs])
  const usersWithActivity = useMemo(() => buildActivitySummary(visibleUsers, activityLogs), [visibleUsers, activityLogs])
  const selectedStaff = useMemo(() => allUsersWithActivity.find((user) => user.id === staffId) || null, [allUsersWithActivity, staffId])

  const filteredStaff = useMemo(() => {
    const query = staffSearch.trim().toLowerCase()
    let next = [...usersWithActivity]

    if (query) {
      next = next.filter((user) =>
        [user.firstName, user.lastName, user.email, user.username, roleLabelByKey(user.roleKey)]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query))
      )
    }

    if (staffRoleFilter !== 'all') next = next.filter((user) => user.roleKey === staffRoleFilter)
    if (staffStatusFilter !== 'all') next = next.filter((user) => (staffStatusFilter === 'active' ? user.isActive : !user.isActive))

    if (staffActivityFilter !== 'all') {
      next = next.filter((user) => {
        if (!user.lastActivityAt) return staffActivityFilter === 'none'
        if (staffActivityFilter === 'today') return matchesDateRange(user.lastActivityAt, 'today')
        if (staffActivityFilter === 'week') return matchesDateRange(user.lastActivityAt, '7d')
        if (staffActivityFilter === 'none') return false
        return true
      })
    }

    if (staffDateRange !== 'all') {
      next = next.filter((user) => (!user.lastActivityAt ? true : matchesDateRange(user.lastActivityAt, staffDateRange)))
    }

    next.sort((a, b) => {
      if (staffSort === 'name-asc') return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
      if (staffSort === 'name-desc') return `${b.firstName} ${b.lastName}`.localeCompare(`${a.firstName} ${a.lastName}`)
      if (staffSort === 'role') return roleLabelByKey(a.roleKey).localeCompare(roleLabelByKey(b.roleKey))
      if (staffSort === 'newest') return new Date(b.createdAt) - new Date(a.createdAt)
      return new Date(b.lastActivityAt || 0) - new Date(a.lastActivityAt || 0)
    })

    return next
  }, [usersWithActivity, staffSearch, staffRoleFilter, staffStatusFilter, staffActivityFilter, staffSort, staffDateRange])

  const recentStaffActivity = useMemo(
    () => activityLogs.filter((log) => (log.actorUserId || log.actorEmail) && matchesDateRange(log.createdAt, staffDateRange)).slice(0, 12),
    [activityLogs, staffDateRange]
  )

  const selectedStaffActivity = useMemo(() => {
    if (!selectedStaff) return []
    return activityLogs.filter((log) => {
      const sameActor = (log.actorUserId && log.actorUserId === selectedStaff.id)
        || (log.actorEmail && String(log.actorEmail).toLowerCase() === String(selectedStaff.email || '').toLowerCase())
      const sameTarget = (log.metadata?.targetUserId && log.metadata.targetUserId === selectedStaff.id)
        || (log.metadata?.targetUserEmail && String(log.metadata.targetUserEmail).toLowerCase() === String(selectedStaff.email || '').toLowerCase())
      return (sameActor || sameTarget) && matchesDateRange(log.createdAt, profileDateRange)
    })
  }, [activityLogs, selectedStaff, profileDateRange])

  const refreshActivityLogs = async () => {
    const refreshed = await fetchAdminActivityLogs(supabase, { limit: 200 }).catch(() => loadLocalAdminActivityLogs())
    setActivityLogs(refreshed)
  }

  const loadAclData = async () => {
    setLoading(true)
    setError('')
    setStatus('')
    try {
      if (authMode === 'supabase') {
        await seedAclRolesIfEmpty(supabase).catch(() => false)
        const fetchedRoles = await fetchAclRoles(supabase)
        const fetchedUsers = await fetchAclUsers(supabase, fetchedRoles)
        const fetchedLogs = await fetchAdminActivityLogs(supabase, { limit: 200 }).catch(() => loadLocalAdminActivityLogs())
        setRoles(fetchedRoles)
        setUsers(fetchedUsers)
        setActivityLogs(fetchedLogs)
        setStorageMode('supabase')
        setLoading(false)
        return
      }
    } catch (aclError) {
      setError(`${aclError.message || 'ACL tables are unavailable in Supabase.'} Falling back to browser storage.`)
    }

    const localRoles = loadLocalAclRoles()
    const localUsers = loadLocalAclUsers(localRoles)
    setRoles(localRoles)
    setUsers(localUsers)
    setActivityLogs(loadLocalAdminActivityLogs())
    setStorageMode('local')
    setLoading(false)
  }

  useEffect(() => {
    loadAclData()
  }, [authMode])

  useEffect(() => {
    if (authMode !== 'supabase') return undefined
    const interval = window.setInterval(() => {
      loadAclData().catch(() => {})
    }, 15000)
    return () => window.clearInterval(interval)
  }, [authMode])

  useEffect(() => {
    if (!userDraft.firstName && !userDraft.lastName) return
    setUserDraft((current) => {
      const existing = current.id ? users.filter((item) => item.id !== current.id) : users
      const generated = buildGeneratedEmail(current.firstName, current.lastName, existing.map((item) => item.email))
      if (current.email && !current.email.endsWith('@robbobo.com')) return current
      return {
        ...current,
        email: generated,
        username: slugifyHandle(generated.split('@')[0]),
      }
    })
  }, [userDraft.firstName, userDraft.lastName, users])

  const persistRoles = async (nextRoles, message) => {
    const normalized = normalizeRoles(nextRoles)
    if (storageMode === 'supabase') {
      for (const role of normalized) {
        await upsertAclRole(supabase, role)
      }
    } else {
      saveLocalAclRoles(normalized)
    }
    setRoles(normalized)
    setStatus(message)
  }

  const handleRoleToggle = (pageKey, action) => {
    setRoleDraft((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        [pageKey]: {
          ...current.permissions[pageKey],
          [action]: !current.permissions[pageKey][action],
        },
      },
    }))
  }

  const editRole = (role) => {
    setRoleDraft({
      id: role.id || '',
      key: role.key,
      name: role.name,
      description: role.description || '',
      isSystem: Boolean(role.isSystem),
      permissions: normalizePermissions(role.permissions),
    })
    setStatus(`Editing role: ${role.name}`)
    setError('')
  }

  const saveRole = async () => {
    if (!roleDraft.name.trim()) {
      setError('Enter a role name before saving.')
      return
    }

    const nextRole = {
      ...roleDraft,
      key: roleDraft.key || roleNameToKey(roleDraft.name),
      name: roleDraft.name.trim(),
      description: roleDraft.description.trim(),
      permissions: normalizePermissions(roleDraft.permissions),
    }

    try {
      const nextRoles = [...roleOptions.filter((role) => role.key !== nextRole.key), nextRole]
      await persistRoles(nextRoles, `Role ${nextRole.name} saved.`)
      await recordAdminActivity(supabase, {
        actorUserId: currentUser?.id,
        actorEmail: currentUser?.email,
        actorName: currentUser?.name,
        roleKey: currentUser?.roleKey,
        action: roleDraft.id ? 'updated role' : 'created role',
        entityType: 'acl_role',
        entityId: nextRole.key,
        pageKey: 'acl/roles',
        description: `Role ${nextRole.name} was saved in ACL management.`,
        metadata: { roleKey: nextRole.key, roleName: nextRole.name },
      }).catch(() => {})
      await refreshActivityLogs()
      setRoleDraft(blankRole())
    } catch (saveError) {
      setError(saveError.message || 'Unable to save role.')
    }
  }

  const removeRole = async (role) => {
    if (role.isSystem) {
      setError('System roles cannot be deleted.')
      return
    }
    if (users.some((user) => user.roleKey === role.key)) {
      setError('Remove or change users assigned to this role before deleting it.')
      return
    }
    if (!window.confirm(`Delete role ${role.name}?`)) return

    try {
      if (storageMode === 'supabase') {
        await deleteAclRole(supabase, role.key)
      } else {
        saveLocalAclRoles(roleOptions.filter((item) => item.key !== role.key))
      }
      setRoles(roleOptions.filter((item) => item.key !== role.key))
      await recordAdminActivity(supabase, {
        actorUserId: currentUser?.id,
        actorEmail: currentUser?.email,
        actorName: currentUser?.name,
        roleKey: currentUser?.roleKey,
        action: 'deleted role',
        entityType: 'acl_role',
        entityId: role.key,
        pageKey: 'acl/roles',
        description: `Role ${role.name} was deleted from ACL management.`,
        metadata: { roleKey: role.key, roleName: role.name },
      }).catch(() => {})
      await refreshActivityLogs()
      setStatus(`Role ${role.name} deleted.`)
      if (roleDraft.key === role.key) setRoleDraft(blankRole())
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete role.')
    }
  }

  const saveUser = async () => {
    if (!userDraft.firstName.trim() || !userDraft.lastName.trim()) {
      setError('Enter the first and last name for the staff member.')
      return
    }
    if (!userDraft.email.trim()) {
      setError('Enter or generate the staff email.')
      return
    }
    if (!userDraft.password.trim() && !userDraft.id) {
      setError('Enter a password for the new staff account.')
      return
    }

    const baseRole = roleOptions.find((role) => role.key === userDraft.roleKey) || DEFAULT_ACL_ROLES[0]

    try {
      const existing = userDraft.id ? users.find((item) => item.id === userDraft.id) : null
      const passwordHash = userDraft.password.trim()
        ? await hashPassword(userDraft.password.trim())
        : existing?.passwordHash || ''

      const record = {
        id: userDraft.id,
        firstName: userDraft.firstName.trim(),
        lastName: userDraft.lastName.trim(),
        email: userDraft.email.trim().toLowerCase(),
        username: userDraft.username.trim() || slugifyHandle(userDraft.email.split('@')[0]),
        roleKey: baseRole.key,
        passwordHash,
        customPermissions: null,
        isActive: Boolean(userDraft.isActive),
      }

      let nextUsers
      if (storageMode === 'supabase') {
        const saved = await upsertAclUser(supabase, record, roleOptions)
        nextUsers = [saved, ...users.filter((item) => item.id !== saved.id)]
      } else {
        nextUsers = [
          {
            ...record,
            createdAt: existing?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          ...users.filter((item) => item.id !== record.id),
        ]
        saveLocalAclUsers(nextUsers, roleOptions)
      }

      setUsers(nextUsers)
      const savedUser = nextUsers.find((item) => item.email === record.email) || record
      await recordAdminActivity(supabase, {
        actorUserId: currentUser?.id,
        actorEmail: currentUser?.email,
        actorName: currentUser?.name,
        roleKey: currentUser?.roleKey,
        action: userDraft.id ? 'updated staff account' : 'created staff account',
        entityType: 'acl_user',
        entityId: savedUser.id || savedUser.email,
        pageKey: 'acl/staff-manage',
        description: `${currentUser?.name || 'Admin'} ${userDraft.id ? 'updated' : 'created'} the staff account for ${savedUser.firstName} ${savedUser.lastName}.`,
        metadata: { targetUserId: savedUser.id, targetUserEmail: savedUser.email, roleKey: savedUser.roleKey, isActive: savedUser.isActive },
      }).catch(() => {})
      await refreshActivityLogs()
      setStatus(`Staff account for ${record.firstName} ${record.lastName} saved.`)
      setUserDraft(blankUser())
      setError('')
    } catch (saveError) {
      setError(saveError.message || 'Unable to save staff account.')
    }
  }

  const editUser = (user) => {
    setUserDraft({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      username: user.username,
      roleKey: user.roleKey,
      password: '',
      isActive: user.isActive,
    })
    setStatus(`Editing staff account: ${user.firstName} ${user.lastName}`)
    setError('')
  }

  const removeUser = async (user) => {
    if (!window.confirm(`Delete ${user.firstName} ${user.lastName}?`)) return

    try {
      if (storageMode === 'supabase') {
        await deleteAclUser(supabase, user.id)
      } else {
        saveLocalAclUsers(users.filter((item) => item.id !== user.id), roleOptions)
      }
      setUsers(users.filter((item) => item.id !== user.id))
      await recordAdminActivity(supabase, {
        actorUserId: currentUser?.id,
        actorEmail: currentUser?.email,
        actorName: currentUser?.name,
        roleKey: currentUser?.roleKey,
        action: 'deleted staff account',
        entityType: 'acl_user',
        entityId: user.id,
        pageKey: 'acl/staff-manage',
        description: `${currentUser?.name || 'Admin'} deleted the staff account for ${user.firstName} ${user.lastName}.`,
        metadata: { targetUserId: user.id, targetUserEmail: user.email, roleKey: user.roleKey },
      }).catch(() => {})
      await refreshActivityLogs()
      setStatus(`Deleted ${user.firstName} ${user.lastName}.`)
      if (userDraft.id === user.id) setUserDraft(blankUser())
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete staff account.')
    }
  }

  const refreshGeneratedEmail = () => {
    const generated = buildGeneratedEmail(
      userDraft.firstName,
      userDraft.lastName,
      users.filter((item) => item.id !== userDraft.id).map((item) => item.email)
    )
    setUserDraft((current) => ({
      ...current,
      email: generated,
      username: slugifyHandle(generated.split('@')[0]),
    }))
  }

  const renderActivityLogList = (logs, emptyText) => (
    <div className="space-y-3">
      {logs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-400">
          {emptyText}
        </div>
      ) : logs.map((log) => (
        <div key={log.id} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gray-800">{log.actorName || log.actorEmail || 'Staff member'}</div>
              <div className="mt-1 text-xs text-gray-500">{log.action} · {formatRelativeTime(log.createdAt)}</div>
            </div>
            {log.roleKey ? <span className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-700">{roleLabelByKey(log.roleKey)}</span> : null}
          </div>
          <div className="mt-1 text-xs text-gray-500">{log.description || log.pageKey || log.entityType}</div>
        </div>
      ))}
    </div>
  )

  const renderRoleSection = () => (
    <SectionShell
      title="Role privileges"
      description="Default roles are preloaded. You can remove or add privileges before assigning them to staff."
      action={
        <button type="button" onClick={() => setRoleDraft(blankRole())} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-600 hover:border-orange-400 hover:text-orange-600">
          <Plus size={16} /> New role
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="space-y-2">
          <span className="text-sm font-semibold text-gray-700">Role name</span>
          <input value={roleDraft.name} onChange={(event) => setRoleDraft((current) => ({ ...current, name: event.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" placeholder="Example: Warehouse Supervisor" />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-gray-700">Role key</span>
          <input value={roleDraft.key || roleNameToKey(roleDraft.name)} onChange={(event) => setRoleDraft((current) => ({ ...current, key: event.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" placeholder="generated-from-name" />
        </label>
      </div>

      <label className="block space-y-2">
        <span className="text-sm font-semibold text-gray-700">Description</span>
        <textarea value={roleDraft.description} onChange={(event) => setRoleDraft((current) => ({ ...current, description: event.target.value }))} className="min-h-24 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" placeholder="Briefly describe what this role handles." />
      </label>

      <PagePermissionTable permissions={roleDraft.permissions} onToggle={handleRoleToggle} />

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={saveRole} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
          <Save size={16} /> Save role
        </button>
        {roleDraft.key ? (
          <button type="button" onClick={() => removeRole(roleDraft)} className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50">
            <Trash2 size={16} /> Delete role
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4">
        {roleOptions.map((role) => (
          <button key={role.key} type="button" onClick={() => editRole(role)} className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-4 text-left hover:border-orange-300 hover:bg-orange-50/40">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-gray-800">{role.name}</div>
                <div className="mt-1 text-xs text-gray-500">{role.description}</div>
              </div>
              {role.isSystem ? <span className="rounded-full bg-gray-800 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white">Default</span> : null}
            </div>
          </button>
        ))}
      </div>
    </SectionShell>
  )

  const renderStaffList = (collection) => (
    <div className="space-y-3">
      {collection.map((user) => (
        <button key={user.id} type="button" onClick={() => navigate(`/acl/staff-profile/${user.id}`)} className="w-full rounded-xl border border-gray-200 px-4 py-4 text-left transition hover:border-orange-300 hover:bg-orange-50/30">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="text-sm font-bold text-gray-800">{user.firstName} {user.lastName}</div>
              <div className="mt-1 text-xs text-gray-500">{user.email}</div>
              <div className="mt-1 text-xs text-gray-500">Username: {user.username || '-'}</div>
              <div className="mt-1 text-xs text-gray-500">Last activity: {user.lastActivity ? `${user.lastActivity.action} · ${formatRelativeTime(user.lastActivityAt)}` : 'No activity recorded yet'}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700">{roleLabelByKey(user.roleKey)}</span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${user.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                  {user.isActive ? 'Active' : 'Disabled'}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  editUser(user)
                  navigate('/acl/staff-manage')
                }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-600 hover:border-orange-400 hover:text-orange-600"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  removeUser(user)
                }}
                className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                Delete
              </button>
            </div>
          </div>
        </button>
      ))}
    </div>
  )

  const renderStaffDirectorySection = () => (
    <SectionShell
      title={section === 'active-staff' ? 'Active staff directory' : 'Staff directory'}
      description={section === 'active-staff'
        ? 'This page shows only the staff members who are currently active and can sign in.'
        : 'This page lists all staff accounts, their roles, and their latest tracked admin activity.'}
      action={
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate('/acl/staff-manage')} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
            <UserPlus size={16} /> Manage staff
          </button>
          {section !== 'active-staff' ? (
            <button type="button" onClick={() => navigate('/acl/active-staff')} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-orange-400 hover:text-orange-600">
              <KeyRound size={16} /> View active only
            </button>
          ) : null}
        </div>
      }
    >
      <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
        Showing <span className="font-semibold text-gray-800">{filteredStaff.length}</span> of <span className="font-semibold text-gray-800">{visibleUsers.length}</span> {section === 'active-staff' ? 'active staff accounts' : 'staff accounts'} with role and activity tracking.
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr,0.9fr]">
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
              <label className="space-y-2 xl:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Search</span>
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)} placeholder="Name, email, username, role..." className="w-full rounded-lg border border-gray-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-orange-500" />
                </div>
              </label>
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Role</span>
                <select value={staffRoleFilter} onChange={(event) => setStaffRoleFilter(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500">
                  <option value="all">All roles</option>
                  {roleOptions.map((role) => <option key={role.key} value={role.key}>{role.name}</option>)}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Status</span>
                <select value={staffStatusFilter} onChange={(event) => setStaffStatusFilter(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500">
                  <option value="all">All statuses</option>
                  <option value="active">Active only</option>
                  <option value="disabled">Disabled only</option>
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Activity</span>
                <select value={staffActivityFilter} onChange={(event) => setStaffActivityFilter(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500">
                  <option value="all">Any time</option>
                  <option value="today">Active today</option>
                  <option value="week">Active this week</option>
                  <option value="none">No activity yet</option>
                </select>
              </label>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Date range</span>
                <select value={staffDateRange} onChange={(event) => setStaffDateRange(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500">
                  <option value="today">Today</option>
                  <option value="7d">7 days</option>
                  <option value="30d">30 days</option>
                  <option value="all">All time</option>
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Sort</span>
                <select value={staffSort} onChange={(event) => setStaffSort(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500">
                  <option value="recent-activity">Recent activity</option>
                  <option value="newest">Newest staff</option>
                  <option value="name-asc">Name A-Z</option>
                  <option value="name-desc">Name Z-A</option>
                  <option value="role">Role</option>
                </select>
              </label>
            </div>
          </div>
          {renderStaffList(filteredStaff)}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-orange-500" />
              <h3 className="text-base font-bold text-gray-800">Recent admin activity</h3>
            </div>
            <p className="mt-1 text-sm text-gray-500">Latest actions performed by staff across the admin dashboard.</p>
            <div className="mt-4">
              {renderActivityLogList(recentStaffActivity, 'No staff activity has been recorded yet.')}
            </div>
          </div>
        </div>
      </div>
    </SectionShell>
  )

  const renderStaffProfileSection = () => {
    if (!selectedStaff) {
      return (
        <SectionShell title="Staff profile" description="This staff member could not be found.">
          <div className="rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
            The selected staff profile is unavailable.
          </div>
        </SectionShell>
      )
    }

    return (
      <SectionShell
        title={`${selectedStaff.firstName} ${selectedStaff.lastName}`}
        description="Full staff profile with assigned role, account status, and complete tracked admin activity."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                editUser(selectedStaff)
                navigate('/acl/staff-manage')
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-orange-400 hover:text-orange-600"
            >
              <Users size={16} /> Edit account
            </button>
            <button type="button" onClick={() => navigate('/acl/staff')} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-orange-400 hover:text-orange-600">
              <List size={16} /> Back to staff directory
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Email</div>
            <div className="mt-2 text-sm font-semibold text-gray-800">{selectedStaff.email}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Username</div>
            <div className="mt-2 text-sm font-semibold text-gray-800">{selectedStaff.username || '-'}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Role</div>
            <div className="mt-2 text-sm font-semibold text-gray-800">{roleLabelByKey(selectedStaff.roleKey)}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Status</div>
            <div className="mt-2 text-sm font-semibold text-gray-800">{selectedStaff.isActive ? 'Active' : 'Disabled'}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.95fr,1.4fr]">
          <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-orange-500" />
              <h3 className="text-base font-bold text-gray-800">Profile summary</h3>
            </div>
            <div>
              <div className="text-sm text-gray-600">Last activity</div>
              <div className="mt-1 text-base font-semibold text-gray-800">{selectedStaff.lastActivity ? selectedStaff.lastActivity.action : 'No activity recorded yet'}</div>
              <div className="mt-1 text-xs text-gray-500">{selectedStaff.lastActivityAt ? formatRelativeTime(selectedStaff.lastActivityAt) : 'No timestamp available'}</div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Joined</div>
              <div className="mt-1 text-sm font-semibold text-gray-800">{selectedStaff.createdAt ? new Date(selectedStaff.createdAt).toLocaleString() : '-'}</div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-800">Activity history</h3>
                <p className="text-sm text-gray-500">Full admin actions related to this staff member.</p>
              </div>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Date range</span>
                <select value={profileDateRange} onChange={(event) => setProfileDateRange(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500">
                  <option value="today">Today</option>
                  <option value="7d">7 days</option>
                  <option value="30d">30 days</option>
                  <option value="all">All time</option>
                </select>
              </label>
            </div>
            <div className="mt-4">
              {renderActivityLogList(selectedStaffActivity, 'No activity found for this staff member in the selected date range.')}
            </div>
          </div>
        </div>
      </SectionShell>
    )
  }

  const renderStaffEditorSection = () => (
    <SectionShell
      title="Manage staff accounts"
      description="Create staff emails, generate usernames, set passwords, and assign one of the ACL roles."
      action={
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate('/acl/staff')} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-600 hover:border-orange-400 hover:text-orange-600">
            <List size={16} /> Staff directory
          </button>
          <button type="button" onClick={() => setUserDraft(blankUser())} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-600 hover:border-orange-400 hover:text-orange-600">
            <UserPlus size={16} /> New user
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="space-y-2">
          <span className="text-sm font-semibold text-gray-700">First name</span>
          <input value={userDraft.firstName} onChange={(event) => setUserDraft((current) => ({ ...current, firstName: event.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-gray-700">Last name</span>
          <input value={userDraft.lastName} onChange={(event) => setUserDraft((current) => ({ ...current, lastName: event.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" />
        </label>
        <label className="space-y-2 md:col-span-2">
          <span className="text-sm font-semibold text-gray-700">Staff email</span>
          <div className="flex flex-col gap-3 md:flex-row">
            <input value={userDraft.email} onChange={(event) => setUserDraft((current) => ({ ...current, email: event.target.value, username: slugifyHandle(event.target.value.split('@')[0]) }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" placeholder="auto-generated@robbobo.com" />
            <button type="button" onClick={refreshGeneratedEmail} className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:border-orange-400 hover:text-orange-600">
              <RefreshCcw size={16} /> Generate
            </button>
          </div>
        </label>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-gray-700">Username</span>
          <input value={userDraft.username} onChange={(event) => setUserDraft((current) => ({ ...current, username: event.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-gray-700">{userDraft.id ? 'Reset password' : 'Password'}</span>
          <input type="text" value={userDraft.password} onChange={(event) => setUserDraft((current) => ({ ...current, password: event.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500" placeholder={userDraft.id ? 'Leave blank to keep current password' : 'Set password'} />
        </label>
        <label className="space-y-2 md:col-span-2">
          <span className="text-sm font-semibold text-gray-700">Role</span>
          <select value={userDraft.roleKey} onChange={(event) => setUserDraft((current) => ({ ...current, roleKey: event.target.value }))} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500">
            {roleOptions.map((role) => <option key={role.key} value={role.key}>{role.name}</option>)}
          </select>
        </label>
      </div>

      <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700">
        <input type="checkbox" checked={Boolean(userDraft.isActive)} onChange={(event) => setUserDraft((current) => ({ ...current, isActive: event.target.checked }))} />
        Active account
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={saveUser} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
          <Save size={16} /> Save staff account
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
        Staff creation and editing happens here. To review everyone clearly, open the dedicated staff directory page.
      </div>
    </SectionShell>
  )

  const renderOverviewSection = () => (
    <SectionShell
      title="Super admin note"
      description="Open a focused management view from any card below. This gives the super admin more room to inspect staff and role details clearly."
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <button type="button" onClick={() => navigate('/acl/roles')} className="rounded-xl border border-gray-200 bg-white p-5 text-left transition hover:border-orange-300 hover:bg-orange-50/30">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Roles</p>
            <Shield size={18} className="text-orange-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-800">{roleOptions.length}</p>
          <p className="mt-3 text-xs font-semibold text-orange-600">Open role details</p>
        </button>
        <button type="button" onClick={() => navigate('/acl/staff')} className="rounded-xl border border-gray-200 bg-white p-5 text-left transition hover:border-orange-300 hover:bg-orange-50/30">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Staff accounts</p>
            <Users size={18} className="text-orange-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-800">{users.length}</p>
          <p className="mt-3 text-xs font-semibold text-orange-600">Open staff directory page</p>
        </button>
        <button type="button" onClick={() => navigate('/acl/active-staff')} className="rounded-xl border border-gray-200 bg-white p-5 text-left transition hover:border-orange-300 hover:bg-orange-50/30">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Active staff</p>
            <KeyRound size={18} className="text-orange-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-800">{activeUsers.length}</p>
          <p className="mt-3 text-xs font-semibold text-orange-600">Open active staff page</p>
        </button>
        <button type="button" onClick={() => navigate('/acl/overview')} className="rounded-xl border border-gray-200 bg-white p-5 text-left transition hover:border-orange-300 hover:bg-orange-50/30">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Super admin note</p>
            <RefreshCcw size={18} className="text-orange-500" />
          </div>
          <p className="mt-2 text-sm text-gray-600">Default roles are editable, but only custom roles can be deleted.</p>
          <p className="mt-3 text-xs font-semibold text-orange-600">Stay on overview</p>
        </button>
      </div>
    </SectionShell>
  )

  if (loading) {
    return <div className="py-20 text-center text-sm text-gray-500">Loading ACL settings...</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">ACL Management</h1>
          <p className="text-sm text-gray-500">Create staff accounts, assign default roles, and fine-tune what each role can view or manage.</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
          Storage mode: <span className="font-semibold capitalize text-gray-800">{storageMode}</span>
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {status ? <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{status}</div> : null}

      {isDedicatedSection ? (
        <div className="space-y-4">
          <button type="button" onClick={() => navigate('/acl')} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:border-orange-400 hover:text-orange-600">
            <ArrowLeft size={16} /> Back to ACL overview
          </button>
          {section === 'roles' ? renderRoleSection() : null}
          {section === 'staff' || section === 'active-staff' ? renderStaffDirectorySection() : null}
          {section === 'staff-manage' ? renderStaffEditorSection() : null}
          {section === 'staff-profile' ? renderStaffProfileSection() : null}
          {section === 'overview' ? renderOverviewSection() : null}
        </div>
      ) : (
        <div className="space-y-6">
          {renderOverviewSection()}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr,1fr]">
            {renderRoleSection()}
            {renderStaffEditorSection()}
          </div>
        </div>
      )}

      {section === 'overview' ? (
        <div className="rounded-2xl border border-orange-200 bg-orange-50/60 px-5 py-4 text-sm text-orange-800">
          Default roles are editable, but only custom roles can be deleted. Use the summary cards above to open a dedicated ACL page for roles or staff when you want a wider view.
        </div>
      ) : null}
    </div>
  )
}

export default AclManagement
