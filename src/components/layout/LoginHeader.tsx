import LanguageSelector from '../shared/LanguageSelector'
import { useLanguage } from '../../contexts/LanguageContext'

export default function LoginHeader() {
  const { t } = useLanguage()
  return (
    <header className="login-header" aria-label={t('LenaMiu Partylist')}>
      <a className="brand" href="/" aria-label={t('LenaMiu Partylist home')}>
        <img
          className="brand-logo"
          src="/images/mascots/LenaMiu_Partylist_logo.png"
          alt=""
          aria-hidden="true"
        />
      </a>
      <LanguageSelector />
    </header>
  )
}
