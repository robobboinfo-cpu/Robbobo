import { supabase } from './supabase'
import { defaultSiteContent, normalizeSiteContent } from './defaultSiteContent'

export const fetchSiteContent = async () => {
  const { data, error } = await supabase
    .from('site_content')
    .select('value')
    .eq('key', 'public_site_content')
    .maybeSingle()

  if (error || !data?.value) {
    return { data: defaultSiteContent, error }
  }

  return { data: normalizeSiteContent(data.value), error: null }
}

export const saveSiteContent = async (value) =>
  supabase.from('site_content').upsert([{ key: 'public_site_content', value }], { onConflict: 'key' }).select().single()
