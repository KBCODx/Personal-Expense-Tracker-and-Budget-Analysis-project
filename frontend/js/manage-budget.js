/**
 * FinTrack Manage Budget Page Controller
 */
(function () {
  const { FinTrackData, FinTrackUI } = window;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderBudgetPage() {
    const summary = FinTrackData.getMonthSummary();
    const { formatCurrency, getProgressStatus } = FinTrackUI;

    // Overall Cap Card
    document.getElementById("overallBudgetInput").value = summary.monthlyBudget;
    document.getElementById("budgetSpentValue").textContent = formatCurrency(summary.totalExpenses);
    document.getElementById("budgetCapValue").textContent = formatCurrency(summary.monthlyBudget);
    document.getElementById("budgetUsedPctText").textContent = `${summary.budgetUsedPct.toFixed(1)}%`;

    const overallSt = getProgressStatus(summary.budgetUsedPct);
    const badge = document.getElementById("overallCapBadge");
    badge.textContent = overallSt.label;
    badge.className = `pill ${overallSt.pill}`;

    const fill = document.getElementById("budgetCapProgressFill");
    fill.style.width = `${Math.min(summary.budgetUsedPct, 100)}%`;
    fill.className = `progress-fill ${overallSt.cls}`;

    // Allocation Summary
    const sumCat = Object.values(summary.categoryBudgets).reduce((a, b) => a + b, 0);
    document.getElementById("sumCategoryBudgets").textContent = formatCurrency(sumCat);
    document.getElementById("warningCategoriesCount").textContent = String(summary.categoryWarnings.length);

    // Warning Banner
    const alertBanner = document.getElementById("budgetAlertBanner");
    const alertTitle = document.getElementById("budgetAlertTitle");
    const alertDesc = document.getElementById("budgetAlertDesc");
    if (summary.budgetUsedPct >= 80 || summary.categoryWarnings.length > 0) {
      alertBanner.classList.remove("hidden", "critical");
      if (summary.budgetUsedPct >= 100 || summary.categoryWarnings.some((c) => c.pct >= 100)) {
        alertBanner.classList.add("critical");
        alertTitle.textContent = "Critical Budget Alert: Limit Exceeded";
      } else {
        alertTitle.textContent = "Budget Warning: Spending Exceeds 80% Threshold";
      }
      alertDesc.textContent = `Overall utilization is ${summary.budgetUsedPct.toFixed(1)}%, and ${summary.categoryWarnings.length} categor${summary.categoryWarnings.length === 1 ? "y is" : "ies are"} at or above 80% usage.`;
    } else {
      alertBanner.classList.add("hidden");
    }

    // Category Budget Cards
    const grid = document.getElementById("categoryBudgetGrid");
    grid.innerHTML = FinTrackData.CATEGORIES.map((cat) => {
      const limit = summary.categoryBudgets[cat.name] || 0;
      const spent = summary.categoryTotals[cat.name] || 0;
      const pct = limit > 0 ? (spent / limit) * 100 : 0;
      const remaining = limit - spent;
      const st = getProgressStatus(pct);
      const cardWarningClass = pct >= 100 ? "is-danger" : pct >= 80 ? "is-warning" : "";

      return `
        <article class="budget-category-card ${cardWarningClass}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="budget-row-name">
              <span class="category-dot" style="background:${cat.color}"></span>
              ${escapeHtml(cat.name)}
            </span>
            <span class="pill ${st.pill}">${pct.toFixed(0)}%</span>
          </div>

          <div class="overall-budget-stats" style="margin-bottom:0;">
            <div>
              <span class="spent" style="font-size:1.15rem;">${formatCurrency(spent)}</span>
              <span class="limit">of ${formatCurrency(limit)}</span>
            </div>
          </div>

          <div class="progress-track sm">
            <div class="progress-fill ${st.cls}" style="width:${Math.min(pct, 100)}%"></div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
            <span style="font-size:0.8rem; color:${remaining < 0 ? "#dc2626" : "var(--text-muted)"}; font-weight:500;">
              ${remaining >= 0 ? `${formatCurrency(remaining)} remaining` : `${formatCurrency(Math.abs(remaining))} over limit`}
            </span>
            <button type="button" class="btn btn-secondary btn-sm edit-cat-btn" data-category="${escapeHtml(cat.name)}" data-limit="${limit}">
              Edit Limit
            </button>
          </div>
        </article>`;
    }).join("");

    FinTrackUI.updateSidebarHealth();
  }

  function closeModal() {
    document.getElementById("categoryBudgetModal").classList.remove("open");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const monthSelect = document.getElementById("monthSelector");
    FinTrackUI.populateMonthSelect(monthSelect, false);
    monthSelect.addEventListener("change", (e) => {
      FinTrackData.setSelectedMonth(e.target.value);
      renderBudgetPage();
    });

    document.getElementById("overallBudgetForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = parseFloat(document.getElementById("overallBudgetInput").value);
      if (isNaN(val) || val <= 0) {
        FinTrackUI.showToast("Please enter a valid positive budget cap.", "error");
        return;
      }
      FinTrackData.updateOverallBudget(val);
      FinTrackUI.showToast("Monthly budget cap updated.", "success");
      renderBudgetPage();
    });

    document.getElementById("categoryBudgetGrid").addEventListener("click", (e) => {
      const btn = e.target.closest(".edit-cat-btn");
      if (!btn) return;
      document.getElementById("editCatName").value = btn.dataset.category;
      document.getElementById("displayCatName").value = btn.dataset.category;
      document.getElementById("editCatLimit").value = btn.dataset.limit;
      document.getElementById("categoryBudgetModal").classList.add("open");
    });

    document.getElementById("closeCatModal").addEventListener("click", closeModal);
    document.getElementById("cancelCatModal").addEventListener("click", closeModal);

    document.getElementById("categoryBudgetForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const cat = document.getElementById("editCatName").value;
      const limit = parseFloat(document.getElementById("editCatLimit").value);
      if (isNaN(limit) || limit <= 0) {
        FinTrackUI.showToast("Enter a valid category limit.", "error");
        return;
      }
      FinTrackData.updateCategoryBudget(cat, limit);
      closeModal();
      FinTrackUI.showToast(`${cat} budget updated.`, "success");
      renderBudgetPage();
    });

    renderBudgetPage();
  });
})();
