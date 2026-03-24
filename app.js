const STORAGE_KEYS = {
  profiles: "hydrafuel_profiles_v3",
  activeProfileId: "hydrafuel_active_profile_id_v3",
};

const MAX_DASHBOARDS = 5;

const PRESET_METRICS = [
  { id: "water", name: "Water", unit: "ml", color: "#0ea5e9", preset: true, dailyGoal: null },
  { id: "protein", name: "Protein", unit: "g", color: "#22c55e", preset: true, dailyGoal: null },
  { id: "calories", name: "Calories", unit: "kcal", color: "#eab308", preset: true, dailyGoal: null },
  { id: "fiber", name: "Fiber", unit: "g", color: "#a855f7", preset: true, dailyGoal: null },
  { id: "steps", name: "Steps", unit: "steps", color: "#06b6d4", preset: true, dailyGoal: null },
  { id: "sleep", name: "Sleep", unit: "hrs", color: "#6366f1", preset: true, dailyGoal: null },
];

const LEGACY_METRIC_KEYS = PRESET_METRICS.map((m) => m.id);

const ACCENT_POOL = [
  "#f97316",
  "#ec4899",
  "#14b8a6",
  "#8b5cf6",
  "#f43f5e",
  "#84cc16",
  "#0ea5e9",
  "#d946ef",
];

function defaultMetricLibrary() {
  return PRESET_METRICS.map((m) => ({ ...m }));
}

function findMetricDef(profile, id) {
  return profile?.metricLibrary?.find((x) => x.id === id) || null;
}

function metricMeta(profile, id) {
  const def = findMetricDef(profile, id);
  if (def) return { key: def.id, label: def.name, unit: def.unit, color: safeColor(def.color) };
  return { key: id, label: id, unit: "", color: "#94a3b8" };
}

function getEntryValue(entry, id) {
  if (entry.values && Object.prototype.hasOwnProperty.call(entry.values, id)) {
    const v = entry.values[id];
    if (v != null && v !== "") return Number(v) || 0;
  }
  if (LEGACY_METRIC_KEYS.includes(id) && entry[id] != null) return Number(entry[id]) || 0;
  return 0;
}

function setEntryMetricValue(entry, id, value) {
  if (!entry.values) entry.values = {};
  entry.values[id] = value;
  if (LEGACY_METRIC_KEYS.includes(id)) {
    entry[id] = value;
  }
}

function getGoalForMetric(goals, id, profile) {
  const def = findMetricDef(profile, id);
  if (!def) return 1;
  if (def.preset && goals) {
    if (id === "water") return Math.max(goals.waterMl, 1);
    if (id === "protein") return Math.max(goals.proteinG, 1);
    if (id === "calories") return Math.max(goals.caloriesKcal, 1);
    if (id === "fiber") return Math.max(goals.fiberG, 1);
    if (id === "steps") return Math.max(goals.steps, 1);
    if (id === "sleep") return Math.max(goals.sleepHrs, 1);
  }
  return Math.max(Number(def.dailyGoal) || 1, 1);
}

function dailyGoalSumForMetrics(goals, metrics, profile) {
  if (!metrics?.length) return 1;
  const sum = metrics.reduce((acc, id) => acc + getGoalForMetric(goals, id, profile), 0);
  return Math.max(sum, 1);
}

function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function safeColor(c) {
  if (typeof c === "string" && /^#[0-9A-Fa-f]{6}$/.test(c)) return c;
  return "#64748b";
}

function filterMetricsByQuery(profile, q) {
  const query = String(q || "")
    .trim()
    .toLowerCase();
  const lib = profile?.metricLibrary || [];
  if (!query) return lib;
  return lib.filter(
    (m) =>
      m.name.toLowerCase().includes(query) ||
      m.unit.toLowerCase().includes(query) ||
      m.id.toLowerCase().includes(query)
  );
}

function getChartTheme() {
  const cs = getComputedStyle(document.documentElement);
  return {
    text: (cs.getPropertyValue("--chart-text") || "#334155").trim(),
    grid: (cs.getPropertyValue("--chart-grid") || "rgba(51,65,85,0.12)").trim(),
    pieInner: (cs.getPropertyValue("--pie-inner") || "#ffffff").trim(),
  };
}

function closeMetricCombo(combo) {
  if (!combo) return;
  combo.classList.remove("metric-combo-open");
  const panel = combo.querySelector(".metric-combo-panel");
  if (panel) panel.classList.add("hidden");
  const t = combo.querySelector(".metric-combo-trigger");
  if (t) t.setAttribute("aria-expanded", "false");
}

function toggleMetricCombo(combo) {
  const wasOpen = combo.classList.contains("metric-combo-open");
  document.querySelectorAll(".metric-combo").forEach((c) => closeMetricCombo(c));
  if (!wasOpen) {
    combo.classList.add("metric-combo-open");
    const panel = combo.querySelector(".metric-combo-panel");
    if (panel) panel.classList.remove("hidden");
    const tr = combo.querySelector(".metric-combo-trigger");
    if (tr) tr.setAttribute("aria-expanded", "true");
    const search = combo.querySelector(".metric-combo-search");
    if (search) {
      search.value = "";
      populateMetricComboList(combo, getActiveProfile(), "");
      search.focus();
    }
  }
}

function updateMetricComboSelection(combo, metricId, profile) {
  const def = findMetricDef(profile, metricId);
  if (!def) return;
  combo.dataset.selectedId = metricId;
  const meta = metricMeta(profile, metricId);
  const dot = combo.querySelector(".metric-combo-dot");
  const lab = combo.querySelector(".metric-combo-label");
  if (dot) dot.style.background = meta.color;
  if (lab) lab.textContent = `${meta.label} (${meta.unit})`;
}

function populateMetricComboList(combo, profile, query) {
  const ul = combo.querySelector(".metric-combo-list");
  if (!ul || !profile) return;
  const items = filterMetricsByQuery(profile, query);
  const selected = combo.dataset.selectedId;
  ul.innerHTML = "";
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "metric-combo-empty";
    li.textContent = "No metrics match your search.";
    ul.appendChild(li);
    return;
  }
  items.forEach((m) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `metric-combo-option${m.id === selected ? " selected" : ""}`;
    btn.dataset.metricId = m.id;
    btn.innerHTML = `<span class="metric-combo-dot" style="background:${safeColor(m.color)}"></span><span>${escapeHtml(m.name)} <span style="opacity:.72">(${escapeHtml(m.unit)})</span></span>`;
    li.appendChild(btn);
    ul.appendChild(li);
  });
}

function buildMetricComboForSlot(profile, slotIndex, selectedId) {
  const div = document.createElement("div");
  div.className = "metric-combo";
  div.dataset.slot = String(slotIndex);
  const lib = profile.metricLibrary || [];
  const fallback = lib[0]?.id || "water";
  const sid = selectedId && findMetricDef(profile, selectedId) ? selectedId : fallback;
  div.dataset.selectedId = sid;
  const meta = metricMeta(profile, sid);
  div.innerHTML = `
    <button type="button" class="metric-combo-trigger" aria-expanded="false" aria-haspopup="listbox">
      <span class="metric-combo-dot" style="background:${safeColor(meta.color)}"></span>
      <span class="metric-combo-label">${escapeHtml(meta.label)} (${escapeHtml(meta.unit)})</span>
      <span class="metric-combo-chevron" aria-hidden="true">▼</span>
    </button>
    <div class="metric-combo-panel hidden" role="listbox">
      <input type="search" class="metric-combo-search" placeholder="Search metrics…" autocomplete="off" />
      <ul class="metric-combo-list"></ul>
    </div>
  `;
  populateMetricComboList(div, profile, "");
  return div;
}

function renderMetricLibraryList(profile) {
  if (!metricLibraryList || !profile) return;
  const q = metricLibrarySearch?.value || "";
  const items = filterMetricsByQuery(profile, q);
  metricLibraryList.innerHTML = "";
  items.forEach((m) => {
    const li = document.createElement("li");
    li.className = "metric-library-item";
    li.innerHTML = `
      <span class="metric-library-dot" style="background:${safeColor(m.color)}"></span>
      <span>${escapeHtml(m.name)} <span class="muted">(${escapeHtml(m.unit)})</span></span>
      <span class="metric-library-badge">${m.preset ? "Starter" : "Yours"}</span>
    `;
    metricLibraryList.appendChild(li);
  });
}

function ensureMetricOnActiveDashboard(profile, metricId) {
  const dash = getActiveDashboard(profile);
  if (!dash || dash.metrics.includes(metricId)) return;
  const next = [...dash.metrics];
  next[2] = metricId;
  dash.metrics = normalizeMetricTriple(next, profile);
}

function addCustomMetricToLibrary(profile) {
  const name = String(newMetricName?.value || "").trim();
  const unit = String(newMetricUnit?.value || "").trim() || "units";
  const goal = Math.max(1, Number(newMetricGoal?.value) || 30);
  if (!name) {
    window.alert("Enter a name for your metric.");
    return;
  }
  const idx = profile.metricLibrary.filter((m) => !m.preset).length;
  const newId = uid();
  profile.metricLibrary.push({
    id: newId,
    name: name.slice(0, 48),
    unit: unit.slice(0, 16),
    color: ACCENT_POOL[idx % ACCENT_POOL.length],
    preset: false,
    dailyGoal: goal,
  });
  ensureMetricOnActiveDashboard(profile, newId);
  state.intakeFormBuiltKey = null;
  if (newMetricName) newMetricName.value = "";
  if (newMetricUnit) newMetricUnit.value = "";
  if (newMetricGoal) newMetricGoal.value = "30";
}

function addDashboard(profile) {
  if (!profile || profile.dashboards.length >= MAX_DASHBOARDS) return;
  const m = profile.metricLibrary;
  const metrics = normalizeMetricTriple([m[0]?.id, m[1]?.id, m[2]?.id], profile);
  profile.dashboards.push({
    id: uid(),
    name: `View ${profile.dashboards.length + 1}`,
    metrics,
  });
  profile.activeDashboardId = profile.dashboards[profile.dashboards.length - 1].id;
}

function removeDashboard(profile) {
  if (!profile || profile.dashboards.length <= 1) return;
  const idx = profile.dashboards.findIndex((d) => d.id === profile.activeDashboardId);
  const i = idx >= 0 ? idx : 0;
  profile.dashboards.splice(i, 1);
  profile.activeDashboardId = profile.dashboards[0].id;
}

function updateDashboardChrome(profile) {
  if (addDashboardBtn) addDashboardBtn.disabled = profile.dashboards.length >= MAX_DASHBOARDS;
  if (removeDashboardBtn) removeDashboardBtn.disabled = profile.dashboards.length <= 1;
}

function numericStepForMetricDef(def) {
  if (!def) return "1";
  const u = (def.unit || "").toLowerCase();
  if (u === "hrs" || def.id === "sleep") return "0.25";
  if (u === "steps") return "1";
  if (u === "g" || u === "kcal") return "0.1";
  if (u === "ml") return "1";
  return "0.1";
}

function fillEntryEditDynamicFields(profile, entry) {
  const wrap = document.getElementById("entryEditDynamicFields");
  const q = (document.getElementById("entryEditMetricSearch")?.value || "").toLowerCase().trim();
  if (!wrap) return;
  const waterOpts =
    '<select name="edit_waterUnit"><option value="ml">ml</option><option value="l">l</option><option value="oz">oz</option></select>';
  const proteinOpts = '<select name="edit_proteinUnit"><option value="g">g</option><option value="oz">oz</option></select>';
  const calOpts = '<select name="edit_caloriesUnit"><option value="kcal">kcal</option><option value="cal">cal</option></select>';

  const parts = [];
  profile.metricLibrary.forEach((m) => {
    const hay = `${m.name} ${m.unit} ${m.id}`.toLowerCase();
    if (q && !hay.includes(q)) return;
    const val = getEntryValue(entry, m.id);
    if (m.id === "water") {
      parts.push(
        `<label class="span-metric-full">Water<div class="input-row"><input id="edit_v_water" name="edit_water" type="number" min="0" step="1" value="${val}" />${waterOpts}</div></label>`
      );
    } else if (m.id === "protein") {
      parts.push(
        `<label class="span-metric-full">Protein<div class="input-row"><input id="edit_v_protein" name="edit_protein" type="number" min="0" step="0.1" value="${val}" />${proteinOpts}</div></label>`
      );
    } else if (m.id === "calories") {
      parts.push(
        `<label class="span-metric-full">Calories<div class="input-row"><input id="edit_v_calories" name="edit_calories" type="number" min="0" step="1" value="${val}" />${calOpts}</div></label>`
      );
    } else {
      const st = numericStepForMetricDef(m);
      parts.push(
        `<label>${escapeHtml(m.name)} (${escapeHtml(m.unit)})<input id="edit_v_${escapeHtml(m.id)}" name="v_${escapeHtml(m.id)}" type="number" min="0" step="${st}" value="${val}" /></label>`
      );
    }
  });
  wrap.innerHTML = parts.join("");
}

const profileForm = document.getElementById("profileForm");
const intakeForm = document.getElementById("intakeForm");
const saveEntryBtn = document.getElementById("saveEntryBtn");
const openProfileScreenBtn = document.getElementById("openProfileScreen");
const closeProfileScreenBtn = document.getElementById("closeProfileScreen");
const profileScreen = document.getElementById("profileScreen");
const newProfileBtn = document.getElementById("newProfileBtn");
const deleteProfileBtn = document.getElementById("deleteProfileBtn");
const profileSelect = document.getElementById("profileSelect");
const profileAvatar = document.getElementById("profileAvatar");
const avatarName = document.getElementById("avatarName");
const headerAvatar = document.getElementById("headerAvatar");
const headerProfileName = document.getElementById("headerProfileName");

const goalSummary = document.getElementById("goalSummary");
const intakeDashboardHint = document.getElementById("intakeDashboardHint");
const metricSummary = document.getElementById("metricSummary");
const hydrationRing = document.getElementById("hydrationRing");
const hydrationPercent = document.getElementById("hydrationPercent");
const hydrationAmount = document.getElementById("hydrationAmount");
const macroChips = document.getElementById("macroChips");
const entryList = document.getElementById("entryList");
const entryDetailModal = document.getElementById("entryDetailModal");
const entryDetailBody = document.getElementById("entryDetailBody");
const closeEntryDetail = document.getElementById("closeEntryDetail");
const entryEditModal = document.getElementById("entryEditModal");
const entryEditForm = document.getElementById("entryEditForm");
const closeEntryEdit = document.getElementById("closeEntryEdit");
const rangeFilter = document.getElementById("rangeFilter");
const appTitle = document.getElementById("appTitle");
const progressChart = document.getElementById("progressChart");
const miniPieCharts = document.getElementById("miniPieCharts");
const dashboardTabs = document.getElementById("dashboardTabs");
const dashboardNameInput = document.getElementById("dashboardNameInput");
const saveDashboardMetricsBtn = document.getElementById("saveDashboardMetrics");
const intakeDynamicFields = document.getElementById("intakeDynamicFields");
const dashboardsPanel = document.getElementById("dashboardsPanel");
const dashMetricSlots = document.getElementById("dashMetricSlots");
const metricLibrarySearch = document.getElementById("metricLibrarySearch");
const metricLibraryList = document.getElementById("metricLibraryList");
const newMetricName = document.getElementById("newMetricName");
const newMetricUnit = document.getElementById("newMetricUnit");
const newMetricGoal = document.getElementById("newMetricGoal");
const addCustomMetricBtn = document.getElementById("addCustomMetricBtn");
const addDashboardBtn = document.getElementById("addDashboardBtn");
const removeDashboardBtn = document.getElementById("removeDashboardBtn");

const CHART_SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const state = {
  profiles: [],
  activeProfileId: "",
  filter: "week",
  entryMenuOpenId: null,
  intakeFormBuiltKey: null,
};

init();

function migrateLegacyStorage() {
  const cur = localStorage.getItem(STORAGE_KEYS.profiles);
  if (!cur) {
    const legacy = localStorage.getItem("hydrafuel_profiles_v2");
    if (legacy) {
      localStorage.setItem(STORAGE_KEYS.profiles, legacy);
      const lid = localStorage.getItem("hydrafuel_active_profile_id_v2");
      if (lid) localStorage.setItem(STORAGE_KEYS.activeProfileId, lid);
    }
  }
}

function init() {
  migrateLegacyStorage();
  state.profiles = loadJSON(STORAGE_KEYS.profiles, []);
  state.activeProfileId = localStorage.getItem(STORAGE_KEYS.activeProfileId) || "";
  migrateProfiles();
  persistAll();
  ensureProfileExists();
  setTodayDefault();
  bindEvents();
  hydrateProfileForm(getActiveProfile());
  render();
}

function bindEvents() {
  openProfileScreenBtn.addEventListener("click", openProfileScreen);
  closeProfileScreenBtn.addEventListener("click", closeProfileScreen);
  profileScreen.addEventListener("click", (e) => {
    if (e.target === profileScreen) closeProfileScreen();
  });

  profileForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const formData = new FormData(profileForm);
    const active = getActiveProfile();
    if (!active) return;

    active.name = String(formData.get("profileName") || "").trim() || "My Profile";
    active.age = Number(formData.get("age"));
    active.weight = Number(formData.get("weight"));
    active.weightUnit = String(formData.get("weightUnit"));
    active.height = Number(formData.get("height"));
    active.heightUnit = String(formData.get("heightUnit"));
    active.sex = String(formData.get("sex"));

    persistAll();
    render();
  });

  profileSelect.addEventListener("change", (e) => {
    state.activeProfileId = e.target.value;
    localStorage.setItem(STORAGE_KEYS.activeProfileId, state.activeProfileId);
    hydrateProfileForm(getActiveProfile());
    resetEntryForm();
    render();
  });

  newProfileBtn.addEventListener("click", () => {
    const profile = createProfile(`Profile ${state.profiles.length + 1}`);
    state.profiles.push(profile);
    state.activeProfileId = profile.id;
    persistAll();
    hydrateProfileForm(profile);
    resetEntryForm();
    closeProfileScreen();
    render();
  });

  deleteProfileBtn.addEventListener("click", () => {
    if (state.profiles.length <= 1) return;
    state.profiles = state.profiles.filter((p) => p.id !== state.activeProfileId);
    state.activeProfileId = state.profiles[0].id;
    persistAll();
    hydrateProfileForm(getActiveProfile());
    resetEntryForm();
    render();
  });

  intakeForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const active = getActiveProfile();
    if (!active) return;
    const formData = new FormData(intakeForm);
    const entry = buildEntryFromForm(formData, "");
    active.entries.push(entry);
    active.entries.sort((a, b) => parseEntryDate(a.date) - parseEntryDate(b.date));
    persistAll();
    resetEntryForm();
    render();
  });

  closeEntryDetail.addEventListener("click", closeEntryDetailModal);
  entryDetailModal.addEventListener("click", (e) => {
    if (e.target === entryDetailModal) closeEntryDetailModal();
  });

  closeEntryEdit.addEventListener("click", closeEntryEditModal);
  entryEditModal.addEventListener("click", (e) => {
    if (e.target === entryEditModal) closeEntryEditModal();
  });

  entryEditForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const active = getActiveProfile();
    if (!active) return;
    const id = document.getElementById("entryEditId").value;
    const entry = active.entries.find((x) => x.id === id);
    if (!entry) return;

    entry.date = String(document.getElementById("entryEditDate").value);
    entry.notes = String(document.getElementById("entryEditNotes").value || "");
    entry.source = "Manual (Edited)";

    const fd = new FormData(entryEditForm);
    active.metricLibrary.forEach((m) => {
      if (m.id === "water") {
        const v = Math.round(convertWaterToMl(Number(fd.get("edit_water")), String(fd.get("edit_waterUnit") || "ml")));
        setEntryMetricValue(entry, "water", v);
      } else if (m.id === "protein") {
        setEntryMetricValue(entry, "protein", Number(convertProteinToGrams(Number(fd.get("edit_protein")), String(fd.get("edit_proteinUnit") || "g")).toFixed(1)));
      } else if (m.id === "calories") {
        setEntryMetricValue(entry, "calories", Math.round(convertCaloriesToKcal(Number(fd.get("edit_calories")), String(fd.get("edit_caloriesUnit") || "kcal"))));
      } else {
        const raw = fd.get(`v_${m.id}`);
        let num = Number(raw);
        if (Number.isNaN(num)) num = 0;
        if (m.id === "fiber") num = Number(num.toFixed(1));
        else if (m.id === "sleep") num = Number(num.toFixed(2));
        else if (m.id === "steps") num = Math.round(num);
        setEntryMetricValue(entry, m.id, num);
      }
    });

    active.entries.sort((a, b) => parseEntryDate(a.date) - parseEntryDate(b.date));
    persistAll();
    closeEntryEditModal();
    state.entryMenuOpenId = null;
    render();
  });

  document.addEventListener("click", (e) => {
    state.entryMenuOpenId = null;
    document.querySelectorAll(".entry-menu-dropdown").forEach((el) => el.remove());
    if (!e.target.closest(".metric-combo")) {
      document.querySelectorAll(".metric-combo").forEach((c) => closeMetricCombo(c));
    }
  });

  dashboardTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-dashboard-id]");
    if (!btn) return;
    const active = getActiveProfile();
    if (!active) return;
    active.activeDashboardId = btn.dataset.dashboardId;
    persistAll();
    render();
  });

  saveDashboardMetricsBtn.addEventListener("click", () => {
    const active = getActiveProfile();
    if (!active) return;
    const dash = getActiveDashboard(active);
    if (!dash) return;
    const combos = dashMetricSlots?.querySelectorAll(".metric-combo") || [];
    const picked = [...combos].map((c) => c.dataset.selectedId).filter(Boolean);
    if (picked.length !== 3 || new Set(picked).size !== 3) {
      window.alert("Choose three different metrics for this view.");
      return;
    }
    const name = dashboardNameInput.value.trim();
    if (name) dash.name = name.slice(0, 40);
    dash.metrics = picked;
    persistAll();
    render();
  });

  addDashboardBtn?.addEventListener("click", () => {
    const active = getActiveProfile();
    if (!active) return;
    addDashboard(active);
    persistAll();
    render();
  });

  removeDashboardBtn?.addEventListener("click", () => {
    const active = getActiveProfile();
    if (!active) return;
    removeDashboard(active);
    persistAll();
    render();
  });

  addCustomMetricBtn?.addEventListener("click", () => {
    const active = getActiveProfile();
    if (!active) return;
    addCustomMetricToLibrary(active);
    persistAll();
    render();
  });

  metricLibrarySearch?.addEventListener("input", () => {
    renderMetricLibraryList(getActiveProfile());
  });

  if (dashboardsPanel) {
    dashboardsPanel.addEventListener("click", (e) => {
      const opt = e.target.closest(".metric-combo-option");
      if (opt) {
        e.preventDefault();
        e.stopPropagation();
        const combo = opt.closest(".metric-combo");
        const profile = getActiveProfile();
        const metricId = opt.dataset.metricId;
        if (combo && profile && metricId) {
          updateMetricComboSelection(combo, metricId, profile);
          closeMetricCombo(combo);
        }
        return;
      }
      const trigger = e.target.closest(".metric-combo-trigger");
      if (trigger) {
        e.preventDefault();
        e.stopPropagation();
        const combo = trigger.closest(".metric-combo");
        if (combo) toggleMetricCombo(combo);
      }
    });
    dashboardsPanel.addEventListener("input", (e) => {
      if (e.target.classList.contains("metric-combo-search")) {
        const combo = e.target.closest(".metric-combo");
        const profile = getActiveProfile();
        if (combo && profile) populateMetricComboList(combo, profile, e.target.value);
      }
    });
  }

  document.getElementById("entryEditMetricSearch")?.addEventListener("input", () => {
    const active = getActiveProfile();
    const eid = document.getElementById("entryEditId")?.value;
    if (!active || !eid) return;
    const entry = active.entries.find((x) => x.id === eid);
    if (entry) fillEntryEditDynamicFields(active, entry);
  });

  rangeFilter.addEventListener("change", (e) => {
    state.filter = e.target.value;
    render();
  });
}

function buildEntryFromForm(formData, editingId = "") {
  const active = getActiveProfile();
  const dash = active ? getActiveDashboard(active) : null;
  const metrics = dash?.metrics || ["water", "protein", "calories"];

  const entry = {
    id: editingId || uid(),
    date: String(formData.get("entryDate")),
    values: {},
    water: 0,
    protein: 0,
    calories: 0,
    fiber: 0,
    steps: 0,
    sleep: 0,
    notes: String(formData.get("notes") || ""),
    source: editingId ? "Manual (Edited)" : "Manual",
    createdAt: new Date().toISOString(),
  };

  metrics.forEach((id) => {
    if (id === "water") {
      const v = Math.round(convertWaterToMl(Number(formData.get("water")), String(formData.get("waterUnit") || "ml")));
      setEntryMetricValue(entry, "water", v);
    } else if (id === "protein") {
      const v = Number(convertProteinToGrams(Number(formData.get("protein")), String(formData.get("proteinUnit") || "g")).toFixed(1));
      setEntryMetricValue(entry, "protein", v);
    } else if (id === "calories") {
      const v = Math.round(convertCaloriesToKcal(Number(formData.get("calories")), String(formData.get("caloriesUnit") || "kcal")));
      setEntryMetricValue(entry, "calories", v);
    } else {
      const raw = formData.get(`v_${id}`);
      let num = Number(raw);
      if (Number.isNaN(num)) num = 0;
      if (id === "fiber") num = Number(num.toFixed(1));
      else if (id === "sleep") num = Number(num.toFixed(2));
      else if (id === "steps") num = Math.round(num);
      setEntryMetricValue(entry, id, num);
    }
  });

  return entry;
}

function intakeFieldsCacheKey(profile) {
  const dash = getActiveDashboard(profile);
  const dashSig = (dash?.metrics || []).join(",");
  const libSig = (profile.metricLibrary || [])
    .map((m) => m.id)
    .sort()
    .join(",");
  return `${profile.id}:${profile.activeDashboardId}:${dashSig}:${libSig}`;
}

function renderIntakeFields(profile) {
  if (!profile || !intakeDynamicFields) return;
  const key = intakeFieldsCacheKey(profile);
  if (state.intakeFormBuiltKey === key && intakeDynamicFields.children.length > 0) return;
  state.intakeFormBuiltKey = key;

  const dash = getActiveDashboard(profile);
  if (!dash) return;

  intakeDashboardHint.textContent = `View "${dash.name}": log ${dash.metrics.map((k) => metricMeta(profile, k).label).join(", ")}.`;

  const waterOpts =
    '<select name="waterUnit"><option value="ml">ml</option><option value="l">l</option><option value="oz">oz</option></select>';
  const proteinOpts = '<select name="proteinUnit"><option value="g">g</option><option value="oz">oz</option></select>';
  const calOpts = '<select name="caloriesUnit"><option value="kcal">kcal</option><option value="cal">cal</option></select>';

  const html = dash.metrics
    .map((id) => {
      const def = findMetricDef(profile, id);
      const dm = metricMeta(profile, id);
      if (id === "water") {
        return `<label class="span-metric-full">Water<div class="input-row"><input name="water" type="number" min="0" step="1" required />${waterOpts}</div></label>`;
      }
      if (id === "protein") {
        return `<label class="span-metric-full">Protein<div class="input-row"><input name="protein" type="number" min="0" step="0.1" required />${proteinOpts}</div></label>`;
      }
      if (id === "calories") {
        return `<label class="span-metric-full">Calories<div class="input-row"><input name="calories" type="number" min="0" step="1" required />${calOpts}</div></label>`;
      }
      const st = numericStepForMetricDef(def);
      const maxAttr = id === "sleep" ? ' max="24"' : "";
      return `<label class="span-metric-full">${escapeHtml(dm.label)}<div class="input-row"><input name="v_${escapeHtml(id)}" type="number" min="0" step="${st}"${maxAttr} required /></div></label>`;
    })
    .join("");

  intakeDynamicFields.innerHTML = html;
}

function renderDashboardPanel(profile) {
  if (!profile?.dashboards?.length || !dashboardTabs) return;

  updateDashboardChrome(profile);

  dashboardTabs.innerHTML = "";
  profile.dashboards.forEach((d) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `dashboard-tab${d.id === profile.activeDashboardId ? " active" : ""}`;
    btn.dataset.dashboardId = d.id;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", d.id === profile.activeDashboardId ? "true" : "false");
    btn.textContent = d.name;
    dashboardTabs.appendChild(btn);
  });

  const dash = getActiveDashboard(profile);
  if (!dash) return;

  dashboardNameInput.value = dash.name;

  if (dashMetricSlots) {
    dashMetricSlots.innerHTML = "";
    for (let i = 0; i < 3; i += 1) {
      const slotWrap = document.createElement("div");
      slotWrap.className = "dash-metric-slot-wrap";
      const lab = document.createElement("p");
      lab.className = "dash-slot-label";
      lab.textContent = `Metric ${i + 1}`;
      const combo = buildMetricComboForSlot(profile, i, dash.metrics[i]);
      slotWrap.appendChild(lab);
      slotWrap.appendChild(combo);
      dashMetricSlots.appendChild(slotWrap);
    }
  }

  renderMetricLibraryList(profile);
}

function render() {
  const active = getActiveProfile();
  syncProfileSelect();
  updateTitle(active?.name);
  renderAvatar(active?.name);

  if (!active) return;

  renderDashboardPanel(active);
  renderIntakeFields(active);

  const dash = getActiveDashboard(active);
  const metrics = dash?.metrics || ["water", "protein", "calories"];

  const goals = calculateGoals(active);
  renderGoalSummary(goals, active);

  const filtered = filterEntriesByRange(active.entries, state.filter);
  const totals = calculateTotals(filtered, active);
  const dayTotals = calculateTotals(filterEntriesByRange(active.entries, "day"), active);

  renderHero(metrics, dayTotals, goals, active);
  renderMetricSummary(metrics, totals, goals, state.filter, active);
  renderCharts(active.entries, state.filter, goals, metrics, active);
  renderEntryList(filtered, metrics, active);
}

function updateTitle(name) {
  if (name && name.trim()) {
    const title = `${name.trim()}'s Personal Tracker`;
    appTitle.textContent = title;
    document.title = title;
  } else {
    appTitle.textContent = "Personal Tracker";
    document.title = "Personal Tracker";
  }
}

function renderGoalSummary(goals, profile) {
  if (!goals) {
    goalSummary.textContent = "Save profile details to personalize preset targets.";
    return;
  }
  const customN = profile.metricLibrary.filter((m) => !m.preset).length;
  const extra =
    customN > 0
      ? ` Plus ${customN} custom metric${customN === 1 ? "" : "s"} with their own daily goals.`
      : "";
  goalSummary.textContent = `Starter targets: ${goals.waterMl} ml water, ${goals.proteinG} g protein, ${goals.caloriesKcal} kcal, ${goals.fiberG} g fiber, ${formatNumber(goals.steps)} steps, ${goals.sleepHrs} hrs sleep.${extra}`;
}

function renderAvatar(name) {
  const cleanName = (name || "My Profile").trim();
  avatarName.textContent = cleanName;
  headerProfileName.textContent = cleanName;
  profileAvatar.textContent = cleanName.slice(0, 1).toUpperCase();
  headerAvatar.textContent = cleanName.slice(0, 1).toUpperCase();
  const hash = [...cleanName].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const hues = [190 + (hash % 40), 120 + (hash % 70)];
  const gradient = `linear-gradient(135deg, hsl(${hues[0]} 80% 55%), hsl(${hues[1]} 65% 45%))`;
  profileAvatar.style.background = gradient;
  headerAvatar.style.background = gradient;
}

function renderHero(metrics, dayTotals, goals, profile) {
  const heroLabel = document.querySelector(".hero-card .hero-label");
  const primary = metrics[0] || "water";
  const meta0 = metricMeta(profile, primary);
  const g0 = getGoalForMetric(goals, primary, profile);
  const v0 = getEntryValue(dayTotals, primary);
  const pct0 = Math.min(100, Math.round((v0 / g0) * 100));
  const circumference = 2 * Math.PI * 50;
  const offset = circumference * (1 - pct0 / 100);
  hydrationRing.style.stroke = meta0.color;
  hydrationRing.style.strokeDasharray = String(circumference);
  hydrationRing.style.strokeDashoffset = String(offset);
  if (heroLabel) heroLabel.textContent = `Today's ${meta0.label}`;
  hydrationPercent.textContent = `${pct0}%`;
  hydrationAmount.textContent = `${formatNumber(v0)} / ${formatNumber(g0)} ${meta0.unit}`;

  macroChips.innerHTML = metrics
    .map((key) => {
      const m = metricMeta(profile, key);
      const g = getGoalForMetric(goals, key, profile);
      const v = getEntryValue(dayTotals, key);
      const p = Math.min(100, Math.round((v / g) * 100));
      return `
    <article class="metric-chip">
      <span class="chip-left"><span class="chip-dot" style="background:${m.color}"></span>${m.label}</span>
      <strong>${p}%</strong>
    </article>`;
    })
    .join("");
}

function renderMetricSummary(metrics, totals, goals, filterRange, profile) {
  if (!goals) {
    metricSummary.innerHTML = `<p class="muted">Save profile to see intake vs goals for this period.</p>`;
    return;
  }

  const days = rangeDayCount(filterRange);
  metricSummary.innerHTML = "";
  metrics.forEach((key) => {
    const meta = metricMeta(profile, key);
    const value = getEntryValue(totals, key);
    const daily = getGoalForMetric(goals, key, profile);
    const periodGoal = daily * days;
    const target = Math.max(periodGoal, 1);
    const ratio = value / target;
    const pct = Math.round(ratio * 100);
    const barPct = Math.min(100, Math.round(ratio * 100));
    let outlineClass = "metric-outline--red";
    if (ratio >= 0.95) outlineClass = "metric-outline--green";
    else if (ratio >= 0.7) outlineClass = "metric-outline--yellow";

    const card = document.createElement("article");
    card.className = `metric-summary-card ${outlineClass}`;
    card.innerHTML = `
      <h4 class="metric-summary-title" style="color:${meta.color}">${meta.label}</h4>
      <p class="metric-summary-intake"><strong>${formatNumber(value)}</strong> <span class="metric-unit">${meta.unit}</span></p>
      <p class="metric-summary-goal">Target this period: <strong>${formatNumber(target)}</strong> ${meta.unit}</p>
      <div class="metric-summary-progress-row">
        <span class="metric-summary-pct">${pct}% of goal</span>
      </div>
      <div class="metric-summary-track" role="presentation">
        <div class="metric-summary-fill" style="width:${barPct}%;background:${meta.color}"></div>
      </div>
    `;
    metricSummary.appendChild(card);
  });
}

function renderCharts(entries, range, goals, metrics, profile) {
  const avgPoints = buildAverageTrendPoints(entries, range, goals, metrics, profile);
  drawLineChart(progressChart, {
    points: avgPoints,
    lines: [
      { key: "avgPct", label: "Your average", color: "#40a9ff", dashed: false },
      { key: "targetPct", label: "Target (100%)", color: "#f9c74f", dashed: true },
    ],
    yTitle: "Goal progress (%)",
    xTitle: getXAxisTitle(range),
    formatY: (v) => `${Math.round(v)}%`,
    maxY: 100,
    range,
  });

  if (!miniPieCharts) return;
  miniPieCharts.innerHTML = "";
  const rangeEntries = filterEntriesByRange(entries, range);
  const totals = calculateTotals(rangeEntries, profile);
  const dayCount = rangeDayCount(range);
  metrics.forEach((key) => {
    const meta = metricMeta(profile, key);
    const canvas = document.createElement("canvas");
    canvas.height = 130;
    miniPieCharts.appendChild(canvas);
    const dailyGoal = getGoalForMetric(goals, key, profile);
    drawMetricPie(canvas, {
      label: meta.label,
      color: meta.color,
      had: getEntryValue(totals, key),
      goal: dailyGoal * dayCount,
      unit: meta.unit,
    });
  });
}

function drawLineChart(canvas, options) {
  const { points, lines, yTitle, xTitle, formatY, maxY, range } = options;
  const theme = getChartTheme();
  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth || 520;
  const height = canvas.height;
  canvas.width = width;
  ctx.clearRect(0, 0, width, height);

  if (!points.length) {
    ctx.fillStyle = theme.text;
    ctx.font = `14px ${CHART_SANS}`;
    ctx.fillText("No data for this range.", 12, 22);
    return;
  }

  const axisLeft = 56;
  const axisRight = 14;
  const axisTop = 36;
  const axisBottom = 38;
  const plotW = width - axisLeft - axisRight;
  const plotH = height - axisTop - axisBottom;
  const yTickCount = 4;

  drawLegend(ctx, lines, width, theme);

  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= yTickCount; i += 1) {
    const y = axisTop + (plotH * i) / yTickCount;
    ctx.beginPath();
    ctx.moveTo(axisLeft, y);
    ctx.lineTo(width - axisRight, y);
    ctx.stroke();
  }

  const toX = (idx) => axisLeft + (idx / Math.max(points.length - 1, 1)) * plotW;
  const toY = (val) => axisTop + plotH - (val / maxY) * plotH;

  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(axisLeft, axisTop);
  ctx.lineTo(axisLeft, axisTop + plotH);
  ctx.lineTo(width - axisRight, axisTop + plotH);
  ctx.stroke();

  ctx.fillStyle = theme.text;
  ctx.font = `12px ${CHART_SANS}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= yTickCount; i += 1) {
    const value = (maxY * (yTickCount - i)) / yTickCount;
    const y = axisTop + (plotH * i) / yTickCount;
    ctx.fillText(formatY(value), axisLeft - 8, y);
  }

  const xTicks = getXTicks(points, range);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `12px ${CHART_SANS}`;
  xTicks.forEach((tick) => {
    const x = toX(tick.idx);
    ctx.beginPath();
    ctx.moveTo(x, axisTop + plotH);
    ctx.lineTo(x, axisTop + plotH + 4);
    ctx.stroke();
    ctx.fillText(tick.label, x, axisTop + plotH + 6);
  });

  ctx.fillStyle = theme.text;
  ctx.font = `13px ${CHART_SANS}`;
  ctx.textAlign = "center";
  ctx.fillText(xTitle, axisLeft + plotW / 2, height - 2);
  ctx.save();
  ctx.translate(6, axisTop + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = theme.text;
  ctx.font = `13px ${CHART_SANS}`;
  ctx.fillText(yTitle, 0, 0);
  ctx.restore();

  lines.forEach((line) => {
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 2.1;
    ctx.setLineDash(line.dashed ? [5, 4] : []);
    ctx.beginPath();
    points.forEach((point, idx) => {
      const x = toX(idx);
      const y = toY(point[line.key] || 0);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    drawPointDots(ctx, points, toX, toY, line.key, line.color);
  });
}

function drawLegend(ctx, lines, width, theme) {
  const t = theme || getChartTheme();
  let x = 14;
  lines.forEach((line) => {
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 2;
    ctx.setLineDash(line.dashed ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 14, 16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = t.text;
    ctx.font = `12px ${CHART_SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(line.label, x + 20, 16);
    x += Math.min(120, 28 + ctx.measureText(line.label).width + 14);
    if (x > width - 140) x = 14;
  });
}

function drawMetricPie(canvas, metric) {
  const theme = getChartTheme();
  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth || 240;
  const height = canvas.height;
  canvas.width = width;
  ctx.clearRect(0, 0, width, height);

  const had = Math.max(0, metric.had || 0);
  const goal = Math.max(1, metric.goal || 1);
  const remaining = Math.max(0, goal - had);
  const cappedHad = Math.min(had, goal);
  const total = cappedHad + remaining;

  if (goal <= 0) {
    ctx.fillStyle = theme.text;
    ctx.font = `12px ${CHART_SANS}`;
    ctx.fillText("Set profile goals.", 12, 22);
    return;
  }

  const centerX = width * 0.5;
  const centerY = height * 0.47;
  const radius = Math.min(45, height * 0.28);
  const startAngle = -Math.PI / 2;
  const hadAngle = (cappedHad / total) * Math.PI * 2;

  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fillStyle = theme.grid;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(centerX, centerY);
  ctx.arc(centerX, centerY, radius, startAngle, startAngle + hadAngle);
  ctx.closePath();
  ctx.fillStyle = metric.color;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centerX, centerY, radius * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = theme.pieInner;
  ctx.fill();

  ctx.fillStyle = theme.text;
  ctx.font = `600 11px ${CHART_SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(metric.label, centerX, centerY - 8);
  ctx.font = `700 12px ${CHART_SANS}`;
  ctx.fillStyle = metric.color;
  ctx.fillText(`${Math.round((cappedHad / goal) * 100)}%`, centerX, centerY + 9);

  ctx.fillStyle = theme.text;
  ctx.font = `11px ${CHART_SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(`Had: ${formatNumber(had)} ${metric.unit}`, 10, height - 26);
  ctx.fillText(`Need: ${formatNumber(remaining)} ${metric.unit}`, 10, height - 11);
}

function renderEntryList(entries, metrics, profile) {
  entryList.innerHTML = "";
  if (!entries.length) {
    entryList.innerHTML = `<li class="muted" style="padding:12px 8px">No entries yet for this range.</li>`;
    return;
  }

  [...entries]
    .sort((a, b) => parseEntryDate(b.date) - parseEntryDate(a.date))
    .forEach((entry) => {
      const li = document.createElement("li");
      li.className = "entry-row";
      li.dataset.entryId = entry.id;
      const preview = metrics
        .map((key) => {
          const m = metricMeta(profile, key);
          return `${formatNumber(getEntryValue(entry, key))} ${m.unit} ${m.label}`;
        })
        .join(" · ");
      li.innerHTML = `
        <span class="entry-row-date">${entry.date}</span>
        <span class="entry-row-preview" title="${preview}">${preview}</span>
        <div class="entry-row-actions">
          <button type="button" class="entry-menu-btn" aria-label="Entry actions" data-menu-id="${entry.id}">⋯</button>
        </div>
      `;

      li.addEventListener("click", (e) => {
        if (e.target.closest(".entry-menu-btn") || e.target.closest(".entry-menu-dropdown")) return;
        openEntryDetailModal(entry);
      });

      const menuBtn = li.querySelector(".entry-menu-btn");
      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleEntryMenu(entry.id, menuBtn);
      });

      entryList.appendChild(li);
    });
}

function toggleEntryMenu(entryId, anchorBtn) {
  const wasOpen = state.entryMenuOpenId === entryId;
  document.querySelectorAll(".entry-menu-dropdown").forEach((el) => el.remove());
  if (wasOpen) {
    state.entryMenuOpenId = null;
    return;
  }
  state.entryMenuOpenId = entryId;
  const drop = document.createElement("div");
  drop.className = "entry-menu-dropdown";
  drop.innerHTML = `
    <button type="button" data-action="edit" data-id="${entryId}">Edit</button>
    <button type="button" class="danger-item" data-action="delete" data-id="${entryId}">Delete</button>
  `;
  anchorBtn.parentElement.appendChild(drop);
  drop.querySelector('[data-action="edit"]').addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".entry-menu-dropdown").forEach((el) => el.remove());
    state.entryMenuOpenId = null;
    openEntryEditModal(entryId);
  });
  drop.querySelector('[data-action="delete"]').addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".entry-menu-dropdown").forEach((el) => el.remove());
    state.entryMenuOpenId = null;
    deleteEntry(entryId);
  });
}

function openEntryDetailModal(entry) {
  const active = getActiveProfile();
  const notes = entry.notes ? String(entry.notes) : "—";
  const lib = active?.metricLibrary || [];
  const rows = lib
    .map((m) => {
      const v = getEntryValue(entry, m.id);
      return `<div><dt>${escapeHtml(m.name)}</dt><dd>${formatNumber(v)} ${escapeHtml(m.unit)}</dd></div>`;
    })
    .join("");
  entryDetailBody.innerHTML = `
    <dl>
      <div><dt>Date</dt><dd>${entry.date}</dd></div>
      ${rows}
      <div><dt>Source</dt><dd>${entry.source || "—"}</dd></div>
      <div><dt>Notes</dt><dd>${notes}</dd></div>
    </dl>
  `;
  entryDetailModal.classList.remove("hidden");
}

function closeEntryDetailModal() {
  entryDetailModal.classList.add("hidden");
}

function openEntryEditModal(entryId) {
  const active = getActiveProfile();
  if (!active) return;
  const entry = active.entries.find((x) => x.id === entryId);
  if (!entry) return;

  document.getElementById("entryEditId").value = entry.id;
  document.getElementById("entryEditDate").value = entry.date;
  document.getElementById("entryEditNotes").value = entry.notes || "";
  const searchEl = document.getElementById("entryEditMetricSearch");
  if (searchEl) searchEl.value = "";
  fillEntryEditDynamicFields(active, entry);

  closeEntryDetailModal();
  entryEditModal.classList.remove("hidden");
}

function closeEntryEditModal() {
  entryEditModal.classList.add("hidden");
}

function deleteEntry(id) {
  const active = getActiveProfile();
  if (!active) return;
  active.entries = active.entries.filter((x) => x.id !== id);
  persistAll();
  render();
}

function resetEntryForm() {
  state.intakeFormBuiltKey = null;
  intakeForm.reset();
  saveEntryBtn.textContent = "Add Intake";
  setTodayDefault();
}

function calculateGoals(profile) {
  if (!profile || !profile.age || !profile.weight || !profile.height) return null;
  const weightKg = toKg(profile.weight, profile.weightUnit);
  const heightCm = toCm(profile.height, profile.heightUnit);

  const waterMl = Math.round(weightKg * 35);
  const proteinFactor = profile.age >= 55 ? 1.1 : 0.9;
  const proteinG = Math.round(weightKg * proteinFactor);

  const sexOffset = profile.sex === "male" ? 5 : -161;
  const bmrBase = 10 * weightKg + 6.25 * heightCm - 5 * profile.age + sexOffset;
  const caloriesKcal = Math.round(Math.max(1200, bmrBase * 1.35));
  const fiberG = Math.min(40, Math.max(25, Math.round(14 + weightKg * 0.15)));
  const steps = 10000;
  const sleepHrs = 8;

  return { waterMl, proteinG, caloriesKcal, fiberG, steps, sleepHrs };
}

function calculateTotals(entries, profile) {
  const lib = profile?.metricLibrary || [];
  const values = {};
  lib.forEach((m) => {
    values[m.id] = 0;
  });
  entries.forEach((entry) => {
    lib.forEach((m) => {
      values[m.id] += getEntryValue(entry, m.id);
    });
  });
  const out = { values: { ...values } };
  LEGACY_METRIC_KEYS.forEach((k) => {
    out[k] = values[k] || 0;
  });
  return out;
}

function buildAverageTrendPoints(entries, range, goals, metrics, profile) {
  const now = new Date();
  const labels = [];
  const buckets = {};
  const dailyTarget = dailyGoalSumForMetrics(goals, metrics, profile);

  if (range === "day") {
    for (let i = 0; i < 24; i += 1) {
      const key = String(i).padStart(2, "0");
      labels.push(key);
      buckets[key] = { total: 0, avgPct: 0, targetPct: 100 };
    }
  } else if (range === "week") {
    const start = getWeekStart(now);
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = formatDateInput(d);
      labels.push(key);
      buckets[key] = { total: 0, avgPct: 0, targetPct: 100 };
    }
  } else if (range === "month") {
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let i = 1; i <= days; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), i);
      const key = formatDateInput(d);
      labels.push(key);
      buckets[key] = { total: 0, avgPct: 0, targetPct: 100 };
    }
  } else {
    for (let i = 0; i < 12; i += 1) {
      const key = `${now.getFullYear()}-${String(i + 1).padStart(2, "0")}`;
      labels.push(key);
      buckets[key] = { total: 0, avgPct: 0, targetPct: 100 };
    }
  }

  const inRange = filterEntriesByRange(entries, range);
  inRange.forEach((entry) => {
    const date = parseEntryDate(entry.date);
    let key = entry.date;
    if (range === "year") {
      key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    } else if (range === "day") {
      const hour = new Date(entry.createdAt || `${entry.date}T12:00:00`).getHours();
      key = String(hour).padStart(2, "0");
    }
    if (!buckets[key]) return;
    buckets[key].total += metrics.reduce((sum, mkey) => sum + getEntryValue(entry, mkey), 0);
  });

  return labels
    .map((label) => {
      const bucket = buckets[label];
      const targetForBucket = range === "day" ? dailyTarget / 24 : dailyTarget;
      bucket.avgPct = Math.max(0, Math.min(100, (bucket.total / Math.max(targetForBucket, 1)) * 100));
      return { label, ...bucket };
    })
    .filter(Boolean);
}

function filterEntriesByRange(entries, range) {
  const now = new Date();
  return entries.filter((entry) => {
    const d = parseEntryDate(entry.date);
    if (Number.isNaN(d.getTime())) return false;
    if (range === "day") return isSameDate(d, now);
    if (range === "week") return getWeekStart(d).getTime() === getWeekStart(now).getTime();
    if (range === "month") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    if (range === "year") return d.getFullYear() === now.getFullYear();
    return true;
  });
}

function rangeDayCount(range) {
  if (range === "day") return 1;
  if (range === "week") return 7;
  if (range === "month") {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  }
  if (range === "year") return 365;
  return 1;
}

function syncProfileSelect() {
  profileSelect.innerHTML = "";
  state.profiles.forEach((profile) => {
    const option = document.createElement("option");
    option.value = profile.id;
    option.textContent = profile.name || "Unnamed Profile";
    option.selected = profile.id === state.activeProfileId;
    profileSelect.appendChild(option);
  });
  deleteProfileBtn.disabled = state.profiles.length <= 1;
}

function hydrateProfileForm(profile) {
  if (!profile) return;
  document.getElementById("profileName").value = profile.name || "";
  document.getElementById("age").value = profile.age ?? "";
  document.getElementById("weight").value = profile.weight ?? "";
  document.getElementById("weightUnit").value = profile.weightUnit || "kg";
  document.getElementById("height").value = profile.height ?? "";
  document.getElementById("heightUnit").value = profile.heightUnit || "cm";
  document.getElementById("sex").value = profile.sex || "female";
}

function setTodayDefault() {
  const el = document.getElementById("entryDate");
  if (el) el.value = formatDateInput(new Date());
}

function ensureProfileExists() {
  if (!state.profiles.length) {
    const profile = createProfile("My Profile");
    state.profiles.push(profile);
    state.activeProfileId = profile.id;
    persistAll();
    return;
  }
  const exists = state.profiles.some((p) => p.id === state.activeProfileId);
  if (!exists) state.activeProfileId = state.profiles[0].id;
}

function getActiveProfile() {
  return state.profiles.find((p) => p.id === state.activeProfileId) || null;
}

function defaultDashboards() {
  return [
    { id: uid(), name: "Hydration", metrics: ["water", "protein", "calories"] },
    { id: uid(), name: "Macros", metrics: ["protein", "calories", "fiber"] },
    { id: uid(), name: "Wellness", metrics: ["steps", "sleep", "water"] },
  ];
}

function normalizeMetricTriple(metrics, profile) {
  const valid = new Set((profile.metricLibrary || []).map((m) => m.id));
  const order = (profile.metricLibrary || []).map((m) => m.id);
  const list = Array.isArray(metrics) ? metrics.map((k) => String(k)) : [];
  const out = [];
  for (const k of list) {
    if (valid.has(k) && !out.includes(k)) out.push(k);
    if (out.length === 3) break;
  }
  while (out.length < 3) {
    const next = order.find((k) => !out.includes(k));
    if (!next) break;
    out.push(next);
  }
  return out;
}

function createProfile(name) {
  const dashboards = defaultDashboards();
  return {
    id: uid(),
    name,
    age: "",
    weight: "",
    weightUnit: "kg",
    height: "",
    heightUnit: "cm",
    sex: "female",
    entries: [],
    metricLibrary: defaultMetricLibrary(),
    dashboards,
    activeDashboardId: dashboards[0].id,
  };
}

function migrateProfiles() {
  state.profiles.forEach((profile) => {
    if (!profile.metricLibrary || !Array.isArray(profile.metricLibrary) || profile.metricLibrary.length === 0) {
      profile.metricLibrary = defaultMetricLibrary();
    } else {
      const seen = new Set(profile.metricLibrary.map((m) => m.id));
      PRESET_METRICS.forEach((p) => {
        if (!seen.has(p.id)) {
          profile.metricLibrary.unshift({ ...p });
          seen.add(p.id);
        }
      });
      profile.metricLibrary = profile.metricLibrary.map((m) => ({
        id: String(m.id || uid()),
        name: String(m.name || "Metric").slice(0, 48),
        unit: String(m.unit || "units").slice(0, 16),
        color: safeColor(m.color || "#64748b"),
        preset: !!m.preset,
        dailyGoal: m.preset ? null : Math.max(1, Number(m.dailyGoal) || 100),
      }));
    }

    profile.entries = profile.entries.map((entry) => {
      const values =
        entry.values && typeof entry.values === "object" && !Array.isArray(entry.values) ? { ...entry.values } : {};
      LEGACY_METRIC_KEYS.forEach((k) => {
        if (values[k] == null && entry[k] != null) values[k] = Number(entry[k]) || 0;
      });
      const next = { ...entry, values };
      LEGACY_METRIC_KEYS.forEach((k) => {
        next[k] = Number(values[k]) || 0;
      });
      return next;
    });

    if (!profile.dashboards || !Array.isArray(profile.dashboards) || profile.dashboards.length === 0) {
      profile.dashboards = defaultDashboards();
    } else {
      profile.dashboards = profile.dashboards.slice(0, MAX_DASHBOARDS);
      profile.dashboards = profile.dashboards.map((d) => ({
        id: d.id || uid(),
        name: String(d.name || "View").slice(0, 40) || "View",
        metrics: normalizeMetricTriple(d.metrics, profile),
      }));
    }
    const ids = new Set(profile.dashboards.map((d) => d.id));
    if (!profile.activeDashboardId || !ids.has(profile.activeDashboardId)) {
      profile.activeDashboardId = profile.dashboards[0].id;
    }
  });
}

function getActiveDashboard(profile) {
  if (!profile?.dashboards?.length) return null;
  const dash = profile.dashboards.find((d) => d.id === profile.activeDashboardId);
  return dash || profile.dashboards[0];
}

function convertWaterToMl(value, unit) {
  if (unit === "l" || unit === "liter" || unit === "liters") return value * 1000;
  if (unit === "oz" || unit === "ounce" || unit === "ounces") return value * 29.5735;
  return value;
}

function convertProteinToGrams(value, unit) {
  if (unit === "oz" || unit === "ounce" || unit === "ounces") return value * 28.3495;
  return value;
}

function convertCaloriesToKcal(value, unit) {
  if (unit === "cal") return value / 1000;
  return value;
}

function toKg(value, unit) {
  return unit === "lb" ? value * 0.453592 : value;
}

function toCm(value, unit) {
  return unit === "in" ? value * 2.54 : value;
}

function formatDateInput(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseEntryDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  return new Date(value);
}

function getWeekStart(date) {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSameDate(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function uid() {
  return `id_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function formatNumber(value) {
  return Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value || 0);
}

function formatCompact(value) {
  return `${Math.round(value)}%`;
}

function formatIntCompact(value) {
  if (value >= 1000) return `${Math.round(value / 100) / 10}k`;
  return `${Math.round(value)}`;
}

function getXAxisTitle(range) {
  if (range === "day") return "Hours";
  if (range === "week") return "Days";
  if (range === "month") return "Month days";
  return "Months";
}

function getXTicks(points, range) {
  if (!points.length) return [];
  if (range === "day") {
    return [0, 6, 12, 18, 23].map((idx) => ({ idx, label: `${idx}h` }));
  }
  if (range === "week") {
    return [0, 2, 4, 6].map((idx) => ({ idx, label: `D${idx + 1}` }));
  }
  if (range === "month") {
    const max = points.length - 1;
    return [0, Math.floor(max * 0.33), Math.floor(max * 0.66), max].map((idx) => ({
      idx,
      label: `${idx + 1}`,
    }));
  }
  return [0, 3, 6, 9, 11].map((idx) => ({ idx, label: `${idx + 1}` }));
}

function drawPointDots(ctx, points, toX, toY, key, color) {
  ctx.fillStyle = color;
  points.forEach((point, idx) => {
    if (!point[key]) return;
    const x = toX(idx);
    const y = toY(point[key]);
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  });
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function persistAll() {
  localStorage.setItem(STORAGE_KEYS.profiles, JSON.stringify(state.profiles));
  localStorage.setItem(STORAGE_KEYS.activeProfileId, state.activeProfileId);
}

function openProfileScreen() {
  profileScreen.classList.remove("hidden");
}

function closeProfileScreen() {
  profileScreen.classList.add("hidden");
}
