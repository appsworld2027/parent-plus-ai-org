export function selectDue(rows, tenant, now, limit) {
  // Validate rows array
  if (!Array.isArray(rows) || rows.length > 1000) {
    throw new Error();
  }
  // Validate tenant
  if (typeof tenant !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(tenant)) {
    throw new Error();
  }
  // Validate now
  if (!Number.isSafeInteger(now) || now < 0) {
    throw new Error();
  }
  // Validate limit
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 100) {
    throw new Error();
  }

  // Validate all rows and collect selected tenant rows
  const selectedIds = new Map(); // id -> dueAt (to detect duplicates within selected tenant)
  const eligible = [];

  for (const row of rows) {
    // row must be non-null, non-array, object
    if (row === null || Array.isArray(row) || typeof row !== 'object') {
      throw new Error();
    }
    // row must have exactly own fields: id, tenant, state, dueAt
    const ownKeys = Object.keys(row);
    if (ownKeys.length !== 4 || !ownKeys.includes('id') || !ownKeys.includes('tenant') || !ownKeys.includes('state') || !ownKeys.includes('dueAt')) {
      throw new Error();
    }
    const { id, tenant: rowTenant, state, dueAt } = row;

    // row.id and row.tenant must match [A-Za-z0-9_-]{1,40}
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) {
      throw new Error();
    }
    if (typeof rowTenant !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(rowTenant)) {
      throw new Error();
    }
    // row.state must be 'pending' or 'completed'
    if (state !== 'pending' && state !== 'completed') {
      throw new Error();
    }
    // row.dueAt must be nonnegative safe integer
    if (!Number.isSafeInteger(dueAt) || dueAt < 0) {
      throw new Error();
    }

    // Check for duplicate ID within selected tenant (across all rows of that tenant)
    if (rowTenant === tenant) {
      if (selectedIds.has(id)) {
        throw new Error(); // duplicate within selected tenant
      }
      selectedIds.set(id, dueAt);
    }

    // Eligible: matches tenant, pending, dueAt <= now
    if (rowTenant === tenant && state === 'pending' && dueAt <= now) {
      eligible.push(row);
    }
  }

  // Sort eligible by dueAt ascending, then ID case-sensitive ASCII ascending
  eligible.sort((a, b) => {
    if (a.dueAt !== b.dueAt) {
      return a.dueAt - b.dueAt;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  // Map to IDs and truncate to limit
  const result = eligible.slice(0, limit).map(r => r.id);
  return result;
}
