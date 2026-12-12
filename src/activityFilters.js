/* The Activity Log page's filters, turned into the query the server reads
   (GET /api/activity/changes/). Empty filters are left out by the API client. */

export const ACTIVITY_LIMIT = 500;

export const ROLE_FILTERS = [
  { value: '',          label: 'Everyone'  },
  { value: 'admin',     label: 'Admin'     },
  { value: 'validator', label: 'Validator' },
  { value: 'farmer',    label: 'Farmer'    },
];

export const STATUS_FILTERS = [
  { value: '',        label: 'Any result' },
  { value: 'success', label: 'Worked'     },
  { value: 'failed',  label: 'Failed'     },
];

export const NO_FILTERS = { q: '', role: '', module: '', status: '', date_from: '', date_to: '' };

export function activityParams(filters) {
  const f = { ...NO_FILTERS, ...filters };
  // A "to" date before the "from" date would match nothing: read it the other way round
  let { date_from, date_to } = f;
  if (date_from && date_to && date_to < date_from) [date_from, date_to] = [date_to, date_from];
  return {
    q: f.q.trim(), role: f.role, module: f.module, status: f.status,
    date_from, date_to, limit: ACTIVITY_LIMIT,
  };
}

export function hasFilters(filters) {
  return Object.entries({ ...NO_FILTERS, ...filters }).some(([, v]) => String(v).trim() !== '');
}
