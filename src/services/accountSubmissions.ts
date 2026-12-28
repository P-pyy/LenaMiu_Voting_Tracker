import { supabase } from '../lib/supabase'
import { subscribeToRealtimeChanges, type RealtimeConnectionStatus } from './realtime'
import type {
  AccountPlatform,
  AccountSubmissionBatch,
  AccountSubmissionRequest,
} from '../types/dashboard'

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured for this application.')
  return supabase
}

let submissionBatchRequest: Promise<AccountSubmissionBatch[]> | null = null

export type AccountSubmissionRealtimeStatus = RealtimeConnectionStatus

export function accountSubmissionErrorMessage(
  failure: unknown,
  fallback: string,
): string {
  if (failure instanceof Error) return failure.message
  if (
    typeof failure === 'object' &&
    failure !== null &&
    'message' in failure &&
    typeof failure.message === 'string'
  ) {
    return failure.message
  }
  return fallback
}

export function subscribeToAccountSubmissionChanges(
  onChange: () => void,
  onStatusChange: (status: AccountSubmissionRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'account-submission-data',
    ['voting_account_submission_requests'],
    onChange,
    onStatusChange,
  )
}

export async function listAccountSubmissionBatches(): Promise<AccountSubmissionBatch[]> {
  if (submissionBatchRequest) return submissionBatchRequest

  const client = requireSupabase()
  const request = (async () => {
    const { data, error } = await client.rpc('list_voting_account_submission_batches')
    if (error) throw error
    return data
  })()
  submissionBatchRequest = request

  try {
    return await request
  } finally {
    if (submissionBatchRequest === request) submissionBatchRequest = null
  }
}

export async function listPendingAccountSubmissionRequests(): Promise<
  AccountSubmissionRequest[]
> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('voting_account_submission_review')
    .select(
      'id, submitted_by, email, platform, notes, status, created_at, reviewed_by, reviewed_at, voting_account_id, submitter_name',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true })

  if (error) throw error
  return data
}

export async function approveAccountSubmissionBatch(
  submissionBatchId: string,
): Promise<number> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('approve_voting_account_submission_batch', {
    p_submission_batch_id: submissionBatchId,
  })

  if (error) throw error
  return data
}

export async function rejectAccountSubmissionBatch(
  submissionBatchId: string,
): Promise<number> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('reject_voting_account_submission_batch', {
    p_submission_batch_id: submissionBatchId,
  })

  if (error) throw error
  return data
}

export async function submitAccountRequests(
  emails: string[],
  platform: AccountPlatform,
  notes: string,
): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc('submit_voting_account_requests', {
    p_emails: emails,
    p_platform: platform,
    p_notes: notes,
  })

  if (error) throw error
}

export async function approveAccountRequest(id: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc('approve_voting_account_request', {
    p_request_id: id,
  })

  if (error) throw error
}

export async function rejectAccountRequest(id: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc('reject_voting_account_request', {
    p_request_id: id,
  })

  if (error) throw error
}
