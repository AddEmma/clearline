// ============================================================================
// VITARA REQUESTS <-> FEATUREHUB GOOGLE SHEETS SYNC BRIDGE (Pattern 1)
//
// Paste this file into your existing FeatureHub Google Spreadsheet:
//   Extensions -> Apps Script -> "+" (new script file) -> SyncBridge.gs
//
// Optional security:
//   Project Settings -> Script Properties -> add:
//     GOOGLE_SHEETS_WEBHOOK_SECRET = <same random string as .env.local>
//
// Deploy:
//   Deploy -> New deployment -> Web app
//     Execute as: Me
//     Who has access: Anyone (protected by GOOGLE_SHEETS_WEBHOOK_SECRET if set)
//   Copy the /exec URL into GOOGLE_SHEETS_WEBHOOK_URL inside .env.local.
// ============================================================================

const SYNC_LOCK_WAIT_MS = 20000;
const SYNC_MAX_CELL_CHARS = 45000;

const SYNC_TABLES = {
  Requests: [
    'id', 'request_code', 'title', 'problem', 'problem_statement', 'team',
    'department', 'requester_name', 'requester_id', 'source', 'status',
    'priority', 'roadmap_link', 'timing_type', 'timing_label', 'timing_end_date',
    'next_review_label', 'next_review_date', 'compliance_status', 'compliance_note',
    'compliance_screened_by', 'compliance_screened_at',
    'latest_update_summary', 'latest_update_at', 'proposed_solution', 'intended_users',
    'current_workaround', 'business_impact', 'desired_outcome', 'urgency',
    'target_date', 'platform', 'constraints', 'open_questions',
    'conversation_id', 'submission_token', 'dev_stage', 'released_at', 'release_note',
    'displaced_by_id', 'request_type', 'request_details_json',
    'created_at', 'submitted_at',
    'updated_at', 'is_demo'
  ],
  Update_History: [
    'id', 'request_id', 'editor_name', 'editor_role', 'action_type',
    'changes_json', 'reason', 'created_at'
  ],
  Notifications: [
    'id', 'request_id', 'recipient_id', 'title', 'message', 'is_read', 'created_at'
  ]
};

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    syncAssertSecret_(params.secret);
    const action = String(params.action || 'pull_all');

    if (action === 'ping') {
      return syncJson_({ ok: true, service: 'Vitara Requests SyncBridge', timestamp: new Date().toISOString() });
    }

    if (action === 'pull_all') {
      return syncJson_({
        ok: true,
        requests: syncReadAll_('Requests'),
        updates: syncReadAll_('Update_History'),
        notifications: syncReadAll_('Notifications')
      });
    }

    return syncJson_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return syncJson_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);
    syncAssertSecret_(payload.secret);

    const action = String(payload.action || '');
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(SYNC_LOCK_WAIT_MS)) {
      return syncJson_({ ok: false, error: 'Spreadsheet sync is busy. Please retry.' });
    }

    try {
      if (action === 'upsert_mutation') {
        if (payload.request) {
          syncUpsertByKey_('Requests', payload.request, ['id', 'request_code']);
        }
        if (Array.isArray(payload.updates) && payload.updates.length) {
          payload.updates.forEach(function (u) {
            syncUpsertByKey_('Update_History', u, ['id']);
          });
        }
        if (Array.isArray(payload.notifications) && payload.notifications.length) {
          payload.notifications.forEach(function (n) {
            syncUpsertByKey_('Notifications', n, ['id']);
          });
        }
        return syncJson_({ ok: true, action: 'upsert_mutation' });
      }

      if (action === 'push_all') {
        if (Array.isArray(payload.requests)) {
          syncReplaceTable_('Requests', payload.requests);
        }
        if (Array.isArray(payload.updates)) {
          syncReplaceTable_('Update_History', payload.updates);
        }
        if (Array.isArray(payload.notifications)) {
          syncReplaceTable_('Notifications', payload.notifications);
        }
        return syncJson_({
          ok: true,
          action: 'push_all',
          requests: (payload.requests || []).length,
          updates: (payload.updates || []).length,
          notifications: (payload.notifications || []).length
        });
      }

      return syncJson_({ ok: false, error: 'Unknown POST action: ' + action });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return syncJson_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

function syncAssertSecret_(provided) {
  const expected = PropertiesService.getScriptProperties().getProperty('GOOGLE_SHEETS_WEBHOOK_SECRET');
  if (!expected) return;
  if (String(provided || '').trim() !== String(expected).trim()) {
    throw new Error('Unauthorized webhook secret.');
  }
}

function syncJson_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function syncGetSheet_(name) {
  const requiredHeaders = SYNC_TABLES[name];
  if (!requiredHeaders) throw new Error('Unknown sync table: ' + name);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, requiredHeaders.length)
      .setBackground('#1e1b4b')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
    return sheet;
  }

  // Non-destructive header migration for existing FeatureHub sheets
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const missing = requiredHeaders.filter(function (h) { return existing.indexOf(h) === -1; });
  if (missing.length) {
    let lastUsed = existing.length;
    while (lastUsed > 0 && !existing[lastUsed - 1]) lastUsed--;
    sheet.getRange(1, lastUsed + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function syncHeaders_(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
}

function syncReadAll_(name) {
  const sheet = syncGetSheet_(name);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(String);
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every(function (v) { return v === '' || v === null; })) continue;
    const obj = {};
    headers.forEach(function (h, j) {
      if (!h) return;
      const v = row[j];
      obj[h] = v instanceof Date ? v.toISOString() : v;
    });
    out.push(obj);
  }
  return out;
}

function syncToCell_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date || typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (s.length > SYNC_MAX_CELL_CHARS) {
    return "'" + s.slice(0, SYNC_MAX_CELL_CHARS);
  }
  // Leading apostrophe prevents Sheets from evaluating formulas (=, +, -, @)
  return s ? "'" + s : '';
}

function syncUpsertByKey_(name, obj, keyCols) {
  const sheet = syncGetSheet_(name);
  const headers = syncHeaders_(sheet);
  const lastRow = sheet.getLastRow();

  const rowValues = headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(obj, h) ? syncToCell_(obj[h]) : '';
  });

  if (lastRow >= 2) {
    const data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (let i = 0; i < data.length; i++) {
      for (let k = 0; k < keyCols.length; k++) {
        const colIdx = headers.indexOf(keyCols[k]);
        if (colIdx === -1) continue;
        const incomingVal = String(obj[keyCols[k]] === undefined || obj[keyCols[k]] === null ? '' : obj[keyCols[k]]).trim();
        const existingVal = String(data[i][colIdx] === undefined || data[i][colIdx] === null ? '' : data[i][colIdx]).trim();
        if (incomingVal && existingVal && incomingVal === existingVal) {
          sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowValues]);
          return;
        }
      }
    }
  }

  sheet.appendRow(rowValues);
}

function syncReplaceTable_(name, objs) {
  const sheet = syncGetSheet_(name);
  const headers = syncHeaders_(sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
  }
  if (!objs.length) return;
  const rows = objs.map(function (o) {
    return headers.map(function (h) {
      return Object.prototype.hasOwnProperty.call(o, h) ? syncToCell_(o[h]) : '';
    });
  });
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}
