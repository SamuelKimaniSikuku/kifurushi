export type JourneyStage = 'collected' | 'in_transit' | 'arrived';
export type JourneyEmail = {
  id: string; lease: string; match_id: string; stage: JourneyStage;
  recipient_id: string; recipient_email: string; lang: string;
  traveler_name: string; route: string; parcel_label: string;
};

const COPY = {
  en: {
    collected: ['Your parcel has been collected 📦', 'Parcel collected', 'has reported collecting your parcel.'],
    in_transit: ['Your parcel is in transit ✈️', 'Your parcel is on its way', 'has reported that your parcel is in transit.'],
    arrived: ['Your parcel has arrived 📍', 'Arrived at destination', 'has reported arriving at the destination with your parcel.'],
    receipt: 'Arrange the handover in your Kifurushi chat. Confirm receipt only after you or your receiver have received and checked the parcel.',
    note: 'This update was added by your traveller. It does not confirm parcel checks, payment or receipt.',
    confirm: 'Confirm receipt', track: 'Track my parcel', chat: 'Open chat',
  },
  fr: {
    collected: ['Votre colis a été récupéré 📦', 'Colis récupéré', 'a signalé avoir récupéré votre colis.'],
    in_transit: ['Votre colis est en transit ✈️', 'Votre colis est en route', 'a signalé que votre colis est en transit.'],
    arrived: ['Votre colis est arrivé 📍', 'Arrivé à destination', 'a signalé être arrivé à destination avec votre colis.'],
    receipt: 'Organisez la remise dans votre discussion Kifurushi. Confirmez la réception uniquement après avoir reçu et vérifié le colis, vous-même ou votre destinataire.',
    note: 'Cette mise à jour a été ajoutée par votre voyageur. Elle ne confirme ni les contrôles du colis, ni le paiement, ni la réception.',
    confirm: 'Confirmer la réception', track: 'Suivre mon colis', chat: 'Ouvrir la discussion',
  },
  sw: {
    collected: ['Kifurushi chako kimechukuliwa 📦', 'Kifurushi kimechukuliwa', 'ameripoti kuchukua kifurushi chako.'],
    in_transit: ['Kifurushi chako kiko safarini ✈️', 'Kifurushi chako kiko njiani', 'ameripoti kuwa kifurushi chako kiko safarini.'],
    arrived: ['Kifurushi chako kimefika 📍', 'Kimefika mahali kinakopelekwa', 'ameripoti kufika mahali kinakopelekwa pamoja na kifurushi chako.'],
    receipt: 'Pangeni makabidhiano kwenye mazungumzo yenu ya Kifurushi. Thibitisha kupokea baada tu ya wewe au mpokeaji wako kupokea na kukagua kifurushi.',
    note: 'Taarifa hii imewekwa na msafiri wako. Haithibitishi ukaguzi wa kifurushi, malipo au kupokelewa.',
    confirm: 'Thibitisha kupokea', track: 'Fuatilia kifurushi changu', chat: 'Fungua mazungumzo',
  },
};

export function parcelJourneyEmail(row: JourneyEmail, escape: (value: string) => string) {
  const c = COPY[row.lang as keyof typeof COPY] ?? COPY.en;
  const [subject, heading, body] = c[row.stage];
  const track = `https://www.kifurushiapp.com/dashboard#delivery-${encodeURIComponent(row.match_id)}`;
  const chat = `https://www.kifurushiapp.com/dashboard#messages-${encodeURIComponent(row.match_id)}`;
  return {
    subject,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#0b3b2e;padding:24px">
      <p style="font-size:22px;font-weight:bold">Kifurushi<span style="color:#e85d26">.</span></p>
      <div style="background:#e3f1ea;border-radius:16px;padding:24px">
        <h1 style="font-size:24px;margin:0 0 16px">${heading}</h1>
        <p style="line-height:1.6"><b>${escape(row.traveler_name)}</b> ${body}</p>
        <p style="margin-bottom:0;line-height:1.6">${escape(row.parcel_label)}<br><b>${escape(row.route)}</b></p>
      </div>
      ${row.stage === 'arrived' ? `<p style="line-height:1.6">${c.receipt}</p>` : ''}
      <p style="margin:24px 0"><a href="${track}" style="display:inline-block;background:#c94717;color:white;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:bold">${row.stage === 'arrived' ? c.confirm : c.track}</a></p>
      <p><a href="${chat}" style="color:#0b3b2e">${c.chat}</a></p>
      <p style="font-size:12px;line-height:1.6;color:#65756d">${c.note}</p>
    </div>`,
  };
}
