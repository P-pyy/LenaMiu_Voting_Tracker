import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AccountVoteList from './AccountVoteList'

const account = {
  id: 'account-1',
  email: 'team@example.com',
  platform: 'tbo' as const,
  review_status: 'active' as const,
  vote_completed: false,
  notes: '',
  created_at: '2026-06-12T00:00:00.000Z',
}

afterEach(() => {
  vi.useRealTimers()
})

describe('AccountVoteList', () => {
  it('shows account metadata without a password field and marks the vote', async () => {
    const user = userEvent.setup()
    const onMarkVoted = vi.fn()
    render(
      <AccountVoteList
        title="TBO Gmail"
        totalCount={1}
        platform="tbo"
        accounts={[account]}
        onCopyEmail={vi.fn().mockResolvedValue(true)}
        onMarkVoted={onMarkVoted}
      />,
    )

    expect(
      screen.getByRole('columnheader', { name: 'Email Address' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'TBO Gmail (1)' })).toBeInTheDocument()
    expect(
      screen.queryByRole('columnheader', { name: 'Password' }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {
        name: 'Mark TBO Gmail vote complete for team@example.com',
      }),
    )
    expect(onMarkVoted).toHaveBeenCalledWith('account-1')
  })

  it.each([
    { platform: 'tbo' as const, title: 'TBO Gmail' },
    { platform: 'line' as const, title: 'LINE Gmail' },
  ])('copies the email from the $platform account list', async ({ platform, title }) => {
    const user = userEvent.setup()
    const onCopyEmail = vi.fn().mockResolvedValue(true)
    render(
      <AccountVoteList
        title={title}
        totalCount={1}
        platform={platform}
        accounts={[{ ...account, platform }]}
        onCopyEmail={onCopyEmail}
        onMarkVoted={vi.fn()}
      />,
    )

    await user.click(
      screen.getByRole('button', {
        name: 'Copy email address team@example.com',
      }),
    )

    expect(onCopyEmail).toHaveBeenCalledWith('team@example.com')
    expect(await screen.findByRole('status')).toHaveTextContent('Copied')
  })

  it('removes the inline copy confirmation after one second', async () => {
    vi.useFakeTimers()
    render(
      <AccountVoteList
        title="TBO Gmail"
        totalCount={1}
        platform="tbo"
        accounts={[account]}
        onCopyEmail={vi.fn().mockResolvedValue(true)}
        onMarkVoted={vi.fn()}
      />,
    )

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: 'Copy email address team@example.com',
        }),
      )
      await Promise.resolve()
    })
    expect(screen.getByRole('status')).toHaveTextContent('Copied')

    act(() => vi.advanceTimersByTime(1000))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
