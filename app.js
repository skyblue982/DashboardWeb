const SUPABASE_URL = "https://ubvvzjbtizerositmbbr.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVidnZ6amJ0aXplcm9zaXRtYmJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1MzU0OTYsImV4cCI6MjA5MTExMTQ5Nn0.Q9VqQLTA9Gk1qJK2cZgVzrjNZdmKyXRBhzZPrKVF8iU";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const ALL_OWNERS = "ทั้งหมด";
const ALL_YEARS = "ทั้งหมด";
const RENT_ITEM_NAME = "ค่าเช่า";
const MONTH_NAMES = [
  { value: "01", label: "มกราคม" },
  { value: "02", label: "กุมภาพันธ์" },
  { value: "03", label: "มีนาคม" },
  { value: "04", label: "เมษายน" },
  { value: "05", label: "พฤษภาคม" },
  { value: "06", label: "มิถุนายน" },
  { value: "07", label: "กรกฎาคม" },
  { value: "08", label: "สิงหาคม" },
  { value: "09", label: "กันยายน" },
  { value: "10", label: "ตุลาคม" },
  { value: "11", label: "พฤศจิกายน" },
  { value: "12", label: "ธันวาคม" }
];

const state = {
  owner: ALL_OWNERS,
  year: ALL_YEARS,
  viewMode: "average",
  monthFrom: "01",
  monthTo: "12",
  managementOwner: ALL_OWNERS,
  managementUsage: "all",
  roomTableSort: {
    key: "roomCode",
    direction: "asc"
  },
  owners: [],
  rooms: [],
  transactions: [],
  maintenanceRules: [],
  maintenanceAvailable: true,
  entryTab: "capital"
};

const ownerFilter = document.querySelector("#ownerFilter");
const yearFilter = document.querySelector("#yearFilter");
const viewModeToggle = document.querySelector("#viewModeToggle");
const monthFromFilter = document.querySelector("#monthFromFilter");
const monthToFilter = document.querySelector("#monthToFilter");

const roomOwnerSelect = document.querySelector("#roomOwnerSelect");

const entryTabs = document.querySelectorAll(".entry-tab");
const entryTabPanels = document.querySelectorAll(".entry-tab-panel");
const roomDeleteList = document.querySelector("#roomDeleteList");
const ownerDeleteList = document.querySelector("#ownerDeleteList");
const managementOwnerFilter = document.querySelector("#managementOwnerFilter");
const managementUsageFilter = document.querySelector("#managementUsageFilter");
const roomModal = document.querySelector("#roomModal");
const openRoomModalButton = document.querySelector("#openRoomModal");
const closeRoomModalButton = document.querySelector("#closeRoomModal");
const ownerModal = document.querySelector("#ownerModal");
const openOwnerModalButton = document.querySelector("#openOwnerModal");
const closeOwnerModalButton = document.querySelector("#closeOwnerModal");

function openRoomModal() {
  if (!roomModal) return;
  roomModal.hidden = false;
  document.body.style.overflow = "hidden";
  roomModal.querySelector('input[name="roomCode"]')?.focus();
}

function closeRoomModal() {
  if (!roomModal) return;
  roomModal.hidden = true;
  document.body.style.overflow = "";
}

function openOwnerModal() {
  if (!ownerModal) return;
  ownerModal.hidden = false;
  document.body.style.overflow = "hidden";
  ownerModal.querySelector('input[name="ownerName"]')?.focus();
}

function closeOwnerModal() {
  if (!ownerModal) return;
  ownerModal.hidden = true;
  document.body.style.overflow = "";
}

function formatCurrency(value) {
  return new Intl.NumberFormat("th-TH", {
    style: "decimal",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function formatMoneyInput(value) {
  return new Intl.NumberFormat("th-TH", {
    style: "decimal",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function formatDateDisplay(value) {
  if (!value) return "-";
  const parsedDate = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return value;
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(parsedDate);
}

function formatDateInput(value) {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

function parseDateInput(value) {
  const normalized = String(value || "").trim();
  if (!normalized) return "";

  const slashMatch = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, dayRaw, monthRaw, yearRaw] = slashMatch;
    const day = Number(dayRaw);
    const month = Number(monthRaw);
    const year = Number(yearRaw);
    const parsedDate = new Date(year, month - 1, day);
    const isValid = parsedDate.getFullYear() === year
      && parsedDate.getMonth() === month - 1
      && parsedDate.getDate() === day;
    if (!isValid) return null;
    return `${yearRaw}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const isoMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return normalized;
  return null;
}

function formatMonthInput(value) {
  if (!value) return "";
  const monthValue = monthKeyFromDate(value);
  return /^\d{4}-\d{2}$/.test(monthValue) ? monthValue : "";
}

function parseMonthInput(value) {
  const normalized = String(value || "").trim();
  if (!normalized) return "";
  const match = normalized.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const [, yearRaw, monthRaw] = match;
  const month = Number(monthRaw);
  if (month < 1 || month > 12) return null;
  return `${yearRaw}-${monthRaw}-01`;
}

function formatOptionalCurrency(value) {
  return value === null || value === undefined || value === "" ? "-" : formatMoneyInput(value);
}

function formatContractRange(startDate, endDate) {
  if (!startDate && !endDate) return "ยังไม่ได้ระบุ";
  return `${formatDateDisplay(startDate)} - ${formatDateDisplay(endDate)}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCompact(value) {
  return new Intl.NumberFormat("th-TH", {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function monthKeyFromDate(dateValue) {
  return dateValue ? String(dateValue).slice(0, 7) : "";
}

function composeMonthValue(year, month) {
  return `${year}-${month}`;
}

function formatMonthLabel(monthValue) {
  if (!monthValue) return "-";
  const [year, month] = monthValue.split("-");
  return `${MONTH_NAMES.find((item) => item.value === month)?.label || month}/${year}`;
}

function monthStart(monthValue) {
  return `${monthValue}-01`;
}

function addMonths(dateValue, monthsToAdd) {
  const date = new Date(`${dateValue}T00:00:00`);
  const year = date.getFullYear();
  const month = date.getMonth();
  const shifted = new Date(year, month + Number(monthsToAdd), 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}-01`;
}

function getDefaultMonthValue() {
  const now = new Date();
  return composeMonthValue(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"));
}

function getFormYearOptions() {
  const years = new Set();
  state.transactions.forEach((tx) => {
    if (tx.tx_date) years.add(String(new Date(tx.tx_date).getFullYear()));
  });
  years.add(String(new Date().getFullYear()));
  return Array.from(years).sort((a, b) => Number(b) - Number(a));
}

function buildYearOptions(selectedYear) {
  return getFormYearOptions()
    .map((year) => `<option value="${year}" ${year === selectedYear ? "selected" : ""}>${year}</option>`)
    .join("");
}

function buildMonthOptions(selectedMonth) {
  return MONTH_NAMES
    .map((month) => `<option value="${month.value}" ${month.value === selectedMonth ? "selected" : ""}>${month.label}</option>`)
    .join("");
}

function getSelectedFormMonthValue(yearSelect, monthSelect) {
  return composeMonthValue(yearSelect.value, monthSelect.value);
}

function showError(message) {
  document.querySelector("#notice").hidden = false;
  document.querySelector("#notice").textContent = "โหลดข้อมูลไม่สำเร็จ • " + message;
}

async function upsertMaintenanceRule({ roomCode, taskName, intervalMonths, lastDoneDate, details }) {
  const targetRoom = state.rooms.find((room) => room.room_code === roomCode);
  if (!targetRoom) throw new Error("ไม่พบเลขห้องที่เลือก");

  const normalizedTaskName = String(taskName || "").trim();
  if (!normalizedTaskName) throw new Error("กรุณากรอกงานที่ต้องทำ");

  const payload = {
    room_id: targetRoom.id,
    task_name: normalizedTaskName,
    interval_months: Number(intervalMonths),
    lead_months: 1,
    last_done_date: lastDoneDate,
    next_due_date: addMonths(lastDoneDate, intervalMonths),
    notes: details || null,
    active: true
  };

  const { error } = await supabaseClient
    .from("maintenance_rules")
    .upsert(payload, { onConflict: "room_id,task_name" });

  if (error) throw error;
}

function isRentIncome(tx, includeDaily = true) {
  return tx.flow_type === "income" && (tx.item_name === RENT_ITEM_NAME || (includeDaily && tx.item_name === "ค่าเช่ารายวัน"));
}

function getRentTransactions(includeDaily = true) {
  return getEnrichedTransactions().filter(tx => isRentIncome(tx, includeDaily));
}

function getYearOptions() {
  const years = new Set();
  state.transactions.forEach((tx) => {
    if (tx.tx_date) years.add(String(new Date(tx.tx_date).getFullYear()));
  });
  return [ALL_YEARS, ...Array.from(years).sort()];
}

function getLatestTransactionYear() {
  const years = state.transactions
    .filter((tx) => tx.tx_date)
    .map((tx) => Number(new Date(tx.tx_date).getFullYear()))
    .filter((year) => !Number.isNaN(year));

  return years.length ? String(Math.max(...years)) : ALL_YEARS;
}

function getRentYearOptions() {
  const years = new Set();
  getRentTransactions().forEach((tx) => years.add(String(new Date(tx.tx_date).getFullYear())));
  years.add(getDefaultMonthValue().slice(0, 4));
  return Array.from(years).sort((a, b) => Number(b) - Number(a));
}

function getLatestSavedRentMonth() {
  const rentTransactions = getRentTransactions();
  if (!rentTransactions.length) return "";
  return rentTransactions.map((tx) => monthKeyFromDate(tx.tx_date)).sort().at(-1);
}

function getLatestSavedRentMonthForYear(year) {
  if (!year || year === ALL_YEARS) return "";
  const rentTransactions = getRentTransactions()
    .filter((tx) => String(new Date(tx.tx_date).getFullYear()) === year);
  if (!rentTransactions.length) return "";
  return rentTransactions.map((tx) => monthKeyFromDate(tx.tx_date)).sort().at(-1);
}

function getDefaultMonthRangeForYear(year) {
  if (!year || year === ALL_YEARS) {
    return { monthFrom: "01", monthTo: "12" };
  }

  const currentYear = String(new Date().getFullYear());
  const latestRentMonth = getLatestSavedRentMonthForYear(year);
  const latestMonthValue = latestRentMonth ? latestRentMonth.slice(5, 7) : "12";
  const isCurrentYear = year === currentYear;

  return {
    monthFrom: "01",
    monthTo: isCurrentYear ? latestMonthValue : "12"
  };
}

function normalizeMonthRange() {
  const defaultRange = getDefaultMonthRangeForYear(state.year);
  const monthValues = MONTH_NAMES.map((month) => month.value);

  if (!monthValues.includes(state.monthFrom)) state.monthFrom = defaultRange.monthFrom;
  if (!monthValues.includes(state.monthTo)) state.monthTo = defaultRange.monthTo;

  if (state.monthFrom > state.monthTo) {
    state.monthTo = state.monthFrom;
  }
}

function resetMonthRangeForYear(year) {
  const defaultRange = getDefaultMonthRangeForYear(year);
  state.monthFrom = defaultRange.monthFrom;
  state.monthTo = defaultRange.monthTo;
  normalizeMonthRange();
}

function getSelectedMonthCount() {
  if (state.year === ALL_YEARS || state.viewMode === "fullYear") return 12;
  return (Number(state.monthTo) - Number(state.monthFrom)) + 1;
}

function getRoomByIdMap() {
  return new Map(
    state.rooms.map((room) => [
      room.id,
      {
        roomCode: room.room_code,
        ownerName: room.owner_name,
        tenantName: room.tenant_name
      }
    ])
  );
}

function getEnrichedTransactions() {
  const roomMap = getRoomByIdMap();
  return state.transactions.map((tx) => {
    const roomInfo = roomMap.get(tx.room_id) || {};
    return {
      ...tx,
      roomCode: roomInfo.roomCode || "-",
      ownerName: roomInfo.ownerName || "-",
      tenantName: roomInfo.tenantName || "-"
    };
  });
}

function getFilteredTransactions() {
  return getEnrichedTransactions().filter((tx) => {
    const ownerMatches = state.owner === ALL_OWNERS || tx.ownerName === state.owner;
    const yearMatches = state.year === ALL_YEARS || String(new Date(tx.tx_date).getFullYear()) === state.year;
    const monthKey = monthKeyFromDate(tx.tx_date);
    const monthValue = monthKey.slice(5, 7);
    const monthMatches = state.year === ALL_YEARS
      || state.viewMode === "fullYear"
      || (monthValue >= state.monthFrom && monthValue <= state.monthTo);
    return ownerMatches && yearMatches && monthMatches;
  });
}

function getCapitalTransactions() {
  return getEnrichedTransactions().filter((tx) => {
    const ownerMatches = state.owner === ALL_OWNERS || tx.ownerName === state.owner;
    return ownerMatches && tx.flow_type === "capital";
  });
}

function getMonthCountForTransactions() {
  return getSelectedMonthCount();
}

function isRentalRoom(room) {
  return (room?.usage_type || "rental") === "rental";
}

function getRentalRooms() {
  return state.rooms.filter((room) => isRentalRoom(room));
}

function countMonthsInclusive(startMonth, endMonth) {
  if (!startMonth || !endMonth || startMonth > endMonth) return 0;
  const [startYear, startMonthValue] = startMonth.split("-").map(Number);
  const [endYear, endMonthValue] = endMonth.split("-").map(Number);
  return ((endYear - startYear) * 12) + (endMonthValue - startMonthValue) + 1;
}

function getVisibleMonthRange() {
  if (state.year !== ALL_YEARS) {
    if (state.viewMode === "fullYear") {
      return {
        startMonth: composeMonthValue(state.year, "01"),
        endMonth: composeMonthValue(state.year, "12")
      };
    }

    return {
      startMonth: composeMonthValue(state.year, state.monthFrom),
      endMonth: composeMonthValue(state.year, state.monthTo)
    };
  }

  const monthKeys = getRentTransactions()
    .map((tx) => monthKeyFromDate(tx.tx_date))
    .filter(Boolean)
    .sort();

  if (!monthKeys.length) {
    const fallback = getDefaultMonthValue();
    return { startMonth: fallback, endMonth: fallback };
  }

  return {
    startMonth: monthKeys[0],
    endMonth: monthKeys[monthKeys.length - 1]
  };
}

function getEffectiveRentStartMonth(room) {
  const explicitStartMonth = monthKeyFromDate(room.rent_start_date);
  const firstRentMonth = getRentTransactions()
    .filter((tx) => tx.room_id === room.id && Number(tx.amount) > 0)
    .map((tx) => monthKeyFromDate(tx.tx_date))
    .filter(Boolean)
    .sort()[0];

  // A renewal must not exclude months whose rent already contributes to profit.
  return [explicitStartMonth, firstRentMonth].filter(Boolean).sort()[0] || "";
}

function getEligibleRentMonthCount(room) {
  const { startMonth, endMonth } = getVisibleMonthRange();
  const rentStartMonth = getEffectiveRentStartMonth(room);
  if (!rentStartMonth) return 0;

  const effectiveStartMonth = rentStartMonth > startMonth ? rentStartMonth : startMonth;
  return countMonthsInclusive(effectiveStartMonth, endMonth);
}

function calculateAverageCapitalRoi(profit, capital, monthCount) {
  if (capital <= 0 || monthCount <= 0) {
    return { averageCapital: 0, roi: 0, monthCount: monthCount || 0 };
  }

  const averageCapital = state.viewMode === "fullYear"
    ? capital
    : (capital / 12) * monthCount;
  const roi = averageCapital > 0 ? Number(((profit / averageCapital) * 100).toFixed(2)) : 0;
  return {
    averageCapital: Number(averageCapital.toFixed(2)),
    roi,
    monthCount
  };
}

function getRoomMetrics() {
  const rooms = getRentalRooms()
    .filter((room) => state.owner === ALL_OWNERS || room.owner_name === state.owner)
    .map((room) => ({
      roomId: room.id,
      roomCode: room.room_code,
      owner: room.owner_name,
      tenantName: room.tenant_name || "-",
      usageType: room.usage_type || "rental",
      depositAmount: room.deposit_amount ?? null,
      contractStartDate: room.contract_start_date || null,
      contractEndDate: room.contract_end_date || null,
      rentStartDate: room.rent_start_date || null,
      capital: 0,
      rent: 0,
      averageMonthlyRent: 0,
      expense: 0,
      profit: 0,
      roi: 0,
      averageCapital: 0,
      monthCount: 0
    }));

  const roomMap = new Map(rooms.map((room) => [room.roomId, room]));

  getCapitalTransactions().forEach((tx) => {
    const room = roomMap.get(tx.room_id);
    if (!room) return;
    room.capital += Number(tx.amount);
  });

  getFilteredTransactions().forEach((tx) => {
    const room = roomMap.get(tx.room_id);
    if (!room) return;
    if (tx.flow_type === "income") room.rent += Number(tx.amount);
    if (tx.flow_type === "expense") room.expense += Number(tx.amount);
  });

  rooms.forEach((room) => {
    room.profit = room.rent - room.expense;
    const roomSource = state.rooms.find((item) => item.id === room.roomId);
    const eligibleRentMonths = roomSource ? getEligibleRentMonthCount(roomSource) : 0;
    
    const roiMetrics = calculateAverageCapitalRoi(room.profit, room.capital, eligibleRentMonths);
    
    room.averageMonthlyRent = eligibleRentMonths > 0 ? Number((room.rent / eligibleRentMonths).toFixed(2)) : 0;
    room.monthCount = roiMetrics.monthCount;
    room.averageCapital = roiMetrics.averageCapital;
    room.roi = roiMetrics.roi;
  });

  return rooms;
}

function getOwnerMetrics() {
  const owners = state.owner === ALL_OWNERS
    ? state.owners
    : state.owners.filter((owner) => owner.name === state.owner);

  return owners.map((owner) => {
    const ownerRooms = getRoomMetrics().filter((room) => room.owner === owner.name);
    const capital = ownerRooms.reduce((sum, room) => sum + room.capital, 0);
    const rent = ownerRooms.reduce((sum, room) => sum + room.rent, 0);
    const expense = ownerRooms.reduce((sum, room) => sum + room.expense, 0);
    const profit = rent - expense;
    
    const averageCapital = ownerRooms.reduce((sum, room) => sum + room.averageCapital, 0);
    const roi = averageCapital > 0 ? Number(((profit / averageCapital) * 100).toFixed(2)) : 0;
    
    return {
      name: owner.name,
      rooms: ownerRooms.length,
      capital,
      rent,
      expense,
      profit,
      roi,
      averageCapital,
      monthCount: ownerRooms.reduce((max, room) => Math.max(max, room.monthCount), 0)
    };
  }).filter((owner) => owner.rooms > 0);
}

function getSummary() {
  const rooms = getRoomMetrics();
  const capital = rooms.reduce((sum, room) => sum + room.capital, 0);
  const rent = rooms.reduce((sum, room) => sum + room.rent, 0);
  const expense = rooms.reduce((sum, room) => sum + room.expense, 0);
  const profit = rent - expense;
  
  const averageCapital = rooms.reduce((sum, room) => sum + room.averageCapital, 0);
  const roi = averageCapital > 0 ? Number(((profit / averageCapital) * 100).toFixed(2)) : 0;

  return {
    rooms: rooms.length,
    capital,
    rent,
    expense,
    profit,
    averageMonthlyRent: rooms.reduce((sum, room) => sum + room.averageMonthlyRent, 0),
    roi,
    averageCapital,
    monthCount: rooms.reduce((max, room) => Math.max(max, room.monthCount), 0)
  };
}

function getOwnerUseRooms() {
  return state.rooms
    .filter((room) => room.usage_type === "owner_use")
    .filter((room) => state.owner === ALL_OWNERS || room.owner_name === state.owner)
    .slice()
    .sort((a, b) => a.room_code.localeCompare(b.room_code));
}

function getOwnerUseMetrics() {
  const rooms = getOwnerUseRooms().map((room) => ({
    roomId: room.id,
    roomCode: room.room_code,
    owner: room.owner_name || "-",
    tenantName: room.tenant_name || "-",
    depositAmount: room.deposit_amount ?? null,
    contractStartDate: room.contract_start_date || null,
    contractEndDate: room.contract_end_date || null,
    capital: 0
  }));

  const roomMap = new Map(rooms.map((room) => [room.roomId, room]));
  getCapitalTransactions().forEach((tx) => {
    const room = roomMap.get(tx.room_id);
    if (!room) return;
    room.capital += Number(tx.amount);
  });

  return rooms;
}

function getOwnerUseSummary() {
  const rooms = getOwnerUseMetrics();
  return {
    rooms: rooms.length,
    capital: rooms.reduce((sum, room) => sum + room.capital, 0)
  };
}

function getManagedRooms() {
  return state.rooms
    .filter((room) => state.managementOwner === ALL_OWNERS || room.owner_name === state.managementOwner)
    .filter((room) => state.managementUsage === "all" || (room.usage_type || "rental") === state.managementUsage)
    .slice()
    .sort((a, b) => a.room_code.localeCompare(b.room_code));
}

function toggleRoomTableSort(key) {
  if (state.roomTableSort.key === key) {
    state.roomTableSort.direction = state.roomTableSort.direction === "asc" ? "desc" : "asc";
    return;
  }

  state.roomTableSort.key = key;
  state.roomTableSort.direction = ["roomCode", "owner", "tenantName", "contractStartDate", "contractEndDate"].includes(key)
    ? "asc"
    : "desc";
}



function buildFilters() {
  const selectedOwnerId = roomOwnerSelect.value;
  normalizeMonthRange();
  const ownerOptions = [ALL_OWNERS, ...state.owners.map((owner) => owner.name)];
  ownerFilter.innerHTML = ownerOptions
    .map((owner) => `<option value="${owner}" ${owner === state.owner ? "selected" : ""}>${owner}</option>`)
    .join("");

  yearFilter.innerHTML = getYearOptions()
    .map((year) => `<option value="${year}" ${year === state.year ? "selected" : ""}>${year}</option>`)
    .join("");

  monthFromFilter.innerHTML = MONTH_NAMES
    .map((month) => `<option value="${month.value}" ${month.value === state.monthFrom ? "selected" : ""}>${month.label}</option>`)
    .join("");
  monthToFilter.innerHTML = MONTH_NAMES
    .map((month) => `<option value="${month.value}" ${month.value === state.monthTo ? "selected" : ""}>${month.label}</option>`)
    .join("");
  const monthFiltersDisabled = state.year === ALL_YEARS || state.viewMode === "fullYear";
  monthFromFilter.disabled = monthFiltersDisabled;
  monthToFilter.disabled = monthFiltersDisabled;
  monthFromFilter.closest("label")?.classList.toggle("filter-disabled", monthFiltersDisabled);
  monthToFilter.closest("label")?.classList.toggle("filter-disabled", monthFiltersDisabled);
  document.querySelectorAll(".mode-toggle-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.viewMode === state.viewMode);
  });

  roomOwnerSelect.innerHTML = state.owners
    .map((owner) => `<option value="${owner.id}" ${owner.id === selectedOwnerId ? "selected" : ""}>${owner.name}</option>`)
    .join("");

  if (managementOwnerFilter) {
    const managementOwnerOptions = [ALL_OWNERS, ...state.owners.map((owner) => owner.name)];
    managementOwnerFilter.innerHTML = managementOwnerOptions
      .map((owner) => `<option value="${owner}" ${owner === state.managementOwner ? "selected" : ""}>${owner}</option>`)
      .join("");
  }

  if (managementUsageFilter) {
    managementUsageFilter.value = state.managementUsage;
  }


}


function renderAll() {
  buildFilters();
  drawDashboard();

  renderManagementLists();
}


function bindFilters() {
  ownerFilter.addEventListener("change", (event) => {
    state.owner = event.target.value;
    renderAll();
  });
  yearFilter.addEventListener("change", (event) => {
    state.year = event.target.value;
    resetMonthRangeForYear(state.year);
    renderAll();
  });
  monthFromFilter.addEventListener("change", (event) => {
    state.monthFrom = event.target.value;
    normalizeMonthRange();
    renderAll();
  });
  monthToFilter.addEventListener("change", (event) => {
    state.monthTo = event.target.value;
    normalizeMonthRange();
    renderAll();
  });
  viewModeToggle?.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.viewMode) return;
    state.viewMode = target.dataset.viewMode;
    renderAll();
  });

  managementOwnerFilter?.addEventListener("change", (event) => {
    state.managementOwner = event.target.value;
    renderManagementLists();
  });

  managementUsageFilter?.addEventListener("change", (event) => {
    state.managementUsage = event.target.value;
    renderManagementLists();
  });

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const sortButton = target.closest("[data-room-sort]");
    if (!(sortButton instanceof HTMLButtonElement)) return;

    toggleRoomTableSort(sortButton.dataset.roomSort);
    drawTable();
  });
}

function setEntryTab(tabName) {
  state.entryTab = tabName;
  document.querySelector("#ledger").hidden = tabName === "room-management";
  if(tabName !== "room-management") renderLedger();
  entryTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.entryTab === tabName);
  });
  entryTabPanels.forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.entryPanel === tabName);
  });
}

function bindEntryTabs() {
  entryTabs.forEach((button) => {
    button.addEventListener("click", () => {
      setEntryTab(button.dataset.entryTab || "capital");
    });
  });
}

async function insertTransaction(payload) {
  const targetRoom = state.rooms.find((room) => room.room_code === payload.roomCode);
  if (!targetRoom) throw new Error("ไม่พบเลขห้องที่เลือก");

  const { data, error } = await supabaseClient
    .from("transactions")
    .insert({
      room_id: targetRoom.id,
      tx_date: payload.txDate,
      flow_type: payload.flowType,
      item_name: payload.itemName,
      amount: payload.amount,
      details: payload.details || null
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}

function bindRoomForm() {
  document.querySelector("#roomForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const roomCode = String(formData.get("roomCode") || "").trim();
    const ownerId = String(formData.get("ownerId") || "").trim();
    const tenantName = String(formData.get("tenantName") || "").trim();
    const usageType = String(formData.get("usageType") || "rental").trim() || "rental";
    const contractStartDateInput = String(formData.get("contractStartDate") || "").trim();
    const contractEndDateInput = String(formData.get("contractEndDate") || "").trim();
    const contractStartDate = parseDateInput(contractStartDateInput);
    const contractEndDate = parseDateInput(contractEndDateInput);
    const rentStartMonthInput = String(formData.get("rentStartMonth") || "").trim();
    const rentStartDate = parseMonthInput(rentStartMonthInput);
    const depositRaw = String(formData.get("depositAmount") || "").trim();
    const depositAmount = depositRaw === "" ? null : Number(depositRaw);
    const notes = String(formData.get("notes") || "").trim();

    if (!roomCode || !ownerId) {
      alert("กรุณากรอกเลขห้องและเลือกเจ้าของห้อง");
      return;
    }

    if (depositRaw !== "" && (Number.isNaN(depositAmount) || depositAmount < 0)) {
      alert("กรุณากรอกค่ามัดจำให้ถูกต้อง");
      return;
    }

    if (contractStartDate === null || contractEndDate === null) {
      alert("กรุณากรอกวันที่เป็นรูปแบบ วัน/เดือน/ปี");
      return;
    }

    if (rentStartDate === null) {
      alert("กรุณาเลือกเดือนเริ่มปล่อยเช่าให้ถูกต้อง");
      return;
    }

    if (!["rental", "owner_use"].includes(usageType)) {
      alert("กรุณาเลือกการใช้งานห้องให้ถูกต้อง");
      return;
    }

    if (contractStartDate && contractEndDate && contractStartDate > contractEndDate) {
      alert("วันสิ้นสุดสัญญาต้องไม่น้อยกว่าวันเริ่มสัญญา");
      return;
    }

    try {
      const { error } = await supabaseClient.from("rooms").insert({
        room_code: roomCode,
        owner_id: ownerId,
        tenant_name: tenantName || null,
        usage_type: usageType,
        contract_start_date: contractStartDate || null,
        contract_end_date: contractEndDate || null,
        rent_start_date: usageType === "rental" ? (rentStartDate || null) : null,
        deposit_amount: depositAmount,
        notes: notes || null
      });
      if (error) throw error;
      alert(`เพิ่มห้อง ${roomCode} เรียบร้อย`);
      form.reset();
      closeRoomModal();
      await loadDashboardData();
    } catch (error) {
      alert(`เพิ่มห้องไม่สำเร็จ: ${error.message}`);
    }
  });
}

function bindRoomModal() {
  openRoomModalButton?.addEventListener("click", openRoomModal);
  closeRoomModalButton?.addEventListener("click", closeRoomModal);
  roomModal?.addEventListener("click", (event) => {
    if (event.target === roomModal) {
      closeRoomModal();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && roomModal && !roomModal.hidden) {
      closeRoomModal();
    }
    if (event.key === "Escape" && ownerModal && !ownerModal.hidden) {
      closeOwnerModal();
    }
  });
}

function bindOwnerForm() {
  document.querySelector("#ownerForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const ownerName = String(formData.get("ownerName") || "").trim();

    if (!ownerName) {
      alert("กรุณากรอกชื่อเจ้าของห้อง");
      return;
    }

    try {
      const { error } = await supabaseClient.from("owners").insert({ name: ownerName });
      if (error) throw error;
      alert(`เพิ่มเจ้าของห้อง ${ownerName} เรียบร้อย`);
      form.reset();
      closeOwnerModal();
      await loadDashboardData();
    } catch (error) {
      alert(`เพิ่มเจ้าของห้องไม่สำเร็จ: ${error.message}`);
    }
  });
}

function bindOwnerModal() {
  openOwnerModalButton?.addEventListener("click", openOwnerModal);
  closeOwnerModalButton?.addEventListener("click", closeOwnerModal);
  ownerModal?.addEventListener("click", (event) => {
    if (event.target === ownerModal) {
      closeOwnerModal();
    }
  });
}

function bindManagementDeletes() {
  roomDeleteList.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.roomId) return;
    const roomId = target.dataset.roomId;
    const roomCode = target.dataset.roomCode;
    const confirmed = window.confirm(`ลบห้อง ${roomCode} ใช่หรือไม่?\nรายการธุรกรรมของห้องนี้จะถูกลบตามไปด้วย`);
    if (!confirmed) return;

    try {
      const { error } = await supabaseClient.from("rooms").delete().eq("id", roomId);
      if (error) throw error;
      alert(`ลบห้อง ${roomCode} เรียบร้อย`);
      await loadDashboardData();
    } catch (error) {
      alert(`ลบห้องไม่สำเร็จ: ${error.message}`);
    }
  });

  ownerDeleteList.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.ownerId) return;
    const ownerId = target.dataset.ownerId;
    const ownerName = target.dataset.ownerName;
    const confirmed = window.confirm(`ลบเจ้าของห้อง ${ownerName} ใช่หรือไม่?\nถ้ายังมีห้องผูกอยู่ ระบบจะไม่ยอมให้ลบ`);
    if (!confirmed) return;

    try {
      const { error } = await supabaseClient.from("owners").delete().eq("id", ownerId);
      if (error) throw error;
      alert(`ลบเจ้าของห้อง ${ownerName} เรียบร้อย`);
      await loadDashboardData();
    } catch (error) {
      alert(`ลบเจ้าของห้องไม่สำเร็จ: ${error.message}`);
    }
  });
}

async function loadDashboardData() {
  const [
    { data: owners, error: ownersError },
    { data: rooms, error: roomsError },
    { data: transactions, error: transactionsError }
  ] = await Promise.all([
    supabaseClient.from("owners").select("id, name").order("name"),
    supabaseClient
      .from("rooms")
      .select("id, room_code, owner_id, tenant_name, usage_type, contract_start_date, contract_end_date, rent_start_date, deposit_amount, notes,room_leases(*),lease_fees(*)")
      .order("room_code"),
    loadTransactions()
  ]);

  if (ownersError || roomsError || transactionsError) {
    throw ownersError || roomsError || transactionsError;
  }

  const ownerMap = new Map(owners.map((owner) => [owner.id, owner.name]));
  state.owners = owners;
  state.rooms = rooms.map((room) => ({
    ...room,
    room_leases:room.room_leases.sort((a,b)=>a.starts.localeCompare(b.starts)),
    owner_name: ownerMap.get(room.owner_id) || "-"
  }));
  state.transactions = transactions;

  const { data: maintenanceRules, error: maintenanceError } = await supabaseClient
    .from("maintenance_rules")
    .select("id, room_id, task_name, interval_months, lead_months, last_done_date, next_due_date, notes, active, created_at")
    .order("next_due_date", { ascending: true });

  if (maintenanceError) {
    state.maintenanceAvailable = false;
    state.maintenanceRules = [];
  } else {
    state.maintenanceAvailable = true;
    state.maintenanceRules = maintenanceRules || [];
  }

  if (state.year === ALL_YEARS) {
    state.year = getLatestTransactionYear();
  } else if (!getYearOptions().includes(state.year)) {
    state.year = ALL_YEARS;
  }

  resetMonthRangeForYear(state.year);

  document.dispatchEvent(new Event("portfolio-loaded"));
  renderAll();
}


function renderManagementLists() {
  renderLedger();
  renderRoomGrid();
  ownerDeleteList.innerHTML = state.owners
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((owner) => {
      const roomCount = state.rooms.filter((room) => room.owner_id === owner.id).length;
      return `
        <article class="management-item">
          <div>
            <strong>${escapeHtml(owner.name)}</strong>
            <p class="subtext">${roomCount} ห้องในระบบ</p>
          </div>
          <button type="button" class="danger-button" data-owner-id="${owner.id}" data-owner-name="${escapeHtml(owner.name)}">ลบเจ้าของห้อง</button>
        </article>
      `;
    }).join("");
}

async function init() {

  bindEntryTabs();
  setEntryTab(state.entryTab);
  bindFilters();

  bindRoomForm();
  bindRoomModal();
  bindOwnerForm();
  bindOwnerModal();
  bindManagementDeletes();


  try {
    await loadDashboardData();
  } catch (error) {
    showError(error.message);
  }
}
