import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell, UserPlus, PencilLine, AlertTriangle, CalendarClock, KeyRound,
  MailOpen, Mail, X,
} from 'lucide-react';
import { C } from '../theme';
import { api } from '../services/api';
import { startLiveRefresh } from '../liveRefresh';
import { timeAgo } from '../timeAgo';

/* The staff notices the server sends (GET /api/activity/notices/). Titles and
   bodies come from the server; the kind only picks the icon. */
const KIND_ICON = {
  new_farmer:       { Icon: UserPlus,      color: C.primary, bg: C.primaryLighter },
  staff_change:     { Icon: PencilLine,    color: C.info,    bg: C.infoLight },
  problem_reported: { Icon: AlertTriangle, color: C.error,   bg: C.errorLight },
  daily_attention:  { Icon: CalendarClock, color: C.warning, bg: C.warningLight },
  password_changed: { Icon: KeyRound,      color: C.ink,     bg: C.surfaceAlt },
};
const DEFAULT_ICON = { Icon: Bell, color: C.textSecondary, bg: C.surfaceAlt };

// eslint-disable-next-line react-refresh/only-export-components -- tested on its own
export function noticeIcon(kind) {
  return KIND_ICON[kind] ?? DEFAULT_ICON;
}

/*
  The bell in the sidebar. While the website is showing it asks the server for
  the unread count every 15 seconds (and as soon as the tab is shown again), so
  a new farmer, a reported problem or a validator's edit appears without a
  reload. Read and unread are saved on the server.
*/
export default function NotificationBell() {
  const [unread, setUnread]   = useState(0);
  const [open, setOpen]       = useState(false);
  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const latestId = useRef(null);
  const openRef  = useRef(false);

  const loadList = useCallback(() => {
    setError('');
    return api.notices()
      .then(rows => setItems(Array.isArray(rows) ? rows : []))
      .catch(err => setError(err?.message || 'Could not load the notifications.'));
  }, []);

  const poll = useCallback(() => {
    api.unreadCount()
      .then(({ unread: n, latest_id: id }) => {
        setUnread(n ?? 0);
        // Something new arrived while the panel is open: show it there too
        if (openRef.current && id !== latestId.current) loadList();
        latestId.current = id;
      })
      .catch(() => {});
  }, [loadList]);

  useEffect(() => {
    poll();
    return startLiveRefresh(poll, () => {});
  }, [poll]);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    openRef.current = next;
    if (next) {
      setLoading(true);
      loadList().finally(() => setLoading(false));
    }
  };

  const close = () => { setOpen(false); openRef.current = false; };

  const setRead = async (notice, read) => {
    setItems(prev => prev.map(n => (n.id === notice.id ? { ...n, read } : n)));
    setUnread(u => Math.max(0, u + (read ? -1 : 1)));
    try {
      await api.markNotice(notice.id, read);
    } catch {
      // Put it back the way the server has it
      setItems(prev => prev.map(n => (n.id === notice.id ? { ...n, read: !read } : n)));
      setUnread(u => Math.max(0, u + (read ? 1 : -1)));
    }
  };

  const markAll = async () => {
    setItems(prev => prev.map(n => ({ ...n, read: true })));
    setUnread(0);
    try { await api.markAllNotices(); } catch { poll(); loadList(); }
  };

  return (
    <>
      <button onClick={toggleOpen} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        style={{
          position: 'relative', width: 36, height: 36, borderRadius: 12, flexShrink: 0,
          border: `1px solid ${C.borderLight}`, backgroundColor: open ? C.sidebarHover : C.surface,
          display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
        }}>
        <Bell size={17} color={C.text} />
        {unread > 0 && (
          <span style={{
            position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, padding: '0 5px',
            borderRadius: 9, backgroundColor: C.error, color: '#fff', boxSizing: 'border-box',
            fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '2px solid #fff',
          }}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* A click anywhere outside the panel closes it */}
          <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 90 }} />
          <div role="dialog" aria-label="Notifications" style={{
            position: 'fixed', top: 16, left: 226, zIndex: 91, width: 390, maxHeight: 'calc(100vh - 32px)',
            backgroundColor: C.surface, borderRadius: 20, boxShadow: '0 24px 48px rgba(26,26,46,0.22)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
          }}>
            <div style={{ padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: `1px solid ${C.borderLight}` }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: C.text, flex: 1 }}>
                Notifications {unread > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: C.textTertiary }}>· {unread} unread</span>}
              </span>
              {unread > 0 && (
                <button onClick={markAll} style={{
                  background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 12, fontWeight: 700, color: C.primary,
                }}>
                  Mark all as read
                </button>
              )}
              <button onClick={close} aria-label="Close" style={{
                width: 28, height: 28, borderRadius: 8, border: 'none', backgroundColor: 'transparent',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <X size={15} color={C.textTertiary} />
              </button>
            </div>

            <div style={{ overflowY: 'auto' }}>
              {loading && <p style={{ padding: 24, fontSize: 13, color: C.textTertiary, textAlign: 'center' }}>Loading…</p>}
              {!loading && error && <p style={{ padding: 24, fontSize: 13, color: C.error, textAlign: 'center' }}>{error}</p>}
              {!loading && !error && items.length === 0 && (
                <p style={{ padding: '32px 24px', fontSize: 13, color: C.textSecondary, textAlign: 'center' }}>
                  No notifications in the last 30 days.
                </p>
              )}
              {!loading && !error && items.map(n => {
                const { Icon, color, bg } = noticeIcon(n.kind);
                const ReadIcon = n.read ? Mail : MailOpen;
                return (
                  <div key={n.id} style={{
                    display: 'flex', gap: 12, padding: '14px 18px',
                    borderBottom: `1px solid ${C.borderLight}`,
                    backgroundColor: n.read ? C.surface : '#F6FBF8',
                  }}>
                    <div style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: bg, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon size={16} color={color} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: n.read ? 600 : 800, color: C.text, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!n.read && <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: C.primary, flexShrink: 0 }} />}
                        {n.title}
                      </p>
                      <p style={{ fontSize: 12.5, color: C.textSecondary, marginTop: 3, lineHeight: '18px' }}>{n.body}</p>
                      <p title={new Date(n.created_at).toLocaleString()} style={{ fontSize: 11, color: C.textTertiary, marginTop: 5 }}>
                        {timeAgo(n.created_at)}
                      </p>
                    </div>
                    <button onClick={() => setRead(n, !n.read)}
                      title={n.read ? 'Mark as unread' : 'Mark as read'} aria-label={n.read ? 'Mark as unread' : 'Mark as read'}
                      style={{
                        width: 30, height: 30, borderRadius: 8, border: 'none', backgroundColor: 'transparent',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}>
                      <ReadIcon size={16} color={C.textTertiary} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
