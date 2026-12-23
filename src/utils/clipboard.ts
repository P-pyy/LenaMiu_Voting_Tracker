export async function copyTextToClipboard(value: string): Promise<void> {
  const failures: string[] = []

  try {
    await navigator.clipboard.writeText(value)
    return
  } catch (failure: unknown) {
    failures.push(
      failure instanceof Error ? failure.message : 'Clipboard access was denied.',
    )
  }

  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.opacity = '0'
  const activeElement = document.activeElement
  let copied = false

  try {
    document.body.append(textarea)
    textarea.select()
    copied = document.execCommand('copy')
  } catch (failure: unknown) {
    failures.push(
      failure instanceof Error
        ? failure.message
        : 'The browser clipboard fallback failed.',
    )
  } finally {
    textarea.remove()
    if (activeElement instanceof HTMLElement) activeElement.focus()
  }

  if (!copied) {
    if (failures.length === 0) {
      failures.push('The browser did not allow clipboard copying.')
    }
    throw new Error(`Unable to copy the email address. ${failures.join(' ')}`)
  }
}
