import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountSubmissionBatch } from '../types/dashboard'
import AccountSubmissionPage from './AccountSubmissionPage'

const accountSubmissionsMock = vi.hoisted(() => ({
  listAccountSubmissionBatches: vi.fn(),
  submitAccountRequests: vi.fn(),
  subscribeToAccountSubmissionChanges: vi.fn(() => vi.fn()),
}))

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

vi.mock('../services/accountSubmissions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/accountSubmissions')>()
  return { ...actual, ...accountSubmissionsMock }
})

const batch: AccountSubmissionBatch = {
  submission_batch_id: 'batch-1',
  submitter_name: 'team_member',
  platform: 'tbo',
  created_at: '2026-12-25T10:00:00.000Z',
  total_accounts: 3,
  pending_accounts: 2,
  approved_accounts: 1,
  rejected_accounts: 0,
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AccountSubmissionPage />
    </MemoryRouter>,
  )
}

describe('AccountSubmissionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([])
    accountSubmissionsMock.submitAccountRequests.mockResolvedValue(undefined)
  })

  it('shows shared batch history with submitter, count, platform, and status totals', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([batch])
    renderPage()

    expect(
      screen.queryByText(/Only email addresses and account metadata/),
    ).not.toBeInTheDocument()

    expect(
      screen
        .getByRole('button', { name: 'Thailand Box Office' })
        .querySelector('img')
        ?.getAttribute('src'),
    ).toBe('/images/mascots/tbo_logo.jpg')

    const history = await screen.findByRole('table')
    const row = await within(history).findByRole('row', { name: /team_member/ })
    expect(within(row).getByText('3')).toBeInTheDocument()
    expect(within(row).getByText('Thailand Box Office')).toBeInTheDocument()
    expect(within(row).getByText('Pending: 2')).toBeInTheDocument()
    expect(within(row).getByText('Accepted: 1')).toBeInTheDocument()
  })

  it('surfaces Supabase object errors when shared history cannot load', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockRejectedValue({
      message: 'Migration function is missing.',
    })
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Migration function is missing.',
    )
  })

  it('submits one account and refreshes the shared history', async () => {
    const user = userEvent.setup()
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockResolvedValueOnce([])
      .mockResolvedValue([batch])
    renderPage()

    await user.type(await screen.findByLabelText(/^Email Address/), 'account@example.com')
    await user.click(screen.getByRole('button', { name: 'Thailand Box Office' }))
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledWith(
      ['account@example.com'],
      'tbo',
      '',
    )
    const history = screen.getByRole('table')
    expect(await within(history).findByText('@team_member')).toBeInTheDocument()
    expect(within(history).getByText('Pending: 2')).toBeInTheDocument()
  })

  it('submits more than 100 bulk addresses and rejects duplicates before sending', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Bulk Submit' }))
    const emailList = screen.getByLabelText(/^Email Address List/)
    const addresses = Array.from(
      { length: 101 },
      (_, index) => `account${index}@example.com`,
    )
    fireEvent.change(emailList, { target: { value: addresses.join(', ') } })
    expect(
      screen.queryByText(/Up to 100 accounts per submission/),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledWith(
      addresses,
      'line',
      '',
    )

    await user.clear(emailList)
    await user.type(emailList, 'duplicate@example.com duplicate@example.com')
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(
      await screen.findByText('Remove duplicate email addresses from your submission.'),
    ).toBeInTheDocument()
    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledTimes(1)
  })
})
