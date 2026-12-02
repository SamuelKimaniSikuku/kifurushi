import type { Lang } from "../i18n";
import type { MatchStatus } from "../types";

interface Copy {
  sent: string; view: string; checking: string; error: string; retry: string;
  statuses: Record<MatchStatus, string>;
}
export const listingRequestCopy: Record<Lang, Copy> = {
  en: {
    sent: "Request sent", view: "View conversation", checking: "Checking request…",
    error: "We couldn’t check your existing requests. Try again before sending another request.", retry: "Retry request check",
    statuses: { requested: "Request received", accepted: "Accepted", escrow_paid: "Details agreed", picked_up: "Collected", in_transit: "In transit", delivered: "Delivered", released: "Completed", declined: "Request declined", cancelled: "Request cancelled", disputed: "Issue reported" },
  },
  fr: {
    sent: "Demande envoyée", view: "Voir la conversation", checking: "Vérification de la demande…",
    error: "Impossible de vérifier vos demandes existantes. Réessayez avant d’envoyer une autre demande.", retry: "Vérifier à nouveau",
    statuses: { requested: "Demande reçue", accepted: "Acceptée", escrow_paid: "Détails convenus", picked_up: "Colis récupéré", in_transit: "En route", delivered: "Livré", released: "Terminée", declined: "Demande refusée", cancelled: "Demande annulée", disputed: "Problème signalé" },
  },
  sw: {
    sent: "Ombi limetumwa", view: "Fungua mazungumzo", checking: "Inakagua ombi…",
    error: "Hatukuweza kuangalia maombi yako yaliyopo. Jaribu tena kabla ya kutuma ombi jingine.", retry: "Kagua tena",
    statuses: { requested: "Ombi limepokelewa", accepted: "Limekubaliwa", escrow_paid: "Maelezo yamekubaliwa", picked_up: "Kimechukuliwa", in_transit: "Kinasafirishwa", delivered: "Kimewasilishwa", released: "Limekamilika", declined: "Ombi limekataliwa", cancelled: "Ombi limeghairiwa", disputed: "Tatizo limeripotiwa" },
  },
};
