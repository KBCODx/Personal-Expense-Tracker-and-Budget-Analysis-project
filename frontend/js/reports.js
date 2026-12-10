/**
 * FinTrack Reports & Expense Analysis Controller
 * Powered by Oracle SQL Aggregations, Python pandas, and Chart.js
 */
(function () {
  const { FinTrackAPI, FinTrackUI, FinTrackCharts } = window;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setLoading(loading) {
    document.getElementById("reportsLoading")?.classList.toggle("hidden", !loading);
  }

  function showError(message) {
    document.getElementById("reportsErrorMsg").textContent = message;
    document.getElementById("reportsErrorBanner").classList.remove("hidden");
  }

  function hideError() {
    document.getElementById("reportsErrorBanner").classList.add("hidden");
  }

  function getDateFilters() {
    return {
      start_date: document.getElementById("repStartDate").value,
      end_date: document.getElementById("repEndDate").value
    };
  }

  function statusPillClass(status) {
    if (status === "OVER BUDGET") return "pill-danger";
    if (status === "WARNING (>=80%)") return "pill-warning";
    if (status === "ON TRACK") return "pill-success";
    return "pill-neutral";
  }

  function renderAnalysis(data) {
    const { formatCurrency, getCategoryColor, getProgressStatus } = FinTrackUI;
    const h = data.highlights || {};
    const monthly = data.monthly_report || [];
    const yearly = data.yearly_report || [];
    const categories = data.category_report || [];

    // 1. Highlight KPIs
    document.getElementById("repIncome").textContent = formatCurrency(h.total_income);
    document.getElementById("repAvgIncome").textContent = `Avg: ${formatCurrency(h.average_monthly_income)}/mo`;
    document.getElementById("repExpenses").textContent = formatCurrency(h.total_expenses);

    const savingsEl = document.getElementById("repSavings");
    savingsEl.textContent = formatCurrency(h.total_savings);
    savingsEl.style.color = h.total_savings >= 0 ? "#059669" : "#dc2626";
    const savPill = document.getElementById("repSavingsRatePill");
    savPill.textContent = `${Number(h.savings_rate_pct || 0).toFixed(1)}% saved`;
    savPill.className = `pill ${h.total_savings >= 0 ? "pill-success" : "pill-danger"}`;

    document.getElementById("repAvgMonthlyExp").textContent = formatCurrency(h.average_monthly_expenses);
    const mCount = data.filters?.months_count || 0;
    document.getElementById("repMonthsCount").textContent =
      `Across ${mCount} month${mCount === 1 ? "" : "s"}`;

    if (h.highest_spending_category) {
      document.getElementById("repTopCategory").textContent = h.highest_spending_category.category_name;
      document.getElementById("repTopCatAmount").textContent =
        `${formatCurrency(h.highest_spending_category.total_spent)} spent`;
      document.getElementById("repTopCatShare").textContent =
        `${Number(h.highest_spending_category.share_of_spend_pct).toFixed(1)}%`;
    } else {
      document.getElementById("repTopCategory").textContent = "None";
      document.getElementById("repTopCatAmount").textContent = "$0.00 spent";
      document.getElementById("repTopCatShare").textContent = "0%";
    }

    const utilPct = Number(h.overall_budget_utilization_pct || 0);
    const utilSt = getProgressStatus(utilPct);
    document.getElementById("repBudgetUtil").textContent = `${utilPct.toFixed(1)}%`;
    document.getElementById("repBudgetCapMeta").textContent =
      `${formatCurrency(h.total_expenses)} of ${formatCurrency(h.total_budgeted)} budgeted`;
    const utilPill = document.getElementById("repUtilPill");
    utilPill.textContent = h.total_budgeted > 0 ? utilSt.label : "No Budgets";
    utilPill.className = `pill ${h.total_budgeted > 0 ? utilSt.pill : "pill-neutral"}`;

    // 2. Charts (Chart.js)
    FinTrackCharts.renderIncomeVsExpenseBarChart("repIncomeVsExpenseChart", monthly);
    FinTrackCharts.renderMonthlySpendingLineChart("repMonthlyExpenseChart", monthly);
    FinTrackCharts.renderCategoryDoughnutChart("repCategoryPieChart", categories);
    FinTrackCharts.renderBudgetVsActualChart("repBudgetUtilizationChart", categories);

    // 3. Category-Wise & Budget Utilization Table
    const catBody = document.getElementById("categoryReportBody");
    if (!categories.length) {
      catBody.innerHTML = `<tr><td colspan="8" class="empty-state">No category data found for this date range.</td></tr>`;
    } else {
      catBody.innerHTML = categories
        .map((c) => {
          const color = getCategoryColor(c.category_name);
          const diff = Number(c.variance || 0);
          return `
            <tr>
              <td>
                <span class="category-badge">
                  <span class="category-dot" style="background:${color}"></span>
                  ${escapeHtml(c.category_name)}
                </span>
              </td>
              <td class="text-right">${c.tx_count}</td>
              <td class="text-right"><strong>${formatCurrency(c.total_spent)}</strong></td>
              <td class="text-right">${Number(c.share_of_spend_pct || 0).toFixed(1)}%</td>
              <td class="text-right">${formatCurrency(c.budgeted_amount)}</td>
              <td class="text-right" style="font-weight:600; color:${diff >= 0 ? "#059669" : "#dc2626"}">
                ${diff >= 0 ? "+" : "-"}${formatCurrency(Math.abs(diff))}
              </td>
              <td class="text-right">${Number(c.utilization_pct || 0).toFixed(1)}%</td>
              <td><span class="pill ${statusPillClass(c.status)}">${escapeHtml(c.status)}</span></td>
            </tr>`;
        })
        .join("");
    }

    // 4. Monthly Expense Report Table
    const monthBody = document.getElementById("monthlyReportBody");
    if (!monthly.length) {
      monthBody.innerHTML = `<tr><td colspan="6" class="empty-state">No monthly transactions in this date range.</td></tr>`;
    } else {
      monthBody.innerHTML = [...monthly]
        .reverse()
        .map((m) => {
          const sav = Number(m.savings || 0);
          return `
            <tr>
              <td><strong>${escapeHtml(m.month_label || m.month_key)}</strong></td>
              <td class="text-right">${m.transaction_count}</td>
              <td class="text-right" style="color:#059669;">${formatCurrency(m.income)}</td>
              <td class="text-right" style="color:#dc2626;">${formatCurrency(m.expenses)}</td>
              <td class="text-right" style="font-weight:600; color:${sav >= 0 ? "#059669" : "#dc2626"}">
                ${sav >= 0 ? "+" : "-"}${formatCurrency(Math.abs(sav))}
              </td>
              <td class="text-right">${Number(m.savings_rate_pct || 0).toFixed(1)}%</td>
            </tr>`;
        })
        .join("");
    }

    // 5. Yearly Expense Report Table
    const yearBody = document.getElementById("yearlyReportBody");
    if (!yearly.length) {
      yearBody.innerHTML = `<tr><td colspan="5" class="empty-state">No yearly records in this date range.</td></tr>`;
    } else {
      yearBody.innerHTML = [...yearly]
        .reverse()
        .map((y) => {
          const sav = Number(y.savings || 0);
          return `
            <tr>
              <td><strong>${escapeHtml(y.report_year)}</strong></td>
              <td class="text-right">${y.transaction_count}</td>
              <td class="text-right" style="color:#059669;">${formatCurrency(y.income)}</td>
              <td class="text-right" style="color:#dc2626;">${formatCurrency(y.expenses)}</td>
              <td class="text-right" style="font-weight:600; color:${sav >= 0 ? "#059669" : "#dc2626"}">
                ${sav >= 0 ? "+" : "-"}${formatCurrency(Math.abs(sav))}
              </td>
            </tr>`;
        })
        .join("");
    }
  }

  async function loadReports() {
    const filters = getDateFilters();
    if (filters.start_date && filters.end_date && filters.start_date > filters.end_date) {
      FinTrackUI.showToast("Start date cannot be after end date.", "error");
      showError("Invalid date range: Start Date must be on or before End Date.");
      return;
    }

    setLoading(true);
    hideError();

    try {
      const data = await FinTrackAPI.getReportsAnalysis(filters);
      renderAnalysis(data);
      FinTrackUI.refreshSidebarHealthFromOracle();
    } catch (err) {
      showError(err.message);
      FinTrackUI.showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("reportFilterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      loadReports();
    });

    document.getElementById("resetDateFilterBtn").addEventListener("click", () => {
      document.getElementById("repStartDate").value = "";
      document.getElementById("repEndDate").value = "";
      loadReports();
    });

    document.querySelectorAll(".range-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("repStartDate").value = btn.dataset.start;
        document.getElementById("repEndDate").value = btn.dataset.end;
        loadReports();
      });
    });

    document.getElementById("printReportBtn").addEventListener("click", () => {
      window.print();
    });

    document.getElementById("downloadReportCsvBtn").addEventListener("click", async () => {
      const filters = getDateFilters();
      if (filters.start_date && filters.end_date && filters.start_date > filters.end_date) {
        FinTrackUI.showToast("Start date cannot be after end date.", "error");
        return;
      }

      const reportType = document.getElementById("exportTypeSelect").value;
      const exportUrl = FinTrackAPI.getReportExportUrl(reportType, filters);
      const btn = document.getElementById("downloadReportCsvBtn");
      btn.disabled = true;

      try {
        const res = await fetch(exportUrl);
        if (!res.ok) {
          let errMsg = `Export failed (HTTP ${res.status})`;
          try {
            const errJson = await res.json();
            if (errJson && errJson.message) errMsg = errJson.message;
          } catch {
            // ignore JSON parse error
          }
          throw new Error(errMsg);
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `fintrack_${reportType}_report.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        FinTrackUI.showToast("CSV report exported successfully.", "success");
      } catch (err) {
        FinTrackUI.showToast(err.message, "error");
        showError(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    FinTrackUI.onDataChanged(loadReports);
    loadReports();
  });
})();
