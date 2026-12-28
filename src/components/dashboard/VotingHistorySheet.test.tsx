import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listMyVotingHistoryPage,
  type PersonalVotingHistoryEntry,
  type PersonalVotingHistoryPage,
} from '../../services/votingHistory'
import VotingHistorySheet from './VotingHistorySheet'

vi.mock('../../services/votingHistory', () => ({
  listMyVotingHistoryPage: vi.fn(),
}))

const entries = [
  {
    id: 'vote-tbo',
    platform: 'tbo' as const,
    occurred_at: '2026-12-25T16:42:00.000Z',
    status: 'voted' as const,
    email: 'voter.tbo@gmail.com',
  },
  {
    id: 'removal-line',
    platform: 'line' as const,
    occurred_at: '2026-12-24T16:18:00.000Z',
    status: 'removed' as const,
    email: 'voter.line@gmail.com',
  },
] as const

const historyPage = (
  pageEntries: PersonalVotingHistoryEntry[] = [...entries],
  options: Partial<PersonalVotingHistoryPage> = {},
): PersonalVotingHistoryPage => ({
  entries: pageEntries,
  hasMore: false,
  nextCursor: null,
  todayCount: 2,
  ...options,
})

describe('VotingHistorySheet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listMyVotingHistoryPage).mockImplementation(async (request = {}) => {
      const { platform } = request
      return historyPage(
        platform ? entries.filter((entry) => entry.platform === platform) : [...entries],
      )
    })
  })

  it('shows each account email with its platform logo and filters by platform', async () => {
    const user = userEvent.setup()
    render(<VotingHistorySheet onClose={vi.fn()} />)

    expect(await screen.findByText('voter.tbo@gmail.com')).toBeInTheDocument()
    expect(screen.getByText('voter.line@gmail.com')).toBeInTheDocument()
    expect(
      screen.getByText('voter.tbo@gmail.com').closest('article')?.querySelector('img'),
    ).toHaveAttribute('src', '/images/mascots/tbo_logo.jpg')
    expect(
      screen.getByText('voter.line@gmail.com').closest('article')?.querySelector('img'),
    ).toHaveAttribute('src', '/images/mascots/line_logo.jpg')
    expect(screen.getByText('Removed')).toBeInTheDocument()
    expect(screen.getByText('Voted')).toBeInTheDocument()
    expect(screen.queryByText('TBO vote')).not.toBeInTheDocument()
    expect(screen.queryByText('LINE vote')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'TBO' }))

    expect(screen.getByText('voter.tbo@gmail.com')).toBeInTheDocument()
    expect(screen.queryByText('voter.line@gmail.com')).not.toBeInTheDocument()
  })

  it('shows empty, loading, and retryable error states', async () => {
    vi.mocked(listMyVotingHistoryPage).mockResolvedValueOnce(historyPage([]))
    const { unmount } = render(<VotingHistorySheet onClose={vi.fn()} />)
    expect(await screen.findByText('No votes are recorded yet.')).toBeInTheDocument()
    unmount()

    vi.mocked(listMyVotingHistoryPage).mockRejectedValueOnce(
      new Error('History unavailable.'),
    )
    const user = userEvent.setup()
    render(<VotingHistorySheet onClose={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('History unavailable.')

    vi.mocked(listMyVotingHistoryPage).mockResolvedValueOnce(historyPage([...entries]))
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('voter.tbo@gmail.com')).toBeInTheDocument()
  })

  it('announces loading while the history request is pending', async () => {
    let resolvePage: (value: PersonalVotingHistoryPage) => void = () => {}
    const pending = new Promise<PersonalVotingHistoryPage>((resolve) => {
      resolvePage = resolve
    })
    vi.mocked(listMyVotingHistoryPage).mockReturnValueOnce(pending)
    render(<VotingHistorySheet onClose={vi.fn()} />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading your voting history')

    await act(async () => resolvePage(historyPage([])))
    expect(await screen.findByText('No votes are recorded yet.')).toBeInTheDocument()
  })

  it('loads the next history page using the previous page cursor', async () => {
    const nextCursor = {
      id: 'vote-tbo',
      occurred_at: entries[0].occurred_at,
    }
    vi.mocked(listMyVotingHistoryPage)
      .mockResolvedValueOnce(historyPage([entries[0]], { hasMore: true, nextCursor }))
      .mockResolvedValueOnce(historyPage([entries[1]]))
    const user = userEvent.setup()
    render(<VotingHistorySheet onClose={vi.fn()} />)

    expect(await screen.findByText('voter.tbo@gmail.com')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Load more history' }))

    expect(await screen.findByText('voter.line@gmail.com')).toBeInTheDocument()
    expect(listMyVotingHistoryPage).toHaveBeenLastCalledWith({
      platform: undefined,
      cursor: nextCursor,
      includeTodayCount: false,
    })
  })

  it('closes with Escape', async () => {
    const onClose = vi.fn()
    render(<VotingHistorySheet onClose={onClose} />)

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledOnce()
  })
})
