const OPENINBOX_API_BASE = 'https://api.openinbox.io/api/v1'
const MAX_BATCH_SIZE = 100
const EMAIL_PAGE_SIZE = 10
const EMAIL_PREVIEW_MAX_LENGTH = 160

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export type AdminAuthorization =
  { authorized: true } | { authorized: false; status: number; message: string }

interface HandlerDependencies {
  authorizeAdmin: (request: Request) => Promise<AdminAuthorization>
  getApiKey: () => string | undefined
  fetch: typeof fetch
}

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonResponse(body: JsonRecord, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
    },
  })
}

function providerError(
  status: number,
  notFoundMessage: string,
): { status: number; message: string } {
  if (status === 401) {
    return {
      status: 502,
      message: 'OpenInbox rejected the server API key. Check the Edge Function secret.',
    }
  }
  if (status === 403) {
    return {
      status: 403,
      message: 'The current OpenInbox plan does not allow this operation.',
    }
  }
  if (status === 404) {
    return { status: 404, message: notFoundMessage }
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'OpenInbox rate limit reached. Wait for the provider limit to reset.',
    }
  }
  if (status === 400) {
    return {
      status: 400,
      message: 'OpenInbox rejected the request. Check the prefix and selected domain.',
    }
  }
  return { status: 502, message: 'OpenInbox could not complete the request.' }
}

function rateLimitHeaders(response: Response): JsonRecord {
  const limitHeader = response.headers.get('X-RateLimit-Limit')
  const remainingHeader = response.headers.get('X-RateLimit-Remaining')
  const limit = limitHeader === null ? Number.NaN : Number(limitHeader)
  const remaining = remainingHeader === null ? Number.NaN : Number(remainingHeader)
  const reset = response.headers.get('X-RateLimit-Reset')
  const rateLimit: JsonRecord = {}

  if (Number.isFinite(limit) && limit >= 0) rateLimit.limit = limit
  if (Number.isFinite(remaining) && remaining >= 0) rateLimit.remaining = remaining
  if (reset) rateLimit.resetsAt = reset

  return rateLimit
}

function validDomain(value: string): boolean {
  if (value.length > 253 || !value.includes('.')) return false
  return value
    .split('.')
    .every(
      (label) =>
        label.length >= 1 &&
        label.length <= 63 &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label),
    )
}

function validateCreateBody(body: JsonRecord): string | null {
  if (
    typeof body.quantity !== 'number' ||
    !Number.isInteger(body.quantity) ||
    body.quantity < 5 ||
    body.quantity > MAX_BATCH_SIZE ||
    body.quantity % 5 !== 0
  ) {
    return `Choose 5–${MAX_BATCH_SIZE} in steps of 5.`
  }
  if (
    typeof body.batchIndex !== 'number' ||
    !Number.isInteger(body.batchIndex) ||
    body.batchIndex < 0 ||
    body.batchIndex >= body.quantity
  ) {
    return 'The inbox position is outside the requested batch.'
  }

  if (
    body.prefix !== undefined &&
    body.prefix !== null &&
    body.prefix !== '' &&
    (typeof body.prefix !== 'string' ||
      body.prefix.length < 3 ||
      body.prefix.length > 30 ||
      !/^[a-z0-9]+$/.test(body.prefix))
  ) {
    return 'The inbox name must be 3–30 lowercase letters and numbers only.'
  }

  if (
    body.domain !== undefined &&
    body.domain !== null &&
    body.domain !== '' &&
    (typeof body.domain !== 'string' || !validDomain(body.domain))
  ) {
    return 'Use a verified custom domain from your OpenInbox account, or leave it blank for a platform domain.'
  }

  return null
}

function isInboxId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 128
}

async function providerRequest(
  path: string,
  apiKey: string,
  fetchProvider: typeof fetch,
  requestSignal: AbortSignal,
  method = 'GET',
  body?: JsonRecord,
  notFoundMessage = 'The OpenInbox resource was not found.',
): Promise<{ response: Response; payload: JsonRecord } | { error: Response }> {
  const response = await fetchProvider(`${OPENINBOX_API_BASE}${path}`, {
    method,
    headers: {
      'X-API-Key': apiKey,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: requestSignal,
  })

  if (!response.ok) {
    const mapped = providerError(response.status, notFoundMessage)
    return {
      error: jsonResponse(
        { error: mapped.message, providerStatus: response.status },
        mapped.status,
      ),
    }
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    return {
      error: jsonResponse({ error: 'OpenInbox returned an invalid response.' }, 502),
    }
  }

  if (!isRecord(payload) || payload.success !== true) {
    return {
      error: jsonResponse({ error: 'OpenInbox returned an unsuccessful response.' }, 502),
    }
  }

  return { response, payload }
}

function requiredString(record: JsonRecord, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

function validInbox(value: unknown): value is JsonRecord {
  return (
    isRecord(value) &&
    requiredString(value, 'id') !== null &&
    requiredString(value, 'email') !== null &&
    requiredString(value, 'expiresAt') !== null &&
    requiredString(value, 'createdAt') !== null
  )
}

function emailCodes(value: unknown): string[] {
  if (!isRecord(value)) return []
  const extracted = isRecord(value.extracted) ? value.extracted : value
  if (!Array.isArray(extracted.codes)) return []
  return extracted.codes.filter((code): code is string => typeof code === 'string')
}

function emailPreview(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (value.length <= EMAIL_PREVIEW_MAX_LENGTH) return value
  return `${value.slice(0, EMAIL_PREVIEW_MAX_LENGTH - 3)}...`
}

function publicEmailSummary(value: unknown): JsonRecord | null {
  const id = isRecord(value) ? requiredString(value, 'id') : null
  const receivedAt = isRecord(value) ? requiredString(value, 'receivedAt') : null
  if (
    !isRecord(value) ||
    id === null ||
    typeof value.from !== 'string' ||
    typeof value.subject !== 'string' ||
    receivedAt === null
  ) {
    return null
  }

  const preview = emailPreview(value.preview)
  return {
    id,
    from: value.from,
    subject: value.subject,
    receivedAt,
    isRead: typeof value.isRead === 'boolean' ? value.isRead : false,
    hasAttachments:
      typeof value.hasAttachments === 'boolean' ? value.hasAttachments : false,
    ...(preview === undefined ? {} : { preview }),
    codes: emailCodes(value),
  }
}

function publicEmailDetails(value: unknown): JsonRecord | null {
  const summary = publicEmailSummary(value)
  if (!summary || !isRecord(value)) return null
  const text =
    typeof value.text === 'string'
      ? value.text
      : typeof value.textBody === 'string'
        ? value.textBody
        : null
  if (text === null) return null
  return { ...summary, text }
}

function apiFailure(status: number, message: string): Response {
  return jsonResponse({ error: message }, status)
}

export function createOpenInboxHandler(dependencies: HandlerDependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders })
    }
    if (request.method !== 'POST') {
      return apiFailure(405, 'Method not allowed.')
    }

    const authorization = await dependencies.authorizeAdmin(request)
    if (!authorization.authorized) {
      return apiFailure(authorization.status, authorization.message)
    }

    const apiKey = dependencies.getApiKey()
    if (!apiKey) {
      return apiFailure(503, 'OpenInbox integration is not configured on the server.')
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return apiFailure(400, 'A valid JSON request is required.')
    }
    if (!isRecord(body) || typeof body.action !== 'string') {
      return apiFailure(400, 'Choose a supported OpenInbox operation.')
    }

    try {
      if (body.action === 'account') {
        const result = await providerRequest(
          '/account',
          apiKey,
          dependencies.fetch,
          request.signal,
        )
        if ('error' in result) return result.error
        const data = isRecord(result.payload.data) ? result.payload.data : null
        const rateLimit = data && isRecord(data.rateLimit) ? data.rateLimit : null
        const usage = data && isRecord(data.usage) ? data.usage : null
        if (
          !data ||
          !rateLimit ||
          !usage ||
          typeof data.tierName !== 'string' ||
          typeof rateLimit.daily !== 'number' ||
          typeof rateLimit.remaining !== 'number' ||
          typeof usage.inboxCount !== 'number' ||
          (usage.maxInboxes !== null && typeof usage.maxInboxes !== 'number')
        ) {
          return apiFailure(502, 'OpenInbox returned incomplete account information.')
        }

        return jsonResponse({
          account: {
            tier: data.tierName,
            dailyLimit: rateLimit.daily,
            remaining: rateLimit.remaining,
            resetsAt: typeof rateLimit.resetsAt === 'string' ? rateLimit.resetsAt : null,
            inboxCount: usage.inboxCount,
            maxInboxes: typeof usage.maxInboxes === 'number' ? usage.maxInboxes : null,
          },
        })
      }

      if (body.action === 'list') {
        const limit = body.limit ?? 20
        const offset = body.offset ?? 0
        if (
          typeof limit !== 'number' ||
          !Number.isInteger(limit) ||
          limit < 1 ||
          limit > 100 ||
          typeof offset !== 'number' ||
          !Number.isInteger(offset) ||
          offset < 0
        ) {
          return apiFailure(400, 'Inbox list pagination is invalid.')
        }

        const result = await providerRequest(
          `/inboxes?limit=${limit}&offset=${offset}`,
          apiKey,
          dependencies.fetch,
          request.signal,
        )
        if ('error' in result) return result.error
        const data = result.payload.data
        const meta = isRecord(result.payload.meta) ? result.payload.meta : null
        if (
          !Array.isArray(data) ||
          !data.every(validInbox) ||
          !meta ||
          typeof meta.total !== 'number' ||
          typeof meta.limit !== 'number' ||
          typeof meta.offset !== 'number'
        ) {
          return apiFailure(502, 'OpenInbox returned an invalid inbox list.')
        }
        return jsonResponse({
          inboxes: data,
          total: meta.total,
          limit: meta.limit,
          offset: meta.offset,
        })
      }

      if (body.action === 'emails') {
        if (!isInboxId(body.inboxId)) {
          return apiFailure(400, 'An inbox ID is required.')
        }
        const page = body.page ?? 1
        if (typeof page !== 'number' || !Number.isSafeInteger(page) || page < 1) {
          return apiFailure(400, 'The email page must be a positive whole number.')
        }

        const encodedId = encodeURIComponent(body.inboxId)
        const result = await providerRequest(
          `/inboxes/${encodedId}/emails?page=${page}&limit=${EMAIL_PAGE_SIZE}`,
          apiKey,
          dependencies.fetch,
          request.signal,
          'GET',
          undefined,
          'The OpenInbox inbox was not found.',
        )
        if ('error' in result) return result.error
        const data = result.payload.data
        const meta = isRecord(result.payload.meta) ? result.payload.meta : null
        if (
          !Array.isArray(data) ||
          !meta ||
          typeof meta.total !== 'number' ||
          typeof meta.page !== 'number' ||
          typeof meta.limit !== 'number' ||
          typeof meta.hasMore !== 'boolean'
        ) {
          return apiFailure(502, 'OpenInbox returned an invalid inbox email list.')
        }

        const emails: JsonRecord[] = []
        for (const item of data) {
          const email = publicEmailSummary(item)
          if (!email) {
            return apiFailure(502, 'OpenInbox returned an invalid inbox email list.')
          }
          emails.push(email)
        }
        return jsonResponse({
          emails,
          total: meta.total,
          page: meta.page,
          limit: meta.limit,
          hasMore: meta.hasMore,
        })
      }

      if (body.action === 'email') {
        if (!isInboxId(body.emailId)) {
          return apiFailure(400, 'An email ID is required.')
        }
        const encodedId = encodeURIComponent(body.emailId)
        const result = await providerRequest(
          `/emails/${encodedId}`,
          apiKey,
          dependencies.fetch,
          request.signal,
          'GET',
          undefined,
          'The OpenInbox email was not found.',
        )
        if ('error' in result) return result.error
        const email = publicEmailDetails(result.payload.data)
        if (!email) {
          return apiFailure(502, 'OpenInbox returned invalid email content.')
        }
        return jsonResponse({ email })
      }

      if (body.action === 'create') {
        const validationError = validateCreateBody(body)
        if (validationError) return apiFailure(400, validationError)

        const requestBody: JsonRecord = {}
        if (typeof body.domain === 'string' && body.domain) {
          requestBody.domain = body.domain
        }
        requestBody.prefix =
          typeof body.prefix === 'string' && body.prefix
            ? body.prefix
            : `test${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`
        const result = await providerRequest(
          '/inboxes',
          apiKey,
          dependencies.fetch,
          request.signal,
          'POST',
          Object.keys(requestBody).length ? requestBody : undefined,
          body.domain
            ? 'The selected domain was not found or is not verified for your OpenInbox account. Use a verified custom domain or leave it blank for an OpenInbox platform domain.'
            : 'OpenInbox could not find the requested resource.',
        )
        if ('error' in result) return result.error
        if (!validInbox(result.payload.data)) {
          return apiFailure(502, 'OpenInbox did not confirm inbox creation.')
        }
        return jsonResponse({
          inbox: result.payload.data,
          rateLimit: rateLimitHeaders(result.response),
        })
      }

      if (body.action === 'detail' || body.action === 'delete') {
        if (!isInboxId(body.inboxId)) {
          return apiFailure(400, 'An inbox ID is required.')
        }
        const encodedId = encodeURIComponent(body.inboxId)
        const result = await providerRequest(
          `/inboxes/${encodedId}`,
          apiKey,
          dependencies.fetch,
          request.signal,
          body.action === 'delete' ? 'DELETE' : 'GET',
          undefined,
          'The OpenInbox inbox was not found.',
        )
        if ('error' in result) return result.error
        if (body.action === 'delete') {
          return jsonResponse({ deleted: true })
        }
        if (
          !validInbox(result.payload.data) ||
          typeof result.payload.data.isExpired !== 'boolean'
        ) {
          return apiFailure(502, 'OpenInbox returned invalid inbox details.')
        }
        return jsonResponse({ inbox: result.payload.data })
      }

      return apiFailure(400, 'Choose a supported OpenInbox operation.')
    } catch (failure: unknown) {
      if (request.signal.aborted) {
        return apiFailure(499, 'The OpenInbox operation was cancelled.')
      }
      if (failure instanceof TypeError) {
        return apiFailure(502, 'Unable to connect to OpenInbox.')
      }
      return apiFailure(500, 'The OpenInbox operation could not be completed.')
    }
  }
}
