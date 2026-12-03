'use client';

import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { appVersionCopy } from '@/lib/locales/appVersion';

const currentVersion = process.env.NEXT_PUBLIC_APP_VERSION;

export default function AppVersionNotice() {
  const { lang } = useLang(), s = appVersionCopy[lang];
  const [available, setAvailable] = useState(''), [dismissed, setDismissed] = useState('');
  const [confirm, setConfirm] = useState(false);
  const changedFields = useRef(new Set<HTMLElement>());
  const notice = useRef<HTMLElement>(null);
  const refreshButton = useRef<HTMLButtonElement>(null), keepButton = useRef<HTMLButtonElement>(null);
  const visible = !!available && available !== dismissed;

  useEffect(() => {
    if (!currentVersion || process.env.NODE_ENV !== 'production') return;
    let active = true, busy = false, lastCheck = 0;
    let controller: AbortController | null = null;
    const check = async () => {
      if (busy || document.visibilityState !== 'visible' || Date.now() - lastCheck < 60000) return;
      busy = true; lastCheck = Date.now();
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 10000);
      try {
        const response = await fetch('/api/app-version', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const { version } = await response.json();
        if (active && typeof version === 'string' && /^[a-f0-9]{40,64}$/.test(version)) {
          setAvailable(version !== currentVersion ? version : '');
        }
      } catch { /* Offline/version-check failures must never block normal use. */ }
      finally { clearTimeout(timeout); busy = false; }
    };
    const onEdit = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLElement && field.matches('main input:not([type="hidden"]), main textarea, main select, main [contenteditable="true"]')) changedFields.current.add(field);
    };
    void check();
    const timer = setInterval(check, 5 * 60000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    document.addEventListener('input', onEdit);
    document.addEventListener('change', onEdit);
    return () => {
      active = false; controller?.abort(); clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      document.removeEventListener('input', onEdit);
      document.removeEventListener('change', onEdit);
    };
  }, []);
  useEffect(() => { if (confirm) keepButton.current?.focus(); }, [confirm]);
  useEffect(() => {
    if (!visible || !notice.current) return;
    const element = notice.current;
    const measure = () => document.documentElement.style.setProperty('--app-version-notice-height', `${element.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    measure(); observer.observe(element);
    return () => { observer.disconnect(); document.documentElement.style.removeProperty('--app-version-notice-height'); };
  }, [visible]);

  if (!visible) return null;
  function refresh() {
    // Nothing reloads automatically. Ask before discarding visibly edited fields.
    const fields = [...changedFields.current].filter(field => field.isConnected);
    changedFields.current = new Set(fields);
    if (fields.some(field => field.getClientRects().length > 0)) setConfirm(true);
    else window.location.reload();
  }
  return <aside ref={notice} aria-label={s.title} className="app-version-notice relative z-40 border-b border-leaf/20 bg-success-bg text-forest">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
      <RefreshCw size={18} aria-hidden className="shrink-0" />
      <div className="min-w-0 flex-1" role="status"><p className="text-sm font-semibold">{s.title}</p><p className="text-xs">{confirm ? s.editing : s.hint}</p></div>
      {confirm ? <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary min-h-11 text-sm" ref={keepButton} onClick={() => { setConfirm(false); requestAnimationFrame(() => refreshButton.current?.focus()); }}>{s.keepEditing}</button>
        <button type="button" className="min-h-11 px-2 text-sm font-medium underline" onClick={() => window.location.reload()}>{s.discard}</button>
      </div> : <div className="flex gap-2">
        <button type="button" ref={refreshButton} className="btn-primary min-h-11 text-sm" onClick={refresh}>{s.refresh}</button>
        <button type="button" className="min-h-11 px-2 text-sm font-medium underline" onClick={() => setDismissed(available)}>{s.later}</button>
      </div>}
    </div>
  </aside>;
}
