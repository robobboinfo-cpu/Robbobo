export const ACL_PAGE_DEFINITIONS = [
  { key: 'dashboard', label: 'Dashboard', actions: ['view'] },
  { key: 'products', label: 'Products', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { key: 'menu', label: 'Store Menu', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'siteContent', label: 'Site Content', actions: ['view', 'edit'] },
  { key: 'banners', label: 'Homepage Banners', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'inventory', label: 'Inventory', actions: ['view', 'edit', 'export'] },
  { key: 'orders', label: 'Orders', actions: ['view', 'edit', 'export'] },
  { key: 'contacts', label: 'Contacts', actions: ['view', 'edit', 'export'] },
  { key: 'customers', label: 'Customers', actions: ['view', 'export'] },
  { key: 'customerAnalytics', label: 'Customer Analytics', actions: ['view', 'export'] },
  { key: 'reports', label: 'Reports', actions: ['view', 'export'] },
  { key: 'settings', label: 'Settings', actions: ['view', 'edit'] },
  { key: 'acl', label: 'ACL Management', actions: ['view', 'create', 'edit', 'delete'] },
]

export const ACL_PAGE_KEYS = ACL_PAGE_DEFINITIONS.map((page) => page.key)

export const buildEmptyPermissions = () => Object.fromEntries(
  ACL_PAGE_DEFINITIONS.map((page) => [
    page.key,
    Object.fromEntries(page.actions.map((action) => [action, false])),
  ])
)

export const buildFullPermissions = () => Object.fromEntries(
  ACL_PAGE_DEFINITIONS.map((page) => [
    page.key,
    Object.fromEntries(page.actions.map((action) => [action, true])),
  ])
)

export const normalizePermissions = (permissions) => {
  const empty = buildEmptyPermissions()
  return ACL_PAGE_DEFINITIONS.reduce((acc, page) => {
    const incomingPage = permissions?.[page.key] || {}
    acc[page.key] = page.actions.reduce((pageAcc, action) => {
      pageAcc[action] = Boolean(incomingPage[action] ?? empty[page.key][action])
      return pageAcc
    }, {})
    return acc
  }, {})
}

const full = buildFullPermissions()

export const DEFAULT_ACL_ROLES = [
  {
    key: 'super_admin',
    name: 'Super Admin',
    description: 'Full system access with user, role, content, and operational control.',
    isSystem: true,
    permissions: full,
  },
  {
    key: 'mobile-web-app-application',
    name: 'Mobile and Web App Application',
    description: 'Technical product and platform role with broad admin access.',
    isSystem: true,
    permissions: normalizePermissions({
      dashboard: { view: true },
      products: { view: true, create: true, edit: true, delete: true, export: true },
      menu: { view: true, create: true, edit: true, delete: true },
      siteContent: { view: true, edit: true },
      banners: { view: true, create: true, edit: true, delete: true },
      inventory: { view: true, edit: true, export: true },
      orders: { view: true, edit: true, export: true },
      contacts: { view: true, edit: true, export: true },
      customers: { view: true, export: true },
      customerAnalytics: { view: true, export: true },
      reports: { view: true, export: true },
      settings: { view: true, edit: true },
      acl: { view: false, create: false, edit: false, delete: false },
    }),
  },
  {
    key: 'graphic-designer',
    name: 'Graphic Designer',
    description: 'Manages banners, visuals, and storefront presentation content.',
    isSystem: true,
    permissions: normalizePermissions({
      dashboard: { view: true },
      products: { view: true, edit: true },
      menu: { view: true, edit: true },
      siteContent: { view: true, edit: true },
      banners: { view: true, create: true, edit: true, delete: true },
    }),
  },
  {
    key: 'sales-personnel',
    name: 'Sales Personnel',
    description: 'Handles product visibility, leads, customer follow-up, and order awareness.',
    isSystem: true,
    permissions: normalizePermissions({
      dashboard: { view: true },
      products: { view: true, export: true },
      inventory: { view: true, export: true },
      orders: { view: true, edit: true, export: true },
      contacts: { view: true, edit: true, export: true },
      customers: { view: true, export: true },
      reports: { view: true, export: true },
    }),
  },
  {
    key: 'ecommerce-operations',
    name: 'E commerce Operation',
    description: 'Runs the day-to-day online store, content, stock, and order workflows.',
    isSystem: true,
    permissions: normalizePermissions({
      dashboard: { view: true },
      products: { view: true, create: true, edit: true, delete: true, export: true },
      menu: { view: true, create: true, edit: true, delete: true },
      siteContent: { view: true, edit: true },
      banners: { view: true, create: true, edit: true, delete: true },
      inventory: { view: true, edit: true, export: true },
      orders: { view: true, edit: true, export: true },
      contacts: { view: true, edit: true, export: true },
      customers: { view: true, export: true },
      customerAnalytics: { view: true, export: true },
      reports: { view: true, export: true },
      settings: { view: true },
    }),
  },
  {
    key: 'customer-support',
    name: 'Customer Support',
    description: 'Supports orders, customer issues, and incoming contact messages.',
    isSystem: true,
    permissions: normalizePermissions({
      dashboard: { view: true },
      orders: { view: true, edit: true, export: true },
      contacts: { view: true, edit: true, export: true },
      customers: { view: true, export: true },
    }),
  },
]

export const normalizeRoles = (roles) => {
  const defaultsByKey = new Map(DEFAULT_ACL_ROLES.map((role) => [role.key, role]))
  const incoming = Array.isArray(roles) ? roles : []
  const merged = incoming.map((role) => {
    const matchingDefault = defaultsByKey.get(role?.key)
    return {
      ...(matchingDefault || {}),
      ...role,
      permissions: normalizePermissions(role?.permissions ?? matchingDefault?.permissions),
      isSystem: Boolean(role?.isSystem ?? matchingDefault?.isSystem),
    }
  })
  const seenKeys = new Set(merged.map((role) => role.key))
  const extras = DEFAULT_ACL_ROLES.filter((role) => !seenKeys.has(role.key))
  return [...merged, ...extras].map((role) => ({
    ...role,
    permissions: normalizePermissions(role.permissions),
  }))
}

export const getRoleByKey = (roles, roleKey) => normalizeRoles(roles).find((role) => role.key === roleKey)

export const canAccess = (permissions, pageKey, action = 'view') =>
  Boolean(normalizePermissions(permissions)?.[pageKey]?.[action])

export const roleNameToKey = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
