import { useState, useEffect } from 'react';
import { History, Search, RefreshCw, X } from 'lucide-react';
import { C } from '../theme';
import { api } from '../services/api';
import Skeleton, { SkeletonStyles } from '../components/Skeleton';
import ChangeList from '../components/ChangeList';
import { groupByDay } from '../changeDays';
import { useLiveRefresh } from '../liveRefresh';
import {
  ACTIVITY_LIMIT, NO_FILTERS, ROLE_FILTERS, STATUS_FILTERS, activityParams, hasFilters,
} from '../activityFilters';

const shadow   = '0 1px 6px rgba(26,26,46,0.06), 0 0 1px rgba(26,26,46,0.04)';
const baseCard = { backgroundColor: C.surface, borderRadius: 24, boxShadow: shadow, overflow: 'hidden' };
const control  = {
  height: 38, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.borderLight}`,
  backgroundColor: C.surface, color: C.text, fontSize: 13, fontFamily: 'inherit',
};
const smallLabel = { fontSize: 11, fontWeight: 700, color: C.textTertiary, marginBottom: 4, display: 'block' };

/*
  The activity log (audit trail), newest first. Admin only. It records what
  people do everywhere in RiceFlow: sign-ins (and failed ones), account changes,
  the validator's corrections with old and new values, and the farmers' actions
  in the app. The server filters it, and no one can edit or delete an entry.
*/
export default function ChangeLog() {
  const [rows, setRows]       = useState([]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [asked, setAsked]     = useState(NO_FILTERS);   // the filters after typing pauses
  const [reload, setReload]   = useState(0);

  // Typing in the search box waits a moment so each key press isn't a request
  useEffect(() => {
    const t = setTimeout(() => setAsked(filters), 300);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(() => {
    let alive = true;
    api.changes(activityParams(asked))
      .then(data => { if (alive) { setRows(Array.isArray(data) ? data : []); setError(''); } })
      .catch(err => alive && setError(err?.message || 'Could not load the activity log.'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [asked, reload]);

  useEffect(() => {
    api.activityModules().then(m => setModules(Array.isArray(m) ? m : [])).catch(() => {});
  }, []);

  // New activity shows up on its own while the page is open (no skeleton flash)
  useLiveRefresh(() => setReload(n => n + 1));

  const setFilter = (key, value) => {
    setLoading(true);
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setLoading(true);
    setFilters(NO_FILTERS);
  };

  const refresh = () => {
    api.invalidate();
    setLoading(true);
    setError('');
    setReload(n => n + 1);
  };

  return (
    <div style={{ padding: '32px 40px', display: 'flex', flexDirection: 'column', gap: 20, backgroundColor: C.background, minHeight: '100%' }}>
      <SkeletonStyles />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.6px', color: C.text }}>Activity Log</h1>
          <p style={{ fontSize: 13, color: C.textTertiary, marginTop: 4, maxWidth: 640, lineHeight: '19px' }}>
            What people do in RiceFlow, on this website and in the farmers' app: who, what, when, and whether it worked.
            Entries can't be edited or deleted. New activity appears on its own every 15 seconds.
          </p>
        </div>
        <button onClick={refresh} disabled={loading}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            backgroundColor: C.surface, color: C.textSecondary,
            border: `1px solid ${C.borderLight}`, borderRadius: 10,
            padding: '9px 14px', fontSize: 13, fontWeight: 600,
            cursor: loading ? 'default' : 'pointer', fontFamily: 'inherit',
          }}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* Who, and the search */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 4, padding: 4, backgroundColor: C.surfaceAlt, borderRadius: 10 }}>
          {ROLE_FILTERS.map(f => {
            const on = filters.role === f.value;
            return (
              <button key={f.value} onClick={() => setFilter('role', f.value)}
                style={{
                  padding: '7px 14px', fontSize: 12, fontWeight: 600, border: 'none', borderRadius: 7,
                  color: on ? C.text : C.textTertiary, backgroundColor: on ? C.surface : 'transparent',
                  boxShadow: on ? '0 1px 3px rgba(26,26,46,0.08)' : 'none',
                  cursor: 'pointer', fontFamily: 'inherit',
                }}>
                {f.label}
              </button>
            );
          })}
        </div>
        <div style={{ flex: 1, minWidth: 240, display: 'flex', alignItems: 'center', gap: 8, ...baseCard, padding: '0 12px', height: 38 }}>
          <Search size={14} color={C.textTertiary} />
          <input value={filters.q} onChange={e => setFilter('q', e.target.value)}
            placeholder="Search name, action, farm, variety…" aria-label="Search the activity log"
            style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, fontFamily: 'inherit', backgroundColor: 'transparent', color: C.text }} />
        </div>
      </div>

      {/* Where, result, and when */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label>
          <span style={smallLabel}>Module</span>
          <select value={filters.module} onChange={e => setFilter('module', e.target.value)} style={{ ...control, minWidth: 160 }}>
            <option value="">All modules</option>
            {modules.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label>
          <span style={smallLabel}>Result</span>
          <select value={filters.status} onChange={e => setFilter('status', e.target.value)} style={{ ...control, minWidth: 130 }}>
            {STATUS_FILTERS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label>
          <span style={smallLabel}>From</span>
          <input type="date" value={filters.date_from} onChange={e => setFilter('date_from', e.target.value)} style={control} />
        </label>
        <label>
          <span style={smallLabel}>To</span>
          <input type="date" value={filters.date_to} onChange={e => setFilter('date_to', e.target.value)} style={control} />
        </label>
        {hasFilters(filters) && (
          <button onClick={clearFilters}
            style={{
              ...control, display: 'flex', alignItems: 'center', gap: 6,
              color: C.textSecondary, fontWeight: 600, cursor: 'pointer',
            }}>
            <X size={14} />
            Clear filters
          </button>
        )}
      </div>

      <div style={baseCard}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${C.borderLight}`, display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={16} color={C.primary} />
          <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>Activity</span>
          {!loading && (
            <span style={{ fontSize: 12, color: C.textTertiary }}>
              · {rows.length}{rows.length >= ACTIVITY_LIMIT ? ` (the newest ${ACTIVITY_LIMIT})` : ''}
            </span>
          )}
        </div>
        {loading && (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} width="100%" height={18} radius={5} />)}
          </div>
        )}
        {!loading && error && (
          <div style={{ padding: '36px 24px', textAlign: 'center', color: C.error, fontSize: 13 }}>{error}</div>
        )}
        {!loading && !error && (rows.length === 0
          ? <ChangeList rows={[]} empty={hasFilters(asked) ? 'Nothing matches these filters.' : 'No activity recorded yet.'} />
          : groupByDay(rows).map(g => (
            <div key={g.label}>
              {/* One heading per day, so a busy day reads as one block */}
              <p style={{ padding: '12px 20px 6px', fontSize: 12, fontWeight: 700, color: C.textSecondary, backgroundColor: C.background }}>
                {g.label} <span style={{ fontWeight: 500 }}>· {g.rows.length}</span>
              </p>
              <ChangeList rows={g.rows} />
            </div>
          )))}
      </div>
    </div>
  );
}
