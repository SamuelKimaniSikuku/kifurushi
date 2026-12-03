import type { Lang } from '../i18n';

const en = {
  title: 'New version available', refresh: 'Refresh', later: 'Later',
  hint: 'Refresh when you’re ready to get the latest improvements.',
  editing: 'You have entered information on this page. Refreshing may clear it.',
  discard: 'Refresh anyway', keepEditing: 'Keep editing',
};
export const appVersionCopy: Record<Lang, typeof en> = {
  en,
  fr: {
    title: 'Nouvelle version disponible', refresh: 'Actualiser', later: 'Plus tard',
    hint: 'Actualisez quand vous êtes prêt pour profiter des améliorations.',
    editing: 'Vous avez saisi des informations sur cette page. L’actualisation peut les effacer.',
    discard: 'Actualiser quand même', keepEditing: 'Continuer la saisie',
  },
  sw: {
    title: 'Toleo jipya linapatikana', refresh: 'Onyesha upya', later: 'Baadaye',
    hint: 'Onyesha upya ukiwa tayari kupata maboresho mapya.',
    editing: 'Umeingiza taarifa kwenye ukurasa huu. Kuonyesha upya kunaweza kuzifuta.',
    discard: 'Onyesha upya hata hivyo', keepEditing: 'Endelea kuandika',
  },
};
