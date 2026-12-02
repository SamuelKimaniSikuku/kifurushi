"use client";

import Link from "next/link";
import { trackingCopy } from '@/lib/locales/tracking';
import { dashboardSection } from '@/lib/parcelTracking';
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Globe, Menu, Package, Plane, X } from "lucide-react";
import { useSession } from "@/lib/auth";
import { countUnreadChats, fetchIncomingChatActivity, type IncomingChatActivity } from "@/lib/chatNotifications";
import { CHAT_READ_CHANGED, CHAT_READ_PREFIX } from "@/lib/inbox";
import { ATTENTION_CHANGED } from "@/lib/attentionEvents";
import { useLang, useT, LANG_LABELS, LANG_FLAGS, type Lang } from "@/lib/i18n";

function LanguageSwitcher({ compact }: { compact?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <label
      className={`inline-flex items-center gap-1.5 ${compact ? "w-full" : ""}`}
    >
      <Globe size={16} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
      <span className="sr-only">Language / Langue / Lugha</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        className={`cursor-pointer rounded-lg border border-transparent bg-transparent py-1.5 pr-1 text-sm font-medium text-muted transition hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf ${
          compact ? "flex-1" : ""
        }`}
      >
        {(Object.keys(LANG_LABELS) as Lang[]).map((l) => (
          <option key={l} value={l}>
            {LANG_FLAGS[l]} {compact ? LANG_LABELS[l] : l.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
}

interface RoleItem {
  href: string;
  label: string;
  desc: string;
}

/** Desktop dropdown grouping the two things one role can do. */
function RoleMenu({
  label,
  Icon,
  items,
  pathname,
}: {
  label: string;
  Icon: typeof Plane;
  items: RoleItem[];
  pathname: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const active = items.some((i) => i.href === pathname);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); buttonRef.current?.focus(); }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={menuId}
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2 ${
          active || open ? "text-forest" : "text-ink hover:text-forest"
        }`}
      >
        <Icon size={16} strokeWidth={2} className="shrink-0 text-clay" aria-hidden />
        {label}
        <ChevronDown
          size={14}
          strokeWidth={2.5}
          className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open && (
        <div id={menuId} className="absolute left-0 top-full z-50 mt-2 w-[19rem] rounded-2xl border border-line bg-white p-2 shadow-xl">
          {items.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              aria-current={pathname === i.href ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={`block rounded-xl px-3 py-2.5 transition hover:bg-sand ${
                pathname === i.href ? "bg-sand" : ""
              }`}
            >
              <div className="text-sm font-semibold text-ink">{i.label}</div>
              <div className="mt-0.5 text-xs leading-snug text-muted">{i.desc}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const t = useT();
  const userId = session?.userId;
  const {lang}=useLang();
  const trackingText=trackingCopy[lang];
  const [dashboardTab,setDashboardTab]=useState('overview');
  useEffect(()=>{const sync=()=>setDashboardTab(dashboardSection(window.location.hash));sync();window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync);},[pathname]);
  const accountLinks=[{href:'/dashboard#overview',label:trackingText.overview,section:'overview'},{href:'/dashboard#deliveries',label:trackingText.chats,section:'deliveries'},{href:'/dashboard#tracking',label:trackingText.tracking,section:'tracking'}];

  // The dashboard badge represents unread conversations, just like the inbox.
  useEffect(() => {
    setUnreadChats(0);
    if (!userId) return;
    let live = true;
    let request = 0;
    let activity: IncomingChatActivity = {};
    const recount = () => { if (live) setUnreadChats(countUnreadChats(activity)); };
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const current = ++request;
      try {
        const incoming = await fetchIncomingChatActivity(userId);
        if (live && current === request) { activity = incoming; recount(); }
      } catch { /* Retain the last successful snapshot on a temporary failure. */ }
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith(CHAT_READ_PREFIX)) recount();
    };
    void load();
    const timer = setInterval(load, 30000);
    window.addEventListener(CHAT_READ_CHANGED, recount);
    window.addEventListener("storage", onStorage);
    window.addEventListener(ATTENTION_CHANGED, load);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener(CHAT_READ_CHANGED, recount);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(ATTENTION_CHANGED, load);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [userId, pathname]);

  // Grouped by object, not by role: everything about trips in one menu,
  // everything about parcels in the other. Each item carries a first-person
  // role hint, so nobody has to know our vocabulary before opening a menu —
  // and no menu is ever a dead end for either side. The old role-first
  // grouping left a sender who opened "I'm travelling" with nothing.
  const trips: RoleItem[] = [
    { href: "/post/trip", label: t.roles.postTrip, desc: t.roles.postTripDesc },
    {
      href: "/trips",
      label: t.roles.findTraveller,
      desc: t.roles.findTravellerDesc,
    },
  ];
  const parcels: RoleItem[] = [
    {
      href: "/post/parcel",
      label: t.roles.postParcel,
      desc: t.roles.postParcelDesc,
    },
    {
      href: "/parcels",
      label: t.roles.browseParcels,
      desc: t.roles.browseParcelsDesc,
    },
  ];
  const plainLinks = [
    { href: "/pricing", label: t.nav.pricing },
    { href: "/verify", label: t.nav.getVerified },
    { href: "/safety", label: t.nav.trustSafety },
  ];

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) { setOpen(false); mobileButton.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-xl font-display text-xl font-bold tracking-tight text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2"
        >
          <span
            aria-hidden
            className="grid h-9 w-9 place-items-center rounded-xl bg-forest text-white"
          >
            <Package size={20} strokeWidth={2} />
          </span>
          <span>
            Kifurushi<span className="text-clay">.</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-5 xl:flex">
          <RoleMenu
            label={t.roles.tripsMenu}
            Icon={Plane}
            items={trips}
            pathname={pathname}
          />
          <RoleMenu
            label={t.roles.parcelsMenu}
            Icon={Package}
            items={parcels}
            pathname={pathname}
          />
          <span aria-hidden className="h-5 w-px bg-line" />
          {(session ? accountLinks.slice(1) : plainLinks).map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={`whitespace-nowrap rounded-md text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2 ${
                pathname === l.href
                  ? "text-forest underline decoration-clay decoration-2 underline-offset-8"
                  : "text-muted hover:text-forest"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 xl:flex">
          <LanguageSwitcher />
          {session ? (
            <Link href="/dashboard#overview" title={unreadChats > 0 ? t.nav.unreadChats(unreadChats) : undefined} className="btn-primary relative whitespace-nowrap">
              {t.nav.dashboard}
              {unreadChats > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-clay px-1 text-[11px] font-bold text-white ring-2 ring-white">
                  {unreadChats > 9 ? "9+" : unreadChats}
                  <span className="sr-only"> {t.nav.unreadChats(unreadChats)}</span>
                </span>
              )}
            </Link>
          ) : (
            <Link href="/auth?mode=signin" className="btn-primary whitespace-nowrap">
              {t.nav.signIn}
            </Link>
          )}
        </div>

        <button
          ref={mobileButton}
          type="button"
          className="grid h-11 w-11 place-items-center rounded-xl border border-line-strong bg-white text-forest transition-all hover:border-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2 active:scale-[0.98] xl:hidden"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
        >
          {open ? (
            <X size={20} strokeWidth={2} aria-hidden />
          ) : (
            <Menu size={20} strokeWidth={2} aria-hidden />
          )}
        </button>
      </div>

      {session&&<nav aria-label={trackingText.overview} className="grid grid-cols-3 border-t border-line bg-white px-2 xl:hidden">{accountLinks.map(l=><Link key={l.section} href={l.href} aria-current={pathname==='/dashboard'&&dashboardTab===l.section?'page':undefined} className={`flex min-h-11 items-center justify-center gap-1 border-b-2 px-1 text-center text-xs font-semibold ${pathname==='/dashboard'&&dashboardTab===l.section?'border-forest text-forest':'border-transparent text-muted'}`}>{l.label}{l.section==='deliveries'&&unreadChats>0&&<span className="rounded-full bg-clay px-1.5 text-[10px] text-white">{unreadChats>9?'9+':unreadChats}</span>}</Link>)}</nav>}

      <nav
        id="mobile-nav"
        onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setOpen(false); }}
        className={`border-t bg-white transition-[max-height,opacity,visibility] duration-300 ease-out xl:hidden ${
          open
            ? "visible max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain border-line opacity-100"
            : "invisible max-h-0 overflow-hidden border-transparent opacity-0"
        }`}
      >
        <div className="px-4 py-3">
          {[
            { label: t.roles.tripsMenu, Icon: Plane, items: trips },
            { label: t.roles.parcelsMenu, Icon: Package, items: parcels },
          ].map((group) => (
            <div key={group.label} className="mb-3">
              <div className="flex items-center gap-1.5 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-forest">
                <group.Icon size={14} strokeWidth={2} className="text-clay" aria-hidden />
                {group.label}
              </div>
              {group.items.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  aria-current={pathname === i.href ? "page" : undefined}
                  className={`block rounded-lg px-3 py-2.5 transition ${
                    pathname === i.href
                      ? "bg-sand text-forest"
                      : "text-ink hover:bg-sand"
                  }`}
                >
                  <div className="text-sm font-semibold">{i.label}</div>
                  <div className="mt-0.5 text-xs text-muted">{i.desc}</div>
                </Link>
              ))}
            </div>
          ))}

          <div className="my-2 border-t border-line" />
          {plainLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={`block rounded-lg px-3 py-3 text-sm font-medium transition ${
                pathname === l.href
                  ? "bg-sand text-forest"
                  : "text-muted hover:bg-sand hover:text-forest"
              }`}
            >
              {l.label}
            </Link>
          ))}
          <div className="my-3 border-t border-line" />
          <div className="px-3 py-1.5">
            <LanguageSwitcher compact />
          </div>
          <Link
            href={session ? (unreadChats > 0 ? "/dashboard#unread" : "/dashboard") : "/auth?mode=signin"}
            title={session && unreadChats > 0 ? t.nav.unreadChats(unreadChats) : undefined}
            className="btn-primary w-full"
          >
            {session ? t.nav.dashboard : t.nav.signIn}
            {session && unreadChats > 0 && (
              <span className="ml-1.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-clay px-1 text-[11px] font-bold text-white">
                {unreadChats > 9 ? "9+" : unreadChats}
                <span className="sr-only"> {t.nav.unreadChats(unreadChats)}</span>
              </span>
            )}
          </Link>
        </div>
      </nav>
    </header>
  );
}
