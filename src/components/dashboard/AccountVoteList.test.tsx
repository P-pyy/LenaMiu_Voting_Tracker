import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
        onRemoveAccount={vi.fn().mockResolvedValue(true)}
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
        onRemoveAccount={vi.fn().mockResolvedValue(true)}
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
        onRemoveAccount={vi.fn().mockResolvedValue(true)}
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

  it('requires a valid TBO removal reason and submits it with the account id', async () => {
    const user = userEvent.setup()
    const onRemoveAccount = vi.fn().mockResolvedValue(true)
    render(
      <AccountVoteList
        title="TBO Gmail"
        totalCount={1}
        platform="tbo"
        accounts={[account]}
        onCopyEmail={vi.fn().mockResolvedValue(true)}
        onMarkVoted={vi.fn()}
        onRemoveAccount={onRemoveAccount}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove TBO Gmail account team@example.com' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Remove TBO account?' })
    expect(dialog.querySelector('.account-removal-platform-icon')).toHaveAttribute(
      'src',
      '/images/mascots/tbo_logo.jpg',
    )
    expect(
      within(dialog).getByRole('option', { name: 'Wrong password' }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('option', { name: 'Already voted' }),
    ).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('option', { name: 'Error account' }),
    ).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('option', { name: 'Already voted' }))
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))

    expect(onRemoveAccount).toHaveBeenCalledWith('account-1', 'already_voted')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers LINE-specific reasons and keeps the dialog open when cancelled', async () => {
    const user = userEvent.setup()
    const onRemoveAccount = vi.fn().mockResolvedValue(true)
    render(
      <AccountVoteList
        title="LINE Gmail"
        totalCount={1}
        platform="line"
        accounts={[{ ...account, platform: 'line' }]}
        onCopyEmail={vi.fn().mockResolvedValue(true)}
        onMarkVoted={vi.fn()}
        onRemoveAccount={onRemoveAccount}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove LINE Gmail account team@example.com' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Remove LINE account?' })
    expect(dialog.querySelector('.account-removal-platform-icon')).toHaveAttribute(
      'src',
      '/images/mascots/line_logo.jpg',
    )
    expect(
      within(dialog).getByRole('option', { name: 'Wrong password' }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('option', { name: 'Error account' }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('option', { name: 'Need a verification code' }),
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onRemoveAccount).not.toHaveBeenCalled()
  })

  it('lets the dialog close control cancel account removal', async () => {
    const user = userEvent.setup()
    const onRemoveAccount = vi.fn().mockResolvedValue(true)
    render(
      <AccountVoteList
        title="TBO Gmail"
        totalCount={1}
        platform="tbo"
        accounts={[account]}
        onCopyEmail={vi.fn().mockResolvedValue(true)}
        onMarkVoted={vi.fn()}
        onRemoveAccount={onRemoveAccount}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove TBO Gmail account team@example.com' }),
    )
    await user.click(screen.getByRole('button', { name: 'Close removal dialog' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onRemoveAccount).not.toHaveBeenCalled()
  })

  it('supports arrow-key navigation and selection in the reason list', async () => {
    const user = userEvent.setup()
    render(
      <AccountVoteList
        title="TBO Gmail"
        totalCount={1}
        platform="tbo"
        accounts={[account]}
        onCopyEmail={vi.fn().mockResolvedValue(true)}
        onMarkVoted={vi.fn()}
        onRemoveAccount={vi.fn().mockResolvedValue(true)}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove TBO Gmail account team@example.com' }),
    )
    const reasonTrigger = screen.getByRole('button', { name: 'Select a reason' })
    reasonTrigger.focus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Wrong password' })).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Already voted' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: 'Already voted' })).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})
