import { helpCopy } from '@/lib/locales/help';
import type { Lang } from '@/lib/i18n';
import type { DeliveryOffer } from '@/lib/deliveryOffers';

/** An agreed fee is not proof of money received. Never show a proposal as agreed. */
export default function AgreedFee({offer,lang}:{offer?:DeliveryOffer;lang:Lang}) {
 if(offer?.status!=='accepted')return null;
 const s=helpCopy[lang];
 const amount=new Intl.NumberFormat(lang==='fr'?'fr-FR':lang==='sw'?'sw-KE':'en-GB',{style:'currency',currency:offer.currency,currencyDisplay:'code'}).format(offer.amount);
 return <div className="mt-3 rounded-xl border border-line bg-white p-3">
  <dl className="grid grid-cols-2 gap-3 text-xs"><div><dt className="text-muted">{s.senderPays}</dt><dd className="mt-1 text-sm font-semibold text-forest">{amount}</dd></div><div><dt className="text-muted">{s.travellerReceives}</dt><dd className="mt-1 text-sm font-semibold text-forest">{amount}</dd></div></dl>
  <p className="mt-2 text-xs text-muted">{s.feeNote}</p>
 </div>;
}
