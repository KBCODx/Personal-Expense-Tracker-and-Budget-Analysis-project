/**
 * FinTrack Shared Layout, Formatting, Category Palette & Cross-Tab Sync Helpers
 */
(function (global) {
  const SELECTED_MONTH_KEY = "fintrack_selected_month";
  const SYNC_STORAGE_KEY = "fintrack_last_mutation";

  const CATEGORY_COLORS = {
    "Housing & Rent": "#4f46e5",
    "Food & Dining": "#0d9488",
    "Transportation": "#f59e0b",
    "Utilities": "#0284c7",
    "Shopping": "#ec4899",
    "Healthcare": "#10b981",
    "Entertainment": "#8b5cf6",
    "Salary": "#059669",
    "Freelance": "#14b8a6",
    "Investments": "#6366f1"
  };

  const FALLBACK_PALETTE = [
    "#0d9488",
    "#4f46e5",
    "#f59e0b",
    "#0284c7",
    "#ec4899",
    "#10b981",
    "#8b5cf6",
    "#ef4444"
  ];

  const broadcastChannel =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel("fintrack_updates")
      : null;

  function getCategoryColor(categoryName) {
    if (CATEGORY_COLORS[categoryName]) return CATEGORY_COLORS[categoryName];
    let hash = 0;
    const str = String(categoryName || "");
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
  }

  function getCurrentMonthKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }

  function getSelectedMonth() {
    try {
      return localStorage.getItem(SELECTED_MONTH_KEY) || getCurrentMonthKey();
    } catch {
      return getCurrentMonthKey();
    }
  }

  function setSelectedMonth(monthKey) {
    if (!monthKey || monthKey === "all") return;
    try {
      localStorage.setItem(SELECTED_MONTH_KEY, monthKey);
    } catch {
      // ignore storage errors
    }
  }

  function getRecentCalendarMonths(count = 12) {
    const now = new Date();
    const list = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      list.push({ key, label });
    }
    return list;
  }

  function populateMonthSelect(selectEl, months, selectedMonth, includeAllOption = false) {
    if (!selectEl) return;
    const items = Array.isArray(months) && months.length ? months : getRecentCalendarMonths(12);
    const active = selectedMonth || getSelectedMonth();
    selectEl.innerHTML = "";

    if (includeAllOption) {
      const opt = document.createElement("option");
      opt.value = "all";
      opt.textContent = "All Months";
      selectEl.appendChild(opt);
    }

    items.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.key;
      opt.textContent = m.label;
      if (!includeAllOption && m.key === active) opt.selected = true;
      selectEl.appendChild(opt);
    });
  }

  function formatCurrency(value) {
    const num = Number(value) || 0;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  }

  function formatDate(dateStr) {
    if (!dateStr) return "";
    const parts = String(dateStr).slice(0, 10).split("-");
    if (parts.length !== 3) return dateStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric"
    });
  }

  function getProgressStatus(pct) {
    if (pct > 100) return { cls: "danger", label: "Over Budget", pill: "pill-danger" };
    if (pct >= 80) return { cls: "warning", label: "Warning (>=80%)", pill: "pill-warning" };
    if (pct >= 60) return { cls: "moderate", label: "On Track", pill: "pill-info" };
    return { cls: "healthy", label: "Healthy", pill: "pill-success" };
  }

  function showToast(message, type = "success") {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      container.setAttribute("aria-live", "polite");
      document.body.appendChild(container);
    }

    const icons = {
      success:
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>',
      warning:
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      error:
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
    };

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.setAttribute("role", "status");

    const body = document.createElement("div");
    body.className = "toast-body";
    body.innerHTML = icons[type] || icons.success;

    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    body.appendChild(textSpan);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.textContent = "×";

    const dismiss = () => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "all 0.22s ease";
      setTimeout(() => toast.remove(), 230);
    };

    closeBtn.addEventListener("click", dismiss);
    toast.appendChild(body);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    setTimeout(dismiss, 3600);
  }

  function setFieldError(inputEl, message) {
    if (!inputEl) return;
    inputEl.classList.add("is-invalid");
    const group = inputEl.closest(".form-group");
    if (!group) return;
    let errEl = group.querySelector(".field-error");
    if (!errEl) {
      errEl = document.createElement("span");
      errEl.className = "field-error";
      group.appendChild(errEl);
    }
    errEl.textContent = message || "";
  }

  function clearFieldError(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove("is-invalid");
    const group = inputEl.closest(".form-group");
    const errEl = group?.querySelector(".field-error");
    if (errEl) errEl.textContent = "";
  }

  function clearFormErrors(formEl) {
    if (!formEl) return;
    formEl.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    formEl.querySelectorAll(".field-error").forEach((el) => {
      el.textContent = "";
    });
  }

  function updateSidebarHealth(totalExpenses = 0, monthlyBudget = 0, utilizationPct = 0) {
    const pct = Math.min(Number(utilizationPct) || 0, 100);
    const fillEl = document.getElementById("sidebarHealthFill");
    const pctEl = document.getElementById("sidebarHealthPct");
    const capEl = document.getElementById("sidebarHealthCaption");
    if (!fillEl || !pctEl || !capEl) return;

    fillEl.style.width = `${pct}%`;
    pctEl.textContent = `${(Number(utilizationPct) || 0).toFixed(1)}%`;
    pctEl.classList.remove("warning", "danger");

    if (utilizationPct > 100) {
      fillEl.style.backgroundColor = "#ef4444";
      pctEl.classList.add("danger");
    } else if (utilizationPct >= 80) {
      fillEl.style.backgroundColor = "#f59e0b";
      pctEl.classList.add("warning");
    } else {
      fillEl.style.backgroundColor = "#14b8a6";
    }

    capEl.textContent = `${formatCurrency(totalExpenses)} of ${formatCurrency(monthlyBudget)} used`;
  }

  async function refreshSidebarHealthFromOracle() {
    if (!global.FinTrackAPI || !global.FinTrackAPI.getBudgetOverview) return;
    try {
      const overview = await global.FinTrackAPI.getBudgetOverview(getSelectedMonth());
      updateSidebarHealth(
        overview.total_expenses,
        overview.overall_budget,
        overview.overall_utilization_pct
      );
    } catch {
      const capEl = document.getElementById("sidebarHealthCaption");
      if (capEl) capEl.textContent = "Connect Oracle DB to load budget";
    }
  }

  function notifyDataChanged(reason = "mutation") {
    const payload = { reason, timestamp: Date.now() };
    if (broadcastChannel) {
      broadcastChannel.postMessage(payload);
    }
    try {
      localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }

  function onDataChanged(callback) {
    if (typeof callback !== "function") return;
    if (broadcastChannel) {
      broadcastChannel.addEventListener("message", (event) => {
        callback(event.data || {});
      });
    }
    window.addEventListener("storage", (event) => {
      if (event.key === SYNC_STORAGE_KEY && event.newValue) {
        try {
          callback(JSON.parse(event.newValue));
        } catch {
          callback({});
        }
      }
    });
  }

  function downloadCSV(filename, headers, rows) {
    const escapeCell = (val) => {
      const str = String(val ?? "");
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const lines = [headers.map(escapeCell).join(",")];
    rows.forEach((row) => lines.push(row.map(escapeCell).join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function initLayout() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebarBackdrop");
    const menuToggle = document.getElementById("menuToggle");
    const refreshBtn = document.getElementById("refreshAppBtn");

    function closeSidebar() {
      sidebar?.classList.remove("open");
      backdrop?.classList.remove("open");
    }

    menuToggle?.addEventListener("click", () => {
      sidebar?.classList.toggle("open");
      backdrop?.classList.toggle("open");
    });

    backdrop?.addEventListener("click", closeSidebar);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeSidebar();
    });

    document.querySelectorAll(".sidebar-nav .nav-link").forEach((link) => {
      link.addEventListener("click", closeSidebar);
    });

    refreshBtn?.addEventListener("click", () => {
      window.location.reload();
    });
  }

  document.addEventListener("DOMContentLoaded", initLayout);

  global.FinTrackUI = {
    getCategoryColor,
    getCurrentMonthKey,
    getSelectedMonth,
    setSelectedMonth,
    getRecentCalendarMonths,
    populateMonthSelect,
    formatCurrency,
    formatDate,
    getProgressStatus,
    showToast,
    setFieldError,
    clearFieldError,
    clearFormErrors,
    updateSidebarHealth,
    refreshSidebarHealthFromOracle,
    notifyDataChanged,
    onDataChanged,
    downloadCSV
  };
})(window);
