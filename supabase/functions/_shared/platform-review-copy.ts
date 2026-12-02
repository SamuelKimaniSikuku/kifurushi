export function platformReviewEmail(lang: string) {
 const copy = {
  en: ['How was Kifurushi?', 'A quick rating helps us improve. Choose 1–5 stars and add a comment if you like. This is feedback about Kifurushi, separate from your review of the sender or traveller.', 'Review Kifurushi', 'This is a one-time reminder. Your feedback stays with our team unless you give permission to feature it.'],
  fr: ['Comment était Kifurushi ?', 'Votre avis nous aide à améliorer le service. Choisissez de 1 à 5 étoiles et ajoutez un commentaire si vous le souhaitez. Cet avis concerne Kifurushi, et non votre expéditeur ou voyageur.', 'Donner un avis sur Kifurushi', 'Ceci est un rappel unique. Votre avis reste auprès de notre équipe sauf si vous autorisez sa publication.'],
  sw: ['Kifurushi ilikuwaje?', 'Maoni yako yanatusaidia kuboresha huduma. Chagua nyota 1–5 na uongeze maoni ukipenda. Haya ni maoni kuhusu Kifurushi, tofauti na ukadiriaji wa mtumaji au msafiri.', 'Toa maoni kuhusu Kifurushi', 'Huu ni ukumbusho wa mara moja. Maoni yako yatabaki kwa timu yetu isipokuwa utoe ruhusa ya kuyachapisha.'],
 };
 const [subject,body,button,note]=copy[lang==='fr'||lang==='sw'?lang:'en'];
 const link=`<a href="https://www.kifurushiapp.com/review" style="display:inline-block;color:#0b3b2e;font-weight:600;padding:12px 0">${button}</a>`;
 return {subject,link,html:`<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0b3b2e"><h1 style="font-size:24px">${subject}</h1><p style="line-height:1.6">${body}</p>${link}<p style="font-size:12px;color:#5f6e68;line-height:1.5">${note}</p></div>`};
}
