/**
 * FinTrack Reports & Variance Analysis Controller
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

  function renderReports() {
    const summary = FinTrackData.getMonthSummary();
    const series = FinTrackData.getMonthlySeries();
    const { formatCurrency, getProgressStatus } = FinTrackUI;

    const savingsRate =
      summary.totalIncome > 0
        ? (((summary.totalIncome - summary.totalExpenses) / summary.totalIncome) * 100).toFixed(1)
        : "0.0";
    const variance = summary.monthlyBudget - summary.totalExpenses;

    document.getElementById("repIncome").textContent = formatCurrency(summary.totalIncome);
    document.getElementById("repExpenses").textContent = formatCurrency(summary.totalExpenses);
    document.getElementById("repSavingsRate").textContent = `${savingsRate}%`;

    const varEl = document.getElementById("repVariance");
    varEl.textContent = (variance >= 0 ? "+" : "-") + formatCurrency(Math.abs(variance));
    varEl.style.color = variance >= 0 ? "#059669" : "#dc2626";

    FinTrackCharts.renderBudgetVsActualChart("budgetVsActualChart", summary);
    FinTrackCharts.renderIncomeVsExpenseChart("incomeVsExpenseChart", series);

    const tbody = document.getElementById("varianceTableBody");
    tbody.innerHTML = FinTrackData.CATEGORIES.map((cat) => {
      const budgeted = summary.categoryBudgets[cat.name] || 0;
      const actual = summary.categoryTotals[cat.name] || 0;
      const diff = budgeted - actual;
      const pct = budgeted > 0 ? (actual / budgeted) * 100 : 0;
      const st = getProgressStatus(pct);

      return `
        <tr>
          <td>
            <span class="category-badge">
              <span class="category-dot" style="background:${cat.color}"></span>
              ${escapeHtml(cat.name)}
            </span>
          </td>
          <td class="text-right">${formatCurrency(budgeted)}</td>
          <td class="text-right"><strong>${formatCurrency(actual)}</strong></td>
          <td class="text-right" style="font-weight:600; color:${diff >= 0 ? "#059669" : "#dc2626"}">
            ${diff >= 0 ? "+" : "-"}${formatCurrency(Math.abs(diff))}
          </td>
          <td class="text-right">${pct.toFixed(1)}%</td>
          <td><span class="pill ${st.pill}">${st.label}</span></td>
        </tr>`;
    }).join("");

    FinTrackUI.updateSidebarHealth();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const monthSelect = document.getElementById("monthSelector");
    FinTrackUI.populateMonthSelect(monthSelect, false);
    monthSelect.addEventListener("change", (e) => {
      FinTrackData.setSelectedMonth(e.target.value);
      renderReports();
    });

    document.getElementById("printReportBtn").addEventListener("click", () => {
      window.print();
    });

    document.getElementById("downloadReportCsvBtn").addEventListener("click", () => {
      const summary = FinTrackData.getMonthSummary();
      const rows = FinTrackData.CATEGORIES.map((cat) => {
        const budgeted = summary.categoryBudgets[cat.name] || 0;
        const actual = summary.categoryTotals[cat.name] || 0;
        const diff = budgeted - actual;
        const pct = budgeted > 0 ? ((actual / budgeted) * 100).toFixed(1) : "0.0";
        return [summary.monthKey, cat.name, budgeted.toFixed(2), actual.toFixed(2), diff.toFixed(2), `${pct}%`];
      });
      FinTrackUI.downloadCSV(
        `fintrack-budget-report-${summary.monthKey}.csv`,
        ["Month", "Category", "Budgeted", "Actual Spent", "Variance", "Utilization"],
        rows
      );
      FinTrackUI.showToast("Monthly variance report downloaded.", "success");
    });

    renderReports();
  });
})();
