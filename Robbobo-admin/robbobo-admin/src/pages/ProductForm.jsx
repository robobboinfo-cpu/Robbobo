import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, Loader, MinusCircle, Plus, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { buildMenuTree, defaultStoreMenuItems, fetchStoreMenuItems } from '../lib/storeMenu'
import { productImageBucket, uploadProductImages } from '../lib/productStorage'
import { useAuth } from '../context/AuthContext'
import { recordAdminActivity } from '../lib/adminActivity'
import { saveAdminProduct } from '../lib/adminProducts'

const emptySpecRow = { key: '', value: '' }
const MAX_GALLERY_IMAGES = 4
const CATEGORY_META_KEY = '__categories'

const createEmptyForm = () => ({
  name: '',
  description: '',
  category: '',
  additional_categories: [],
  subcategory: '',
  price: '',
  store_price: '',
  source_merchant: '',
  old_price: '',
  image: '',
  additionalImages: Array(MAX_GALLERY_IMAGES).fill(''),
  rating: '4.5',
  reviews_count: '0',
  tag: '',
  status: 'active',
  specs: [emptySpecRow],
})

const ensureSpecRows = (specs) => (
  Array.isArray(specs) && specs.length
    ? specs.map((item) => ({
      key: typeof item?.key === 'string' ? item.key : '',
      value: typeof item?.value === 'string' ? item.value : '',
    }))
    : [emptySpecRow]
)

const normalizeSpecs = (specs) => {
  if (!specs || typeof specs !== 'object' || Array.isArray(specs)) return [emptySpecRow]
  const entries = Object.entries(specs)
    .filter(([key]) => key !== CATEGORY_META_KEY)
    .map(([key, value]) => ({ key, value: String(value) }))
  return entries.length ? entries : [emptySpecRow]
}

const normalizeCategoryList = (value) => {
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => String(item || '').trim()).filter(Boolean))]
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return normalizeCategoryList(parsed)
    } catch {
      return []
    }
  }

  return []
}

const extractCategorySelections = (product) => {
  const specCategories = normalizeCategoryList(product?.specs?.[CATEGORY_META_KEY])
  const directCategories = normalizeCategoryList(product?.categories)
  const merged = [...new Set([
    String(product?.category || '').trim(),
    ...directCategories,
    ...specCategories,
  ].filter(Boolean))]

  return merged
}

const buildSubcategoryMap = (departments) => Object.fromEntries(
  departments.map((department) => [
    department.label,
    (department.sections || []).map((section) => ({
      heading: section.label,
      items: (section.items || []).map((item) => item.label),
    })),
  ])
)

const normalizeProduct = (product) => {
  const images = Array.isArray(product.images) ? product.images.filter(Boolean) : []
  const selectedCategories = extractCategorySelections(product)
  const primaryCategory = product.category || selectedCategories[0] || ''
  return {
    name: product.name || '',
    description: product.description || '',
    category: primaryCategory,
    additional_categories: selectedCategories.filter((item) => item !== primaryCategory),
    subcategory: product.subcategory || '',
    price: product.price ?? '',
    store_price: product.store_price ?? '',
    source_merchant: product.source_merchant || '',
    old_price: product.old_price ?? '',
    image: product.image || images[0] || '',
    additionalImages: Array.from({ length: MAX_GALLERY_IMAGES }, (_, index) => images[index + 1] || ''),
    rating: product.rating ?? '4.5',
    reviews_count: product.reviews_count ?? '0',
    tag: product.tag || '',
    status: product.status || 'active',
    specs: normalizeSpecs(product.specs),
  }
}

const isRlsError = (error) => error?.code === '42501' || /row-level security policy/i.test(error?.message || '')

const ProductForm = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const isEditing = Boolean(id)
  const { authMode, currentUser } = useAuth()
  const [form, setForm] = useState(createEmptyForm)
  const [loading, setLoading] = useState(isEditing)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedSection, setSelectedSection] = useState('')
  const [subcategorySearch, setSubcategorySearch] = useState('')
  const [subcategoryOpen, setSubcategoryOpen] = useState(false)
  const [mainImageFile, setMainImageFile] = useState(null)
  const [additionalImageFiles, setAdditionalImageFiles] = useState(Array(MAX_GALLERY_IMAGES).fill(null))
  const [menuItems, setMenuItems] = useState(defaultStoreMenuItems)
  const [nameCheckState, setNameCheckState] = useState({ status: 'idle', message: '' })

  useEffect(() => {
    fetchStoreMenuItems()
      .then(({ data }) => setMenuItems(data || defaultStoreMenuItems))
      .catch(() => setMenuItems(defaultStoreMenuItems))
  }, [])

  useEffect(() => {
    setForm((current) => {
      const nextSpecs = ensureSpecRows(current.specs)
      if (nextSpecs.length === current.specs?.length && nextSpecs.every((item, index) => item.key === current.specs[index]?.key && item.value === current.specs[index]?.value)) {
        return current
      }
      return { ...current, specs: nextSpecs }
    })
  }, [])

  const menuTree = useMemo(() => buildMenuTree(menuItems), [menuItems])
  const categories = useMemo(() => menuTree.departments.map((department) => department.label), [menuTree.departments])
  const subcategoryMap = useMemo(() => buildSubcategoryMap(menuTree.departments), [menuTree.departments])

  useEffect(() => {
    setForm((current) => {
      if (!categories.length) return current
      const nextPrimary = current.category && categories.includes(current.category) ? current.category : categories[0]
      const nextAdditional = (Array.isArray(current.additional_categories) ? current.additional_categories : [])
        .filter((item) => item && item !== nextPrimary && categories.includes(item))

      if (current.category === nextPrimary && JSON.stringify(current.additional_categories || []) === JSON.stringify(nextAdditional)) {
        return current
      }

      return { ...current, category: nextPrimary, additional_categories: nextAdditional, subcategory: current.category === nextPrimary ? current.subcategory : '' }
    })
  }, [categories])

  useEffect(() => {
    if (!isEditing) {
      setLoading(false)
      return
    }

    const fetchProduct = async () => {
      setLoading(true)
      setError('')
      const { data, error: fetchError } = await supabase.from('products').select('*').eq('id', id).single()
      if (fetchError) {
        setError(fetchError.message || 'Failed to load product.')
      } else {
        setForm(normalizeProduct(data))
      }
      setLoading(false)
    }

    fetchProduct()
  }, [id, isEditing])

  useEffect(() => {
    const trimmedName = form.name.trim()
    const normalizedName = trimmedName.toLowerCase()

    if (!trimmedName) {
      setNameCheckState({ status: 'idle', message: '' })
      return undefined
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      setNameCheckState({ status: 'checking', message: 'Checking product name...' })

      const { data, error: nameError } = await supabase
        .from('products')
        .select('id,name')
        .ilike('name', trimmedName)

      if (cancelled) return

      if (nameError) {
        setNameCheckState({ status: 'error', message: '' })
        return
      }

      const matches = Array.isArray(data)
        ? data.filter((item) => item.id !== id && String(item.name || '').trim().toLowerCase() === normalizedName)
        : []
      if (matches.length) {
        setNameCheckState({
          status: 'duplicate',
          message: `Another product already uses the exact name "${trimmedName}".`,
        })
        return
      }

      setNameCheckState({ status: 'available', message: 'This exact product name is available.' })
    }, 350)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [form.name, id])

  const subcategorySections = useMemo(
    () => (form.category ? (subcategoryMap[form.category] || []) : []),
    [form.category, subcategoryMap]
  )

  const allSubcategoryItems = useMemo(
    () => subcategorySections.flatMap((section) => section.items.map((item) => ({ section: section.heading, item }))),
    [subcategorySections]
  )

  const sectionItems = useMemo(() => {
    if (!selectedSection) return []
    const section = subcategorySections.find((item) => item.heading === selectedSection)
    return section ? section.items : []
  }, [selectedSection, subcategorySections])

  useEffect(() => {
    if (!form.subcategory || !subcategorySections.length) return
    if (selectedSection) {
      const selectedMatch = subcategorySections.find((section) => section.heading === selectedSection)
      if (selectedMatch?.items.includes(form.subcategory)) return
    }
    const match = subcategorySections.find((section) => section.items.includes(form.subcategory))
    if (match) setSelectedSection(match.heading)
  }, [form.subcategory, selectedSection, subcategorySections])

  useEffect(() => {
    if (!selectedSection) return
    if (subcategorySections.some((section) => section.heading === selectedSection)) return
    setSelectedSection('')
  }, [selectedSection, subcategorySections])

  const filteredSubcategoryItems = useMemo(() => {
    const pool = selectedSection ? sectionItems.map((item) => ({ section: selectedSection, item })) : allSubcategoryItems
    if (!subcategorySearch.trim()) return pool
    const query = subcategorySearch.toLowerCase()
    return pool.filter(({ item, section }) => item.toLowerCase().includes(query) || section.toLowerCase().includes(query))
  }, [selectedSection, sectionItems, allSubcategoryItems, subcategorySearch])

  const profitAmount = useMemo(() => {
    const salePrice = Number(form.price || 0)
    const hasStorePrice = String(form.store_price || '').trim() !== ''
    const storePrice = Number(form.store_price || 0)
    if (!salePrice || !hasStorePrice) return null
    return salePrice - storePrice
  }, [form.price, form.store_price])

  const selectedCategories = useMemo(
    () => [...new Set([form.category, ...(Array.isArray(form.additional_categories) ? form.additional_categories : [])].filter(Boolean))],
    [form.additional_categories, form.category]
  )

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const toggleAdditionalCategory = (category) => {
    setForm((current) => {
      const existing = Array.isArray(current.additional_categories) ? current.additional_categories : []
      const next = existing.includes(category)
        ? existing.filter((item) => item !== category)
        : [...existing, category]
      return { ...current, additional_categories: next.filter((item) => item && item !== current.category) }
    })
  }

  const setAdditionalImage = (index, value) => {
    setForm((current) => ({
      ...current,
      additionalImages: current.additionalImages.map((item, itemIndex) => itemIndex === index ? value : item),
    }))
  }

  const setSpec = (index, field, value) => {
    setForm((current) => ({
      ...current,
      specs: current.specs.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }))
  }

  const addSpecRow = () => setForm((current) => ({ ...current, specs: [...ensureSpecRows(current.specs), emptySpecRow] }))

  const removeSpecRow = (index) => {
    setForm((current) => ({
      ...current,
      specs: current.specs.length === 1 ? [emptySpecRow] : current.specs.filter((_, itemIndex) => itemIndex !== index),
    }))
  }

  const handleAdditionalFile = (index, file) => {
    setAdditionalImageFiles((current) => current.map((item, itemIndex) => itemIndex === index ? file : item))
  }

  const handleGalleryFiles = (files) => {
    const selectedFiles = Array.from(files || []).slice(0, MAX_GALLERY_IMAGES)
    setAdditionalImageFiles(
      Array.from({ length: MAX_GALLERY_IMAGES }, (_, index) => selectedFiles[index] || null)
    )
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')

    if (authMode === 'local') {
      setError('Supabase sign-in required. You are in local admin mode - product writes are blocked by Supabase RLS. Please sign out and sign back in with your actual Supabase admin password.')
      setSaving(false)
      return
    }

    try {
      const specs = form.specs.reduce((acc, item) => {
        const key = item.key.trim()
        const value = item.value.trim()
        if (key && value) acc[key] = value
        return acc
      }, {})
      specs[CATEGORY_META_KEY] = selectedCategories

      let mainImageUrl = form.image.trim()
      if (mainImageFile) {
        const [uploadedMain] = await uploadProductImages([mainImageFile], { folder: 'products/main' })
        mainImageUrl = uploadedMain || mainImageUrl
      }

      const uploadedAdditional = await Promise.all(
        additionalImageFiles.map(async (file, index) => {
          if (!file) return form.additionalImages[index].trim()
          const [uploaded] = await uploadProductImages([file], { folder: 'products/gallery' })
          return uploaded || form.additionalImages[index].trim()
        })
      )

      const images = [mainImageUrl, ...uploadedAdditional]
        .map((item) => item?.trim())
        .filter(Boolean)
        .slice(0, 5)

      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        subcategory: form.subcategory.trim() || null,
        price: Number(form.price),
        store_price: form.store_price ? Number(form.store_price) : null,
        source_merchant: form.source_merchant.trim() || null,
        old_price: form.old_price ? Number(form.old_price) : null,
        image: mainImageUrl,
        images,
        specs,
        rating: Number(form.rating || 4.5),
        reviews_count: Number(form.reviews_count || 0),
        tag: form.tag.trim() || null,
        status: form.status,
      }

      if (!payload.name || !payload.description || !payload.price || !payload.image || !payload.source_merchant) {
        throw new Error('Name, description, price, source merchant, and a main image are required.')
      }

      if (nameCheckState.status === 'duplicate') {
        throw new Error(nameCheckState.message || 'Another product already uses this exact name.')
      }

      const { data: exactNameMatches, error: exactNameError } = await supabase
        .from('products')
        .select('id,name')
        .ilike('name', payload.name)

      if (exactNameError) {
        throw exactNameError
      }

      const normalizedPayloadName = payload.name.toLowerCase()

      if ((exactNameMatches || []).some((item) => item.id !== id && String(item.name || '').trim().toLowerCase() === normalizedPayloadName)) {
        throw new Error(`Another product already uses the exact name "${payload.name}".`)
      }

      const { id: savedProductId } = await saveAdminProduct({
        payload,
        actor: currentUser,
        authMode,
        productId: isEditing ? id : null,
      })

      await recordAdminActivity(supabase, {
        actorUserId: currentUser?.id,
        actorEmail: currentUser?.email,
        actorName: currentUser?.name,
        roleKey: currentUser?.roleKey,
        action: isEditing ? 'updated product' : 'created product',
        entityType: 'product',
        entityId: savedProductId || id,
        pageKey: 'products',
        description: `${currentUser?.name || 'Admin'} ${isEditing ? 'updated' : 'created'} product "${payload.name}".`,
        metadata: {
          name: payload.name,
          category: payload.category,
          subcategory: payload.subcategory,
          sourceMerchant: payload.source_merchant,
        },
      }).catch(() => {})

      navigate('/products', {
        replace: true,
        state: {
          message: isEditing ? 'Product updated successfully.' : 'Product uploaded successfully.',
        },
      })
    } catch (caughtError) {
      if (isRlsError(caughtError)) {
        setError('Product save is blocked by Supabase permissions. Run the staff product write SQL and try again.')
        return
      }
      setError(caughtError.message || 'Failed to save product.')
    } finally {
      setSaving(false)
    }
  }

  const previewImages = useMemo(() => {
    const previews = []
    if (mainImageFile) previews.push(URL.createObjectURL(mainImageFile))
    else if (form.image) previews.push(form.image)

    form.additionalImages.forEach((image) => {
      if (image) previews.push(image)
    })

    additionalImageFiles.forEach((file) => {
      if (file) previews.push(URL.createObjectURL(file))
    })

    return previews
  }, [additionalImageFiles, form.additionalImages, form.image, mainImageFile])

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{isEditing ? 'Edit Product' : 'Upload Product'}</h1>
          <p className="text-sm text-gray-500">Images upload to the <span className="font-semibold">{productImageBucket}</span> Supabase Storage bucket.</p>
        </div>
        <button type="button" onClick={() => navigate('/products')} className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          Back to Products
        </button>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex gap-3">
        <AlertCircle size={18} className="mt-0.5 shrink-0" />
        <div>If uploads fail, confirm that the Supabase Storage bucket <span className="font-semibold">{productImageBucket}</span> exists and allows uploads for this admin client.</div>
      </div>

      {authMode === 'local' && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 flex gap-3">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
          <div>
            <strong>Local admin mode - product saves will fail.</strong> Supabase Row-Level Security requires an authenticated session to create or edit products.
            Sign out and sign back in with the real admin password to enable product writes.
          </div>
        </div>
      )}

      {authMode === 'staff' && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex gap-3">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-emerald-500" />
          <div>
            <strong>Staff save mode enabled.</strong> Product saves will use the ACL staff write bridge for this signed-in account.
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Name</label>
            <input type="text" value={form.name} onChange={(event) => setField('name', event.target.value)} required className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
            {nameCheckState.message ? (
              <p className={`mt-2 text-xs ${
                nameCheckState.status === 'duplicate'
                  ? 'text-red-600'
                  : nameCheckState.status === 'available'
                    ? 'text-green-600'
                    : 'text-gray-500'
              }`}
              >
                {nameCheckState.message}
              </p>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Primary Category</label>
            <select
              value={form.category}
              onChange={(event) => {
                const nextCategory = event.target.value
                setForm((current) => ({
                  ...current,
                  category: nextCategory,
                  additional_categories: (Array.isArray(current.additional_categories) ? current.additional_categories : []).filter((item) => item !== nextCategory),
                  subcategory: '',
                }))
                setSelectedSection('')
                setSubcategorySearch('')
              }}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-500"
            >
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <p className="mt-2 text-xs text-gray-500">This is the main category shown first on the storefront and in admin lists.</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Additional Categories</label>
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
              <div className="flex flex-wrap gap-2">
                {categories.filter((category) => category !== form.category).map((category) => {
                  const isSelected = (form.additional_categories || []).includes(category)
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => toggleAdditionalCategory(category)}
                      className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                        isSelected
                          ? 'bg-orange-500 text-white'
                          : 'bg-white text-gray-700 border border-gray-300 hover:border-orange-400 hover:text-orange-600'
                      }`}
                    >
                      {category}
                    </button>
                  )
                })}
              </div>
            </div>
            <p className="mt-2 text-xs text-gray-500">Select any extra categories where this product should also appear.</p>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-gray-700">Description</label>
            <textarea value={form.description} onChange={(event) => setField('description', event.target.value)} rows={4} required className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
          </div>

          <div className="md:col-span-2 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-sm font-bold text-gray-700">Subcategory</p>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-500 uppercase tracking-wide">Group</label>
                <select
                  value={selectedSection}
                  onChange={(event) => { setSelectedSection(event.target.value); setField('subcategory', ''); setSubcategorySearch('') }}
                  disabled={subcategorySections.length === 0}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:opacity-50"
                >
                  <option value="">- All groups -</option>
                  {subcategorySections.map((section) => (
                    <option key={section.heading} value={section.heading}>{section.heading}</option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <label className="mb-1 block text-xs font-semibold text-gray-500 uppercase tracking-wide">Subcategory</label>
                <input
                  type="text"
                  value={subcategorySearch || form.subcategory}
                  onChange={(event) => { setSubcategorySearch(event.target.value); setField('subcategory', ''); setSubcategoryOpen(true) }}
                  onFocus={() => setSubcategoryOpen(true)}
                  onBlur={() => setTimeout(() => setSubcategoryOpen(false), 150)}
                  placeholder={subcategorySections.length === 0 ? 'Select a category first' : 'Search or pick...'}
                  disabled={subcategorySections.length === 0}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 disabled:opacity-50"
                  autoComplete="off"
                />
                {subcategoryOpen && filteredSubcategoryItems.length > 0 && (
                  <ul className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg max-h-52 overflow-y-auto text-sm">
                    {filteredSubcategoryItems.map(({ section, item }) => (
                      <li key={`${section}-${item}`}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            setSelectedSection(section)
                            setField('subcategory', item)
                            setSubcategorySearch('')
                            setSubcategoryOpen(false)
                          }}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-orange-50"
                        >
                          <span className="text-xs text-gray-400 w-24 shrink-0">{section}</span>
                          <span className="text-gray-800 font-medium">{item}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {(selectedCategories.length > 0 || form.subcategory) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                <span>Selected:</span>
                {selectedCategories.map((category, index) => (
                  <span
                    key={category}
                    className={index === 0 ? 'rounded-full bg-orange-100 text-orange-700 px-2.5 py-0.5 font-semibold' : 'rounded-full bg-gray-200 text-gray-700 px-2.5 py-0.5 font-semibold'}
                  >
                    {category}
                  </span>
                ))}
                {selectedSection && <><span>&gt;</span><span className="rounded-full bg-gray-200 text-gray-600 px-2.5 py-0.5">{selectedSection}</span></>}
                {form.subcategory && <><span>&gt;</span><span className="rounded-full bg-orange-500 text-white px-2.5 py-0.5 font-semibold">{form.subcategory}</span></>}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Price</label>
            <input type="number" step="0.01" min="0" value={form.price} onChange={(event) => setField('price', event.target.value)} required className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Store Price</label>
            <input type="number" step="0.01" min="0" value={form.store_price} onChange={(event) => setField('store_price', event.target.value)} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
            <p className="mt-2 text-xs text-gray-500">Private wholesale/store cost. This is only for admin and management use.</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Old Price</label>
            <input type="number" step="0.01" min="0" value={form.old_price} onChange={(event) => setField('old_price', event.target.value)} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Profit</label>
            <div className={`rounded-lg border px-4 py-2.5 text-sm font-semibold ${
              profitAmount == null
                ? 'border-gray-200 bg-gray-50 text-gray-500'
                : profitAmount < 0
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : 'border-green-200 bg-green-50 text-green-700'
            }`}>
              {profitAmount == null ? '-' : `GHc${profitAmount.toFixed(2)}`}
            </div>
            <p className="mt-2 text-xs text-gray-500">Calculated automatically from selling price minus store price.</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Source Merchant</label>
            <input
              type="text"
              value={form.source_merchant}
              onChange={(event) => setField('source_merchant', event.target.value)}
              placeholder="Supplier company or customer name"
              required
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
            />
            <p className="mt-2 text-xs text-gray-500">Private admin field for the supplier, company, or customer source of this product.</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Rating</label>
            <input type="number" step="0.1" min="0" max="5" value={form.rating} onChange={(event) => setField('rating', event.target.value)} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Reviews Count</label>
            <input type="number" min="0" value={form.reviews_count} onChange={(event) => setField('reviews_count', event.target.value)} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Tag</label>
            <input type="text" value={form.tag} onChange={(event) => setField('tag', event.target.value)} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">Status</label>
            <select value={form.status} onChange={(event) => setField('status', event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-500">
              <option value="active">Active</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>

        <section className="space-y-4 rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-gray-800">Main Image</h2>
              <p className="text-sm text-gray-500">Upload a file to Storage or keep the current URL.</p>
            </div>
            <Upload size={18} className="text-orange-500" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Upload Main Image</label>
              <input type="file" accept="image/*" onChange={(event) => setMainImageFile(event.target.files?.[0] || null)} className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Current Main Image URL</label>
              <input type="url" value={form.image} onChange={(event) => setField('image', event.target.value)} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-gray-200 p-4">
          <h2 className="text-base font-bold text-gray-800">Gallery Images</h2>
          <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
            <label className="mb-2 block text-sm font-semibold text-gray-700">Select Gallery Images</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(event) => handleGalleryFiles(event.target.files)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-500"
            />
            <p className="mt-2 text-xs text-gray-500">Choose up to {MAX_GALLERY_IMAGES} gallery images in one go. The first selected file becomes Image 1, the next becomes Image 2, and so on.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {form.additionalImages.map((image, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-gray-200 p-3">
                <label className="block text-sm font-semibold text-gray-700">Image {index + 1}</label>
                <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                  {additionalImageFiles[index]?.name || 'No file selected from gallery picker'}
                </div>
                <input type="url" value={image} onChange={(event) => setAdditionalImage(index, event.target.value)} placeholder="Existing or fallback URL" className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
                {additionalImageFiles[index] ? (
                  <button
                    type="button"
                    onClick={() => handleAdditionalFile(index, null)}
                    className="text-sm font-semibold text-red-600 hover:text-red-700"
                  >
                    Remove selected file
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-gray-800">Specifications</h2>
            <button type="button" onClick={addSpecRow} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              <Plus size={14} /> Add Row
            </button>
          </div>
          <p className="text-sm text-gray-500">Add product details like brand, model, size, material, power, or any other key feature you want to show on the product page.</p>
          <div className="space-y-3">
            {ensureSpecRows(form.specs).map((spec, index) => (
              <div key={index} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                <input value={spec.key} onChange={(event) => setSpec(index, 'key', event.target.value)} placeholder="Spec key" className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
                <input value={spec.value} onChange={(event) => setSpec(index, 'value', event.target.value)} placeholder="Spec value" className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500" />
                <button type="button" onClick={() => removeSpecRow(index)} className="inline-flex items-center justify-center rounded-lg border border-gray-300 px-3 py-2.5 text-gray-500 hover:bg-gray-50 hover:text-red-500">
                  <MinusCircle size={16} />
                </button>
              </div>
            ))}
          </div>
        </section>

        {previewImages.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-gray-800">Preview</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {previewImages.map((image, index) => (
                <div key={`${image}-${index}`} className="aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                  <img src={image} alt="Preview" className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <div className="border-t pt-5">
          {error ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          ) : null}
          {success ? (
            <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => navigate('/products')} className="rounded-lg border border-gray-300 px-4 py-2.5 font-semibold text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
            {saving ? <Loader size={16} className="animate-spin" /> : null}
            {isEditing ? 'Save Changes' : 'Upload Product'}
          </button>
        </div>
        </div>
      </form>
    </div>
  )
}

export default ProductForm
