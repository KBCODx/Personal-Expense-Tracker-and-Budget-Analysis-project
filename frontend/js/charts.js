/**
 * FinTrack Chart.js Visualization Builders (Oracle Live Data)
 */
(function (global) {
  const chartRegistry = {};

  function destroyChart(key) {
    if (chartRegistry[key]) {
      chartRegistry[key].destroy();
      delete chartRegistry[key];
    }
  }

  /**
   * 1. Monthly Income vs Expense Bar Chart (Dashboard)
   */
  function renderIncomeVsExpenseBarChart(canvasId, series) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const hasData = Array.isArray(series) && series.length > 0;
    const labels = hasData ? series.map((s) => s.short_label || s.month_label || s.label) : ["No Data"];
    const incomeVals = hasData ? series.map((s) => s.income) : [0];
    const expenseVals = hasData ? series.map((s) => s.expenses) : [0];

    chartRegistry[canvasId] = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Monthly Income",
            data: incomeVals,
            backgroundColor: "rgba(16, 185, 129, 0.85)",
            borderColor: "#059669",
            borderWidth: 1,
            borderRadius: 7,
            maxBarThickness: 34
          },
          {
            label: "Monthly Expenses",
            data: expenseVals,
            backgroundColor: "rgba(239, 68, 68, 0.82)",
            borderColor: "#dc2626",
            borderWidth: 1,
            borderRadius: 7,
            maxBarThickness: 34
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            align: "end",
            labels: { usePointStyle: true, boxWidth: 8, color: "#475569", font: { size: 12 } }
          },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${global.FinTrackUI.formatCurrency(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#64748b", font: { size: 12 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: "#e2e8f0" },
            ticks: {
              color: "#64748b",
              callback: (value) => "$" + Number(value).toLocaleString()
            }
          }
        }
      }
    });
  }

  /**
   * 2. Category-Wise Expense Doughnut Chart (Dashboard)
   */
  function renderCategoryDoughnutChart(canvasId, categories) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const active = (categories || []).filter((c) => Number(c.total_spent) > 0);
    const labels = active.map((c) => c.category_name);
    const values = active.map((c) => Number(c.total_spent));
    const colors = labels.map((name) => global.FinTrackUI.getCategoryColor(name));
    const total = values.reduce((a, b) => a + b, 0);

    chartRegistry[canvasId] = new Chart(canvas, {
      type: "doughnut",
      data: {
        labels: labels.length ? labels : ["No Expenses"],
        datasets: [
          {
            data: values.length ? values : [1],
            backgroundColor: colors.length ? colors : ["#e2e8f0"],
            borderColor: "#ffffff",
            borderWidth: 3,
            hoverOffset: 8
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              usePointStyle: true,
              padding: 14,
              color: "#475569",
              font: { size: 12 }
            }
          },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx) => {
                if (!values.length) return "No expenses recorded for this month";
                const val = ctx.parsed;
                const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                return `${ctx.label}: ${global.FinTrackUI.formatCurrency(val)} (${pct}%)`;
              }
            }
          }
        }
      }
    });
  }

  /**
   * 3. Monthly Spending Line Chart (Dashboard)
   */
  function renderMonthlySpendingLineChart(canvasId, series) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const hasData = Array.isArray(series) && series.length > 0;
    const labels = hasData ? series.map((s) => s.short_label || s.month_label || s.label) : ["No Data"];
    const spendingVals = hasData ? series.map((s) => s.expenses) : [0];
    const hasBudgetLine = hasData && series.some((s) => s.budget !== undefined && s.budget !== null);
    const datasets = [
      {
        label: "Monthly Spending",
        data: spendingVals,
        borderColor: "#0d9488",
        backgroundColor: "rgba(13, 148, 136, 0.14)",
        fill: true,
        tension: 0.32,
        borderWidth: 3,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: "#0d9488"
      }
    ];
    if (hasBudgetLine) {
      datasets.push({
        label: "Monthly Budget Cap",
        data: series.map((s) => s.budget),
        borderColor: "#4f46e5",
        borderDash: [6, 4],
        borderWidth: 2,
        fill: false,
        tension: 0.2,
        pointRadius: 3,
        pointBackgroundColor: "#4f46e5"
      });
    }

    chartRegistry[canvasId] = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            align: "end",
            labels: { usePointStyle: true, boxWidth: 8, color: "#475569", font: { size: 12 } }
          },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${global.FinTrackUI.formatCurrency(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#64748b", font: { size: 12 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: "#e2e8f0" },
            ticks: {
              color: "#64748b",
              callback: (value) => "$" + Number(value).toLocaleString()
            }
          }
        }
      }
    });
  }

  /**
   * 4. Budget vs Actual Grouped Bar Chart (Reports)
   */
  function renderBudgetVsActualChart(canvasId, categories) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const items = categories || [];
    const labels = items.map((c) => c.category_name);
    const budgetVals = items.map((c) => Number(c.monthly_limit ?? c.budgeted_amount ?? 0));
    const actualVals = items.map((c) => Number(c.total_spent || 0));

    chartRegistry[canvasId] = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Budgeted",
            data: budgetVals,
            backgroundColor: "rgba(148, 163, 184, 0.45)",
            borderColor: "#64748b",
            borderWidth: 1,
            borderRadius: 6
          },
          {
            label: "Actual Spend",
            data: actualVals,
            backgroundColor: actualVals.map((val, i) => {
              const limit = budgetVals[i] || 0;
              if (limit > 0 && val > limit) return "rgba(239, 68, 68, 0.85)";
              if (limit > 0 && val >= limit * 0.8) return "rgba(245, 158, 11, 0.85)";
              return "rgba(13, 148, 136, 0.85)";
            }),
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "top", align: "end", labels: { usePointStyle: true } },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${global.FinTrackUI.formatCurrency(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            grid: { color: "#e2e8f0" },
            ticks: { callback: (v) => "$" + Number(v).toLocaleString() }
          }
        }
      }
    });
  }

  global.FinTrackCharts = {
    renderIncomeVsExpenseBarChart,
    renderCategoryDoughnutChart,
    renderMonthlySpendingLineChart,
    renderBudgetVsActualChart
  };
})(window);
