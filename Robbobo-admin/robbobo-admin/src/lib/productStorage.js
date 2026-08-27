import { supabase } from './supabase'

const STORAGE_BUCKET = import.meta.env.VITE_SUPABASE_PRODUCT_BUCKET || 'product-images'

const sanitizeName = (name) => String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase()
const isRlsError = (error) => error?.code === '42501' || /row-level security policy/i.test(error?.message || '')

export const uploadProductImage = async (file, { folder = 'products' } = {}) => {
  if (!file) return null

  const ext = file.name?.split('.').pop() || 'jpg'
  const fileName = `${Date.now()}-${sanitizeName(file.name || `image.${ext}`)}`
  const path = `${folder}/${fileName}`

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    })

  if (uploadError) {
    if (isRlsError(uploadError)) {
      throw new Error(`Image upload is blocked by Supabase Storage policies for the '${STORAGE_BUCKET}' bucket.`)
    }
    throw new Error(uploadError.message || `Failed to upload image to '${STORAGE_BUCKET}' bucket.`)
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)
  return data?.publicUrl || null
}

export const uploadProductImages = async (files = [], options) => {
  const uploads = []
  for (const file of files) {
    if (!file) continue
    const uploaded = await uploadProductImage(file, options)
    if (uploaded) uploads.push(uploaded)
  }
  return uploads
}

export const productImageBucket = STORAGE_BUCKET
