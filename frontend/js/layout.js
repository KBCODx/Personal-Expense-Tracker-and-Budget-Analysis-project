/**
 * FinTrack Shared Layout, Formatting & Navigation Helpers
 */
(function (global) {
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
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric"
    });
  }

  function getProgressStatus(pct) {
    if (pct >= 100) return { cls: "danger", label: "Over Budget", pill: "pill-danger" };
    if (pct >= 80) return { cls: "warning", label: "Warning (>80%)", pill: "pill-warning" };
    if (pct >= 60) return { cls: "moderate", label: "On Track", pill: "pill-info" };
    return { cls: "healthy", label: "Healthy", pill: "pill-success" };
  }

  function showToast(message, type = "success") {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "all 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function updateSidebarHealth() {
    const summary = global.FinTrackData.getMonthSummary();
    const pct = Math.min(summary.budgetUsedPct, 100);
    const pctText = summary.budgetUsedPct.toFixed(1) + "%";

    const fillEl = document.getElementById("sidebarHealthFill");
    const pctEl = document.getElementById("sidebarHealthPct");
    const capEl = document.getElementById("sidebarHealthCaption");
    if (!fillEl || !pctEl || !capEl) return;

    fillEl.style.width = `${pct}%`;
    pctEl.textContent = pctText;
    pctEl.classList.remove("warning", "danger");

    if (summary.budgetUsedPct >= 100) {
      fillEl.style.backgroundColor = "#ef4444";
      pctEl.classList.add("danger");
    } else if (summary.budgetUsedPct >= 80) {
      fillEl.style.backgroundColor = "#f59e0b";
      pctEl.classList.add("warning");
    } else {
      fillEl.style.backgroundColor = "#14b8a6";
    }

    capEl.textContent = `${formatCurrency(summary.totalExpenses)} of ${formatCurrency(summary.monthlyBudget)} used`;
  }

  function populateMonthSelect(selectEl, includeAllOption = false) {
    if (!selectEl) return;
    const state = global.FinTrackData.loadState();
    selectEl.innerHTML = "";
    if (includeAllOption) {
      const opt = document.createElement("option");
      opt.value = "all";
      opt.textContent = "All Months";
      selectEl.appendChild(opt);
    }
    global.FinTrackData.MONTHS.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.key;
      opt.textContent = m.label;
      if (m.key === state.selectedMonth) opt.selected = true;
      selectEl.appendChild(opt);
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
    const resetBtn = document.getElementById("resetDemoBtn");

    function closeSidebar() {
      sidebar?.classList.remove("open");
      backdrop?.classList.remove("open");
    }

    menuToggle?.addEventListener("click", () => {
      sidebar?.classList.toggle("open");
      backdrop?.classList.toggle("open");
    });

    backdrop?.addEventListener("click", closeSidebar);

    resetBtn?.addEventListener("click", () => {
      global.FinTrackData.resetState();
      showToast("Sample data restored to defaults.", "success");
      setTimeout(() => window.location.reload(), 450);
    });

    updateSidebarHealth();
  }

  document.addEventListener("DOMContentLoaded", initLayout);

  global.FinTrackUI = {
    formatCurrency,
    formatDate,
    getProgressStatus,
    showToast,
    updateSidebarHealth,
    populateMonthSelect,
    downloadCSV
  };
})(window);
