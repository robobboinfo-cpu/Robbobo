import { useEffect, useMemo, useState } from 'react'
import { ImagePlus, Loader, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

const BANNER_BUCKET = import.meta.env.VITE_SUPABASE_PRODUCT_BUCKET || 'product-images'

const uploadBannerImage = async (file) => {
  const ext = file.name?.split('.').pop() || 'jpg'
  const safeName = String(file.name || `banner.${ext}`).replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase()
  const path = `banners/${Date.now()}-${safeName}`

  const { error } = await supabase.storage
    .from(BANNER_BUCKET)
    .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type || undefined })

  if (error) throw new Error(error.message || 'Banner image upload failed.')

  const { data } = supabase.storage.from(BANNER_BUCKET).getPublicUrl(path)
  return data?.publicUrl || null
}

const emptyBanner = {
  title: '',
  subtitle: '',
  image_url: '',
  button_text: 'Shop now',
  target_url: '/products',
  sort_order: 0,
  is_active: true,
}

const BannerManagement = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [banners, setBanners] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingBanner, setEditingBanner] = useState(null)
  const [form, setForm] = useState(emptyBanner)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const canCreate = isSuperAdmin || hasPermission('banners', 'create')
  const canEdit = isSuperAdmin || hasPermission('banners', 'edit')
  const canDelete = isSuperAdmin || hasPermission('banners', 'delete')

  const fetchBanners = async () => {
    setLoading(true)
    setError('')
    const { data, error: bannersError } = await supabase
      .from('homepage_banners')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (bannersError) {
      setBanners([])
      setError(bannersError.message || 'Failed to load homepage banners.')
    } else {
      setBanners(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchBanners()
  }, [])

  const activeCount = useMemo(() => banners.filter((banner) => banner.is_active).length, [banners])

  const clearImageState = () => {
    setImageFile(null)
    setImagePreview('')
  }

  const startCreate = () => {
    if (!canCreate) {
      setError('You do not have permission to create banners.')
      return
    }
    setEditingBanner(null)
    setForm({ ...emptyBanner, sort_order: banners.length ? Math.max(...banners.map((banner) => Number(banner.sort_order || 0))) + 1 : 1 })
    clearImageState()
    setSuccess('')
    setError('')
  }

  const startEdit = (banner) => {
    if (!canEdit) {
      setError('You do not have permission to edit banners.')
      return
    }
    setEditingBanner(banner)
    setForm({
      title: banner.title || '',
      subtitle: banner.subtitle || '',
      image_url: banner.image_url || '',
      button_text: banner.button_text || 'Shop now',
      target_url: banner.target_url || '/products',
      sort_order: Number(banner.sort_order || 0),
      is_active: Boolean(banner.is_active),
    })
    clearImageState()
    setImagePreview(banner.image_url || '')
    setSuccess('')
    setError('')
  }

  const resetForm = () => {
    setEditingBanner(null)
    setForm(emptyBanner)
    clearImageState()
  }

  const handleImageFileChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : name === 'sort_order' ? Number(value) : value,
    }))
    // Live-update preview when URL is typed
    if (name === 'image_url' && !imageFile) setImagePreview(value)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!(editingBanner ? canEdit : canCreate)) {
      setError(`You do not have permission to ${editingBanner ? 'edit' : 'create'} banners.`)
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')

    let finalImageUrl = form.image_url

    // Upload device image if one was selected
    if (imageFile) {
      setUploadingImage(true)
      try {
        const uploaded = await uploadBannerImage(imageFile)
        if (uploaded) finalImageUrl = uploaded
      } catch (uploadError) {
        setError(uploadError.message || 'Image upload failed. Try a URL instead.')
        setSaving(false)
        setUploadingImage(false)
        return
      }
      setUploadingImage(false)
    }

    const payload = {
      ...form,
      image_url: finalImageUrl,
      updated_at: new Date().toISOString(),
    }

    const query = editingBanner
      ? supabase.from('homepage_banners').update(payload).eq('id', editingBanner.id)
      : supabase.from('homepage_banners').insert([{ ...payload, created_at: new Date().toISOString() }])

    const { error: saveError } = await query

    if (saveError) {
      setError(saveError.message || 'Failed to save banner.')
    } else {
      setSuccess(editingBanner ? 'Banner updated.' : 'Banner created.')
      resetForm()
      fetchBanners()
    }

    setSaving(false)
  }

  const deleteBanner = async (id) => {
    if (!canDelete) {
      setError('You do not have permission to delete banners.')
      return
    }
    if (!window.confirm('Delete this banner?')) return
    const { error: deleteError } = await supabase.from('homepage_banners').delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message || 'Failed to delete banner.')
      return
    }
    fetchBanners()
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Banner Management</h1>
          <p className="text-sm text-gray-500">Control homepage hero images, copy, links, and ordering from the admin app.</p>
        </div>
        <button type="button" onClick={startCreate} disabled={!canCreate} className="bg-orange-500 text-white font-semibold px-4 py-2.5 rounded-lg hover:bg-orange-600 transition inline-flex items-center gap-2 text-sm disabled:cursor-not-allowed disabled:opacity-60">
          <Plus size={18} /> New Banner
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Total banners</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{banners.length}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Active banners</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Next sort order</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{banners.length ? Math.max(...banners.map((banner) => Number(banner.sort_order || 0))) + 1 : 1}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
          {success ? <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div> : null}

          {banners.map((banner) => (
            <article key={banner.id} className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex gap-4 min-w-0">
                  <img src={banner.image_url} alt={banner.title} className="h-24 w-40 rounded-xl object-cover bg-gray-100" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-gray-800">{banner.title}</h2>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${banner.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {banner.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-gray-500 line-clamp-2">{banner.subtitle}</p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-500">
                      <span>Button: {banner.button_text || 'Shop now'}</span>
                      <span>Target: {banner.target_url || '/products'}</span>
                      <span>Sort: {banner.sort_order || 0}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => startEdit(banner)} disabled={!canEdit} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60">
                    <Pencil size={16} /> Edit
                  </button>
                  <button type="button" onClick={() => deleteBanner(banner.id)} disabled={!canDelete} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60">
                    <Trash2 size={16} /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside className="rounded-xl border border-gray-200 bg-white p-6 h-fit">
          <div className="mb-4 flex items-center gap-2 text-gray-800 font-semibold">
            <ImagePlus size={18} className="text-orange-500" />
            {editingBanner ? 'Edit banner' : 'Create banner'}
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">Title</label>
              <input className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100" name="title" value={form.title} onChange={handleChange} disabled={editingBanner ? !canEdit : !canCreate} required />
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">Subtitle</label>
              <textarea className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 min-h-[110px] disabled:bg-gray-100" name="subtitle" value={form.subtitle} onChange={handleChange} disabled={editingBanner ? !canEdit : !canCreate} required />
            </div>

            {/* ── Banner image: upload from device OR paste URL ── */}
            <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <Upload size={15} className="text-orange-500" />
                Banner image
              </div>

              {/* Device upload */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-500 uppercase tracking-wide">Upload from device</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  disabled={editingBanner ? !canEdit : !canCreate}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100"
                />
                {uploadingImage && <p className="mt-1 text-xs text-orange-500">Uploading image…</p>}
              </div>

              {/* Manual URL fallback */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Or paste image URL{imageFile ? ' (ignored when file is selected)' : ''}
                </label>
                <input
                  className={`w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 ${imageFile ? 'opacity-40' : ''}`}
                  name="image_url"
                  value={form.image_url}
                  onChange={handleChange}
                  placeholder="https://..."
                  disabled={Boolean(imageFile) || (editingBanner ? !canEdit : !canCreate)}
                />
              </div>

              {/* Preview */}
              {imagePreview && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wide">Preview</p>
                  <img
                    src={imagePreview}
                    alt="Banner preview"
                    className="h-28 w-full rounded-lg object-cover border border-gray-200"
                    onError={(e) => { e.currentTarget.style.display = 'none' }}
                  />
                </div>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700">Button text</label>
                <input className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100" name="button_text" value={form.button_text} onChange={handleChange} disabled={editingBanner ? !canEdit : !canCreate} required />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700">Sort order</label>
                <input type="number" className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100" name="sort_order" value={form.sort_order} onChange={handleChange} disabled={editingBanner ? !canEdit : !canCreate} />
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">Target URL</label>
              <input className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:bg-gray-100" name="target_url" value={form.target_url} onChange={handleChange} disabled={editingBanner ? !canEdit : !canCreate} required />
            </div>
            <label className="inline-flex items-center gap-3 text-sm font-semibold text-gray-700">
              <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} disabled={editingBanner ? !canEdit : !canCreate} className="h-4 w-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500" />
              Active on homepage
            </label>
            <div className="flex gap-3">
              <button type="submit" disabled={saving || (editingBanner ? !canEdit : !canCreate)} className="flex-1 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? 'Saving...' : (editingBanner ? 'Update Banner' : 'Create Banner')}
              </button>
              <button type="button" onClick={resetForm} className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Reset
              </button>
            </div>
          </form>
        </aside>
      </div>
    </div>
  )
}

export default BannerManagement
