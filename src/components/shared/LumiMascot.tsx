import { useLanguage } from '../../contexts/LanguageContext'

export default function LumiMascot() {
  const { t } = useLanguage()
  return (
    <section className="lumi-area" aria-labelledby="lumi-name">
      <div className="lumi-stage">
        <div className="lumi-aura" aria-hidden="true" />
        <img
          className="lumi-image"
          src="/images/mascots/lumi-main.png"
          alt={t('LUMI, the LenaMiu partylist mascot')}
        />
        <div className="lumi-nameplate">
          <strong id="lumi-name">LUMI</strong>
          <span>{t('Your little guide to the portal')}</span>
        </div>
      </div>
    </section>
  )
}
