import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  createOpenInboxHandler,
  type AdminAuthorization,
} from '../_shared/openinbox-handler.ts'

async function authorizeAdmin(request: Request): Promise<AdminAuthorization> {
  const accessToken = request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!accessToken) {
    return {
      authorized: false,
      status: 401,
      message: 'Administrator sign-in is required.',
    }
  }

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!projectUrl || !serviceRoleKey) {
    return {
      authorized: false,
      status: 500,
      message: 'Administrator authorization is not configured on the server.',
    }
  }

  const supabase = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: authResult, error: authError } = await supabase.auth.getUser(accessToken)
  if (authError || !authResult.user) {
    return {
      authorized: false,
      status: 401,
      message: 'Administrator sign-in could not be verified.',
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', authResult.user.id)
    .maybeSingle()
  if (profileError) {
    return {
      authorized: false,
      status: 500,
      message: 'Unable to verify administrator access.',
    }
  }
  if (profile?.role !== 'admin') {
    return {
      authorized: false,
      status: 403,
      message: 'Only an administrator can manage OpenInbox test inboxes.',
    }
  }
  return { authorized: true }
}

Deno.serve(
  createOpenInboxHandler({
    authorizeAdmin,
    getApiKey: () => Deno.env.get('OPENINBOX_API_KEY'),
    fetch,
  }),
)
