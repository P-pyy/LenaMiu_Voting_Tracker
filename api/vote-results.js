export default async function handler(_request, response) {
  try {
    const externalResponse = await fetch(
      'https://lenamiu-vote-tracker.vercel.app/vote-tracker',
      {
        cache: 'no-store',
        headers: {
          Accept: 'text/html',
          'User-Agent': 'LenaMiu-Voting-Tracker',
        },
      },
    )

    const html = await externalResponse.text()
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.status(externalResponse.status).send(html)
  } catch {
    response.status(502).json({ error: 'Unable to load live vote results.' })
  }
}
