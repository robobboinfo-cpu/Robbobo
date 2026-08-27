import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Plus, RefreshCcw, Save, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  createStoreMenuItem,
  defaultStoreMenuItems,
  deleteStoreMenuItem,
  fetchStoreMenuItems,
  menuKinds,
  syncStoreMenuItems,
  updateStoreMenuItem,
} from '../lib/storeMenu'

const emptyForm = {
  kind: 'subnav',
  label: '',
  path: '',
  parent_id: '',
  sort_order: 1,
  is_active: true,
}

const parentKindByChild = {
  mega_section: 'department',
  mega_link: 'mega_section',
}

const groupMeta = [
  { kind: 'subnav', title: 'Top Header Links', help: 'These are the links shown across the public website header.' },
  { kind: 'utility', title: 'All Menu Utility Links', help: 'These appear at the bottom of the left side inside the All menu.' },
  { kind: 'department', title: 'Departments', help: 'These are the main department options on the left side of the All menu.' },
  { kind: 'mega_section', title: 'Mega Menu Sections', help: 'These are the column headings shown for a department.' },
  { kind: 'mega_link', title: 'Mega Menu Links', help: 'These are the clickable submenu items shown under each section.' },
  { kind: 'footer_shop', title: 'Footer Shop Links', help: 'These appear in the Shop column of the public footer.' },
  { kind: 'footer_support', title: 'Footer Support Links', help: 'These appear in the Support column of the public footer and also feed Contact page shortcuts.' },
  { kind: 'footer_company', title: 'Footer Company Links', help: 'These appear in the Company column of the public footer.' },
  { kind: 'footer_connect', title: 'Footer Connect Links', help: 'These appear in the Connect column of the public footer.' },
]

const getAutoPath = (kind, label) => {
  const cleanLabel = label.trim()
  if (!cleanLabel) return ''
  if (kind === 'mega_link') return `/products?search=${encodeURIComponent(cleanLabel)}`
  if (kind === 'department') return `/category/${encodeURIComponent(cleanLabel)}`
  return ''
}

const getCanonicalMegaLinkPath = (items, parentId, label) => {
  const cleanLabel = label.trim()
  if (!cleanLabel || !parentId) return ''
  const section = items.find((item) => item.id === parentId)
  const department = section ? items.find((item) => item.id === section.parent_id) : null
  if (!department?.label) return ''
  return `/category/${encodeURIComponent(department.label)}/subcategory/${encodeURIComponent(cleanLabel)}`
}

const normalizePayload = (item, items = []) => {
  const label = item.label.trim()
  const manualPath = item.path.trim()
  const fallbackPath = item.kind === 'mega_link'
    ? getCanonicalMegaLinkPath(items, item.parent_id, label) || getAutoPath(item.kind, label)
    : getAutoPath(item.kind, label)
  const needsParent = Boolean(parentKindByChild[item.kind])

  return {
    kind: item.kind,
    label,
    path: item.kind === 'mega_section' ? null : (manualPath || fallbackPath || ''),
    parent_id: needsParent ? (item.parent_id || null) : null,
    sort_order: Number(item.sort_order || 0),
    is_active: item.is_active !== false,
  }
}

const MenuManagement = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [items, setItems] = useState(defaultStoreMenuItems)
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [jumpTarget, setJumpTarget] = useState('')
  const [jumpOpen, setJumpOpen] = useState(false)
  const [editingItemIds, setEditingItemIds] = useState([])
  const [createStarterSection, setCreateStarterSection] = useState(true)
  const [starterSectionLabel, setStarterSectionLabel] = useState('Featured')
  const [createStarterLink, setCreateStarterLink] = useState(true)
  const [starterLinkLabel, setStarterLinkLabel] = useState('')
  const groupRefs = useRef({})
  const itemRefs = useRef({})
  const jumpMenuRef = useRef(null)
  const syncedDefaultsRef = useRef(false)
  const canCreate = isSuperAdmin || hasPermission('menu', 'create')
  const canEdit = isSuperAdmin || hasPermission('menu', 'edit')
  const canDelete = isSuperAdmin || hasPermission('menu', 'delete')

  const loadItems = async () => {
    setLoading(true)
    const { data, tableData, error } = await fetchStoreMenuItems()
    if (error && (!Array.isArray(data) || !data.length)) {
      setStatus(error.message || 'Unable to load menu items from Supabase. Showing local defaults.')
    } else if (!status.startsWith('Saved') && !status.includes('created') && !status.includes('deleted')) {
      setStatus('')
    }
    setItems(data || defaultStoreMenuItems)
    setEditingItemIds([])

    const mergedItems = data || defaultStoreMenuItems
    const storedIds = new Set((tableData || []).map((item) => item.id))
    const missingItems = mergedItems.filter((item) => !storedIds.has(item.id))

    if (!syncedDefaultsRef.current && missingItems.length) {
      syncedDefaultsRef.current = true
      const { error: syncError } = await syncStoreMenuItems(mergedItems)
      if (syncError) {
        setStatus(syncError.message || 'Menu loaded, but full table sync could not complete yet.')
      } else {
        setStatus(`Menu table synced with ${missingItems.length} missing item${missingItems.length === 1 ? '' : 's'}.`)
      }
    }

    setLoading(false)
  }

  useEffect(() => {
    loadItems()
  }, [])

  useEffect(() => {
    const handleOutside = (event) => {
      if (jumpMenuRef.current && !jumpMenuRef.current.contains(event.target)) {
        setJumpOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const parentOptionsByKind = useMemo(() => ({
    department: items.filter((item) => item.kind === 'department'),
    mega_section: items.filter((item) => item.kind === 'mega_section'),
  }), [items])

  const formParentOptions = useMemo(() => {
    const requiredParentKind = parentKindByChild[form.kind]
    return requiredParentKind ? (parentOptionsByKind[requiredParentKind] || []) : []
  }, [form.kind, parentOptionsByKind])

  const groupedItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()

    return groupMeta
      .map((group) => {
        const allGroupItems = items.filter((item) => item.kind === group.kind)
        const filteredItems = !normalizedQuery
          ? allGroupItems
          : allGroupItems.filter((item) =>
            editingItemIds.includes(item.id) ||
            [
              item.label,
              item.path,
              item.kind,
              item.parent_id,
              String(item.sort_order || ''),
              group.title,
            ]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(normalizedQuery))
          )

        return {
          ...group,
          total: allGroupItems.length,
          items: filteredItems,
        }
      })
      .filter((group) => !normalizedQuery || group.items.length > 0)
  }, [editingItemIds, items, query])

  const updateItem = (id, patch) => {
    if (!canEdit) return
    setEditingItemIds((current) => (current.includes(id) ? current : [...current, id]))
    setItems((current) => current.map((item) => {
      if (item.id !== id) return item

      const next = { ...item, ...patch }
      if (!parentKindByChild[next.kind]) {
        next.parent_id = ''
      }
      return next
    }))
  }

  const handleCreate = async () => {
    if (!canCreate) {
      setStatus('You do not have permission to create menu items.')
      return
    }
    const payload = normalizePayload(form, items)

    if (!payload.label) {
      setStatus('Menu label is required.')
      return
    }

    if (parentKindByChild[payload.kind] && !payload.parent_id) {
      setStatus('Please choose the parent item for this menu entry.')
      return
    }

    setSaving(true)
    const { data: createdItem, error } = await createStoreMenuItem(payload)

    if (error) {
      setSaving(false)
      setStatus(error.message || 'Failed to create menu item.')
      return
    }

    if (payload.kind === 'department' && createStarterSection) {
      const sectionPayload = {
        kind: 'mega_section',
        label: starterSectionLabel.trim() || 'Featured',
        path: null,
        parent_id: createdItem?.id || null,
        sort_order: 1,
        is_active: true,
      }

      const { data: createdSection, error: sectionError } = await createStoreMenuItem(sectionPayload)
      if (sectionError) {
        setSaving(false)
        setStatus(`Department created, but starter section could not be added: ${sectionError.message}`)
        loadItems()
        return
      }

      if (createStarterLink) {
        const linkPayload = {
          kind: 'mega_link',
          label: starterLinkLabel.trim() || `Shop all ${payload.label}`,
          path: `/category/${encodeURIComponent(payload.label)}/subcategory/${encodeURIComponent(starterLinkLabel.trim() || `Shop all ${payload.label}`)}`,
          parent_id: createdSection?.id || null,
          sort_order: 1,
          is_active: true,
        }

        const { error: linkError } = await createStoreMenuItem(linkPayload)
        if (linkError) {
          setSaving(false)
          setStatus(`Department and section created, but starter submenu link could not be added: ${linkError.message}`)
          loadItems()
          return
        }
      }
    }

    setSaving(false)

    setForm(emptyForm)
    setStarterSectionLabel('Featured')
    setCreateStarterSection(true)
    setCreateStarterLink(true)
    setStarterLinkLabel('')
    setStatus(payload.kind === 'department' && createStarterSection
      ? 'Department, section label, and starter submenu link created.'
      : 'Menu item created. Refresh the public site to see it.')
    loadItems()
  }

  const handleSave = async (item) => {
    if (!canEdit) {
      setStatus('You do not have permission to edit menu items.')
      return
    }
    const payload = normalizePayload(item, items)

    if (!payload.label) {
      setStatus('Every menu item needs a label before saving.')
      return
    }

    if (parentKindByChild[payload.kind] && !payload.parent_id) {
      setStatus(`Choose a parent ${parentKindByChild[payload.kind].replace('_', ' ')} before saving.`)
      return
    }

    const { error } = await updateStoreMenuItem(item.id, payload)
    if (error) {
      setStatus(error.message || 'Failed to save menu item.')
      return
    }

    setEditingItemIds((current) => current.filter((value) => value !== item.id))
    setStatus(`Saved "${payload.label}".`)
    loadItems()
  }

  const handleDelete = async (id) => {
    if (!canDelete) {
      setStatus('You do not have permission to delete menu items.')
      return
    }
    const { error } = await deleteStoreMenuItem(id)
    if (error) {
      setStatus(error.message || 'Failed to delete menu item.')
      return
    }

    setEditingItemIds((current) => current.filter((value) => value !== id))
    setStatus('Menu item deleted.')
    loadItems()
  }

  const getParentOptions = (item) => {
    const requiredParentKind = parentKindByChild[item.kind]
    if (!requiredParentKind) return []
    return (parentOptionsByKind[requiredParentKind] || []).filter((option) => option.id !== item.id)
  }

  const jumpOptions = useMemo(() => groupedItems.flatMap((group) => ([
    { value: `group:${group.kind}`, label: `${group.title} (${group.total})` },
    ...group.items.map((item) => ({
      value: `item:${item.id}`,
      label: `${group.title} - ${item.label}`,
    })),
  ])), [groupedItems])

  const handleJumpChange = (value) => {
    setJumpTarget(value)
    setJumpOpen(false)
    if (!value) return

    const [type, key] = value.split(':')
    const ref = type === 'group' ? groupRefs.current[key] : itemRefs.current[key]
    ref?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const selectedJumpLabel = useMemo(
    () => jumpOptions.find((option) => option.value === jumpTarget)?.label || 'Jump to any menu section or item',
    [jumpOptions, jumpTarget]
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Store Menu</h1>
          <p className="text-sm text-gray-500">Manage header links, departments, submenus, and footer links from one place.</p>
        </div>
        <button
          type="button"
          onClick={loadItems}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCcw size={16} />
          Refresh menu
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="text-sm text-gray-500">Total items</div>
          <div className="mt-2 text-3xl font-bold text-gray-800">{items.length}</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="text-sm text-gray-500">Top header links</div>
          <div className="mt-2 text-3xl font-bold text-gray-800">{items.filter((item) => item.kind === 'subnav').length}</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="text-sm text-gray-500">Departments</div>
          <div className="mt-2 text-3xl font-bold text-gray-800">{items.filter((item) => item.kind === 'department').length}</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="text-sm text-gray-500">Active items</div>
          <div className="mt-2 text-3xl font-bold text-gray-800">{items.filter((item) => item.is_active !== false).length}</div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-800">Find menu items faster</h2>
            <p className="text-sm text-gray-500">Search by label, path, kind, sort order, or parent id.</p>
          </div>
          <div className="grid w-full gap-3 lg:max-w-4xl lg:grid-cols-2">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search menu items..."
                className="w-full rounded-lg border border-gray-300 py-2.5 pl-11 pr-4 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div className="relative" ref={jumpMenuRef}>
              <button
                type="button"
                onClick={() => setJumpOpen((current) => !current)}
                className="flex w-full items-center justify-between rounded-lg border border-gray-300 px-4 py-2.5 text-left text-sm text-gray-700 outline-none transition hover:bg-gray-50 focus:border-orange-500"
              >
                <span className="truncate">{selectedJumpLabel}</span>
                <ChevronDown size={16} className={`shrink-0 transition-transform ${jumpOpen ? 'rotate-180' : ''}`} />
              </button>

              {jumpOpen ? (
                <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-80 overflow-y-auto rounded-lg border border-gray-200 bg-white py-2 shadow-xl">
                  <button
                    type="button"
                    onClick={() => handleJumpChange('')}
                    className="block w-full px-4 py-2 text-left text-sm text-gray-500 hover:bg-gray-50"
                  >
                    Jump to any menu section or item
                  </button>
                  {groupedItems.map((group) => (
                    <div key={group.kind}>
                      <div className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                        {group.title}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJumpChange(`group:${group.kind}`)}
                        className="block w-full px-4 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-50"
                      >
                        {group.title}
                      </button>
                      {group.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleJumpChange(`item:${item.id}`)}
                          className="block w-full px-4 py-2 pl-8 text-left text-sm text-gray-600 hover:bg-gray-50"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="mb-2 text-lg font-bold text-gray-800">Add Menu Item</h2>
        <p className="mb-4 text-sm text-gray-500">Create a new public menu item. Departments hold sections, sections hold submenu links, and footer groups stay editable here too.</p>

        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Departments only create the left menu item. To make the mega menu show headings and submenu labels, add a <strong>Mega Menu Section</strong> under the department and then add <strong>Mega Menu Link</strong> items under that section.
        </div>

        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Use the <strong>Name</strong> field to change the exact text shown on the public website for each menu item.
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-6">
          <div className="xl:col-span-1">
            <label className="mb-1 block text-sm font-semibold text-gray-700">Kind</label>
            <select
              value={form.kind}
              onChange={(event) => setForm((current) => ({
                ...current,
                kind: event.target.value,
                parent_id: '',
                path: event.target.value === 'mega_section' ? '' : current.path,
              }))}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
            >
              {menuKinds.map((kind) => (
                <option key={kind.value} value={kind.value}>{kind.label}</option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-1">
            <label className="mb-1 block text-sm font-semibold text-gray-700">Parent</label>
            <select
              value={form.parent_id}
              onChange={(event) => setForm((current) => ({ ...current, parent_id: event.target.value }))}
              disabled={!formParentOptions.length}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
            >
              <option value="">{formParentOptions.length ? 'Choose parent' : 'Not required'}</option>
              {formParentOptions.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-1">
            <label className="mb-1 block text-sm font-semibold text-gray-700">Name</label>
            <input
              type="text"
              value={form.label}
              onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
              placeholder="Name shown on website"
            />
          </div>

          <div className="xl:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-gray-700">Path</label>
            <input
              type="text"
              value={form.path}
              onChange={(event) => setForm((current) => ({ ...current, path: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
              placeholder={form.kind === 'mega_section' ? 'Sections use their label only' : '/products?deals=true'}
              disabled={form.kind === 'mega_section'}
            />
          </div>

          <div className="xl:col-span-1">
            <label className="mb-1 block text-sm font-semibold text-gray-700">Sort</label>
            <input
              type="number"
              value={form.sort_order}
              onChange={(event) => setForm((current) => ({ ...current, sort_order: Number(event.target.value || 0) }))}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>
        </div>

        <label className="mt-4 inline-flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.checked }))}
            className="h-4 w-4 accent-orange-500"
          />
          Active
        </label>

        {form.kind === 'department' ? (
          <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50 p-4">
            <h3 className="text-sm font-bold text-gray-800">Starter submenu setup</h3>
            <p className="mt-1 text-sm text-gray-500">Use this to create the mega-menu heading and first submenu link automatically for a new department.</p>

            <label className="mt-4 inline-flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={createStarterSection}
                onChange={(event) => setCreateStarterSection(event.target.checked)}
                className="h-4 w-4 accent-orange-500"
              />
              Create a starter section heading automatically
            </label>

            {createStarterSection ? (
              <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Section heading name</label>
                  <input
                    type="text"
                    value={starterSectionLabel}
                    onChange={(event) => setStarterSectionLabel(event.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
                    placeholder="Featured"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">First submenu name</label>
                  <input
                    type="text"
                    value={starterLinkLabel}
                    onChange={(event) => setStarterLinkLabel(event.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
                    placeholder={`Shop all ${form.label || 'this department'}`}
                  />
                </div>
              </div>
            ) : null}

            {createStarterSection ? (
              <label className="mt-4 inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={createStarterLink}
                  onChange={(event) => setCreateStarterLink(event.target.checked)}
                  disabled={!canCreate}
                  className="h-4 w-4 accent-orange-500"
                />
                Create the first submenu link automatically
              </label>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4">
          <button
            type="button"
            onClick={handleCreate}
            disabled={saving || !canCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Plus size={16} />
            {saving ? 'Creating...' : 'Add menu item'}
          </button>
        </div>
      </div>

      {status ? (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{status}</div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500">Loading menu items...</div>
      ) : null}

      {!loading && groupedItems.map((group) => (
        <div
          key={group.kind}
          ref={(node) => { groupRefs.current[group.kind] = node }}
          className="rounded-xl border border-gray-200 bg-white p-6 scroll-mt-24"
        >
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="text-lg font-bold text-gray-800">{group.title}</h2>
            <span className="text-sm font-medium text-gray-500">Showing {group.items.length} of {group.total}</span>
          </div>
          <p className="mt-1 text-sm text-gray-500">{group.help}</p>

          <div className="mt-4 space-y-4">
            {group.items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-300 px-4 py-4 text-sm text-gray-500">No matching items in this section.</div>
            ) : group.items.map((item) => {
              const parentOptions = getParentOptions(item)
              const parentRequired = Boolean(parentKindByChild[item.kind])

              return (
                <div
                  key={item.id}
                  ref={(node) => { itemRefs.current[item.id] = node }}
                  className="rounded-xl border border-gray-200 p-4 scroll-mt-24"
                >
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                    <div className="xl:col-span-2">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Kind</label>
                      <select
                        value={item.kind}
                        onFocus={() => setEditingItemIds((current) => (current.includes(item.id) ? current : [...current, item.id]))}
                        onChange={(event) => updateItem(item.id, {
                          kind: event.target.value,
                          parent_id: parentKindByChild[event.target.value] ? item.parent_id : '',
                          path: event.target.value === 'mega_section' ? '' : item.path,
                        })}
                        disabled={!canEdit}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                      >
                        {menuKinds.map((kind) => (
                          <option key={kind.value} value={kind.value}>{kind.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="xl:col-span-2">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Parent</label>
                      <select
                        value={item.parent_id || ''}
                        onFocus={() => setEditingItemIds((current) => (current.includes(item.id) ? current : [...current, item.id]))}
                        onChange={(event) => updateItem(item.id, { parent_id: event.target.value })}
                        disabled={!parentRequired || !canEdit}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                      >
                        <option value="">{parentRequired ? 'Choose parent' : 'Not required'}</option>
                        {parentOptions.map((option) => (
                          <option key={option.id} value={option.id}>{option.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="xl:col-span-2">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Name</label>
                      <input
                        type="text"
                        value={item.label}
                        onFocus={() => setEditingItemIds((current) => (current.includes(item.id) ? current : [...current, item.id]))}
                        onChange={(event) => updateItem(item.id, { label: event.target.value })}
                        disabled={!canEdit}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                      />
                    </div>

                    <div className="xl:col-span-3">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Path</label>
                      <input
                        type="text"
                        value={item.path || ''}
                        onFocus={() => setEditingItemIds((current) => (current.includes(item.id) ? current : [...current, item.id]))}
                        onChange={(event) => updateItem(item.id, { path: event.target.value })}
                        disabled={item.kind === 'mega_section' || !canEdit}
                        placeholder={item.kind === 'mega_section' ? 'Sections use labels only' : '/products?search=Serums'}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                      />
                    </div>

                    <div className="xl:col-span-1">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Sort</label>
                      <input
                        type="number"
                        value={item.sort_order}
                        onFocus={() => setEditingItemIds((current) => (current.includes(item.id) ? current : [...current, item.id]))}
                        onChange={(event) => updateItem(item.id, { sort_order: Number(event.target.value || 0) })}
                        disabled={!canEdit}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                      />
                    </div>

                    <div className="xl:col-span-2">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Status</label>
                      <div className="flex items-center gap-3 rounded-lg border border-gray-300 px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={item.is_active !== false}
                          onFocus={() => setEditingItemIds((current) => (current.includes(item.id) ? current : [...current, item.id]))}
                          onChange={(event) => updateItem(item.id, { is_active: event.target.checked })}
                          disabled={!canEdit}
                          className="h-4 w-4 accent-orange-500"
                        />
                        <span className="text-sm text-gray-700">{item.is_active !== false ? 'Active' : 'Hidden'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => handleSave(item)}
                      disabled={!canEdit}
                      className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Save size={15} />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      disabled={!canDelete}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 size={15} />
                      Delete
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export default MenuManagement
