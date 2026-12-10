/**
 * FinTrack Dashboard Page Controller (Oracle Database & PL/SQL CHECK_BUDGET backed)
 */
(function () {
  const { FinTrackAPI, FinTrackData, FinTrackUI, FinTrackCharts } = window;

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

  function buildMonthlySeriesFromOracle(allTransactions, overallBudget) {
    const orderedMonths = [...FinTrackData.MONTHS].reverse();
    return orderedMonths.map((m) => {
      const monthTx = allTransactions.filter((t) => t.transaction_date.startsWith(m.key));
      const expenses = monthTx
        .filter((t) => t.transaction_type === "Expense")
        .reduce((sum, t) => sum + t.amount, 0);
      const income = monthTx
        .filter((t) => t.transaction_type === "Income")
        .reduce((sum, t) => sum + t.amount, 0);
      return {
        key: m.key,
        shortLabel: m.label.split(" ")[0].slice(0, 3) + " " + m.label.split(" ")[1].slice(2),
        label: m.label,
        expenses,
        income,
        budget: overallBudget
      };
    });
  }

  async function renderDashboard() {
    const monthSelect = document.getElementById("monthSelector");
    const selectedMonth = monthSelect.value || "2026-12";
    const { formatCurrency, formatDate, getProgressStatus } = FinTrackUI;

    const warningSection = document.getElementById("budgetWarningSection");
    const warningTitle = document.getElementById("warningTitle");
    const warningMessage = document.getElementById("warningMessage");
    const warningTags = document.getElementById("warningTags");

    try {
      const [overview, monthTxRes, allTxRes] = await Promise.all([
        FinTrackAPI.getBudgetOverview(selectedMonth),
        FinTrackAPI.listTransactions({ month: selectedMonth, sort: "date-desc" }),
        FinTrackAPI.listTransactions({ sort: "date-desc" })
      ]);

      // 1. KPI Cards
      const savingsRate =
        overview.total_income > 0
          ? ((overview.remaining_balance / overview.total_income) * 100).toFixed(1)
          : "0.0";
      const budgetRemaining = overview.overall_remaining;

      document.getElementById("kpiIncome").textContent = formatCurrency(overview.total_income);
      document.getElementById("kpiIncomeCount").textContent =
        `${overview.income_count} deposit${overview.income_count === 1 ? "" : "s"} this month`;

      document.getElementById("kpiExpenses").textContent = formatCurrency(overview.total_expenses);
      document.getElementById("kpiExpenseCount").textContent =
        `${overview.expense_count} expense${overview.expense_count === 1 ? "" : "s"}`;

      const expenseBadge = document.getElementById("kpiExpenseBadge");
      const overallStatus = getProgressStatus(overview.overall_utilization_pct);
      expenseBadge.textContent = `${overview.overall_utilization_pct.toFixed(1)}% of budget`;
      expenseBadge.className = `pill ${overallStatus.pill}`;

      document.getElementById("kpiBalance").textContent = formatCurrency(overview.remaining_balance);
      const savingsBadge = document.getElementById("kpiSavingsBadge");
      savingsBadge.textContent = `${savingsRate}% saved`;
      savingsBadge.className = `pill ${overview.remaining_balance >= 0 ? "pill-info" : "pill-danger"}`;

      document.getElementById("kpiBudget").textContent = formatCurrency(overview.overall_budget);
      document.getElementById("kpiBudgetRemaining").textContent =
        budgetRemaining >= 0
          ? `${formatCurrency(budgetRemaining)} left in cap`
          : `${formatCurrency(Math.abs(budgetRemaining))} over cap`;

      // 2. Budget Alerts Section (powered by Oracle PL/SQL CHECK_BUDGET)
      const catAlerts = overview.alerts || [];
      const overallHigh =
        overview.overall_alert_level === "WARNING" || overview.overall_alert_level === "EXCEEDED";

      if (overallHigh || catAlerts.length > 0) {
        warningSection.classList.remove("hidden", "critical");
        const hasExceeded =
          overview.overall_alert_level === "EXCEEDED" ||
          catAlerts.some((a) => a.alert_level === "EXCEEDED");

        if (hasExceeded) {
          warningSection.classList.add("critical");
          warningTitle.textContent = "Critical Budget Alert: Spending Exceeds 100% Limit";
        } else {
          warningTitle.textContent = "Budget Warning: Spending Has Reached 80% of Budget";
        }

        warningMessage.textContent = overview.overall_alert_message;
        warningTags.innerHTML = catAlerts
          .map(
            (a) =>
              `<span class="alert-tag">${escapeHtml(a.category_name)} [${escapeHtml(a.alert_level)}]: ${a.utilization_pct.toFixed(1)}% (${formatCurrency(a.total_spent)} / ${formatCurrency(a.monthly_limit)})</span>`
          )
          .join("");
      } else {
        warningSection.classList.add("hidden");
      }

      // 3. Budget Progress Indicator
      document.getElementById("progressSpentAmount").textContent = formatCurrency(overview.total_expenses);
      document.getElementById("progressBudgetLimit").textContent = formatCurrency(overview.overall_budget);
      document.getElementById("progressPctLabel").textContent =
        `${overview.overall_utilization_pct.toFixed(1)}%`;

      const overallPill = document.getElementById("overallBudgetPill");
      overallPill.textContent = overallStatus.label;
      overallPill.className = `pill ${overallStatus.pill}`;

      const overallFill = document.getElementById("overallProgressFill");
      overallFill.style.width = `${Math.min(overview.overall_utilization_pct, 100)}%`;
      overallFill.className = `progress-fill ${overallStatus.cls}`;

      document.getElementById("overallProgressNote").textContent =
        budgetRemaining >= 0
          ? `${formatCurrency(budgetRemaining)} remaining for the rest of this month.`
          : `Budget exceeded by ${formatCurrency(Math.abs(budgetRemaining))}. Review category limits or recent expenses.`;

      // Category Progress List (top 5 by utilization %)
      const catList = document.getElementById("categoryProgressList");
      const topCategories = [...(overview.categories || [])]
        .sort((a, b) => b.utilization_pct - a.utilization_pct)
        .slice(0, 5);

      catList.innerHTML = topCategories
        .map((item) => {
          const st = getProgressStatus(item.utilization_pct);
          const dotColor = FinTrackData.getCategoryColor(item.category_name);
          return `
            <div class="budget-row-item">
              <div class="budget-row-top">
                <span class="budget-row-name">
                  <span class="category-dot" style="background:${dotColor}"></span>
                  ${escapeHtml(item.category_name)}
                </span>
                <span class="budget-row-nums">${formatCurrency(item.total_spent)} / ${formatCurrency(item.monthly_limit)} (${item.utilization_pct.toFixed(0)}%)</span>
              </div>
              <div class="progress-track sm">
                <div class="progress-fill ${st.cls}" style="width:${Math.min(item.utilization_pct, 100)}%"></div>
              </div>
            </div>`;
        })
        .join("");

      // 4. Charts
      const series = buildMonthlySeriesFromOracle(
        allTxRes.transactions || [],
        overview.overall_budget
      );
      const categoryTotals = {};
      (overview.categories || []).forEach((c) => {
        categoryTotals[c.category_name] = c.total_spent;
      });
      FinTrackCharts.renderMonthlyExpenseChart("monthlyExpenseChart", series);
      FinTrackCharts.renderCategoryPieChart("categoryPieChart", categoryTotals);

      // 5. Recent Transactions Table (Latest 6)
      const tbody = document.getElementById("recentTransactionsBody");
      const recent = (monthTxRes.transactions || []).slice(0, 6);
      if (!recent.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No transactions recorded in Oracle for this month.</td></tr>`;
      } else {
        tbody.innerHTML = recent
          .map((tx) => {
            const isExpense = tx.transaction_type === "Expense";
            const dotColor = isExpense
              ? FinTrackData.getCategoryColor(tx.category_name)
              : "#10b981";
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
                <td>Oracle DB</td>
                <td><span class="pill ${isExpense ? "pill-neutral" : "pill-success"}">${escapeHtml(tx.transaction_type)}</span></td>
                <td class="text-right amount-cell ${isExpense ? "expense" : "income"}">
                  ${isExpense ? "-" : "+"}${formatCurrency(tx.amount)}
                </td>
              </tr>`;
          })
          .join("");
      }

      updateSidebarFromOverview(overview);
    } catch (err) {
      warningSection.classList.remove("hidden");
      warningSection.classList.add("critical");
      warningTitle.textContent = "Oracle Database Connection Required";
      warningMessage.textContent = err.message;
      warningTags.innerHTML = "";
      document.getElementById("recentTransactionsBody").innerHTML =
        `<tr><td colspan="6" class="empty-state" style="color:var(--danger-text);">${escapeHtml(err.message)}</td></tr>`;
    }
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
