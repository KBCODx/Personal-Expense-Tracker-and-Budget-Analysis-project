/**
 * FinTrack Add Expense / Income Page Controller
 */
(function () {
  const { FinTrackData, FinTrackUI } = window;
  let activeType = "expense";

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function populateCategories() {
    const select = document.getElementById("txCategory");
    select.innerHTML = FinTrackData.CATEGORIES.map(
      (c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`
    ).join("");
  }

  function updateTypeUI() {
    const catGroup = document.getElementById("categoryFieldGroup");
    const presetWrapper = document.getElementById("presetWrapper");
    const submitBtn = document.getElementById("submitTxBtn");
    const impactBlock = document.getElementById("impactCategoryBlock");

    document.querySelectorAll(".type-toggle-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.type === activeType);
    });

    if (activeType === "income") {
      catGroup.style.display = "none";
      presetWrapper.style.display = "none";
      impactBlock.style.display = "none";
      submitBtn.textContent = "Save Income";
    } else {
      catGroup.style.display = "flex";
      presetWrapper.style.display = "block";
      impactBlock.style.display = "flex";
      submitBtn.textContent = "Save Expense";
    }
    updateImpactPreview();
  }

  function updateImpactPreview() {
    const dateVal = document.getElementById("txDate").value || "2026-12-10";
    const monthKey = dateVal.slice(0, 7);
    const amount = parseFloat(document.getElementById("txAmount").value) || 0;
    const category = document.getElementById("txCategory").value;

    const summary = FinTrackData.getMonthSummary(monthKey);
    const { formatCurrency, getProgressStatus } = FinTrackUI;

    const addedExpense = activeType === "expense" ? amount : 0;
    const projectedTotal = summary.totalExpenses + addedExpense;
    const overallPct = summary.monthlyBudget > 0 ? (projectedTotal / summary.monthlyBudget) * 100 : 0;
    const overallStatus = getProgressStatus(overallPct);

    document.getElementById("impactOverallText").textContent =
      `${formatCurrency(projectedTotal)} / ${formatCurrency(summary.monthlyBudget)}`;
    const overallFill = document.getElementById("impactOverallFill");
    overallFill.style.width = `${Math.min(overallPct, 100)}%`;
    overallFill.className = `progress-fill ${overallStatus.cls}`;

    const pill = document.getElementById("impactStatusPill");
    pill.textContent = `${overallPct.toFixed(1)}% Projected`;
    pill.className = `pill ${overallStatus.pill}`;

    const warnBox = document.getElementById("impactWarningBox");
    const warnText = document.getElementById("impactWarningText");

    if (activeType === "expense") {
      const catLimit = summary.categoryBudgets[category] || 0;
      const catCurrent = summary.categoryTotals[category] || 0;
      const catProjected = catCurrent + addedExpense;
      const catPct = catLimit > 0 ? (catProjected / catLimit) * 100 : 0;
      const catStatus = getProgressStatus(catPct);

      document.getElementById("impactCategoryName").textContent = `${category} Limit`;
      document.getElementById("impactCategoryText").textContent =
        `${formatCurrency(catProjected)} / ${formatCurrency(catLimit)}`;

      const catFill = document.getElementById("impactCategoryFill");
      catFill.style.width = `${Math.min(catPct, 100)}%`;
      catFill.className = `progress-fill ${catStatus.cls}`;

      if (overallPct >= 80 || catPct >= 80) {
        warnBox.classList.remove("hidden", "critical");
        if (overallPct >= 100 || catPct >= 100) warnBox.classList.add("critical");
        warnText.textContent =
          catPct >= 80
            ? `${category} will reach ${catPct.toFixed(1)}% of its limit, and overall monthly spending will be ${overallPct.toFixed(1)}%.`
            : `Overall monthly spending will reach ${overallPct.toFixed(1)}% of your monthly budget.`;
      } else {
        warnBox.classList.add("hidden");
      }
    } else {
      warnBox.classList.add("hidden");
    }
  }

  function renderMiniRecent() {
    const state = FinTrackData.loadState();
    const listEl = document.getElementById("miniRecentList");
    const latest = [...state.transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .slice(0, 4);

    listEl.innerHTML = latest
      .map((tx) => {
        const isExpense = tx.type === "expense";
        return `
          <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; border-bottom:1px solid var(--border-color);">
            <div>
              <div style="font-size:0.86rem; font-weight:600;">${escapeHtml(tx.title)}</div>
              <div style="font-size:0.76rem; color:var(--text-muted);">${FinTrackUI.formatDate(tx.date)} &middot; ${escapeHtml(tx.category)}</div>
            </div>
            <span class="amount-cell ${isExpense ? "expense" : "income"}">
              ${isExpense ? "-" : "+"}${FinTrackUI.formatCurrency(tx.amount)}
            </span>
          </div>`;
      })
      .join("");
  }

  document.addEventListener("DOMContentLoaded", () => {
    populateCategories();
    const dateInput = document.getElementById("txDate");
    dateInput.value = "2026-12-10";

    document.querySelectorAll(".type-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeType = btn.dataset.type;
        updateTypeUI();
      });
    });

    document.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        activeType = "expense";
        updateTypeUI();
        document.getElementById("txTitle").value = chip.dataset.title;
        document.getElementById("txAmount").value = chip.dataset.amount;
        document.getElementById("txCategory").value = chip.dataset.category;
        document.getElementById("txMethod").value = chip.dataset.method;
        updateImpactPreview();
      });
    });

    ["txAmount", "txCategory", "txDate"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateImpactPreview);
      document.getElementById(id)?.addEventListener("change", updateImpactPreview);
    });

    document.getElementById("clearFormBtn").addEventListener("click", () => {
      document.getElementById("transactionForm").reset();
      dateInput.value = "2026-12-10";
      updateImpactPreview();
    });

    document.getElementById("transactionForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = document.getElementById("txTitle").value.trim();
      const amount = parseFloat(document.getElementById("txAmount").value);
      const date = document.getElementById("txDate").value;
      const category = document.getElementById("txCategory").value;
      const method = document.getElementById("txMethod").value;
      const notes = document.getElementById("txNotes").value;

      if (!title || isNaN(amount) || amount <= 0 || !date) {
        FinTrackUI.showToast("Please complete all required fields with a valid amount.", "error");
        return;
      }

      FinTrackData.addTransaction({ title, amount, date, category, type: activeType, method, notes });
      FinTrackData.setSelectedMonth(date.slice(0, 7));

      FinTrackUI.showToast(
        `${activeType === "expense" ? "Expense" : "Income"} "${title}" saved!`,
        "success"
      );

      document.getElementById("transactionForm").reset();
      dateInput.value = date;
      FinTrackUI.updateSidebarHealth();
      renderMiniRecent();
      updateImpactPreview();
    });

    updateTypeUI();
    renderMiniRecent();
  });
})();
