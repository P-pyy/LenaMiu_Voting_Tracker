import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyTextToClipboard } from './clipboard'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('copyTextToClipboard', () => {
  it('copies with the Clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await copyTextToClipboard('team@example.com')

    expect(writeText).toHaveBeenCalledWith('team@example.com')
  })

  it('falls back to the browser copy command when Clipboard API is unavailable', async () => {
    vi.stubGlobal('navigator', {})
    const execCommand = vi.fn().mockReturnValue(true)
    const originalDescriptor = Object.getOwnPropertyDescriptor(document, 'execCommand')
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })

    try {
      await copyTextToClipboard('team@example.com')
      expect(execCommand).toHaveBeenCalledWith('copy')
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(document, 'execCommand', originalDescriptor)
      } else {
        Reflect.deleteProperty(document, 'execCommand')
      }
    }
  })

  it('reports when both clipboard methods fail', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('Clipboard permission denied.')),
      },
    })
    const execCommand = vi.fn().mockReturnValue(false)
    const originalDescriptor = Object.getOwnPropertyDescriptor(document, 'execCommand')
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })

    try {
      await expect(copyTextToClipboard('team@example.com')).rejects.toThrow(
        'Unable to copy the email address.',
      )
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(document, 'execCommand', originalDescriptor)
      } else {
        Reflect.deleteProperty(document, 'execCommand')
      }
    }
  })
})
