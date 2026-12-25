import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { StitchProxy } from '@google/stitch-sdk'

const quotaProjectId = process.env.GOOGLE_CLOUD_PROJECT?.trim()
if (!quotaProjectId) {
  throw new Error('GOOGLE_CLOUD_PROJECT is required to connect to Stitch MCP.')
}

const configuredAccessToken = process.env.STITCH_ACCESS_TOKEN?.trim()
let accessToken = configuredAccessToken

if (!accessToken) {
  try {
    const options = {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      windowsHide: true,
    }

    if (process.platform === 'win32') {
      const localGcloud = process.env.LOCALAPPDATA
        ? join(
            process.env.LOCALAPPDATA,
            'Google',
            'Cloud SDK',
            'google-cloud-sdk',
            'bin',
            'gcloud.cmd',
          )
        : undefined
      const gcloudCommand =
        localGcloud && existsSync(localGcloud) ? localGcloud : 'gcloud'

      accessToken = execFileSync(
        process.env.ComSpec || 'cmd.exe',
        ['/d', '/c', 'call', gcloudCommand, 'auth', 'print-access-token'],
        options,
      ).trim()
    } else {
      accessToken = execFileSync('gcloud', ['auth', 'print-access-token'], options).trim()
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      throw new Error(
        'Google Cloud CLI is required. Install it, run "gcloud auth login", then restart Stitch MCP.',
        { cause: error },
      )
    }

    throw error
  }
}

if (!accessToken) {
  throw new Error('Google Cloud CLI returned an empty OAuth access token.')
}

const proxy = new StitchProxy({ accessToken, quotaProjectId })
const transport = new StdioServerTransport()
await proxy.start(transport)
