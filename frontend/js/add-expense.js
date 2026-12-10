/**
 * FinTrack Add Expense / Income Page Controller
 * Supports keyword-based automatic categorization with manual override and Oracle persistence.
 */
(function () {
  const { FinTrackAPI, FinTrackUI } = window;
  let activeType = "Expense";
  let allCategories = [];
  let manualOverride = false;
  let suggestTimer = null;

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

  function updateAutoCatBadge(text, pillClass = "pill-neutral", showReRun = false) {
    const badge = document.getElementById("autoCatBadge");
    const reRunBtn = document.getElementById("reRunAutoCatBtn");
    if (badge) {
      badge.textContent = text;
      badge.className = `pill ${pillClass}`;
    }
    if (reRunBtn) {
      reRunBtn.style.display = showReRun ? "inline-flex" : "none";
    }
  }

  function populateCategoryOptions(preserveSelection = false) {
    const select = document.getElementById("txCategory");
    const previousValue = preserveSelection ? select.value : "";
    const matching = allCategories.filter((c) => c.category_type === activeType);

    if (!matching.length) {
      select.innerHTML = `<option value="">No ${activeType} categories available</option>`;
      return;
    }

    const placeholder =
      activeType === "Expense"
        ? `<option value="">-- Select Category Manually --</option>`
        : "";
    select.innerHTML =
      placeholder +
      matching
        .map(
          (c) =>
            `<option value="${c.category_id}">${escapeHtml(c.category_name)}</option>`
        )
        .join("");

    if (previousValue && matching.some((c) => String(c.category_id) === previousValue)) {
      select.value = previousValue;
    }
  }

  async function runAutoCategorize(force = false) {
    if (activeType !== "Expense") return;
    const manualToggle = document.getElementById("manualCategoryToggle");
    if (!force && (manualOverride || manualToggle?.checked)) {
      return;
    }

    const description = document.getElementById("txTitle").value.trim();
    const select = document.getElementById("txCategory");

    if (!description) {
      select.value = "";
      updateAutoCatBadge("Type a description for automatic category suggestion", "pill-neutral", false);
      return;
    }

    try {
      const res = await FinTrackAPI.categorizeExpense(description);
      if (res.matched && res.category_id) {
        select.value = String(res.category_id);
        updateAutoCatBadge(
          `Auto-suggested: ${res.category_name} (matched "${res.matched_keyword}")`,
          "pill-success",
          false
        );
      } else {
        select.value = res.category_id ? String(res.category_id) : "";
        updateAutoCatBadge(
          res.message || "Unknown description — please select a category manually",
          "pill-warning",
          false
        );
      }
    } catch {
      updateAutoCatBadge("Manual selection ready (Oracle offline)", "pill-neutral", false);
    }
  }

  function updateTypeUI() {
    const presetWrapper = document.getElementById("presetWrapper");
    const submitBtn = document.getElementById("submitTxBtn");
    const hintRow = document.getElementById("autoCatHintRow");
    const manualLabel = document.getElementById("manualModeToggleLabel");

    document.querySelectorAll(".type-toggle-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.type === activeType);
    });

    const isExpense = activeType === "Expense";
    presetWrapper.style.display = isExpense ? "block" : "none";
    hintRow.style.display = isExpense ? "flex" : "none";
    manualLabel.style.display = isExpense ? "inline-flex" : "none";
    submitBtn.textContent = isExpense ? "Save Expense" : "Save Income";
    manualOverride = false;
    document.getElementById("manualCategoryToggle").checked = false;
    populateCategoryOptions(false);
    if (isExpense) {
      runAutoCategorize(true);
    }
  }

  async function loadCategoriesAndSummary() {
    const dbBadge = document.getElementById("dbStatusBadge");
    try {
      const catRes = await FinTrackAPI.getCategories();
      allCategories = catRes.categories || [];
      populateCategoryOptions(false);
      dbBadge.textContent = "Oracle Connected";
      dbBadge.className = "pill pill-success";
      hideFormBanner();
    } catch (err) {
      dbBadge.textContent = "Oracle Offline";
      dbBadge.className = "pill pill-danger";
      showFormBanner("Oracle Database Connection Error", err.message, "critical");
      allCategories = [];
      populateCategoryOptions(false);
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

    const manualToggle = document.getElementById("manualCategoryToggle");
    const catSelect = document.getElementById("txCategory");
    const titleInput = document.getElementById("txTitle");

    document.querySelectorAll(".type-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeType = btn.dataset.type;
        updateTypeUI();
      });
    });

    titleInput.addEventListener("input", () => {
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(() => runAutoCategorize(false), 180);
    });

    catSelect.addEventListener("change", () => {
      if (activeType !== "Expense") return;
      manualOverride = true;
      manualToggle.checked = true;
      const selectedLabel = catSelect.options[catSelect.selectedIndex]?.text || "";
      if (catSelect.value) {
        updateAutoCatBadge(`Manual selection: ${selectedLabel}`, "pill-info", true);
      } else {
        updateAutoCatBadge("Select a category manually", "pill-warning", true);
      }
    });

    manualToggle.addEventListener("change", () => {
      manualOverride = manualToggle.checked;
      if (!manualOverride) {
        runAutoCategorize(true);
      } else {
        updateAutoCatBadge("Manual category selection enabled", "pill-info", true);
      }
    });

    document.getElementById("reRunAutoCatBtn").addEventListener("click", () => {
      manualOverride = false;
      manualToggle.checked = false;
      runAutoCategorize(true);
    });

    document.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", async () => {
        activeType = "Expense";
        manualOverride = false;
        manualToggle.checked = false;
        updateTypeUI();
        titleInput.value = chip.dataset.title;
        document.getElementById("txAmount").value = chip.dataset.amount;
        await runAutoCategorize(true);
      });
    });

    dateInput.addEventListener("change", refreshOracleSummaryAndRecent);

    document.getElementById("clearFormBtn").addEventListener("click", () => {
      const form = document.getElementById("transactionForm");
      form.reset();
      FinTrackUI.clearFormErrors(form);
      dateInput.value = "2026-12-10";
      manualOverride = false;
      manualToggle.checked = false;
      populateCategoryOptions(false);
      updateAutoCatBadge("Type a description for automatic category suggestion", "pill-neutral", false);
      hideFormBanner();
    });

    ["txTitle", "txAmount", "txDate", "txCategory"].forEach((id) => {
      const el = document.getElementById(id);
      el?.addEventListener("input", () => FinTrackUI.clearFieldError(el));
      el?.addEventListener("change", () => FinTrackUI.clearFieldError(el));
    });

    document.getElementById("transactionForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      hideFormBanner();
      const form = e.currentTarget;
      FinTrackUI.clearFormErrors(form);

      const amountEl = document.getElementById("txAmount");
      const description = titleInput.value.trim();
      const rawAmount = amountEl.value;
      const amount = Number(rawAmount);
      const transaction_date = dateInput.value;
      const category_id = catSelect.value;

      let hasError = false;
      if (!description) {
        FinTrackUI.setFieldError(titleInput, "Description is required.");
        hasError = true;
      } else if (description.length > 255) {
        FinTrackUI.setFieldError(titleInput, "Description must be 255 characters or fewer.");
        hasError = true;
      }
      if (!rawAmount || !Number.isFinite(amount) || amount <= 0) {
        FinTrackUI.setFieldError(amountEl, "Enter a valid amount greater than 0.");
        hasError = true;
      }
      if (!transaction_date) {
        FinTrackUI.setFieldError(dateInput, "Select a valid date.");
        hasError = true;
      }
      if (!category_id) {
        FinTrackUI.setFieldError(catSelect, "Select a category.");
        hasError = true;
      }

      if (hasError) {
        FinTrackUI.showToast("Please fix the highlighted form errors.", "error");
        showFormBanner("Validation Error", "Check the highlighted fields and try again.", "critical");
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
        manualOverride = false;
        manualToggle.checked = false;
        populateCategoryOptions(false);
        updateAutoCatBadge("Type a description for automatic category suggestion", "pill-neutral", false);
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
