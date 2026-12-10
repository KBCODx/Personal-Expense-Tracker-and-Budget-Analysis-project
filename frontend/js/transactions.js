/**
 * FinTrack View Transactions Page Controller (Oracle Database backed)
 */
(function () {
  const { FinTrackAPI, FinTrackUI } = window;
  let allCategories = [];
  let currentTransactions = [];
  let pendingDeleteId = null;
  let searchTimer = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showErrorBanner(title, message) {
    const banner = document.getElementById("transactionsAlertBanner");
    document.getElementById("txAlertTitle").textContent = title;
    document.getElementById("txAlertMessage").textContent = message;
    banner.classList.remove("hidden");
  }

  function hideErrorBanner() {
    document.getElementById("transactionsAlertBanner").classList.add("hidden");
  }

  function populateMonthFilter() {
    const monthSelect = document.getElementById("filterMonth");
    FinTrackUI.populateMonthSelect(
      monthSelect,
      FinTrackUI.getRecentCalendarMonths(12),
      null,
      true
    );
  }

  function populateFilterCategories() {
    const catSelect = document.getElementById("filterCategory");
    catSelect.innerHTML = `<option value="all">All Categories</option>`;
    allCategories.forEach((c) => {
      catSelect.innerHTML += `<option value="${c.category_id}">${escapeHtml(c.category_name)} (${escapeHtml(c.category_type)})</option>`;
    });
  }

  function populateEditCategories(type, selectedId) {
    const editCat = document.getElementById("editTxCategory");
    const matching = allCategories.filter((c) => c.category_type === type);
    editCat.innerHTML = matching
      .map(
        (c) =>
          `<option value="${c.category_id}">${escapeHtml(c.category_name)}</option>`
      )
      .join("");
    if (selectedId && matching.some((c) => c.category_id === Number(selectedId))) {
      editCat.value = String(selectedId);
    }
  }

  function getActiveFilters() {
    return {
      search: document.getElementById("searchInput").value.trim(),
      date: document.getElementById("filterDate").value,
      month: document.getElementById("filterMonth").value,
      category_id: document.getElementById("filterCategory").value,
      type: document.getElementById("filterType").value,
      sort: document.getElementById("sortSelect").value
    };
  }

  async function loadTransactions() {
    const tbody = document.getElementById("transactionsTableBody");
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Loading transactions from Oracle Database...</td></tr>`;

    try {
      const res = await FinTrackAPI.listTransactions(getActiveFilters());
      hideErrorBanner();
      currentTransactions = res.transactions || [];
      const summary = res.summary || {
        count: 0,
        total_income: 0,
        total_expenses: 0,
        net_balance: 0
      };

      const { formatCurrency, formatDate } = FinTrackUI;
      document.getElementById("txCountVal").textContent = String(summary.count);
      document.getElementById("txIncomeVal").textContent = formatCurrency(summary.total_income);
      document.getElementById("txExpenseVal").textContent = formatCurrency(summary.total_expenses);
      document.getElementById("txNetVal").textContent = formatCurrency(summary.net_balance);

      if (!currentTransactions.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No transactions match your current filters.</td></tr>`;
        return;
      }

      tbody.innerHTML = currentTransactions
        .map((tx) => {
          const isExpense = tx.transaction_type === "Expense";
          const dotColor = isExpense
            ? FinTrackUI.getCategoryColor(tx.category_name)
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
              <td><span class="pill ${isExpense ? "pill-neutral" : "pill-success"}">${escapeHtml(tx.transaction_type)}</span></td>
              <td class="text-right amount-cell ${isExpense ? "expense" : "income"}">
                ${isExpense ? "-" : "+"}${formatCurrency(tx.amount)}
              </td>
              <td class="text-right" style="white-space:nowrap;">
                <button type="button" class="btn-icon edit-btn" data-id="${tx.transaction_id}" title="Edit">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>
                <button type="button" class="btn-icon delete delete-btn" data-id="${tx.transaction_id}" title="Delete">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
                </button>
              </td>
            </tr>`;
        })
        .join("");
    } catch (err) {
      showErrorBanner("Unable to Load Transactions from Oracle", err.message);
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state" style="color:var(--danger-text);">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function openEditModal(id) {
    const tx = currentTransactions.find((t) => t.transaction_id === Number(id));
    if (!tx) return;

    document.getElementById("editTxId").value = tx.transaction_id;
    document.getElementById("editTxTitle").value = tx.description;
    document.getElementById("editTxAmount").value = tx.amount;
    document.getElementById("editTxDate").value = tx.transaction_date;
    document.getElementById("editTxType").value = tx.transaction_type;
    populateEditCategories(tx.transaction_type, tx.category_id);

    document.getElementById("editModal").classList.add("open");
  }

  function closeEditModal() {
    document.getElementById("editModal").classList.remove("open");
  }

  function openDeleteModal(id) {
    const tx = currentTransactions.find((t) => t.transaction_id === Number(id));
    if (!tx) return;
    pendingDeleteId = tx.transaction_id;
    document.getElementById("deleteConfirmText").textContent =
      `Delete "${tx.description}" (${FinTrackUI.formatCurrency(tx.amount)} on ${FinTrackUI.formatDate(tx.transaction_date)}) from Oracle Database?`;
    document.getElementById("deleteModal").classList.add("open");
  }

  function closeDeleteModal() {
    pendingDeleteId = null;
    document.getElementById("deleteModal").classList.remove("open");
  }

  async function initPage() {
    populateMonthFilter();
    try {
      const catRes = await FinTrackAPI.getCategories();
      allCategories = catRes.categories || [];
      populateFilterCategories();
    } catch (err) {
      showErrorBanner("Oracle Database Connection Error", err.message);
    }
    await loadTransactions();
    FinTrackUI.refreshSidebarHealthFromOracle();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initPage();

    document.getElementById("searchInput").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadTransactions, 220);
    });

    ["filterDate", "filterMonth", "filterCategory", "filterType", "sortSelect"].forEach((id) => {
      document.getElementById(id).addEventListener("change", loadTransactions);
    });

    document.getElementById("filterDate").addEventListener("change", (e) => {
      if (e.target.value) {
        document.getElementById("filterMonth").value = "all";
      }
    });

    document.getElementById("filterMonth").addEventListener("change", (e) => {
      if (e.target.value !== "all") {
        document.getElementById("filterDate").value = "";
      }
    });

    document.getElementById("clearFiltersBtn").addEventListener("click", () => {
      document.getElementById("searchInput").value = "";
      document.getElementById("filterDate").value = "";
      document.getElementById("filterMonth").value = "all";
      document.getElementById("filterCategory").value = "all";
      document.getElementById("filterType").value = "all";
      document.getElementById("sortSelect").value = "date-desc";
      loadTransactions();
    });

    document.getElementById("transactionsTableBody").addEventListener("click", (e) => {
      const editBtn = e.target.closest(".edit-btn");
      const deleteBtn = e.target.closest(".delete-btn");
      if (editBtn) openEditModal(editBtn.dataset.id);
      if (deleteBtn) openDeleteModal(deleteBtn.dataset.id);
    });

    document.getElementById("editTxType").addEventListener("change", (e) => {
      populateEditCategories(e.target.value);
    });

    document.getElementById("closeEditModal").addEventListener("click", closeEditModal);
    document.getElementById("cancelEditBtn").addEventListener("click", closeEditModal);
    document.getElementById("editModal").addEventListener("click", (e) => {
      if (e.target.id === "editModal") closeEditModal();
    });

    ["editTxTitle", "editTxAmount", "editTxDate", "editTxCategory"].forEach((id) => {
      const el = document.getElementById(id);
      el?.addEventListener("input", () => FinTrackUI.clearFieldError(el));
      el?.addEventListener("change", () => FinTrackUI.clearFieldError(el));
    });

    document.getElementById("editTransactionForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      FinTrackUI.clearFormErrors(e.currentTarget);

      const id = Number(document.getElementById("editTxId").value);
      const titleEl = document.getElementById("editTxTitle");
      const amountEl = document.getElementById("editTxAmount");
      const dateEl = document.getElementById("editTxDate");
      const catEl = document.getElementById("editTxCategory");

      const description = titleEl.value.trim();
      const amount = Number(amountEl.value);
      const transaction_date = dateEl.value;
      const transaction_type = document.getElementById("editTxType").value;
      const category_id = Number(catEl.value);

      let hasError = false;
      if (!description) {
        FinTrackUI.setFieldError(titleEl, "Description cannot be empty.");
        hasError = true;
      }
      if (!amountEl.value || !Number.isFinite(amount) || amount <= 0) {
        FinTrackUI.setFieldError(amountEl, "Amount must be greater than zero.");
        hasError = true;
      }
      if (!transaction_date) {
        FinTrackUI.setFieldError(dateEl, "Date is required.");
        hasError = true;
      }
      if (!category_id) {
        FinTrackUI.setFieldError(catEl, "Select a valid category.");
        hasError = true;
      }
      if (hasError) {
        FinTrackUI.showToast("Please fix the highlighted fields.", "error");
        return;
      }

      const saveBtn = document.getElementById("saveEditBtn");
      saveBtn.disabled = true;
      try {
        const res = await FinTrackAPI.updateTransaction(id, {
          description,
          amount,
          transaction_date,
          transaction_type,
          category_id
        });
        closeEditModal();
        FinTrackUI.showToast(res.message || "Transaction updated.", "success");
        FinTrackUI.notifyDataChanged("transaction-updated");
        FinTrackUI.refreshSidebarHealthFromOracle();
        await loadTransactions();
      } catch (err) {
        FinTrackUI.showToast(err.message, "error");
      } finally {
        saveBtn.disabled = false;
      }
    });

    document.getElementById("closeDeleteModal").addEventListener("click", closeDeleteModal);
    document.getElementById("cancelDeleteBtn").addEventListener("click", closeDeleteModal);
    document.getElementById("deleteModal").addEventListener("click", (e) => {
      if (e.target.id === "deleteModal") closeDeleteModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeEditModal();
        closeDeleteModal();
      }
    });

    document.getElementById("confirmDeleteBtn").addEventListener("click", async () => {
      if (!pendingDeleteId) return;
      const btn = document.getElementById("confirmDeleteBtn");
      btn.disabled = true;
      try {
        const res = await FinTrackAPI.deleteTransaction(pendingDeleteId);
        closeDeleteModal();
        FinTrackUI.showToast(res.message || "Transaction deleted.", "success");
        FinTrackUI.notifyDataChanged("transaction-deleted");
        FinTrackUI.refreshSidebarHealthFromOracle();
        await loadTransactions();
      } catch (err) {
        FinTrackUI.showToast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById("exportCsvBtn").addEventListener("click", () => {
      if (!currentTransactions.length) {
        FinTrackUI.showToast("No transactions to export.", "warning");
        return;
      }
      FinTrackUI.downloadCSV(
        "fintrack-oracle-transactions.csv",
        ["ID", "Date", "Description", "Category", "Type", "Amount"],
        currentTransactions.map((t) => [
          t.transaction_id,
          t.transaction_date,
          t.description,
          t.category_name,
          t.transaction_type,
          t.amount
        ])
      );
      FinTrackUI.showToast("Transactions exported as CSV.", "success");
    });
  });
})();
