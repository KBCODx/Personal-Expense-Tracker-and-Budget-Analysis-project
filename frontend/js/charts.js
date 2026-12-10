/**
 * FinTrack Chart.js Visualization Builders
 */
(function (global) {
  const chartRegistry = {};

  function destroyChart(key) {
    if (chartRegistry[key]) {
      chartRegistry[key].destroy();
      delete chartRegistry[key];
    }
  }

  function renderMonthlyExpenseChart(canvasId, series) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const labels = series.map((s) => s.shortLabel);
    const expenseValues = series.map((s) => s.expenses);
    const budgetValues = series.map((s) => s.budget);

    chartRegistry[canvasId] = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Monthly Expenses",
            data: expenseValues,
            backgroundColor: expenseValues.map((val, idx) =>
              val >= budgetValues[idx] * 0.8 ? "rgba(245, 158, 11, 0.85)" : "rgba(13, 148, 136, 0.85)"
            ),
            borderColor: expenseValues.map((val, idx) =>
              val >= budgetValues[idx] * 0.8 ? "#d97706" : "#0d9488"
            ),
            borderWidth: 1,
            borderRadius: 8,
            maxBarThickness: 42
          },
          {
            label: "Monthly Budget",
            data: budgetValues,
            type: "line",
            borderColor: "#4f46e5",
            backgroundColor: "rgba(79, 70, 229, 0.1)",
            borderWidth: 2,
            borderDash: [6, 4],
            pointRadius: 3,
            pointBackgroundColor: "#4f46e5",
            tension: 0.25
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
              callback: (value) => "$" + value.toLocaleString()
            }
          }
        }
      }
    });
  }

  function renderCategoryPieChart(canvasId, categoryTotals) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const entries = Object.entries(categoryTotals).filter(([, val]) => val > 0);
    const labels = entries.map(([name]) => name);
    const values = entries.map(([, val]) => val);
    const colors = labels.map((name) => global.FinTrackData.getCategoryColor(name));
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
                if (!values.length) return "No expenses recorded";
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

  function renderBudgetVsActualChart(canvasId, summary) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    const labels = Object.keys(summary.categoryBudgets);
    const budgetVals = labels.map((cat) => summary.categoryBudgets[cat] || 0);
    const actualVals = labels.map((cat) => summary.categoryTotals[cat] || 0);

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
              const limit = budgetVals[i] || 1;
              if (val > limit) return "rgba(239, 68, 68, 0.85)";
              if (val >= limit * 0.8) return "rgba(245, 158, 11, 0.85)";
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
            ticks: { callback: (v) => "$" + v.toLocaleString() }
          }
        }
      }
    });
  }

  function renderIncomeVsExpenseChart(canvasId, series) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    destroyChart(canvasId);

    chartRegistry[canvasId] = new Chart(canvas, {
      type: "line",
      data: {
        labels: series.map((s) => s.shortLabel),
        datasets: [
          {
            label: "Income",
            data: series.map((s) => s.income),
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.12)",
            fill: true,
            tension: 0.32,
            borderWidth: 2.5,
            pointRadius: 4
          },
          {
            label: "Expenses",
            data: series.map((s) => s.expenses),
            borderColor: "#ef4444",
            backgroundColor: "rgba(239, 68, 68, 0.08)",
            fill: true,
            tension: 0.32,
            borderWidth: 2.5,
            pointRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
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
            ticks: { callback: (v) => "$" + v.toLocaleString() }
          }
        }
      }
    });
  }

  global.FinTrackCharts = {
    renderMonthlyExpenseChart,
    renderCategoryPieChart,
    renderBudgetVsActualChart,
    renderIncomeVsExpenseChart
  };
})(window);
