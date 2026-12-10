/**
 * FinTrack Dashboard Page Controller
 */
(function () {
  const { FinTrackData, FinTrackUI, FinTrackCharts } = window;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderDashboard() {
    const summary = FinTrackData.getMonthSummary();
    const series = FinTrackData.getMonthlySeries();
    const { formatCurrency, formatDate, getProgressStatus } = FinTrackUI;

    // 1. KPI Cards
    const incomeTxCount = summary.transactions.filter((t) => t.type === "income").length;
    const expenseTxCount = summary.transactions.filter((t) => t.type === "expense").length;
    const savingsRate =
      summary.totalIncome > 0
        ? ((summary.remainingBalance / summary.totalIncome) * 100).toFixed(1)
        : "0.0";
    const budgetRemaining = summary.monthlyBudget - summary.totalExpenses;

    document.getElementById("kpiIncome").textContent = formatCurrency(summary.totalIncome);
    document.getElementById("kpiIncomeCount").textContent =
      `${incomeTxCount} deposit${incomeTxCount === 1 ? "" : "s"} this month`;

    document.getElementById("kpiExpenses").textContent = formatCurrency(summary.totalExpenses);
    document.getElementById("kpiExpenseCount").textContent =
      `${expenseTxCount} expense${expenseTxCount === 1 ? "" : "s"}`;

    const expenseBadge = document.getElementById("kpiExpenseBadge");
    const overallStatus = getProgressStatus(summary.budgetUsedPct);
    expenseBadge.textContent = `${summary.budgetUsedPct.toFixed(1)}% of budget`;
    expenseBadge.className = `pill ${overallStatus.pill}`;

    document.getElementById("kpiBalance").textContent = formatCurrency(summary.remainingBalance);
    const savingsBadge = document.getElementById("kpiSavingsBadge");
    savingsBadge.textContent = `${savingsRate}% saved`;
    savingsBadge.className = `pill ${summary.remainingBalance >= 0 ? "pill-info" : "pill-danger"}`;

    document.getElementById("kpiBudget").textContent = formatCurrency(summary.monthlyBudget);
    document.getElementById("kpiBudgetRemaining").textContent =
      budgetRemaining >= 0
        ? `${formatCurrency(budgetRemaining)} left in cap`
        : `${formatCurrency(Math.abs(budgetRemaining))} over cap`;

    // 2. Budget Warning Section (>80% threshold)
    const warningSection = document.getElementById("budgetWarningSection");
    const warningTitle = document.getElementById("warningTitle");
    const warningMessage = document.getElementById("warningMessage");
    const warningTags = document.getElementById("warningTags");

    const overallHigh = summary.budgetUsedPct >= 80;
    const catWarnings = summary.categoryWarnings;

    if (overallHigh || catWarnings.length > 0) {
      warningSection.classList.remove("hidden", "critical");
      if (summary.budgetUsedPct >= 100 || catWarnings.some((c) => c.pct >= 100)) {
        warningSection.classList.add("critical");
        warningTitle.textContent = "Critical Budget Alert: Spending Exceeds 100% Limit";
      } else {
        warningTitle.textContent = "Budget Warning: Spending Has Exceeded 80% of Budget";
      }

      if (overallHigh) {
        const diff = summary.monthlyBudget - summary.totalExpenses;
        warningMessage.textContent =
          diff >= 0
            ? `You have used ${summary.budgetUsedPct.toFixed(1)}% (${formatCurrency(summary.totalExpenses)}) of your ${formatCurrency(summary.monthlyBudget)} monthly budget. Only ${formatCurrency(diff)} remains before reaching your cap.`
            : `You have exceeded your ${formatCurrency(summary.monthlyBudget)} monthly budget by ${formatCurrency(Math.abs(diff))} (${summary.budgetUsedPct.toFixed(1)}% used).`;
      } else {
        warningMessage.textContent = `Overall spending is ${summary.budgetUsedPct.toFixed(1)}% of your monthly cap, but ${catWarnings.length} categor${catWarnings.length === 1 ? "y has" : "ies have"} crossed the 80% threshold.`;
      }

      warningTags.innerHTML = catWarnings
        .map(
          (w) =>
            `<span class="alert-tag">${escapeHtml(w.category)}: ${w.pct.toFixed(0)}% (${formatCurrency(w.spent)} / ${formatCurrency(w.limit)})</span>`
        )
        .join("");
    } else {
      warningSection.classList.add("hidden");
    }

    // 3. Budget Progress Indicator
    document.getElementById("progressSpentAmount").textContent = formatCurrency(summary.totalExpenses);
    document.getElementById("progressBudgetLimit").textContent = formatCurrency(summary.monthlyBudget);
    document.getElementById("progressPctLabel").textContent = `${summary.budgetUsedPct.toFixed(1)}%`;

    const overallPill = document.getElementById("overallBudgetPill");
    overallPill.textContent = overallStatus.label;
    overallPill.className = `pill ${overallStatus.pill}`;

    const overallFill = document.getElementById("overallProgressFill");
    overallFill.style.width = `${Math.min(summary.budgetUsedPct, 100)}%`;
    overallFill.className = `progress-fill ${overallStatus.cls}`;

    document.getElementById("overallProgressNote").textContent =
      budgetRemaining >= 0
        ? `${formatCurrency(budgetRemaining)} remaining for the rest of this month.`
        : `Budget exceeded by ${formatCurrency(Math.abs(budgetRemaining))}. Consider adjusting limits or cutting discretionary spend.`;

    // Category Progress List (top 5 by utilization %)
    const catList = document.getElementById("categoryProgressList");
    const catItems = Object.keys(summary.categoryBudgets)
      .map((cat) => {
        const limit = summary.categoryBudgets[cat] || 0;
        const spent = summary.categoryTotals[cat] || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        return { cat, limit, spent, pct };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 5);

    catList.innerHTML = catItems
      .map((item) => {
        const st = getProgressStatus(item.pct);
        const dotColor = FinTrackData.getCategoryColor(item.cat);
        return `
          <div class="budget-row-item">
            <div class="budget-row-top">
              <span class="budget-row-name">
                <span class="category-dot" style="background:${dotColor}"></span>
                ${escapeHtml(item.cat)}
              </span>
              <span class="budget-row-nums">${formatCurrency(item.spent)} / ${formatCurrency(item.limit)} (${item.pct.toFixed(0)}%)</span>
            </div>
            <div class="progress-track sm">
              <div class="progress-fill ${st.cls}" style="width:${Math.min(item.pct, 100)}%"></div>
            </div>
          </div>`;
      })
      .join("");

    // 4. Charts
    FinTrackCharts.renderMonthlyExpenseChart("monthlyExpenseChart", series);
    FinTrackCharts.renderCategoryPieChart("categoryPieChart", summary.categoryTotals);

    // 5. Recent Transactions Table (Latest 6)
    const tbody = document.getElementById("recentTransactionsBody");
    const recent = summary.transactions.slice(0, 6);
    if (!recent.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No transactions recorded for this month yet.</td></tr>`;
    } else {
      tbody.innerHTML = recent
        .map((tx) => {
          const isExpense = tx.type === "expense";
          const dotColor = isExpense ? FinTrackData.getCategoryColor(tx.category) : "#10b981";
          return `
            <tr>
              <td>${formatDate(tx.date)}</td>
              <td><strong>${escapeHtml(tx.title)}</strong></td>
              <td>
                <span class="category-badge">
                  <span class="category-dot" style="background:${dotColor}"></span>
                  ${escapeHtml(tx.category)}
                </span>
              </td>
              <td>${escapeHtml(tx.method)}</td>
              <td><span class="pill ${isExpense ? "pill-neutral" : "pill-success"}">${isExpense ? "Expense" : "Income"}</span></td>
              <td class="text-right amount-cell ${isExpense ? "expense" : "income"}">
                ${isExpense ? "-" : "+"}${formatCurrency(tx.amount)}
              </td>
            </tr>`;
        })
        .join("");
    }

    FinTrackUI.updateSidebarHealth();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const monthSelect = document.getElementById("monthSelector");
    FinTrackUI.populateMonthSelect(monthSelect, false);
    monthSelect?.addEventListener("change", (e) => {
      FinTrackData.setSelectedMonth(e.target.value);
      renderDashboard();
    });
    renderDashboard();
  });
})();
