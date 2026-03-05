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
        return parsed;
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

// ── DOM REFERENCES ─────────────────────────────────────────────
const grid        = document.getElementById('room-grid');
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
const noResults   = document.getElementById('no-results');
const btnResetAll = document.getElementById('btn-reset-all');
const footerTime  = document.getElementById('footer-time');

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

      <button
        class="btn-update"
        data-room-id="${room.id}"
        aria-label="Update status of room ${room.number}"
      >${BTN_LABELS[room.status]}</button>
    </article>
  `;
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
}

// ── ROOM MUTATION ──────────────────────────────────────────────
/**
 * Cycle the room's status: dirty → cleaning → clean → dirty
 */
function cycleStatus(roomId) {
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.status = NEXT_STATUS[room.status];
  saveRooms();

  // Update the existing card in-place (no full re-render = no flicker)
  updateCardDOM(room);
  updateStatusBar();
}

/**
 * Toggle the maintenance flag on a room.
 */
function toggleMaintenance(roomId, checked) {
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.maintenance = checked;
  saveRooms();

  // Update card classes for maintenance styling
  const card = document.getElementById(roomId);
  if (card) {
    card.classList.toggle('has-maintenance', checked);
  }
  updateStatusBar();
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

  // Update aria-label
  card.setAttribute('aria-label', `Room ${room.number}, status: ${STATUS_LABELS[room.status]}`);

  // Flash animation on status change
  card.classList.remove('flash');
  void card.offsetWidth; // reflow trigger
  card.classList.add('flash');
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

    const matches = room.number.toLowerCase().includes(query);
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

// ── RESET ALL ──────────────────────────────────────────────────
btnResetAll.addEventListener('click', () => {
  if (!confirm('Reset all rooms to default statuses? This cannot be undone.')) return;
  rooms = createDefaultRooms();
  saveRooms();
  renderGrid();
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
