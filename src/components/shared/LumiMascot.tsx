export default function LumiMascot() {
  return (
    <section className="lumi-area" aria-labelledby="lumi-name">
      <div className="lumi-stage">
        <div className="lumi-aura" aria-hidden="true" />
        <img
          className="lumi-image"
          src="/images/mascots/lumi-main.png"
          alt="LUMI, the LenaMiu partylist mascot"
        />
        <div className="lumi-nameplate">
          <strong id="lumi-name">LUMI</strong>
          <span>Your little guide to the portal</span>
        </div>
      </div>
    </section>
  )
}
