import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import VoteResultsPage, { getCloseGapRecommendation } from './VoteResultsPage'

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

describe('VoteResultsPage', () => {
  it('recommends the lower-poll side and calculates side gain', () => {
    expect(getCloseGapRecommendation(32.4, 26, 2.34, 'trailing')).toEqual({
      platform: 'LINE',
      neededPercent: 4.68,
    })
    expect(getCloseGapRecommendation(7.2, 3, 30.93, 'trailing')).toEqual({
      platform: 'LINE',
      neededPercent: 61.86,
    })
  })

  it('recommends Web when its split is lower', () => {
    expect(getCloseGapRecommendation(20, 28, 4, 'trailing')).toEqual({
      platform: 'Web',
      neededPercent: 8,
    })
  })

  it('shows no close-gap recommendation for a leading category', () => {
    expect(getCloseGapRecommendation(60, 31, 29.89, 'leading')).toBeNull()
  })

  it('renders live category gaps and vote focus', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          `<html><body>
            <article>
              <h3>นักแสดงหญิงแห่งปี (ซีรีส์) • Popular Series Actress</h3>
              #2 -0.02
              Web Vote (50%)32.4%
              LINE Vote (50%)26.0%
              Combined Total29.22%
              Behind #1 by2.34%
            </article>
          </body></html>`,
          { status: 200, headers: { 'Content-Type': 'text/html' } },
        ),
      ),
    )

    render(<VoteResultsPage />)

    expect(
      screen.queryByText('Track your voting performance in real-time'),
    ).not.toBeInTheDocument()
    expect(await screen.findByText('Popular Series Actress')).toBeInTheDocument()
    expect(screen.getByText('2.34% needed')).toBeInTheDocument()
  })
})
