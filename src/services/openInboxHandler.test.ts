import { describe, expect, it, vi } from 'vitest'
import {
  createOpenInboxHandler,
  type AdminAuthorization,
} from '../../supabase/functions/_shared/openinbox-handler'

const apiKey = 'test-secret-key'

function providerResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

function makeHandler(
  providerFetch: typeof fetch,
  authorization: AdminAuthorization = { authorized: true },
) {
  return createOpenInboxHandler({
    authorizeAdmin: vi.fn().mockResolvedValue(authorization),
    getApiKey: () => apiKey,
    fetch: providerFetch,
  })
}

function createRequest(body: unknown, signal?: AbortSignal): Request {
  return new Request('https://supabase.example/functions/v1/openinbox-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}

describe('OpenInbox Edge Function handler', () => {
  it('answers browser CORS preflight requests successfully', async () => {
    const handler = makeHandler(vi.fn<typeof fetch>())

    const response = await handler(
      new Request('https://supabase.example/functions/v1/openinbox-admin', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:5173',
          'Access-Control-Request-Method': 'POST',
        },
      }),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST')
  })

  it('creates only a provider-confirmed inbox and keeps the API key out of the response', async () => {
    const providerFetch = vi.fn<typeof fetch>().mockResolvedValue(
      providerResponse(
        {
          success: true,
          data: {
            id: 'inbox-1',
            email: 'qarunabc1231@openinbox.io',
            expiresAt: '2026-12-25T00:00:00.000Z',
            createdAt: '2026-12-24T00:00:00.000Z',
          },
        },
        200,
        { 'X-RateLimit-Remaining': '8' },
      ),
    )
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({
        action: 'create',
        quantity: 10,
        batchIndex: 0,
        prefix: 'qarunabc1231',
        domain: 'mail.example.com',
      }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.inbox.email).toBe('qarunabc1231@openinbox.io')
    expect(payload.rateLimit.remaining).toBe(8)
    expect(providerFetch).toHaveBeenCalledOnce()
    expect(providerFetch.mock.calls[0]?.[1]?.headers).toMatchObject({
      'X-API-Key': apiKey,
    })
    expect(JSON.parse(String(providerFetch.mock.calls[0]?.[1]?.body))).toMatchObject({
      prefix: 'qarunabc1231',
      domain: 'mail.example.com',
    })
    expect(JSON.stringify(payload)).not.toContain(apiKey)
  })

  it('lists only safe inbox email summary fields and detected codes', async () => {
    const providerFetch = vi.fn<typeof fetch>().mockResolvedValue(
      providerResponse({
        success: true,
        data: [
          {
            id: 'email-1',
            from: 'sender@example.com',
            subject: 'Confirm your email',
            receivedAt: '2026-12-24T00:00:00.000Z',
            isRead: false,
            hasAttachments: false,
            preview: 'Your code is 516402',
            extracted: { codes: ['516402'], links: [] },
            htmlBody: '<script>should not be returned</script>',
            headers: { authorization: apiKey },
          },
        ],
        meta: {
          total: 1,
          inboxId: 'inbox-1',
          page: 1,
          limit: 30,
          hasMore: false,
        },
      }),
    )
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({ action: 'emails', inboxId: 'inbox-1', page: 1 }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(providerFetch.mock.calls[0]?.[0]).toBe(
      'https://api.openinbox.io/api/v1/inboxes/inbox-1/emails?page=1&limit=30',
    )
    expect(payload.emails).toEqual([
      {
        id: 'email-1',
        from: 'sender@example.com',
        subject: 'Confirm your email',
        receivedAt: '2026-12-24T00:00:00.000Z',
        isRead: false,
        hasAttachments: false,
        preview: 'Your code is 516402',
        codes: ['516402'],
      },
    ])
    expect(JSON.stringify(payload)).not.toContain('should not be returned')
    expect(JSON.stringify(payload)).not.toContain(apiKey)
  })

  it('accepts email summary booleans omitted by a provider response', async () => {
    const providerFetch = vi.fn<typeof fetch>().mockResolvedValue(
      providerResponse({
        success: true,
        data: [
          {
            id: 'email-1',
            from: 'sender@example.com',
            subject: 'Confirm your email',
            receivedAt: '2026-12-24T00:00:00.000Z',
            preview: 'Your code is 516402',
            extracted: { codes: ['516402'], links: [] },
          },
        ],
        meta: {
          total: 1,
          page: 1,
          limit: 30,
          hasMore: false,
        },
      }),
    )
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({ action: 'emails', inboxId: 'inbox-1', page: 1 }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.emails).toEqual([
      {
        id: 'email-1',
        from: 'sender@example.com',
        subject: 'Confirm your email',
        receivedAt: '2026-12-24T00:00:00.000Z',
        isRead: false,
        hasAttachments: false,
        preview: 'Your code is 516402',
        codes: ['516402'],
      },
    ])
  })

  it('returns plain-text email content without forwarding HTML or headers', async () => {
    const providerFetch = vi.fn<typeof fetch>().mockResolvedValue(
      providerResponse({
        success: true,
        data: {
          id: 'email-1',
          from: 'sender@example.com',
          subject: 'Confirm your email',
          receivedAt: '2026-12-24T00:00:00.000Z',
          isRead: true,
          hasAttachments: false,
          text: 'Your code is 516402',
          htmlBody: '<script>should not be returned</script>',
          headers: { authorization: apiKey },
          extracted: { codes: ['516402'] },
        },
      }),
    )
    const handler = makeHandler(providerFetch)

    const response = await handler(createRequest({ action: 'email', emailId: 'email-1' }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.email.text).toBe('Your code is 516402')
    expect(JSON.stringify(payload)).not.toContain('<script>')
    expect(JSON.stringify(payload)).not.toContain('headers')
    expect(JSON.stringify(payload)).not.toContain(apiKey)
  })

  it('does not retrieve inbox emails for an unauthorized user', async () => {
    const providerFetch = vi.fn<typeof fetch>()
    const handler = makeHandler(providerFetch, {
      authorized: false,
      status: 403,
      message: 'Administrator access is required.',
    })

    const response = await handler(
      createRequest({ action: 'emails', inboxId: 'inbox-1', page: 1 }),
    )

    expect(response.status).toBe(403)
    expect(providerFetch).not.toHaveBeenCalled()
  })

  it.each(['lena.miu', 'lena-miu', 'lena+miu'])(
    'rejects special characters in the requested email name: %s',
    async (prefix) => {
      const providerFetch = vi.fn<typeof fetch>()
      const handler = makeHandler(providerFetch)

      const response = await handler(
        createRequest({
          action: 'create',
          quantity: 5,
          batchIndex: 0,
          prefix,
        }),
      )

      expect(response.status).toBe(400)
      expect(providerFetch).not.toHaveBeenCalled()
    },
  )

  it('generates an alphanumeric email name when none is provided', async () => {
    const providerFetch = vi.fn<typeof fetch>().mockResolvedValue(
      providerResponse({
        success: true,
        data: {
          id: 'inbox-1',
          email: 'testabc123def456@example.com',
          expiresAt: '2026-12-25T00:00:00.000Z',
          createdAt: '2026-12-24T00:00:00.000Z',
        },
      }),
    )
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({ action: 'create', quantity: 5, batchIndex: 0 }),
    )

    expect(response.status).toBe(200)
    const sentBody = JSON.parse(String(providerFetch.mock.calls[0]?.[1]?.body)) as {
      prefix: string
    }
    expect(sentBody.prefix).toMatch(/^[a-z0-9]{3,30}$/)
  })

  it('explains that a 404 for a selected domain requires a verified custom domain', async () => {
    const providerFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(providerResponse({ message: 'Not Found' }, 404))
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({
        action: 'create',
        quantity: 5,
        batchIndex: 0,
        domain: 'mail.example.com',
      }),
    )
    const payload = await response.json()

    expect(response.status).toBe(404)
    expect(payload.error).toContain('not verified')
    expect(payload.error).not.toContain('Not Found')
  })

  it.each([0, 11, '1'])('rejects invalid create quantities: %s', async (quantity) => {
    const providerFetch = vi.fn<typeof fetch>()
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({ action: 'create', quantity, batchIndex: 0 }),
    )

    expect(response.status).toBe(400)
    expect(providerFetch).not.toHaveBeenCalled()
  })

  it('stops safely when OpenInbox reports its rate limit', async () => {
    const providerFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(providerResponse({ error: 'limit' }, 429))
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({ action: 'create', quantity: 5, batchIndex: 0 }),
    )
    const payload = await response.json()

    expect(response.status).toBe(429)
    expect(payload.error).toContain('rate limit')
    expect(JSON.stringify(payload)).not.toContain(apiKey)
  })

  it('maps API-key authentication failures without exposing provider response details', async () => {
    const providerFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(providerResponse({ error: apiKey }, 401))
    const handler = makeHandler(providerFetch)

    const response = await handler(
      createRequest({ action: 'create', quantity: 5, batchIndex: 0 }),
    )
    const payload = await response.json()

    expect(response.status).toBe(502)
    expect(payload.error).toContain('server API key')
    expect(JSON.stringify(payload)).not.toContain(apiKey)
  })

  it('does not call OpenInbox for an unauthorized user', async () => {
    const providerFetch = vi.fn<typeof fetch>()
    const handler = makeHandler(providerFetch, {
      authorized: false,
      status: 403,
      message: 'Administrator access is required.',
    })

    const response = await handler(
      createRequest({ action: 'create', quantity: 5, batchIndex: 0 }),
    )

    expect(response.status).toBe(403)
    expect(providerFetch).not.toHaveBeenCalled()
  })

  it('aborts the active provider request when the caller cancels', async () => {
    const providerFetch = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          )
        }),
    )
    const handler = makeHandler(providerFetch)
    const controller = new AbortController()
    const responsePromise = handler(
      createRequest({ action: 'create', quantity: 5, batchIndex: 0 }, controller.signal),
    )
    await vi.waitFor(() => expect(providerFetch).toHaveBeenCalledOnce())
    controller.abort()

    const response = await responsePromise

    expect(response.status).toBe(499)
    expect(providerFetch).toHaveBeenCalledOnce()
  })
})
