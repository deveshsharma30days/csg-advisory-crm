import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { cleanAmount, cleanRef, upiLink } from '../lib/payConfig.js'
import { money } from '../quote/model.js'
import { qrSvg } from '../quote/qr.js'
import LOGO from '../quote/logo.js'

// The page behind "Pay Now" on a quotation (/pay?q=Q-1085&a=1534000). Anyone
// with the link can open it; it shows the amount and a UPI QR code. It does
// not show who the payee is: the client's UPI app shows that before they pay.
export default function Pay() {
  const [params] = useSearchParams()
  const ref = cleanRef(params.get('q'))
  const amount = cleanAmount(params.get('a'))
  const link = useMemo(() => upiLink({ amount, ref }), [amount, ref])
  const qr = useMemo(() => qrSvg(link, { scale: 6, margin: 3, dark: '#0f172a' }), [link])
  return (
    <div className="pay-page">
      <main className="pay-card">
        <img className="pay-logo" src={LOGO} alt="CSG Advisory" />
        <p className="pay-kicker">{ref ? `Quotation ${ref}` : 'Payment'}</p>
        {amount > 0 && <p className="pay-amount">{money(amount, 'INR')}</p>}
        <div className="pay-qr" role="img" aria-label="UPI QR code to scan" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="pay-scan">Scan with any UPI app</p>
        <ul className="pay-apps" aria-label="Works with">
          <li>Google Pay</li><li>PhonePe</li><li>Paytm</li><li>BHIM</li><li>Any bank app</li>
        </ul>
        <a className="pay-open" href={link}>Open my UPI app</a>
        <p className="pay-note">
          {amount > 0 ? 'The amount is filled in for you. Check it in your app before you pay.' : 'Enter the amount from your quotation in your app.'}
          {' '}After paying, please share the payment confirmation with us.
        </p>
      </main>
      <p className="pay-foot">Payments are made in your own UPI app. This page does not take or store any card or bank details.</p>
    </div>
  )
}
