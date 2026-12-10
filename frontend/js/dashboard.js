/**
 * FinTrack Dashboard Page Controller (100% Oracle Database & PL/SQL Backed)
 */
(function () {
  const { FinTrackAPI, FinTrackUI, FinTrackCharts } = window;
  let isLoading = false;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setLoadingState(loading) {
    isLoading = loading;
    const loadingBanner = document.getElementById("dashboardLoading");
    const refreshBtn = document.getElementById("refreshDashboardBtn");
    const monthSelect = document.getElementById("monthSelector");

    loadingBanner?.classList.toggle("hidden", !loading);
    if (refreshBtn) refreshBtn.disabled = loading;
    if (monthSelect) monthSelect.disabled = loading;
  }

  function showError(message) {
    document.getElementById("dashboardErrorTitle").textContent =
      "Unable to Load Dashboard from Oracle Database";
    document.getElementById("dashboardErrorMessage").textContent = message;
    document.getElementById("dashboardErrorBanner").classList.remove("hidden");
    document.getElementById("budgetWarningSection").classList.add("hidden");

    ["kpiIncome", "kpiExpenses", "kpiBalance", "kpiBudget", "kpiTotalSavings"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "--";
    });
    document.getElementById("recentTransactionsBody").innerHTML =
      `<tr><td colspan="5" class="empty-state" style="color:var(--danger-text);">${escapeHtml(message)}</td></tr>`;
    document.getElementById("categoryProgressList").innerHTML =
      `<p class="card-subtitle" style="color:var(--danger-text);">${escapeHtml(message)}</p>`;
  }

  function hideError() {
    document.getElementById("dashboardErrorBanner").classList.add("hidden");
  }

  function renderDashboardPayload(data) {
    const { formatCurrency, formatDate, getProgressStatus, getCategoryColor } = FinTrackUI;
    const kpis = data.kpis || {};
    const categories = data.categories || [];
    const alerts = data.alerts || [];
    const trends = data.monthly_trends || [];
    const recent = data.recent_transactions || [];

    // Populate Month Selector from Oracle available_months
    const monthSelect = document.getElementById("monthSelector");
    FinTrackUI.populateMonthSelect(monthSelect, data.available_months, data.selected_month, false);
    FinTrackUI.setSelectedMonth(data.selected_month);

    // 1. 5 KPI Cards
    document.getElementById("kpiIncome").textContent = formatCurrency(kpis.total_income);
    document.getElementById("kpiIncomeCount").textContent =
      `${kpis.income_count || 0} deposit${kpis.income_count === 1 ? "" : "s"}`;

    document.getElementById("kpiExpenses").textContent = formatCurrency(kpis.total_expenses);
    document.getElementById("kpiExpenseCount").textContent =
      `${kpis.expense_count || 0} expense${kpis.expense_count === 1 ? "" : "s"}`;

    const overallStatus = getProgressStatus(kpis.budget_utilization_pct || 0);
    const expenseBadge = document.getElementById("kpiExpenseBadge");
    expenseBadge.textContent = `${(kpis.budget_utilization_pct || 0).toFixed(1)}% of budget`;
    expenseBadge.className = `pill ${overallStatus.pill}`;

    document.getElementById("kpiBalance").textContent = formatCurrency(kpis.remaining_balance);
    const savingsBadge = document.getElementById("kpiSavingsBadge");
    savingsBadge.textContent = `${Number(kpis.savings_rate || 0).toFixed(1)}% saved`;
    savingsBadge.className = `pill ${(kpis.remaining_balance || 0) >= 0 ? "pill-info" : "pill-danger"}`;

    document.getElementById("kpiBudget").textContent = formatCurrency(kpis.monthly_budget);
    const budgetRem = Number(kpis.budget_remaining || 0);
    document.getElementById("kpiBudgetRemaining").textContent =
      budgetRem >= 0
        ? `${formatCurrency(budgetRem)} left in cap`
        : `${formatCurrency(Math.abs(budgetRem))} over cap`;

    document.getElementById("kpiTotalSavings").textContent = formatCurrency(kpis.total_savings);
    const monthlySavings = Number(kpis.monthly_savings || 0);
    const monthlySavingsPill = document.getElementById("kpiMonthlySavingsPill");
    monthlySavingsPill.textContent =
      `${monthlySavings >= 0 ? "+" : "-"}${formatCurrency(Math.abs(monthlySavings))}/mo`;
    monthlySavingsPill.className = `pill ${monthlySavings >= 0 ? "pill-success" : "pill-danger"}`;

    // 2. Budget Warning Notifications
    const warningSection = document.getElementById("budgetWarningSection");
    const warningTitle = document.getElementById("warningTitle");
    const warningMessage = document.getElementById("warningMessage");
    const warningTags = document.getElementById("warningTags");

    const overallHigh =
      kpis.overall_alert_level === "WARNING" || kpis.overall_alert_level === "EXCEEDED";

    if (overallHigh || alerts.length > 0) {
      warningSection.classList.remove("hidden", "critical");
      const hasExceeded =
        kpis.overall_alert_level === "EXCEEDED" ||
        alerts.some((a) => a.alert_level === "EXCEEDED");

      if (hasExceeded) {
        warningSection.classList.add("critical");
        warningTitle.textContent = "Critical Budget Alert: Spending Exceeds 100% Limit";
      } else {
        warningTitle.textContent = "Budget Warning: Spending Has Reached 80% of Budget";
      }

      warningMessage.textContent = kpis.overall_alert_message || "";
      warningTags.innerHTML = alerts
        .map(
          (a) =>
            `<span class="alert-tag">${escapeHtml(a.category_name)} [${escapeHtml(a.alert_level)}]: ${Number(a.utilization_pct).toFixed(1)}% (${formatCurrency(a.total_spent)} / ${formatCurrency(a.monthly_limit)})</span>`
        )
        .join("");
    } else {
      warningSection.classList.add("hidden");
    }

    // 3. Budget Utilization Percentage & Category Progress
    document.getElementById("progressSpentAmount").textContent = formatCurrency(kpis.total_expenses);
    document.getElementById("progressBudgetLimit").textContent = formatCurrency(kpis.monthly_budget);
    document.getElementById("progressPctLabel").textContent =
      `${Number(kpis.budget_utilization_pct || 0).toFixed(1)}%`;

    const overallPill = document.getElementById("overallBudgetPill");
    overallPill.textContent = overallStatus.label;
    overallPill.className = `pill ${overallStatus.pill}`;

    const overallFill = document.getElementById("overallProgressFill");
    overallFill.style.width = `${Math.min(Number(kpis.budget_utilization_pct || 0), 100)}%`;
    overallFill.className = `progress-fill ${overallStatus.cls}`;

    document.getElementById("overallProgressNote").textContent =
      budgetRem >= 0
        ? `${formatCurrency(budgetRem)} remaining before reaching your monthly budget limit.`
        : `Monthly budget exceeded by ${formatCurrency(Math.abs(budgetRem))}.`;

    const catList = document.getElementById("categoryProgressList");
    const topCategories = [...categories]
      .sort((a, b) => b.utilization_pct - a.utilization_pct)
      .slice(0, 5);

    if (!topCategories.length) {
      catList.innerHTML = `<p class="card-subtitle">No expense categories found in Oracle.</p>`;
    } else {
      catList.innerHTML = topCategories
        .map((item) => {
          const st = getProgressStatus(item.utilization_pct || 0);
          const dotColor = getCategoryColor(item.category_name);
          return `
            <div class="budget-row-item">
              <div class="budget-row-top">
                <span class="budget-row-name">
                  <span class="category-dot" style="background:${dotColor}"></span>
                  ${escapeHtml(item.category_name)}
                </span>
                <span class="budget-row-nums">${formatCurrency(item.total_spent)} / ${formatCurrency(item.monthly_limit)} (${Number(item.utilization_pct || 0).toFixed(0)}%)</span>
              </div>
              <div class="progress-track sm">
                <div class="progress-fill ${st.cls}" style="width:${Math.min(item.utilization_pct || 0, 100)}%"></div>
              </div>
            </div>`;
        })
        .join("");
    }

    // 4. Three Requested Chart.js Charts
    FinTrackCharts.renderIncomeVsExpenseBarChart("incomeVsExpenseBarChart", trends);
    FinTrackCharts.renderCategoryDoughnutChart("categoryDoughnutChart", categories);
    FinTrackCharts.renderMonthlySpendingLineChart("monthlySpendingLineChart", trends);

    // 5. Recent Transactions Table
    const tbody = document.getElementById("recentTransactionsBody");
    if (!recent.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No transactions recorded in Oracle for this month.</td></tr>`;
    } else {
      tbody.innerHTML = recent
        .map((tx) => {
          const isExpense = tx.transaction_type === "Expense";
          const dotColor = isExpense ? getCategoryColor(tx.category_name) : "#10b981";
          return `
            <tr>
              <td>${formatDate(tx.transaction_date)}</td>
              <td><strong>${escapeHtml(tx.description)}</strong></td>
              <td>
                <span class="category-badge">
                  <span class="category-dot" style="background:${dotColor}"></span>
                  ${escapeHtml(tx.category_name)}
                </span>
              </td>
              <td><span class="pill ${isExpense ? "pill-neutral" : "pill-success"}">${escapeHtml(tx.transaction_type)}</span></td>
              <td class="text-right amount-cell ${isExpense ? "expense" : "income"}">
                ${isExpense ? "-" : "+"}${formatCurrency(tx.amount)}
              </td>
            </tr>`;
        })
        .join("");
    }

    FinTrackUI.updateSidebarHealth(
      kpis.total_expenses,
      kpis.monthly_budget,
      kpis.budget_utilization_pct
    );
  }

  async function loadDashboard(showToastOnRefresh = false) {
    if (isLoading) return;
    setLoadingState(true);
    hideError();

    const monthSelect = document.getElementById("monthSelector");
    const targetMonth =
      (monthSelect && monthSelect.value) || FinTrackUI.getSelectedMonth();

    try {
      const data = await FinTrackAPI.getDashboard(targetMonth);
      renderDashboardPayload(data);
      if (showToastOnRefresh) {
        FinTrackUI.showToast("Dashboard synchronized with Oracle Database.", "success");
      }
    } catch (err) {
      showError(err.message);
      FinTrackUI.updateSidebarHealth(0, 0, 0);
    } finally {
      setLoadingState(false);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const monthSelect = document.getElementById("monthSelector");
    FinTrackUI.populateMonthSelect(
      monthSelect,
      FinTrackUI.getRecentCalendarMonths(12),
      FinTrackUI.getSelectedMonth(),
      false
    );

    monthSelect?.addEventListener("change", (e) => {
      FinTrackUI.setSelectedMonth(e.target.value);
      loadDashboard(false);
    });

    document.getElementById("refreshDashboardBtn")?.addEventListener("click", () => {
      loadDashboard(true);
    });

    document.getElementById("retryDashboardBtn")?.addEventListener("click", () => {
      loadDashboard(true);
    });

    // Auto-update whenever a transaction or budget is added/edited/deleted
    FinTrackUI.onDataChanged(() => {
      loadDashboard(false);
    });

    // Auto-refresh when returning via browser Back/Forward cache or switching back to tab
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) loadDashboard(false);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        loadDashboard(false);
      }
    });

    loadDashboard(false);
  });
})();
