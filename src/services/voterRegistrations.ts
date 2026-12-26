import { supabase } from '../lib/supabase'
import { FunctionsHttpError } from '@supabase/supabase-js'
import type { ApprovedVoterAccount, PendingVoterRegistration } from '../types/dashboard'
import { normalizeGumberbearAnswer, normalizeXUsername } from './auth'
import { subscribeToRealtimeChanges, type RealtimeConnectionStatus } from './realtime'

export type VoterRegistrationRealtimeStatus = RealtimeConnectionStatus

type VoterVerificationPayload =
  | { action: 'verify'; requestId: string; securityCode: string }
  | { action: 'reset'; userId: string; securityCode: string }

function isErrorResponse(value: unknown): value is { error: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof value.error === 'string'
  )
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured for this application.')
  return supabase
}

async function invokeVoterVerification(body: VoterVerificationPayload): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.functions.invoke('verify-voter-registration', {
    body,
  })

  if (error instanceof FunctionsHttpError) {
    let responseBody: unknown
    try {
      responseBody = await error.context.clone().json()
    } catch {
      throw error
    }

    if (isErrorResponse(responseBody)) throw new Error(responseBody.error)
  }
  if (error) throw error
}

export async function submitVoterRegistration(
  username: string,
  gumberbearAnswer: string,
): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('voter_registration_requests').insert({
    x_username: normalizeXUsername(username),
    gumberbear_answer: normalizeGumberbearAnswer(gumberbearAnswer),
  })

  if (error?.code === '23505') {
    throw new Error('A voter registration for this X username already exists.')
  }
  if (error) throw error
}

export async function listPendingVoterRegistrations(): Promise<
  PendingVoterRegistration[]
> {
  const client = requireSupabase()
  const [requestsResult, profilesResult] = await Promise.all([
    client
      .from('voter_registration_requests')
      .select('id, x_username, gumberbear_answer, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false }),
    client.from('profiles').select('x_username'),
  ])

  if (requestsResult.error) throw requestsResult.error
  if (profilesResult.error) throw profilesResult.error

  const existingUsernames = new Set(
    profilesResult.data.map((profile) => profile.x_username),
  )
  return requestsResult.data.filter(
    (request) => !existingUsernames.has(request.x_username),
  )
}

export async function listApprovedVoterAccounts(): Promise<ApprovedVoterAccount[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('profiles')
    .select('id, x_username, display_name, created_at, last_seen_at')
    .order('x_username', { ascending: true })

  if (error) throw error
  return data
}

export async function touchMemberPresence(memberId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client
    .from('profiles')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', memberId)

  if (error) throw error
}

export function subscribeToPendingVoterRegistrationChanges(
  onChange: () => void,
  onStatusChange: (status: VoterRegistrationRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'pending-voter-registrations',
    ['voter_registration_requests', 'profiles'],
    onChange,
    onStatusChange,
  )
}

export function subscribeToApprovedVoterAccountChanges(
  onChange: () => void,
  onStatusChange: (status: VoterRegistrationRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'approved-voter-accounts',
    ['profiles'],
    onChange,
    onStatusChange,
  )
}

export async function verifyVoterRegistration(
  requestId: string,
  securityCode: string,
): Promise<void> {
  await invokeVoterVerification({ action: 'verify', requestId, securityCode })
}

export async function removePendingVoterRegistration(requestId: string): Promise<void> {
  const { error } = await requireSupabase().rpc(
    'delete_pending_voter_registration_request',
    { p_request_id: requestId },
  )

  if (error) throw error
}

export async function replaceVoterSecurityCode(
  userId: string,
  securityCode: string,
): Promise<void> {
  await invokeVoterVerification({ action: 'reset', userId, securityCode })
}
