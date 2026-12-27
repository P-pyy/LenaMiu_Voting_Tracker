import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import LanguageSelector from '../components/shared/LanguageSelector'
import { LanguageProvider, useLanguage } from './LanguageContext'

const verificationMessage =
  'The code for test_member was replaced. Send the new code privately.'

function TranslationProbe() {
  const { t } = useLanguage()

  return (
    <>
      <LanguageSelector />
      <p>{t(verificationMessage)}</p>
    </>
  )
}

describe('LanguageProvider', () => {
  beforeEach(() => {
    localStorage.removeItem('lenamiu-language')
  })

  it.each([
    ['ภาษาไทย', 'เปลี่ยนรหัสของ test_member แล้ว โปรดส่งรหัสใหม่เป็นการส่วนตัว'],
    ['Tiếng Việt', 'Mã của test_member đã được thay thế. Hãy gửi mã mới riêng tư.'],
    ['中文（简体）', 'test_member 的安全码已更换。请私下发送新安全码。'],
  ])(
    'translates dynamic messages into %s without changing usernames',
    async (label, text) => {
      const user = userEvent.setup()
      render(
        <LanguageProvider>
          <TranslationProbe />
        </LanguageProvider>,
      )

      expect(screen.getByText(verificationMessage)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Translation language' }))
      await user.click(screen.getByRole('option', { name: label }))
      expect(screen.getByText(text)).toBeInTheDocument()
    },
  )
})
