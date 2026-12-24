import { supabase } from '../lib/supabase'

export interface OpenInbox {
  id: string
  email: string
  expiresAt: string
  createdAt: string
  emailCount?: number
  isExpired?: boolean
}

export interface OpenInboxAccount {
  tier: string
  dailyLimit: number
  remaining: number
  resetsAt: string | null
  inboxCount: number
  maxInboxes: number | null
}

export interface OpenInboxList {
  inboxes: OpenInbox[]
  total: number
  limit: number
  offset: number
}

export interface OpenInboxEmail {
  id: string
  from: string
  subject: string
  receivedAt: string
  isRead: boolean
  hasAttachments: boolean
  preview?: string
  codes: string[]
}

export interface OpenInboxEmailPage {
  emails: OpenInboxEmail[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

export interface OpenInboxEmailDetails extends OpenInboxEmail {
  text: string
}

export interface OpenInboxRateLimit {
  limit?: number
  remaining?: number
  resetsAt?: string
}

export class OpenInboxAdminError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'OpenInboxAdminError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInbox(value: unknown): value is OpenInbox {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.email === 'string' &&
    typeof value.expiresAt === 'string' &&
    typeof value.createdAt === 'string' &&
    (value.isExpired === undefined || typeof value.isExpired === 'boolean') &&
    (value.emailCount === undefined || typeof value.emailCount === 'number')
  )
}

function isOpenInboxEmail(value: unknown): value is OpenInboxEmail {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.from === 'string' &&
    typeof value.subject === 'string' &&
    typeof value.receivedAt === 'string' &&
    typeof value.isRead === 'boolean' &&
    typeof value.hasAttachments === 'boolean' &&
    (value.preview === undefined || typeof value.preview === 'string') &&
    Array.isArray(value.codes) &&
    value.codes.every((code) => typeof code === 'string')
  )
}

function isOpenInboxEmailDetails(value: unknown): value is OpenInboxEmailDetails {
  return isRecord(value) && isOpenInboxEmail(value) && typeof value.text === 'string'
}

async function getErrorDetails(
  failure: unknown,
): Promise<{ message: string; status?: number }> {
  const defaultMessage =
    failure instanceof Error ? failure.message : 'OpenInbox request failed.'
  if (failure instanceof Error && failure.name === 'FunctionsFetchError') {
    return {
      message:
        'Could not reach the Supabase Edge Function. Confirm openinbox-admin is deployed and its CORS preflight is allowed.',
    }
  }
  if (!isRecord(failure) || !(failure.context instanceof Response)) {
    return { message: defaultMessage }
  }

  const response = failure.context
  try {
    const body: unknown = await response.clone().json()
    if (isRecord(body) && typeof body.error === 'string') {
      if (
        response.status === 400 &&
        body.error === 'Choose a supported OpenInbox operation.'
      ) {
        return {
          message:
            'Inbox messages need the latest openinbox-admin Edge Function. Deploy the updated function in Supabase.',
          status: response.status,
        }
      }
      return { message: body.error, status: response.status }
    }
  } catch {
    return { message: defaultMessage, status: response.status }
  }
  return { message: defaultMessage, status: response.status }
}

async function invoke(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!supabase) {
    throw new OpenInboxAdminError('Supabase is not configured for this application.')
  }

  const { data, error } = await supabase.functions.invoke<unknown>('openinbox-admin', {
    body,
    signal,
  })
  if (error) {
    const details = await getErrorDetails(error)
    throw new OpenInboxAdminError(details.message, details.status)
  }
  return data
}

function requireRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) throw new OpenInboxAdminError(message)
  return value
}

export async function getOpenInboxAccount(
  signal?: AbortSignal,
): Promise<OpenInboxAccount> {
  const result = requireRecord(
    await invoke({ action: 'account' }, signal),
    'OpenInbox returned invalid account information.',
  )
  const account = requireRecord(
    result.account,
    'OpenInbox returned invalid account information.',
  )
  if (
    typeof account.tier !== 'string' ||
    typeof account.dailyLimit !== 'number' ||
    typeof account.remaining !== 'number' ||
    (account.resetsAt !== null && typeof account.resetsAt !== 'string') ||
    typeof account.inboxCount !== 'number' ||
    (account.maxInboxes !== null && typeof account.maxInboxes !== 'number')
  ) {
    throw new OpenInboxAdminError('OpenInbox returned incomplete account information.')
  }
  return {
    tier: account.tier,
    dailyLimit: account.dailyLimit,
    remaining: account.remaining,
    resetsAt: account.resetsAt,
    inboxCount: account.inboxCount,
    maxInboxes: account.maxInboxes,
  }
}

export async function listOpenInboxes(
  limit: number,
  offset: number,
  signal?: AbortSignal,
): Promise<OpenInboxList> {
  const result = requireRecord(
    await invoke({ action: 'list', limit, offset }, signal),
    'OpenInbox returned an invalid inbox list.',
  )
  if (
    !Array.isArray(result.inboxes) ||
    !result.inboxes.every(isInbox) ||
    typeof result.total !== 'number' ||
    typeof result.limit !== 'number' ||
    typeof result.offset !== 'number'
  ) {
    throw new OpenInboxAdminError('OpenInbox returned an invalid inbox list.')
  }
  return {
    inboxes: result.inboxes,
    total: result.total,
    limit: result.limit,
    offset: result.offset,
  }
}

export async function listOpenInboxEmails(
  inboxId: string,
  page: number,
  signal?: AbortSignal,
): Promise<OpenInboxEmailPage> {
  const result = requireRecord(
    await invoke({ action: 'emails', inboxId, page }, signal),
    'OpenInbox returned an invalid email list.',
  )
  if (
    !Array.isArray(result.emails) ||
    !result.emails.every(isOpenInboxEmail) ||
    typeof result.total !== 'number' ||
    typeof result.page !== 'number' ||
    typeof result.limit !== 'number' ||
    typeof result.hasMore !== 'boolean'
  ) {
    throw new OpenInboxAdminError('OpenInbox returned an invalid email list.')
  }
  return {
    emails: result.emails,
    total: result.total,
    page: result.page,
    limit: result.limit,
    hasMore: result.hasMore,
  }
}

export async function getOpenInboxEmail(
  emailId: string,
  signal?: AbortSignal,
): Promise<OpenInboxEmailDetails> {
  const result = requireRecord(
    await invoke({ action: 'email', emailId }, signal),
    'OpenInbox returned invalid email content.',
  )
  if (!isOpenInboxEmailDetails(result.email)) {
    throw new OpenInboxAdminError('OpenInbox returned invalid email content.')
  }
  return result.email
}

export async function createOpenInbox(
  options: {
    quantity: number
    batchIndex: number
    prefix?: string
    domain?: string
  },
  signal?: AbortSignal,
): Promise<{ inbox: OpenInbox; rateLimit: OpenInboxRateLimit }> {
  const result = requireRecord(
    await invoke({ action: 'create', ...options }, signal),
    'OpenInbox did not confirm inbox creation.',
  )
  if (!isInbox(result.inbox) || !isRecord(result.rateLimit)) {
    throw new OpenInboxAdminError('OpenInbox did not confirm inbox creation.')
  }
  const rateLimit: OpenInboxRateLimit = {}
  if (typeof result.rateLimit.limit === 'number') {
    rateLimit.limit = result.rateLimit.limit
  }
  if (typeof result.rateLimit.remaining === 'number') {
    rateLimit.remaining = result.rateLimit.remaining
  }
  if (typeof result.rateLimit.resetsAt === 'string') {
    rateLimit.resetsAt = result.rateLimit.resetsAt
  }
  return { inbox: result.inbox, rateLimit }
}

export async function getOpenInboxDetails(
  inboxId: string,
  signal?: AbortSignal,
): Promise<OpenInbox> {
  const result = requireRecord(
    await invoke({ action: 'detail', inboxId }, signal),
    'OpenInbox returned invalid inbox details.',
  )
  if (!isInbox(result.inbox) || typeof result.inbox.isExpired !== 'boolean') {
    throw new OpenInboxAdminError('OpenInbox returned invalid inbox details.')
  }
  return result.inbox
}

export async function deleteOpenInbox(
  inboxId: string,
  signal?: AbortSignal,
): Promise<void> {
  const result = requireRecord(
    await invoke({ action: 'delete', inboxId }, signal),
    'OpenInbox did not confirm inbox deletion.',
  )
  if (result.deleted !== true) {
    throw new OpenInboxAdminError('OpenInbox did not confirm inbox deletion.')
  }
}
