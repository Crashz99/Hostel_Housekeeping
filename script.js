/* ============================================================
   BLUE DOOR HOSTEL — Housekeeping Dashboard
   script.js  |  Room data, rendering, interactivity, persistence
   ============================================================ */

'use strict';

// ── CONSTANTS ──────────────────────────────────────────────────
const STORAGE_KEY   = 'bluedoor_rooms_v1';
const STATUS_CYCLE  = ['dirty', 'cleaning', 'clean'];   // Red → Yellow → Green
const STATUS_LABELS = { dirty: 'Dirty', cleaning: 'Cleaning', clean: 'Clean' };
const NEXT_STATUS   = { dirty: 'cleaning', cleaning: 'clean', clean: 'dirty' };
const BTN_LABELS    = { dirty: '→ Start Cleaning', cleaning: '→ Mark Ready', clean: '→ Mark Dirty' };
const STAFF_MEMBERS = ['Amina', 'Leo', 'Ravi', 'Nina'];

const ROOM_NUMBERS = [
  '101','102','103','104',
  '201','202','203','204',
  '301','302','303','304'
];

// ── DEFAULT ROOM DATA ──────────────────────────────────────────
/**
 * Each room object:
 *   { id: string, number: string, status: 'dirty'|'cleaning'|'clean', maintenance: boolean }
 */
function createDefaultRooms() {
  return ROOM_NUMBERS.map((num, i) => ({
    id:          `room-${num}`,
    number:      num,
    status:      STATUS_CYCLE[i % STATUS_CYCLE.length],   // spread initial states
    maintenance: false,
    assignee:    STAFF_MEMBERS[i % STAFF_MEMBERS.length],
    note:        '',
    updatedAt:   null,
  }));
}

// ── LOCAL STORAGE ──────────────────────────────────────────────
function loadRooms() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Validate: must be array of correct length with expected ids
      if (Array.isArray(parsed) && parsed.length === ROOM_NUMBERS.length) {
        return parsed.map((room, i) => ({
          id: room.id,
          number: room.number,
          status: STATUS_CYCLE.includes(room.status) ? room.status : 'dirty',
          maintenance: Boolean(room.maintenance),
          assignee: typeof room.assignee === 'string' && room.assignee ? room.assignee : STAFF_MEMBERS[i % STAFF_MEMBERS.length],
          note: typeof room.note === 'string' ? room.note : '',
          updatedAt: typeof room.updatedAt === 'string' ? room.updatedAt : null,
        }));
      }
    }
  } catch (e) {
    console.warn('Could not load saved room data; using defaults.', e);
  }
  return createDefaultRooms();
}

function saveRooms() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
  } catch (e) {
    console.warn('Could not save room data.', e);
  }
}

// ── STATE ──────────────────────────────────────────────────────
let rooms = loadRooms();
let searchQuery = '';
let statusFilter = 'all';
let maintenanceOnly = false;

// ── DOM REFERENCES ─────────────────────────────────────────────
const grid        = document.getElementById('room-grid');
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
const noResults   = document.getElementById('no-results');
const btnResetAll = document.getElementById('btn-reset-all');
const statusFilterSelect = document.getElementById('status-filter');
const maintenanceOnlyInput = document.getElementById('maintenance-only');
const btnExport = document.getElementById('btn-export');
const btnImport = document.getElementById('btn-import');
const importFile = document.getElementById('import-file');
const footerTime  = document.getElementById('footer-time');
const completionRateEl = document.getElementById('completion-rate');
const cleanedTodayEl = document.getElementById('cleaned-today');
const busiestStaffEl = document.getElementById('busiest-staff');

// Status counter elements
const counters = {
  clean:       document.getElementById('count-clean'),
  cleaning:    document.getElementById('count-cleaning'),
  dirty:       document.getElementById('count-dirty'),
  maintenance: document.getElementById('count-maintenance'),
};

// ── RENDER ─────────────────────────────────────────────────────
/**
 * Render all room cards to the DOM using rooms array.
 * Uses .map() to build HTML strings, then sets innerHTML once.
 */
function renderGrid() {
  const html = rooms.map(room => buildCardHTML(room)).join('');
  grid.innerHTML = html;
  attachCardEvents();
  applyFilter();
  updateStatusBar();
}

/**
 * Build the HTML string for a single room card.
 */
function buildCardHTML(room) {
  const maintenanceClass = room.maintenance ? 'has-maintenance' : '';
  const maintenanceChecked = room.maintenance ? 'checked' : '';
  const assigneeOptions = STAFF_MEMBERS.map(name =>
    `<option value="${name}" ${name === room.assignee ? 'selected' : ''}>${name}</option>`
  ).join('');

  return `
    <article
      class="room-card status-${room.status} ${maintenanceClass}"
      id="${room.id}"
      role="listitem"
      aria-label="Room ${room.number}, status: ${STATUS_LABELS[room.status]}"
    >
      <div class="card-header">
        <div>
          <span class="room-number">${room.number}</span>
          <span class="room-number-label">Room No.</span>
        </div>

        <label class="maintenance-toggle" title="Toggle maintenance flag">
          <input
            type="checkbox"
            class="maintenance-checkbox"
            data-room-id="${room.id}"
            ${maintenanceChecked}
            aria-label="Maintenance flag for room ${room.number}"
          />
          <span class="maintenance-icon">🔧</span>
          <span class="maintenance-toggle-label">Repair<br>needed</span>
        </label>
      </div>

      <span class="status-badge">${STATUS_LABELS[room.status]}</span>

      <label class="field-label" for="assignee-${room.id}">Assigned staff</label>
      <select class="card-select assignee-select" id="assignee-${room.id}" data-room-id="${room.id}">
        ${assigneeOptions}
      </select>

      <label class="field-label" for="note-${room.id}">Housekeeping note</label>
      <textarea
        class="card-note"
        id="note-${room.id}"
        data-room-id="${room.id}"
        rows="2"
        placeholder="ex: towels replaced, stain check pending"
      >${escapeHTML(room.note)}</textarea>

      <span class="last-updated">Updated: ${formatUpdatedAt(room.updatedAt)}</span>

      <button
        class="btn-update"
        data-room-id="${room.id}"
        aria-label="Update status of room ${room.number}"
      >${BTN_LABELS[room.status]}</button>
    </article>
  `;
}

function escapeHTML(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// ── EVENT WIRING ───────────────────────────────────────────────
/**
 * Attach delegated click/change events to newly rendered cards.
 * Called once per render (cards are replaced each render).
 */
function attachCardEvents() {
  // Cycle status on Update button click
  grid.querySelectorAll('.btn-update').forEach(btn => {
    btn.addEventListener('click', () => {
      const roomId = btn.dataset.roomId;
      cycleStatus(roomId);
    });
  });

  // Toggle maintenance on checkbox change
  grid.querySelectorAll('.maintenance-checkbox').forEach(cb => {
    cb.addEventListener('change', () => {
      const roomId = cb.dataset.roomId;
      toggleMaintenance(roomId, cb.checked);
    });
  });

  grid.querySelectorAll('.assignee-select').forEach(select => {
    select.addEventListener('change', () => {
      const roomId = select.dataset.roomId;
      updateAssignee(roomId, select.value);
    });
  });

  grid.querySelectorAll('.card-note').forEach(noteField => {
    noteField.addEventListener('change', () => {
      const roomId = noteField.dataset.roomId;
      updateNote(roomId, noteField.value);
    });
  });
}

// ── ROOM MUTATION ──────────────────────────────────────────────
/**
 * Cycle the room's status: dirty → cleaning → clean → dirty
 */
function cycleStatus(roomId) {
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.status = NEXT_STATUS[room.status];
  room.updatedAt = new Date().toISOString();
  saveRooms();

  // Update the existing card in-place (no full re-render = no flicker)
  updateCardDOM(room);
  updateStatusBar();
  updateAnalytics();
}

/**
 * Toggle the maintenance flag on a room.
 */
function toggleMaintenance(roomId, checked) {
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.maintenance = checked;
  room.updatedAt = new Date().toISOString();
  saveRooms();

  // Update card classes for maintenance styling
  const card = document.getElementById(roomId);
  if (card) {
    card.classList.toggle('has-maintenance', checked);
  }
  updateStatusBar();
  updateAnalytics();
}

function updateAssignee(roomId, assignee) {
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;
  room.assignee = assignee;
  room.updatedAt = new Date().toISOString();
  saveRooms();
  updateAnalytics();
}

function updateNote(roomId, note) {
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;
  room.note = note.trim();
  room.updatedAt = new Date().toISOString();
  saveRooms();
  updateCardDOM(room);
  updateAnalytics();
}

/**
 * Update a single card's DOM to reflect current room state.
 * Avoids full re-render to keep animations/transitions smooth.
 */
function updateCardDOM(room) {
  const card = document.getElementById(room.id);
  if (!card) return;

  // Update card status classes
  STATUS_CYCLE.forEach(s => card.classList.remove(`status-${s}`));
  card.classList.add(`status-${room.status}`);

  // Update badge text
  const badge = card.querySelector('.status-badge');
  if (badge) badge.textContent = STATUS_LABELS[room.status];

  // Update button label
  const btn = card.querySelector('.btn-update');
  if (btn) btn.textContent = BTN_LABELS[room.status];

  const timestamp = card.querySelector('.last-updated');
  if (timestamp) timestamp.textContent = `Updated: ${formatUpdatedAt(room.updatedAt)}`;

  // Update aria-label
  card.setAttribute('aria-label', `Room ${room.number}, status: ${STATUS_LABELS[room.status]}`);

  // Flash animation on status change
  card.classList.remove('flash');
  void card.offsetWidth; // reflow trigger
  card.classList.add('flash');
}

function formatUpdatedAt(updatedAt) {
  if (!updatedAt) return 'never';
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return 'never';
  return date.toLocaleString();
}

// ── STATUS BAR ─────────────────────────────────────────────────
/**
 * Count rooms by status and update header chips.
 */
function updateStatusBar() {
  const counts = { clean: 0, cleaning: 0, dirty: 0, maintenance: 0 };

  rooms.forEach(room => {
    if (counts[room.status] !== undefined) counts[room.status]++;
    if (room.maintenance) counts.maintenance++;
  });

  Object.entries(counters).forEach(([key, el]) => {
    if (el) el.textContent = counts[key];
  });
}

function updateAnalytics() {
  const cleanCount = rooms.filter(room => room.status === 'clean').length;
  const completion = Math.round((cleanCount / rooms.length) * 100);
  completionRateEl.textContent = `${completion}%`;

  const today = new Date().toDateString();
  const cleanedToday = rooms.filter(room => {
    if (room.status !== 'clean' || !room.updatedAt) return false;
    return new Date(room.updatedAt).toDateString() === today;
  }).length;
  cleanedTodayEl.textContent = String(cleanedToday);

  const staffLoad = STAFF_MEMBERS.reduce((acc, staff) => ({ ...acc, [staff]: 0 }), {});
  rooms.forEach(room => {
    if (staffLoad[room.assignee] !== undefined && room.status !== 'clean') {
      staffLoad[room.assignee] += 1;
    }
  });
  const busiest = Object.entries(staffLoad).sort((a, b) => b[1] - a[1])[0];
  busiestStaffEl.textContent = busiest && busiest[1] > 0 ? `${busiest[0]} (${busiest[1]})` : 'All clear';
}

// ── SEARCH / FILTER ────────────────────────────────────────────
/**
 * Filter cards by room number substring match.
 * Toggles .hidden class — no re-render required.
 */
function applyFilter() {
  const query = searchQuery.trim().toLowerCase();
  let visibleCount = 0;

  rooms.forEach(room => {
    const card = document.getElementById(room.id);
    if (!card) return;

    const matchesQuery = room.number.toLowerCase().includes(query);
    const matchesStatus = statusFilter === 'all' ? true : room.status === statusFilter;
    const matchesMaintenance = maintenanceOnly ? room.maintenance : true;
    const matches = matchesQuery && matchesStatus && matchesMaintenance;
    card.classList.toggle('hidden', !matches);
    if (matches) visibleCount++;
  });

  noResults.hidden = visibleCount > 0;
}

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  searchClear.hidden = searchQuery.length === 0;
  applyFilter();
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  searchClear.hidden = true;
  searchInput.focus();
  applyFilter();
});

statusFilterSelect.addEventListener('change', () => {
  statusFilter = statusFilterSelect.value;
  applyFilter();
});

maintenanceOnlyInput.addEventListener('change', () => {
  maintenanceOnly = maintenanceOnlyInput.checked;
  applyFilter();
});

btnExport.addEventListener('click', () => {
  const payload = {
    exportedAt: new Date().toISOString(),
    roomCount: rooms.length,
    rooms,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `housekeeping-report-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

btnImport.addEventListener('click', () => {
  importFile.click();
});

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.rooms)) throw new Error('Invalid file format');
    if (parsed.rooms.length !== ROOM_NUMBERS.length) throw new Error('Room count mismatch');
    rooms = parsed.rooms.map((room, i) => ({
      id: `room-${ROOM_NUMBERS[i]}`,
      number: ROOM_NUMBERS[i],
      status: STATUS_CYCLE.includes(room.status) ? room.status : 'dirty',
      maintenance: Boolean(room.maintenance),
      assignee: typeof room.assignee === 'string' ? room.assignee : STAFF_MEMBERS[i % STAFF_MEMBERS.length],
      note: typeof room.note === 'string' ? room.note : '',
      updatedAt: typeof room.updatedAt === 'string' ? room.updatedAt : null,
    }));
    saveRooms();
    renderGrid();
    updateAnalytics();
  } catch (error) {
    alert(`Import failed: ${error.message}`);
  } finally {
    importFile.value = '';
  }
});

// ── RESET ALL ──────────────────────────────────────────────────
btnResetAll.addEventListener('click', () => {
  if (!confirm('Reset all rooms to default statuses? This cannot be undone.')) return;
  rooms = createDefaultRooms();
  saveRooms();
  renderGrid();
  updateAnalytics();
});

// ── FOOTER CLOCK ───────────────────────────────────────────────
function updateClock() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  footerTime.textContent =
    `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ` +
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

updateClock();
setInterval(updateClock, 1000);

// ── FLASH KEYFRAME (injected via JS for simplicity) ────────────
const flashStyle = document.createElement('style');
flashStyle.textContent = `
  @keyframes flash {
    0%   { outline: 2px solid rgba(255,255,255,0); }
    30%  { outline: 2px solid rgba(255,255,255,0.35); }
    100% { outline: 2px solid rgba(255,255,255,0); }
  }
  .flash { animation: flash 0.45s ease; }
`;
document.head.appendChild(flashStyle);

// ── INIT ───────────────────────────────────────────────────────
renderGrid();
updateAnalytics();
