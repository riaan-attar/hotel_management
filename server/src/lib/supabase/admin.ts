import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

if (typeof window !== 'undefined') {
  throw new Error(
    'supabase/admin.ts must only be imported in server-side code. ' +
    'Never import it in Client Components.'
  )
}

let _adminClient: SupabaseClient<Database> | null = null

function getAdminClient(): SupabaseClient<Database> {
  if (!_adminClient) {
    _adminClient = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    )
  }
  return _adminClient
}

// Lazily instantiated so routes that import this module don't fail
// the build when SUPABASE_SERVICE_ROLE_KEY isn't set in an environment
// that never actually calls them.
export const adminClient = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop, receiver) {
    return Reflect.get(getAdminClient() as object, prop, receiver)
  },
})
