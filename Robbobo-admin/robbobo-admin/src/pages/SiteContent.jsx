import { useEffect, useState } from 'react'
import { RefreshCcw, Save } from 'lucide-react'
import { defaultSiteContent } from '../lib/defaultSiteContent'
import { fetchSiteContent, saveSiteContent } from '../lib/siteContent'
import { useAuth } from '../context/AuthContext'

const pretty = (value) => JSON.stringify(value, null, 2)

const SiteContent = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [storeBrand, setStoreBrand] = useState(defaultSiteContent.storeBrand)
  const [categoriesJson, setCategoriesJson] = useState(pretty(defaultSiteContent.categories))
  const [homeContentJson, setHomeContentJson] = useState(pretty(defaultSiteContent.homeContent))
  const [infoPagesJson, setInfoPagesJson] = useState(pretty(defaultSiteContent.infoPages))
  const [authContentJson, setAuthContentJson] = useState(pretty(defaultSiteContent.authContent))
  const [productPageJson, setProductPageJson] = useState(pretty(defaultSiteContent.productPageContent))
  const [trackOrderJson, setTrackOrderJson] = useState(pretty(defaultSiteContent.trackOrderContent))
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState({ type: '', message: '' })
  const canEdit = isSuperAdmin || hasPermission('siteContent', 'edit')

  const load = async () => {
    setLoading(true)
    const { data, error } = await fetchSiteContent()
    const value = data || defaultSiteContent
    setStoreBrand({ ...defaultSiteContent.storeBrand, ...(value.storeBrand || {}) })
    setCategoriesJson(pretty(value.categories || defaultSiteContent.categories))
    setHomeContentJson(pretty(value.homeContent || defaultSiteContent.homeContent))
    setInfoPagesJson(pretty(value.infoPages || defaultSiteContent.infoPages))
    setAuthContentJson(pretty(value.authContent || defaultSiteContent.authContent))
    setProductPageJson(pretty(value.productPageContent || defaultSiteContent.productPageContent))
    setTrackOrderJson(pretty(value.trackOrderContent || defaultSiteContent.trackOrderContent))
    if (!error) {
      setStatus((current) => (current.type === 'error' ? current : { type: '', message: '' }))
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const handleSave = async () => {
    if (!canEdit) {
      setStatus({ type: 'error', message: 'You do not have permission to edit site content.' })
      return
    }

    try {
      const payload = {
        storeBrand,
        categories: JSON.parse(categoriesJson),
        homeContent: JSON.parse(homeContentJson),
        infoPages: JSON.parse(infoPagesJson),
        authContent: JSON.parse(authContentJson),
        productPageContent: JSON.parse(productPageJson),
        trackOrderContent: JSON.parse(trackOrderJson),
      }
      const { error } = await saveSiteContent(payload)
      if (error) {
        setStatus({ type: 'error', message: error.message || 'Failed to save site content.' })
        return
      }
      setStatus({ type: 'success', message: 'Site content saved successfully.' })
    } catch (error) {
      setStatus({ type: 'error', message: error.message || 'One of the JSON sections is invalid.' })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Site Content</h1>
          <p className="text-sm text-gray-500">Manage public storefront copy, support details, categories, and information pages.</p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          <RefreshCcw size={16} />
          Refresh content
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-gray-800">Store Profile</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            ['name', 'Store name'],
            ['wordmark', 'Wordmark'],
            ['tagline', 'Tagline'],
            ['supportEmail', 'Support email'],
            ['supportPhone', 'Support phone'],
            ['supportLocation', 'Support location'],
            ['supportLocationNote', 'Location note'],
            ['deliveryLabel', 'Header delivery label'],
            ['copyrightLine', 'Footer copyright'],
          ].map(([key, label]) => (
            <div key={key}>
              <label className="mb-1 block text-sm font-semibold text-gray-700">{label}</label>
              <input
                type="text"
                value={storeBrand[key] || ''}
                onChange={(event) => setStoreBrand((current) => ({ ...current, [key]: event.target.value }))}
                disabled={!canEdit}
                className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
              />
            </div>
          ))}
        </div>
        <div className="mt-4">
          <label className="mb-1 block text-sm font-semibold text-gray-700">Description</label>
          <textarea rows={3} value={storeBrand.description || ''} onChange={(event) => setStoreBrand((current) => ({ ...current, description: event.target.value }))} disabled={!canEdit} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100" />
        </div>
      </div>

      {[
        ['Homepage categories', categoriesJson, setCategoriesJson, 'Controls the category cards and images on the public homepage.'],
        ['Homepage content JSON', homeContentJson, setHomeContentJson, 'Controls fallback hero slides, homepage section titles, rails, panel labels, mobile drawer copy, and mobile homepage feature sections.'],
        ['Information pages JSON', infoPagesJson, setInfoPagesJson, 'Controls About, Shipping, Returns, FAQ, Privacy, Terms, Accessibility, and Cookies pages.'],
        ['Auth pages JSON', authContentJson, setAuthContentJson, 'Controls the sign-in and registration page copy and highlights.'],
        ['Product page JSON', productPageJson, setProductPageJson, 'Controls store-trust copy on the product detail page.'],
        ['Track order JSON', trackOrderJson, setTrackOrderJson, 'Controls the track-order page copy and labels.'],
      ].map(([title, value, setter, help]) => (
        <div key={title} className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="text-lg font-bold text-gray-800">{title}</h2>
          <p className="mt-1 text-sm text-gray-500">{help}</p>
          <textarea rows={18} value={value} onChange={(event) => setter(event.target.value)} disabled={!canEdit} className="mt-4 w-full rounded-lg border border-gray-300 px-4 py-3 font-mono text-xs outline-none focus:border-orange-500 disabled:bg-gray-100" />
        </div>
      ))}

      {status.message ? (
        <div className={`rounded-lg px-4 py-3 text-sm ${
          status.type === 'error'
            ? 'border border-red-200 bg-red-50 text-red-700'
            : 'border border-green-200 bg-green-50 text-green-700'
        }`}
        >
          {status.message}
        </div>
      ) : null}

      <button type="button" onClick={handleSave} disabled={loading || !canEdit} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
        <Save size={16} />
        Save site content
      </button>
    </div>
  )
}

export default SiteContent
