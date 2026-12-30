import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import VoteResultsPage from './VoteResultsPage'
import { LanguageProvider, useLanguage } from '../contexts/LanguageContext'
import {
  getCloseGapRecommendation,
  getLocalizedLeaderName,
  parseVoteResults,
} from '../utils/voteResults'

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.removeItem('lenamiu-language')
})

function LanguageTestControl() {
  const { setLanguage } = useLanguage()
  return (
    <button type="button" onClick={() => setLanguage('th')}>
      Switch dashboard to Thai
    </button>
  )
}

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

  it('parses live categories, leader details, and only the expected HTTPS voting links', () => {
    const results = parseVoteResults(`
      <html><body>
        <h1>TBO Awards 2026 • Vote Tracker</h1>
        <a href="https://tboawardsvote.com/vote">Web voting</a>
        <a href="https://gumberbearoflenamiu.raindrop.page/vote">LINE voting</a>
        <a href="https://example.com/unsafe">Untrusted</a>
        <article>
          <header><p>MewTul</p></header>
          <h3>คู่แห่งปี • Couple of the Year</h3>
          #1 +0.12 Web Vote (50%)60.0% LINE Vote (50%)31.0%
          Combined Total58.2% Leading #2 by3.00%
        </article>
      </body></html>
    `)

    expect(results.eventName).toBe('TBO Awards 2026')
    expect(results.categories).toMatchObject([
      {
        name: 'Couple of the Year',
        leader: 'MewTul',
        rank: 1,
        combined: 58.2,
        web: 60,
        line: 31,
        trend: 0.12,
        gapPercent: 3,
      },
    ])
    expect(results.voteLinks).toEqual({
      web: 'https://tboawardsvote.com/vote',
      line: 'https://gumberbearoflenamiu.raindrop.page/vote',
    })
  })

  it('displays leader names in the selected dashboard language', () => {
    const thaiLeader = 'ลีน่า - ลลินา ชูเอ็ทท์'
    expect(getLocalizedLeaderName(thaiLeader, 'en')).toBe('Lena - Lalina Schuett')
    expect(getLocalizedLeaderName(thaiLeader, 'th')).toBe(thaiLeader)
    expect(getLocalizedLeaderName(thaiLeader, 'vi')).toBe('Lena - Lalina Schuett')
    expect(getLocalizedLeaderName(thaiLeader, 'zh')).toBe('Lena - Lalina Schuett')
    expect(getLocalizedLeaderName('MewTul', 'en')).toBe('MewTul')
  })

  it('updates the displayed leader name when the dashboard language changes', async () => {
    window.localStorage.setItem('lenamiu-language', 'en')
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(`<article><header><p>ลีน่า - ลลินา ชูเอ็ทท์</p></header>
          <h3>นักแสดงหญิงแห่งปี (ซีรีส์) • Popular Series Actress</h3>
          #1 +0.12 Web Vote (50%)60.0% LINE Vote (50%)31.0%
          Combined Total58.2% Leading #2 by3.00%</article>`),
    )
    vi.stubGlobal('fetch', fetchMock)

    render(
      <LanguageProvider>
        <LanguageTestControl />
        <VoteResultsPage />
      </LanguageProvider>,
    )

    expect(
      await screen.findByText('Lena - Lalina Schuett', {
        selector: 'p.results-leader-name',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Lead over #2' })).toBeInTheDocument()
    expect(
      screen.getByText('+3.00%', {
        selector: 'td.results-standing-gap strong',
      }),
    ).toBeInTheDocument()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Switch dashboard to Thai' }))
    expect(
      screen.getByText('ลีน่า - ลลินา ชูเอ็ทท์', {
        selector: 'p.results-leader-name',
      }),
    ).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('shows and removes the results skeleton while loading', async () => {
    let resolveFetch!: (response: Response) => void
    const responsePending = new Promise<Response>((resolve) => {
      resolveFetch = resolve
    })
    const fetchMock = vi.fn(() => responsePending)
    vi.stubGlobal('fetch', fetchMock)

    render(<VoteResultsPage />)

    expect(
      screen.getByRole('status', { name: 'Loading vote results' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())

    await act(async () => {
      resolveFetch(
        new Response(
          `<article><header><p>MewTul</p></header>
            <h3>คู่แห่งปี • Couple of the Year</h3>
            #1 +0.12 Web Vote (50%)60.0% LINE Vote (50%)31.0%
            Combined Total58.2% Leading #2 by3.00%</article>`,
          { status: 200 },
        ),
      )
    })

    expect(
      await screen.findByRole('heading', { name: 'Couple of the Year' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('status', { name: 'Loading vote results' }),
    ).not.toBeInTheDocument()
  })

  it('renders an empty state for a successful response without categories', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html><body>No results yet</body></html>')),
    )

    render(<VoteResultsPage />)

    expect(
      await screen.findByText('No live category results are available right now.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('filters categories and updates the selected category inspector', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(`<html><body>
          <article><header><p>Actor A</p></header>
            <h3>นักแสดงชาย • Popular Actor</h3>
            #2 -0.02 Web Vote (50%)32.4% LINE Vote (50%)26.0%
            Combined Total29.2% Behind #1 by2.34%</article>
          <article><header><p>MewTul</p></header>
            <h3>คู่แห่งปี • Couple of the Year</h3>
            #1 +0.12 Web Vote (50%)60.0% LINE Vote (50%)31.0%
            Combined Total58.2% Leading #2 by3.00%</article>
          <article><header><p>Actor B</p></header>
            <h3>นักแสดงอื่น • Another Actor</h3>
            #3 -0.07 Web Vote (50%)20.0% LINE Vote (50%)18.0%
            Combined Total19.0% Behind #1 by10.00%</article>
        </body></html>`),
      ),
    )

    render(<VoteResultsPage />)

    expect(
      await screen.findByRole('heading', { name: 'Couple of the Year' }),
    ).toBeInTheDocument()
    const categoryList = screen.getByRole('region', { name: 'Category results' })
    const orderedCategoryRows = () =>
      [...categoryList.querySelectorAll<HTMLButtonElement>('.results-category-row')].map(
        (row) => row.querySelector('.results-category-name')?.textContent,
      )
    expect(orderedCategoryRows()).toEqual([
      'Couple of the Year',
      'Popular Actor',
      'Another Actor',
    ])
    await user.click(screen.getByRole('tab', { name: '#2 (1)' }))
    expect(screen.getByRole('heading', { name: 'Popular Actor' })).toBeInTheDocument()
    expect(
      screen.getByText('Actor A', { selector: 'p.results-leader-name' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Couple of the Year/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Another Actor/ }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /All/ }))
    expect(orderedCategoryRows()).toEqual([
      'Couple of the Year',
      'Popular Actor',
      'Another Actor',
    ])
    await user.click(screen.getByRole('button', { name: /Couple of the Year/ }))
    expect(
      screen.getByRole('heading', { name: 'Couple of the Year' }),
    ).toBeInTheDocument()
  })

  it('renders a distinct error state when fetching results fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response('Unavailable', { status: 503, statusText: 'Unavailable' }),
        ),
    )

    render(<VoteResultsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Results page returned 503',
    )
    expect(
      screen.queryByRole('status', { name: 'Loading vote results' }),
    ).not.toBeInTheDocument()
  })

  it('renders live category gaps and vote focus', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          `<html><body>
            <article>
              <header><p>Leading Actor</p></header>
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
    expect(
      await screen.findByRole('heading', { name: 'Popular Series Actress' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2.34% needed')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Gap to #1' })).toBeInTheDocument()
    expect(
      screen.getByText('2.34%', {
        selector: 'td.results-standing-gap strong',
      }),
    ).toBeInTheDocument()
  })
})
