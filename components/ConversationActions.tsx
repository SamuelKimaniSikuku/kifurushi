'use client';
import { useEffect, useRef, useState } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import { cancelBooking, setConversationClosed, type MatchDetail } from '@/lib/db';
import { cancellationOption, type CancellationReason } from '@/lib/conversationActions';
import { conversationActionsCopy } from '@/lib/locales/conversationActions';
import { useLang } from '@/lib/i18n';

export default function ConversationActions({ match, onChanged }: { match: MatchDetail; onChanged: () => void }) {
  const { lang } = useLang(), s = conversationActionsCopy[lang];
  const [action, setAction] = useState<'close' | 'cancel' | null>(null);
  const [reason, setReason] = useState<CancellationReason>('found_someone_else');
  const [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = cancellationOption(match);
  const cancelLabel = match.status === 'requested' ? s.cancelRequest : s.cancelBooking;
  const ongoing = !['cancelled', 'declined', 'released'].includes(match.status) && match.trackingReceipt !== 'received';
  useEffect(() => { if (action) dialog.current?.showModal(); else dialog.current?.close(); }, [action]);
  function open(next: 'close' | 'cancel') { setError(''); setNotice(''); setConfirmed(false); setAction(next); }
  async function save(next: 'close' | 'reopen' | 'cancel') {
    if (busy || (next === 'cancel' && (!cancel || (cancel === 'collection_correction' && !confirmed)))) return;
    setBusy(true); setError('');
    try {
      if (next === 'cancel') await cancelBooking(match.id, reason, cancel === 'collection_correction' && confirmed);
      else await setConversationClosed(match.id, next === 'close');
      setAction(null); setNotice(next === 'close' ? s.saved : next === 'reopen' ? s.restored : s.cancelled); onChanged();
    } catch { setError(next === 'cancel' ? s.cancelFailed : s.failed); onChanged(); }
    finally { setBusy(false); }
  }
  return <div className="shrink-0 border-b border-line px-4 py-1 text-xs">
    <div className="flex flex-wrap items-center gap-x-5">
      {cancel && <button type="button" className="min-h-11 font-medium text-muted underline underline-offset-2" disabled={busy} onClick={() => open('cancel')}>{cancelLabel}</button>}
      <button type="button" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-forest underline underline-offset-2" disabled={busy} onClick={() => match.chatClosed ? void save('reopen') : open('close')}>
        {match.chatClosed ? <RotateCcw size={14} aria-hidden /> : <Archive size={14} aria-hidden />}{match.chatClosed ? s.reopen : s.closeChat}
      </button>
    </div>
    {match.chatClosed && <p className="pb-2 text-muted">{s.closed}{ongoing ? ` ${s.bookingStays}` : ''}</p>}
    {notice && <p role="status" className="pb-2 text-forest">{notice}</p>}
    {!action && error && <p role="alert" className="pb-2 text-danger">{error}</p>}
    <dialog ref={dialog} aria-labelledby={`close-chat-title-${match.id}`} onCancel={e => { if (busy) e.preventDefault(); else setAction(null); }} onClose={() => setAction(null)} className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
      <h2 id={`close-chat-title-${match.id}`} className="text-lg font-semibold text-forest">{action === 'cancel' ? cancelLabel : s.closeChat}</h2>
      <p className="mt-2 text-sm font-medium">{match.counterpartyName} · {match.route}</p>
      <p className="mt-3 text-sm text-muted">{action === 'cancel' ? s.cancelHelp : s.closeHelp}</p>
      {action === 'close' && ongoing && <p className="mt-2 text-sm font-medium text-forest">{s.bookingStays}</p>}
      {action === 'cancel' && <>
        <label className="mt-4 block text-sm font-medium">{s.reason}<select className="field mt-1" value={reason} onChange={e => setReason(e.target.value as CancellationReason)} disabled={busy}>
          {(['found_someone_else', 'no_longer_needed', 'plans_changed', 'other'] as const).map(value => <option key={value} value={value}>{s[value]}</option>)}
        </select></label>
        {cancel === 'collection_correction' && <div className="mt-3 rounded-xl bg-warn-bg p-3 text-sm">
          <p>{s.correctionHelp}</p><label className="mt-3 flex items-start gap-2 font-medium"><input className="mt-1 h-4 w-4 shrink-0" type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />{s.confirmCorrection}</label>
        </div>}
      </>}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" disabled={busy || (action === 'cancel' && (!cancel || (cancel === 'collection_correction' && !confirmed)))} className="btn-primary min-h-11 text-sm" onClick={() => void save(action === 'cancel' ? 'cancel' : 'close')}>{action === 'cancel' ? cancelLabel : s.closeChat}</button>
        <button type="button" disabled={busy} className="btn-ghost min-h-11 text-sm" onClick={() => setAction(null)}>{s.back}</button>
      </div>
    </dialog>
  </div>;
}
