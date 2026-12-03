import type { Lang } from '../i18n';
const en = {
  cancelRequest: 'Cancel request', cancelBooking: 'Cancel booking', closeChat: 'Close chat', reopen: 'Reopen chat', back: 'Go back',
  closeHelp: 'Move this chat to History for you. Your messages are kept, and a new message brings it back.',
  bookingStays: 'This does not cancel the booking. You can still follow it in Track parcels.',
  closed: 'You closed this chat. Find it in History or reopen it here.',
  cancelHelp: 'This ends the booking for both people and frees any reserved space. The conversation stays in History.',
  correctionHelp: 'This parcel is marked Collected. Only cancel here if that was a mistake. If you have the parcel, use Report a problem in Delivery details.',
  confirmCorrection: 'Collection was marked by mistake. I do not have this parcel.',
  reason: 'Why are you cancelling?', found_someone_else: 'Found another traveller', no_longer_needed: 'No longer sending this parcel', plans_changed: 'Plans changed', other: 'Other reason',
  failed: 'Could not save this change. Please try again.',
  cancelFailed: 'This booking could not be cancelled. Refresh the delivery details; if the parcel is already moving or an online order has been placed, report a problem there.',
  saved: 'Chat moved to History.', restored: 'Chat reopened.', cancelled: 'Booking cancelled. The conversation is kept in History.',
};
type Copy = { [K in keyof typeof en]: string };
export const conversationActionsCopy: Record<Lang, Copy> = {
  en,
  fr: {
    cancelRequest: 'Annuler la demande', cancelBooking: 'Annuler la réservation', closeChat: 'Fermer la conversation', reopen: 'Rouvrir la conversation', back: 'Retour',
    closeHelp: 'Déplacez cette conversation dans votre Historique. Les messages sont conservés et tout nouveau message la rouvre.',
    bookingStays: 'Cela n’annule pas la réservation. Vous pouvez toujours la suivre dans Suivre les colis.',
    closed: 'Vous avez fermé cette conversation. Retrouvez-la dans Historique ou rouvrez-la ici.',
    cancelHelp: 'Cela annule la réservation pour les deux personnes et libère la place réservée. La conversation reste dans Historique.',
    correctionHelp: 'Ce colis est indiqué comme collecté. Annulez ici uniquement s’il s’agit d’une erreur. Si vous avez le colis, signalez un problème dans Détails de la livraison.',
    confirmCorrection: 'La collecte a été indiquée par erreur. Je n’ai pas ce colis.',
    reason: 'Pourquoi annulez-vous ?', found_someone_else: 'Un autre voyageur a été trouvé', no_longer_needed: 'Ce colis n’est plus à envoyer', plans_changed: 'Changement de programme', other: 'Autre raison',
    failed: 'Impossible d’enregistrer ce changement. Réessayez.',
    cancelFailed: 'Impossible d’annuler cette réservation. Actualisez les détails de livraison ; si le colis est en route ou une commande en ligne a été passée, signalez-y un problème.',
    saved: 'Conversation déplacée dans Historique.', restored: 'Conversation rouverte.', cancelled: 'Réservation annulée. La conversation est conservée dans Historique.',
  },
  sw: {
    cancelRequest: 'Ghairi ombi', cancelBooking: 'Ghairi nafasi iliyohifadhiwa', closeChat: 'Funga mazungumzo', reopen: 'Fungua tena mazungumzo', back: 'Rudi',
    closeHelp: 'Hamisha mazungumzo haya kwenye Historia yako. Ujumbe unabaki, na ujumbe mpya utayafungua tena.',
    bookingStays: 'Hii haighairi uwasilishaji. Bado unaweza kuufuatilia katika Fuatilia vifurushi.',
    closed: 'Umefunga mazungumzo haya. Yatafute katika Historia au uyafungue tena hapa.',
    cancelHelp: 'Hii inaghairi nafasi kwa watu wote wawili na kuachilia nafasi iliyohifadhiwa. Mazungumzo yanabaki katika Historia.',
    correctionHelp: 'Kifurushi hiki kimewekwa kuwa kimechukuliwa. Ghairi hapa ikiwa ilikuwa kosa tu. Ikiwa una kifurushi, ripoti tatizo katika Maelezo ya uwasilishaji.',
    confirmCorrection: 'Niliweka kimakosa kuwa nimechukua kifurushi. Sina kifurushi hiki.',
    reason: 'Kwa nini unaghairi?', found_someone_else: 'Msafiri mwingine amepatikana', no_longer_needed: 'Kifurushi hakitumwi tena', plans_changed: 'Mipango imebadilika', other: 'Sababu nyingine',
    failed: 'Mabadiliko hayakuhifadhiwa. Jaribu tena.',
    cancelFailed: 'Haikuwezekana kughairi. Onyesha upya maelezo ya uwasilishaji; ikiwa kifurushi kiko njiani au bidhaa imeagizwa mtandaoni, ripoti tatizo hapo.',
    saved: 'Mazungumzo yamehamishwa kwenye Historia.', restored: 'Mazungumzo yamefunguliwa tena.', cancelled: 'Nafasi imeghairiwa. Mazungumzo yamehifadhiwa katika Historia.',
  },
};
