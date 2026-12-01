import type { Lang } from '../i18n';
const en = {
 title: 'Check the parcel’s item type', close: 'Close', listedAs: 'Parcel listed as', accepts: 'Your trip accepts',
 reason: 'This parcel’s category is not included in your trip’s accepted items.',
 help: 'Willing to carry it? Edit your trip’s item types, save, then return here to send your offer.',
 edit: 'Edit items I can carry', wrongCategory: 'If the parcel is in the wrong category, the sender should correct it.',
};
export const offerRecoveryCopy: Record<Lang, typeof en> = {
 en,
 fr: {title: 'Vérifiez le type de contenu', close: 'Fermer', listedAs: 'Catégorie du colis', accepts: 'Votre voyage accepte',
 reason: 'La catégorie de ce colis ne figure pas parmi les objets acceptés pour votre voyage.',
 help: 'Vous souhaitez le transporter ? Modifiez les types acceptés, enregistrez, puis revenez ici envoyer votre offre.',
 edit: 'Modifier les objets acceptés', wrongCategory: 'Si la catégorie du colis est incorrecte, l’expéditeur doit la corriger.'},
 sw: {title: 'Angalia aina ya vitu kwenye kifurushi', close: 'Funga', listedAs: 'Aina ya kifurushi', accepts: 'Safari yako inakubali',
 reason: 'Aina ya kifurushi hiki haipo kwenye vitu unavyokubali kubeba.',
 help: 'Uko tayari kukibeba? Badilisha aina za vitu unavyokubali, hifadhi, kisha urudi hapa kutuma ombi.',
 edit: 'Badilisha vitu ninavyoweza kubeba', wrongCategory: 'Ikiwa aina ya kifurushi si sahihi, mtumaji anapaswa kuirekebisha.'},
};
