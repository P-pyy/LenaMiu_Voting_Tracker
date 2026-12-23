import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )
}

type RequestBody =
  | { action?: 'verify'; requestId: string; securityCode: string }
  | { action: 'reset'; userId: string; securityCode: string }

function isRequestBody(value: unknown): value is RequestBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'securityCode' in value &&
    typeof value.securityCode === 'string' &&
    ('action' in value && value.action === 'reset'
      ? 'userId' in value && typeof value.userId === 'string'
      : (!('action' in value) || value.action === 'verify') &&
        'requestId' in value &&
        typeof value.requestId === 'string')
  )
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405)
  }

  const authorization = request.headers.get('Authorization')
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!accessToken) {
    return jsonResponse({ error: 'Administrator sign-in is required.' }, 401)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'A valid JSON request is required.' }, 400)
  }

  if (!isRequestBody(body)) {
    return jsonResponse(
      { error: 'A registration ID and security code are required.' },
      400,
    )
  }

  if (body.action === 'reset' && !isUuid(body.userId)) {
    return jsonResponse({ error: 'The voter account ID is invalid.' }, 400)
  }
  if (body.action !== 'reset' && !isUuid(body.requestId)) {
    return jsonResponse({ error: 'The voter registration ID is invalid.' }, 400)
  }

  const codeLength = new TextEncoder().encode(body.securityCode).length
  if (codeLength < 12 || codeLength > 72 || body.securityCode.trim().length === 0) {
    return jsonResponse({ error: 'Choose a security code between 12 and 72 bytes.' }, 400)
  }

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!projectUrl || !serviceRoleKey) {
    return jsonResponse(
      { error: 'The voter verification function is not configured.' },
      500,
    )
  }

  const supabase = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: authResult, error: authError } = await supabase.auth.getUser(accessToken)
  if (authError || !authResult.user) {
    return jsonResponse({ error: 'Administrator sign-in could not be verified.' }, 401)
  }

  const { data: reviewer, error: reviewerError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', authResult.user.id)
    .maybeSingle()
  if (reviewerError) {
    return jsonResponse({ error: 'Unable to verify administrator access.' }, 500)
  }
  if (reviewer?.role !== 'admin') {
    return jsonResponse(
      { error: 'Only an administrator can manage voter accounts.' },
      403,
    )
  }

  if (body.action === 'reset') {
    const { data: voter, error: voterError } = await supabase
      .from('profiles')
      .select('role, is_approved')
      .eq('id', body.userId)
      .maybeSingle()
    if (voterError) {
      return jsonResponse({ error: 'Unable to load this voter account.' }, 500)
    }
    if (voter?.role !== 'member' || !voter.is_approved) {
      return jsonResponse({ error: 'This approved voter account was not found.' }, 404)
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(body.userId, {
      password: body.securityCode,
    })
    if (updateError) {
      return jsonResponse({ error: updateError.message }, 400)
    }

    return jsonResponse({ updated: true }, 200)
  }

  const { data: registration, error: registrationError } = await supabase
    .from('voter_registration_requests')
    .select('id, x_username, gumberbear_answer, status')
    .eq('id', body.requestId)
    .maybeSingle()
  if (registrationError) {
    return jsonResponse({ error: 'Unable to load this voter registration.' }, 500)
  }
  if (!registration || registration.status !== 'pending') {
    return jsonResponse({ error: 'This voter registration is no longer pending.' }, 409)
  }

  const email = `x-${registration.x_username}@login.lenamiu.invalid`
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password: body.securityCode,
    email_confirm: true,
    user_metadata: {
      x_username: registration.x_username,
      gumberbear_answer: registration.gumberbear_answer,
    },
  })
  if (createError) {
    const duplicate = createError.message.toLowerCase().includes('already')
    return jsonResponse(
      {
        error: duplicate
          ? 'An Auth user already exists for this X username. Resolve that account before verifying this request.'
          : createError.message,
      },
      duplicate ? 409 : 400,
    )
  }

  const { error: completionError } = await supabase.rpc(
    'complete_voter_registration_request',
    {
      p_request_id: registration.id,
      p_auth_user_id: created.user.id,
      p_reviewer_id: authResult.user.id,
    },
  )

  if (completionError) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(created.user.id)
    if (cleanupError) {
      console.error('Could not remove incomplete voter Auth user.', cleanupError)
      return jsonResponse(
        {
          error:
            'The Auth user was created but the registration could not be completed. Check Supabase Auth before retrying.',
        },
        500,
      )
    }

    return jsonResponse({ error: completionError.message }, 500)
  }

  return jsonResponse({ verified: true }, 200)
})
