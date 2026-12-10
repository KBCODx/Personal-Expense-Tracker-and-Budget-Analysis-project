/**
 * FinTrack Manage Budget Page Controller (Oracle PL/SQL CHECK_BUDGET backed)
 */
(function () {
  const { FinTrackAPI, FinTrackUI } = window;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateSidebarFromOverview(overview) {
    const pct = Math.min(overview.overall_utilization_pct || 0, 100);
    const fillEl = document.getElementById("sidebarHealthFill");
    const pctEl = document.getElementById("sidebarHealthPct");
    const capEl = document.getElementById("sidebarHealthCaption");
    if (!fillEl || !pctEl || !capEl) return;

    fillEl.style.width = `${pct}%`;
    pctEl.textContent = `${(overview.overall_utilization_pct || 0).toFixed(1)}%`;
    pctEl.classList.remove("warning", "danger");

    if (overview.overall_utilization_pct > 100) {
      fillEl.style.backgroundColor = "#ef4444";
      pctEl.classList.add("danger");
    } else if (overview.overall_utilization_pct >= 80) {
      fillEl.style.backgroundColor = "#f59e0b";
      pctEl.classList.add("warning");
    } else {
      fillEl.style.backgroundColor = "#14b8a6";
    }
    capEl.textContent = `${FinTrackUI.formatCurrency(overview.total_expenses)} of ${FinTrackUI.formatCurrency(overview.overall_budget)} used`;
  }

  async function renderBudgetPage() {
    const monthSelect = document.getElementById("monthSelector");
    const selectedMonth = monthSelect.value || "2026-12";
    const { formatCurrency, getProgressStatus } = FinTrackUI;
    const alertBanner = document.getElementById("budgetAlertBanner");
    const alertTitle = document.getElementById("budgetAlertTitle");
    const alertDesc = document.getElementById("budgetAlertDesc");
    const alertTags = document.getElementById("budgetAlertTags");
    const grid = document.getElementById("categoryBudgetGrid");

    try {
      const overview = await FinTrackAPI.getBudgetOverview(selectedMonth);

      // Overall Cap Card
      document.getElementById("overallBudgetInput").value = overview.overall_budget;
      document.getElementById("budgetSpentValue").textContent = formatCurrency(overview.total_expenses);
      document.getElementById("budgetCapValue").textContent = formatCurrency(overview.overall_budget);
      document.getElementById("budgetUsedPctText").textContent =
        `${overview.overall_utilization_pct.toFixed(1)}%`;

      const overallSt = getProgressStatus(overview.overall_utilization_pct);
      const badge = document.getElementById("overallCapBadge");
      badge.textContent = overallSt.label;
      badge.className = `pill ${overallSt.pill}`;

      const fill = document.getElementById("budgetCapProgressFill");
      fill.style.width = `${Math.min(overview.overall_utilization_pct, 100)}%`;
      fill.className = `progress-fill ${overallSt.cls}`;

      // Allocation Summary
      document.getElementById("sumCategoryBudgets").textContent = formatCurrency(
        overview.sum_category_limits
      );
      document.getElementById("warningCategoriesCount").textContent = String(
        (overview.alerts || []).length
      );

      // Warning / Exceeded Banner powered by CHECK_BUDGET
      const alerts = overview.alerts || [];
      const overallHigh = overview.overall_alert_level in { WARNING: 1, EXCEEDED: 1 };

      if (overallHigh || alerts.length > 0) {
        alertBanner.classList.remove("hidden", "critical");
        const hasExceeded =
          overview.overall_alert_level === "EXCEEDED" ||
          alerts.some((a) => a.alert_level === "EXCEEDED");

        if (hasExceeded) {
          alertBanner.classList.add("critical");
          alertTitle.textContent = "Critical Budget Alert: Spending Exceeded 100% Limit";
        } else {
          alertTitle.textContent = "Budget Warning: Spending Reached 80% Threshold";
        }

        alertDesc.textContent = overview.overall_alert_message;
        alertTags.innerHTML = alerts
          .map(
            (a) =>
              `<span class="alert-tag">${escapeHtml(a.category_name)} [${escapeHtml(a.alert_level)}]: ${a.utilization_pct.toFixed(1)}% (${formatCurrency(a.total_spent)} / ${formatCurrency(a.monthly_limit)})</span>`
          )
          .join("");
      } else {
        alertBanner.classList.add("hidden");
      }

      // Category Budget Cards
      grid.innerHTML = (overview.categories || [])
        .map((cat) => {
          const pct = cat.utilization_pct || 0;
          const remaining = cat.remaining_budget || 0;
          const st = getProgressStatus(pct);
          const color = FinTrackUI.getCategoryColor(cat.category_name);
          const cardWarningClass =
            cat.alert_level === "EXCEEDED"
              ? "is-danger"
              : cat.alert_level === "WARNING"
              ? "is-warning"
              : "";

          return `
            <article class="budget-category-card ${cardWarningClass}">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span class="budget-row-name">
                  <span class="category-dot" style="background:${color}"></span>
                  ${escapeHtml(cat.category_name)}
                </span>
                <span class="pill ${st.pill}">${cat.monthly_limit > 0 ? `${pct.toFixed(0)}%` : "No Limit"}</span>
              </div>

              <div class="overall-budget-stats" style="margin-bottom:0;">
                <div>
                  <span class="spent" style="font-size:1.15rem;">${formatCurrency(cat.total_spent)}</span>
                  <span class="limit">of ${formatCurrency(cat.monthly_limit)}</span>
                </div>
              </div>

              <div class="progress-track sm">
                <div class="progress-fill ${st.cls}" style="width:${Math.min(pct, 100)}%"></div>
              </div>

              <div style="font-size:0.78rem; color:var(--text-secondary);">
                ${escapeHtml(cat.alert_message || "")}
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                <span style="font-size:0.8rem; color:${remaining < 0 ? "#dc2626" : "var(--text-muted)"}; font-weight:500;">
                  ${remaining >= 0 ? `${formatCurrency(remaining)} remaining` : `${formatCurrency(Math.abs(remaining))} over limit`}
                </span>
                <button
                  type="button"
                  class="btn btn-secondary btn-sm edit-cat-btn"
                  data-category-id="${cat.category_id}"
                  data-category-name="${escapeHtml(cat.category_name)}"
                  data-limit="${cat.monthly_limit}">
                  Edit Limit
                </button>
              </div>
            </article>`;
        })
        .join("");

      updateSidebarFromOverview(overview);
    } catch (err) {
      alertBanner.classList.remove("hidden");
      alertBanner.classList.add("critical");
      alertTitle.textContent = "Oracle Database / PL/SQL Error";
      alertDesc.textContent = err.message;
      alertTags.innerHTML = "";
      grid.innerHTML = `<div class="card" style="grid-column:1/-1; color:var(--danger-text);">${escapeHtml(err.message)}</div>`;
    }
  }

  function closeModal() {
    document.getElementById("categoryBudgetModal").classList.remove("open");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const monthSelect = document.getElementById("monthSelector");
    FinTrackUI.populateMonthSelect(
      monthSelect,
      FinTrackUI.getRecentCalendarMonths(12),
      FinTrackUI.getSelectedMonth(),
      false
    );
    monthSelect.addEventListener("change", (e) => {
      FinTrackUI.setSelectedMonth(e.target.value);
      renderBudgetPage();
    });

    document.getElementById("overallBudgetInput").addEventListener("input", (e) => {
      FinTrackUI.clearFieldError(e.target);
    });

    document.getElementById("overallBudgetForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const inputEl = document.getElementById("overallBudgetInput");
      FinTrackUI.clearFieldError(inputEl);
      const val = parseFloat(inputEl.value);
      const month = monthSelect.value;
      if (isNaN(val) || val <= 0) {
        FinTrackUI.setFieldError(inputEl, "Enter a positive monthly budget cap.");
        FinTrackUI.showToast("Please enter a valid positive budget cap.", "error");
        return;
      }

      try {
        const res = await FinTrackAPI.setOverallBudget(val, month);
        FinTrackUI.showToast(res.message || "Monthly budget cap updated.", "success");
        FinTrackUI.notifyDataChanged("budget-updated");
        await renderBudgetPage();
      } catch (err) {
        FinTrackUI.showToast(err.message, "error");
      }
    });

    document.getElementById("categoryBudgetGrid").addEventListener("click", (e) => {
      const btn = e.target.closest(".edit-cat-btn");
      if (!btn) return;
      document.getElementById("editCatName").value = btn.dataset.categoryId;
      document.getElementById("displayCatName").value = btn.dataset.categoryName;
      document.getElementById("editCatLimit").value = btn.dataset.limit || 100;
      document.getElementById("categoryBudgetModal").classList.add("open");
    });

    document.getElementById("closeCatModal").addEventListener("click", closeModal);
    document.getElementById("cancelCatModal").addEventListener("click", closeModal);
    document.getElementById("categoryBudgetModal").addEventListener("click", (e) => {
      if (e.target.id === "categoryBudgetModal") closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });
    document.getElementById("editCatLimit").addEventListener("input", (e) => {
      FinTrackUI.clearFieldError(e.target);
    });

    document.getElementById("categoryBudgetForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const limitEl = document.getElementById("editCatLimit");
      FinTrackUI.clearFieldError(limitEl);
      const categoryId = Number(document.getElementById("editCatName").value);
      const limit = parseFloat(limitEl.value);
      const month = monthSelect.value;

      if (isNaN(limit) || limit <= 0) {
        FinTrackUI.setFieldError(limitEl, "Enter a valid positive limit.");
        FinTrackUI.showToast("Enter a valid positive category limit.", "error");
        return;
      }

      try {
        const res = await FinTrackAPI.setCategoryBudget(categoryId, limit, month);
        closeModal();
        const alertLevel = res.budget && res.budget.alert_level;
        const toastType =
          alertLevel === "EXCEEDED" ? "error" : alertLevel === "WARNING" ? "warning" : "success";
        FinTrackUI.showToast(
          res.budget?.alert_message || res.message || "Category budget updated.",
          toastType
        );
        FinTrackUI.notifyDataChanged("budget-updated");
        await renderBudgetPage();
      } catch (err) {
        FinTrackUI.showToast(err.message, "error");
      }
    });

    renderBudgetPage();
  });
})();
