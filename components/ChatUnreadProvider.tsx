'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from '@/lib/auth';
import { fetchIncomingChatActivity, type IncomingChatActivity } from '@/lib/chatNotifications';
import { CHAT_READ_CHANGED, CHAT_READ_PREFIX, readChatMarker } from '@/lib/inbox';
import { ATTENTION_CHANGED } from '@/lib/attentionEvents';

const empty: ReadonlySet<string> = new Set();
const ChatUnreadContext = createContext<ReadonlySet<string>>(empty);
export const useUnreadChats = () => useContext(ChatUnreadContext);

/** One activity poll feeds the navigation and each parcel; the inbox owns read markers. */
export default function ChatUnreadProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession(), userId = session?.userId, pathname = usePathname();
  const [snapshot, setSnapshot] = useState<{ userId: string; unread: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    setSnapshot(null);
    if (!userId) return;
    let live = true, request = 0;
    let activity: IncomingChatActivity = {};
    const recount = () => {
      if (live) setSnapshot({ userId, unread: new Set(Object.entries(activity)
        .filter(([id, timestamp]) => timestamp > readChatMarker(id)).map(([id]) => id)) });
    };
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      const current = ++request;
      try {
        const incoming = await fetchIncomingChatActivity(userId);
        if (live && current === request) { activity = incoming; recount(); }
      } catch { /* Retain the last successful snapshot on a temporary failure. */ }
    };
    const onStorage = (event: StorageEvent) => { if (!event.key || event.key.startsWith(CHAT_READ_PREFIX)) recount(); };
    void load();
    const timer = setInterval(load, 30000);
    window.addEventListener(CHAT_READ_CHANGED, recount);
    window.addEventListener('storage', onStorage);
    window.addEventListener(ATTENTION_CHANGED, load);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener(CHAT_READ_CHANGED, recount);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(ATTENTION_CHANGED, load);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [userId, pathname]);
  return <ChatUnreadContext.Provider value={snapshot && snapshot.userId === userId ? snapshot.unread : empty}>{children}</ChatUnreadContext.Provider>;
}
