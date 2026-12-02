import type { Lang } from "../i18n";

const en = {
  title: "From our community",
  quote: "Kifurushi is good and it works. I have used it before. You meet the person and open the luggage together to verify the contents, then pack it back. The same is done at the destination.",
  source: "Shared on WhatsApp",
  note: "Edited for clarity.",
};

export const testimonialCopy: Record<Lang, typeof en> = {
  en,
  fr: {
    title: "La parole à notre communauté",
    quote: "Kifurushi, c’est bien et ça marche. Je l’ai déjà utilisé. Vous rencontrez la personne et ouvrez les bagages ensemble pour vérifier le contenu, puis vous les refermez. La même chose se fait à destination.",
    source: "Partagé sur WhatsApp",
    note: "Traduit de l’anglais et légèrement reformulé pour plus de clarté.",
  },
  sw: {
    title: "Kutoka kwa jamii yetu",
    quote: "Kifurushi ni nzuri na inafanya kazi. Nimeitumia hapo awali. Mnakutana na mhusika na kufungua mzigo pamoja ili kukagua yaliyomo, kisha mnaufunga tena. Mnafanya vivyo hivyo ukifika unakoenda.",
    source: "Imeshirikiwa kwenye WhatsApp",
    note: "Imetafsiriwa kutoka Kiingereza na kuhaririwa kidogo ili iwe wazi.",
  },
};
