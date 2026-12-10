/**
 * FinTrack Add Expense / Income Page Controller (Oracle Database backed)
 */
(function () {
  const { FinTrackAPI, FinTrackUI } = window;
  let activeType = "Expense";
  let allCategories = [];

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showFormBanner(title, message, variant = "critical") {
    const banner = document.getElementById("formAlertBanner");
    const titleEl = document.getElementById("formAlertTitle");
    const msgEl = document.getElementById("formAlertMessage");

    banner.classList.remove("hidden", "critical");
    if (variant === "critical") {
      banner.classList.add("critical");
    }
    titleEl.textContent = title;
    msgEl.textContent = message;
  }

  function hideFormBanner() {
    document.getElementById("formAlertBanner").classList.add("hidden");
  }

  function populateCategoryOptions() {
    const select = document.getElementById("txCategory");
    const matching = allCategories.filter((c) => c.category_type === activeType);
    if (!matching.length) {
      select.innerHTML = `<option value="">No ${activeType} categories available</option>`;
      return;
    }
    select.innerHTML = matching
      .map(
        (c) =>
          `<option value="${c.category_id}">${escapeHtml(c.category_name)}</option>`
      )
      .join("");
  }

  function updateTypeUI() {
    const presetWrapper = document.getElementById("presetWrapper");
    const submitBtn = document.getElementById("submitTxBtn");

    document.querySelectorAll(".type-toggle-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.type === activeType);
    });

    presetWrapper.style.display = activeType === "Expense" ? "block" : "none";
    submitBtn.textContent = activeType === "Expense" ? "Save Expense" : "Save Income";
    populateCategoryOptions();
  }

  async function loadCategoriesAndSummary() {
    const dbBadge = document.getElementById("dbStatusBadge");
    try {
      const catRes = await FinTrackAPI.getCategories();
      allCategories = catRes.categories || [];
      populateCategoryOptions();
      dbBadge.textContent = "Oracle Connected";
      dbBadge.className = "pill pill-success";
      hideFormBanner();
    } catch (err) {
      dbBadge.textContent = "Oracle Offline";
      dbBadge.className = "pill pill-danger";
      showFormBanner("Oracle Database Connection Error", err.message, "critical");
      allCategories = [];
      populateCategoryOptions();
    }

    await refreshOracleSummaryAndRecent();
  }

  async function refreshOracleSummaryAndRecent() {
    const dateVal = document.getElementById("txDate").value || "2026-12-10";
    const monthKey = dateVal.slice(0, 7);
    const listEl = document.getElementById("miniRecentList");

    try {
      const [monthRes, latestRes] = await Promise.all([
        FinTrackAPI.listTransactions({ month: monthKey }),
        FinTrackAPI.listTransactions({ sort: "date-desc" })
      ]);

      document.getElementById("previewIncome").textContent = FinTrackUI.formatCurrency(
        monthRes.summary.total_income
      );
      document.getElementById("previewExpenses").textContent = FinTrackUI.formatCurrency(
        monthRes.summary.total_expenses
      );

      const latest = (latestRes.transactions || []).slice(0, 5);
      if (!latest.length) {
        listEl.innerHTML = `<p class="card-subtitle">No transactions found in Oracle Database.</p>`;
        return;
      }

      listEl.innerHTML = latest
        .map((tx) => {
          const isExpense = tx.transaction_type === "Expense";
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; border-bottom:1px solid var(--border-color);">
              <div>
                <div style="font-size:0.86rem; font-weight:600;">${escapeHtml(tx.description)}</div>
                <div style="font-size:0.76rem; color:var(--text-muted);">${FinTrackUI.formatDate(tx.transaction_date)} &middot; ${escapeHtml(tx.category_name)}</div>
              </div>
              <span class="amount-cell ${isExpense ? "expense" : "income"}">
                ${isExpense ? "-" : "+"}${FinTrackUI.formatCurrency(tx.amount)}
              </span>
            </div>`;
        })
        .join("");
    } catch (err) {
      listEl.innerHTML = `<p class="card-subtitle" style="color:var(--danger-text);">${escapeHtml(err.message)}</p>`;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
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
        activeType = "Expense";
        updateTypeUI();
        document.getElementById("txTitle").value = chip.dataset.title;
        document.getElementById("txAmount").value = chip.dataset.amount;
        const match = allCategories.find(
          (c) => c.category_type === "Expense" && c.category_name === chip.dataset.category
        );
        if (match) {
          document.getElementById("txCategory").value = String(match.category_id);
        }
      });
    });

    dateInput.addEventListener("change", refreshOracleSummaryAndRecent);

    document.getElementById("clearFormBtn").addEventListener("click", () => {
      document.getElementById("transactionForm").reset();
      dateInput.value = "2026-12-10";
      populateCategoryOptions();
      hideFormBanner();
    });

    document.getElementById("transactionForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      hideFormBanner();

      const description = document.getElementById("txTitle").value.trim();
      const rawAmount = document.getElementById("txAmount").value;
      const amount = Number(rawAmount);
      const transaction_date = document.getElementById("txDate").value;
      const category_id = document.getElementById("txCategory").value;

      if (!description) {
        FinTrackUI.showToast("Description is required.", "error");
        showFormBanner("Validation Error", "Please enter a transaction description.", "critical");
        return;
      }
      if (!rawAmount || !Number.isFinite(amount) || amount <= 0) {
        FinTrackUI.showToast("Amount must be greater than zero.", "error");
        showFormBanner(
          "Invalid Amount",
          "Zero or negative transaction amounts are not allowed. Enter an amount greater than 0.",
          "critical"
        );
        return;
      }
      if (!transaction_date) {
        FinTrackUI.showToast("Transaction date is required.", "error");
        showFormBanner("Validation Error", "Please select a valid transaction date.", "critical");
        return;
      }
      if (!category_id) {
        FinTrackUI.showToast("Please select a category.", "error");
        showFormBanner("Validation Error", "A valid category from Oracle Database is required.", "critical");
        return;
      }

      const submitBtn = document.getElementById("submitTxBtn");
      const originalLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";

      try {
        const res = await FinTrackAPI.createTransaction({
          description,
          amount,
          transaction_type: activeType,
          category_id: Number(category_id),
          transaction_date
        });

        FinTrackUI.showToast(res.message || "Transaction saved to Oracle Database!", "success");
        showFormBanner("Transaction Saved", res.message, "info");
        document.getElementById("transactionForm").reset();
        dateInput.value = transaction_date;
        populateCategoryOptions();
        FinTrackUI.setSelectedMonth(transaction_date.slice(0, 7));
        FinTrackUI.notifyDataChanged("transaction-created");
        FinTrackUI.refreshSidebarHealthFromOracle();
        await refreshOracleSummaryAndRecent();
      } catch (err) {
        FinTrackUI.showToast(err.message, "error");
        showFormBanner("Unable to Save Transaction", err.message, "critical");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });

    updateTypeUI();
    loadCategoriesAndSummary();
    FinTrackUI.refreshSidebarHealthFromOracle();
  });
})();
