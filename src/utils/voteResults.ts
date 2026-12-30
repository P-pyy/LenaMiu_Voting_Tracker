import type { AppLanguage } from '../contexts/LanguageContext'

const RESULTS_ORIGIN = 'https://lenamiu-vote-tracker.vercel.app'

const englishLeaderNames: Record<string, string> = {
  'ลีน่า ลลินา / หมิว ณัชชา': 'Lena Lalina Schuett / Miu Natsha',
  'รักได้ไหม (PLS Love)': 'PLS Love',
  'หมิว - ณัชชา เตชะมงคลาภิวัฒน์': 'Miu Natsha',
  'เธอในภาพนั้น (Her in frame)': 'Her in Frame',
  'เธอในภาพนั้น · ลลินา ชูเอ็ทท์': 'Her in Frame · Lalina Schuett',
  'ลีน่า - ลลินา ชูเอ็ทท์': 'Lena - Lalina Schuett',
}

export function getLocalizedLeaderName(name: string, language: AppLanguage): string {
  if (language === 'th') return name
  return englishLeaderNames[name] ?? name
}

export interface VoteCategory {
  id: string
  name: string
  leader: string
  rank: number
  combined: number
  web: number
  line: number
  trend: number
  gapPercent: number
  gapState: 'leading' | 'trailing' | 'unranked'
}

export interface VoteResultsPayload {
  eventName: string
  categories: VoteCategory[]
  voteLinks: {
    web?: string
    line?: string
  }
}

export interface CloseGapRecommendation {
  platform: 'Web' | 'LINE' | 'Both'
  neededPercent: number
}

export function getCloseGapRecommendation(
  webPercent: number,
  linePercent: number,
  gapPercent: number,
  gapState: VoteCategory['gapState'],
): CloseGapRecommendation | null {
  if (gapState !== 'trailing' || gapPercent <= 0) return null

  const neededPercent = gapPercent * 2
  if (Math.abs(webPercent - linePercent) < 0.05) {
    return { platform: 'Both', neededPercent }
  }
  return webPercent < linePercent
    ? { platform: 'Web', neededPercent }
    : { platform: 'LINE', neededPercent }
}

function parsePercent(value: string | undefined): number {
  if (!value) return 0
  const match = value.replace(',', '.').match(/([0-9]+(?:\.[0-9]+)?)/)
  return match ? Number(match[1]) : 0
}

function parseCategory(article: HTMLElement, index: number): VoteCategory | null {
  const heading = article.querySelector('h3')
  if (!heading) return null

  const fullName =
    heading.textContent?.replace(/\s+/g, ' ').trim() || `Category ${index + 1}`
  const nameParts = fullName.split(' • ')
  const name =
    nameParts.length > 1
      ? (nameParts[1] ?? nameParts[0] ?? `Category ${index + 1}`)
      : fullName
  const text = (article.textContent ?? '').replace(/\s+/g, ' ')
  const rankMatch = text.match(/#([1-9][0-9]*)/)
  const trendMatch = text.match(/([+-]\d+(?:\.\d+)?)/)
  const webMatch =
    text.match(/Web Vote(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/โหวตเว็บ(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/)
  const lineMatch =
    text.match(/LINE Vote(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/โหวต LINE(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/)
  const combinedMatch =
    text.match(/Combined Total\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/คะแนนรวมสุทธิ\s*([0-9]+(?:\.[0-9]+)?)/)
  const leadingMatch =
    text.match(/(?:Leading|Lead) #\d+ by\s*([0-9]+(?:\.[0-9]+)?)/i) ??
    text.match(/นำอันดับ \d+ อยู่\s*([0-9]+(?:\.[0-9]+)?)/)
  const trailingMatch =
    text.match(/(?:Behind|Chasing) #\d+ by\s*([0-9]+(?:\.[0-9]+)?)/i) ??
    text.match(/ตามอันดับ \d+ อยู่\s*([0-9]+(?:\.[0-9]+)?)/)
  const rank = rankMatch ? Number(rankMatch[1]) : 0
  const gapPercent = leadingMatch?.[1]
    ? parsePercent(leadingMatch[1])
    : trailingMatch?.[1]
      ? parsePercent(trailingMatch[1])
      : 0

  return {
    id: `CAT_${String(index + 1).padStart(2, '0')}`,
    name,
    leader:
      article.querySelector('header p')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    rank,
    combined: combinedMatch?.[1] ? parsePercent(combinedMatch[1]) : 0,
    web: webMatch?.[1] ? parsePercent(webMatch[1]) : 0,
    line: lineMatch?.[1] ? parsePercent(lineMatch[1]) : 0,
    trend: trendMatch?.[1]
      ? parsePercent(trendMatch[1]) * ((trendMatch[1] ?? '').startsWith('-') ? -1 : 1)
      : 0,
    gapPercent,
    gapState: rank === 1 ? 'leading' : rank > 1 ? 'trailing' : 'unranked',
  }
}

function findVoteLink(documentResult: Document, hostname: string): string | undefined {
  for (const anchor of documentResult.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = anchor.getAttribute('href')
    if (!href) continue

    try {
      const url = new URL(href, RESULTS_ORIGIN)
      if (url.protocol === 'https:' && url.hostname === hostname) return url.href
    } catch {
      continue
    }
  }
  return undefined
}

export function parseVoteResults(html: string): VoteResultsPayload {
  const documentResult = new DOMParser().parseFromString(html, 'text/html')
  const categories = [...documentResult.querySelectorAll('h3')]
    .map((heading) => heading.closest('article'))
    .filter((article): article is HTMLElement => article !== null)
    .map((article, index) => parseCategory(article, index))
    .filter((category): category is VoteCategory => category !== null)

  return {
    eventName:
      documentResult.querySelector('h1')?.textContent?.split('•')[0]?.trim() ?? '',
    categories,
    voteLinks: {
      web: findVoteLink(documentResult, 'tboawardsvote.com'),
      line: findVoteLink(documentResult, 'gumberbearoflenamiu.raindrop.page'),
    },
  }
}
