import { supabase, supabaseConfigError } from './supabase'

const CREATE_PRODUCT_RPC = 'create_admin_product'
const UPDATE_PRODUCT_RPC = 'update_admin_product'
const DELETE_PRODUCT_RPC = 'delete_admin_product'

const buildRpcPayload = (payload = {}, actor = {}) => ({
  p_actor_user_id: actor?.id || null,
  p_actor_email: String(actor?.email || '').trim().toLowerCase() || null,
  p_actor_name: actor?.name || null,
  p_name: payload.name,
  p_description: payload.description,
  p_category: payload.category,
  p_subcategory: payload.subcategory,
  p_price: payload.price,
  p_store_price: payload.store_price,
  p_source_merchant: payload.source_merchant,
  p_old_price: payload.old_price,
  p_image: payload.image,
  p_images: payload.images || [],
  p_specs: payload.specs || {},
  p_rating: payload.rating,
  p_reviews_count: payload.reviews_count,
  p_tag: payload.tag,
  p_status: payload.status,
})

export const saveAdminProduct = async ({
  payload,
  actor,
  authMode = 'supabase',
  productId = null,
}) => {
  if (!supabase || supabaseConfigError) {
    throw new Error('Supabase is not configured for product saves.')
  }

  if (authMode === 'staff') {
    if (productId) {
      const { error } = await supabase.rpc(UPDATE_PRODUCT_RPC, {
        p_product_id: productId,
        ...buildRpcPayload(payload, actor),
      })
      if (error) throw error
      return { id: productId }
    }

    const { data, error } = await supabase.rpc(CREATE_PRODUCT_RPC, buildRpcPayload(payload, actor))
    if (error) throw error
    return { id: data || null }
  }

  const query = productId
    ? supabase.from('products').update(payload).eq('id', productId).select('id').single()
    : supabase.from('products').insert([payload]).select('id').single()

  const { data, error } = await query
  if (error) throw error
  return { id: data?.id || productId || null }
}

export const deleteAdminProduct = async ({
  productId,
  actor,
  authMode = 'supabase',
}) => {
  if (!productId) throw new Error('A product id is required.')
  if (!supabase || supabaseConfigError) {
    throw new Error('Supabase is not configured for product deletes.')
  }

  if (authMode === 'staff') {
    const { error } = await supabase.rpc(DELETE_PRODUCT_RPC, {
      p_product_id: productId,
      p_actor_user_id: actor?.id || null,
      p_actor_email: String(actor?.email || '').trim().toLowerCase() || null,
      p_actor_name: actor?.name || null,
    })
    if (error) throw error
    return
  }

  const { error } = await supabase.from('products').delete().eq('id', productId)
  if (error) throw error
}
