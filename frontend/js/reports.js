/**
 * FinTrack Reports & Variance Analysis Controller (Oracle Database Backed)
 */
(function () {
  const { FinTrackAPI, FinTrackUI, FinTrackCharts } = window;
  let latestReportData = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function renderReports() {
    const monthSelect = document.getElementById("monthSelector");
    const targetMonth = (monthSelect && monthSelect.value) || FinTrackUI.getSelectedMonth();
    const { formatCurrency, getProgressStatus, getCategoryColor } = FinTrackUI;
    const tbody = document.getElementById("varianceTableBody");

    try {
      const data = await FinTrackAPI.getDashboard(targetMonth);
      latestReportData = data;
      const kpis = data.kpis || {};
      const categories = data.categories || [];
      const trends = data.monthly_trends || [];

      FinTrackUI.populateMonthSelect(monthSelect, data.available_months, data.selected_month, false);
      FinTrackUI.setSelectedMonth(data.selected_month);

      const variance = Number(kpis.budget_remaining || 0);
      document.getElementById("repIncome").textContent = formatCurrency(kpis.total_income);
      document.getElementById("repExpenses").textContent = formatCurrency(kpis.total_expenses);
      document.getElementById("repSavingsRate").textContent = `${Number(kpis.savings_rate || 0).toFixed(1)}%`;

      const varEl = document.getElementById("repVariance");
      varEl.textContent = (variance >= 0 ? "+" : "-") + formatCurrency(Math.abs(variance));
      varEl.style.color = variance >= 0 ? "#059669" : "#dc2626";

      FinTrackCharts.renderBudgetVsActualChart("budgetVsActualChart", categories);
      FinTrackCharts.renderIncomeVsExpenseBarChart("incomeVsExpenseChart", trends);

      if (!categories.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No categories found in Oracle Database.</td></tr>`;
      } else {
        tbody.innerHTML = categories
          .map((cat) => {
            const budgeted = Number(cat.monthly_limit || 0);
            const actual = Number(cat.total_spent || 0);
            const diff = budgeted - actual;
            const pct = Number(cat.utilization_pct || 0);
            const st = getProgressStatus(pct);
            const color = getCategoryColor(cat.category_name);

            return `
              <tr>
                <td>
                  <span class="category-badge">
                    <span class="category-dot" style="background:${color}"></span>
                    ${escapeHtml(cat.category_name)}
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
          })
          .join("");
      }

      FinTrackUI.updateSidebarHealth(
        kpis.total_expenses,
        kpis.monthly_budget,
        kpis.budget_utilization_pct
      );
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state" style="color:var(--danger-text);">${escapeHtml(err.message)}</td></tr>`;
      FinTrackUI.showToast(err.message, "error");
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
    monthSelect.addEventListener("change", (e) => {
      FinTrackUI.setSelectedMonth(e.target.value);
      renderReports();
    });

    document.getElementById("printReportBtn").addEventListener("click", () => {
      window.print();
    });

    document.getElementById("downloadReportCsvBtn").addEventListener("click", () => {
      if (!latestReportData || !latestReportData.categories) {
        FinTrackUI.showToast("Load report data from Oracle first.", "warning");
        return;
      }
      const rows = latestReportData.categories.map((cat) => {
        const budgeted = Number(cat.monthly_limit || 0);
        const actual = Number(cat.total_spent || 0);
        const diff = budgeted - actual;
        const pct = Number(cat.utilization_pct || 0).toFixed(1);
        return [
          latestReportData.selected_month,
          cat.category_name,
          budgeted.toFixed(2),
          actual.toFixed(2),
          diff.toFixed(2),
          `${pct}%`
        ];
      });
      FinTrackUI.downloadCSV(
        `fintrack-oracle-report-${latestReportData.selected_month}.csv`,
        ["Month", "Category", "Budgeted", "Actual Spent", "Variance", "Utilization"],
        rows
      );
      FinTrackUI.showToast("Monthly variance report downloaded.", "success");
    });

    FinTrackUI.onDataChanged(renderReports);
    renderReports();
  });
})();
