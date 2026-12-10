/**
 * FinTrack View Transactions Page Controller
 */
(function () {
  const { FinTrackData, FinTrackUI } = window;
  let currentFiltered = [];

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function populateFilters() {
    FinTrackUI.populateMonthSelect(document.getElementById("filterMonth"), true);

    const catSelect = document.getElementById("filterCategory");
    catSelect.innerHTML = `<option value="all">All Categories</option>`;
    FinTrackData.CATEGORIES.forEach((c) => {
      catSelect.innerHTML += `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`;
    });
    catSelect.innerHTML += `<option value="Income">Income</option>`;

    const editCat = document.getElementById("editTxCategory");
    editCat.innerHTML = FinTrackData.CATEGORIES.map(
      (c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`
    ).join("");
    editCat.innerHTML += `<option value="Income">Income</option>`;
  }

  function getFilteredTransactions() {
    const state = FinTrackData.loadState();
    const q = document.getElementById("searchInput").value.trim().toLowerCase();
    const month = document.getElementById("filterMonth").value;
    const category = document.getElementById("filterCategory").value;
    const type = document.getElementById("filterType").value;
    const sort = document.getElementById("sortSelect").value;

    const list = state.transactions.filter((tx) => {
      if (month !== "all" && !tx.date.startsWith(month)) return false;
      if (category !== "all" && tx.category !== category) return false;
      if (type !== "all" && tx.type !== type) return false;
      if (q) {
        const hay = `${tx.title} ${tx.category} ${tx.method} ${tx.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "date-asc") return a.date.localeCompare(b.date) || a.id - b.id;
      if (sort === "amount-desc") return b.amount - a.amount;
      if (sort === "amount-asc") return a.amount - b.amount;
      return b.date.localeCompare(a.date) || b.id - a.id;
    });

    return list;
  }

  function renderTable() {
    currentFiltered = getFilteredTransactions();
    const { formatCurrency, formatDate } = FinTrackUI;

    const totalInc = currentFiltered
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const totalExp = currentFiltered
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);

    document.getElementById("txCountVal").textContent = String(currentFiltered.length);
    document.getElementById("txIncomeVal").textContent = formatCurrency(totalInc);
    document.getElementById("txExpenseVal").textContent = formatCurrency(totalExp);
    document.getElementById("txNetVal").textContent = formatCurrency(totalInc - totalExp);

    const tbody = document.getElementById("transactionsTableBody");
    if (!currentFiltered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No transactions match your current filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = currentFiltered
      .map((tx) => {
        const isExpense = tx.type === "expense";
        const dotColor = isExpense ? FinTrackData.getCategoryColor(tx.category) : "#10b981";
        return `
          <tr>
            <td>${formatDate(tx.date)}</td>
            <td>
              <div style="font-weight:600;">${escapeHtml(tx.title)}</div>
              ${tx.notes ? `<div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(tx.notes)}</div>` : ""}
            </td>
            <td>
              <span class="category-badge">
                <span class="category-dot" style="background:${dotColor}"></span>
                ${escapeHtml(tx.category)}
              </span>
            </td>
            <td>${escapeHtml(tx.method)}</td>
            <td><span class="pill ${isExpense ? "pill-neutral" : "pill-success"}">${isExpense ? "Expense" : "Income"}</span></td>
            <td class="text-right amount-cell ${isExpense ? "expense" : "income"}">
              ${isExpense ? "-" : "+"}${formatCurrency(tx.amount)}
            </td>
            <td class="text-right" style="white-space:nowrap;">
              <button type="button" class="btn-icon edit-btn" data-id="${tx.id}" title="Edit">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
              </button>
              <button type="button" class="btn-icon delete delete-btn" data-id="${tx.id}" title="Delete">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              </button>
            </td>
          </tr>`;
      })
      .join("");
  }

  function openEditModal(id) {
    const state = FinTrackData.loadState();
    const tx = state.transactions.find((t) => t.id === Number(id));
    if (!tx) return;

    document.getElementById("editTxId").value = tx.id;
    document.getElementById("editTxTitle").value = tx.title;
    document.getElementById("editTxAmount").value = tx.amount;
    document.getElementById("editTxDate").value = tx.date;
    document.getElementById("editTxCategory").value = tx.category;
    document.getElementById("editTxMethod").value = tx.method;
    document.getElementById("editTxNotes").value = tx.notes || "";

    document.getElementById("editModal").classList.add("open");
  }

  function closeEditModal() {
    document.getElementById("editModal").classList.remove("open");
  }

  document.addEventListener("DOMContentLoaded", () => {
    populateFilters();
    renderTable();

    ["searchInput", "filterMonth", "filterCategory", "filterType", "sortSelect"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderTable);
      document.getElementById(id).addEventListener("change", renderTable);
    });

    document.getElementById("transactionsTableBody").addEventListener("click", (e) => {
      const editBtn = e.target.closest(".edit-btn");
      const deleteBtn = e.target.closest(".delete-btn");
      if (editBtn) {
        openEditModal(editBtn.dataset.id);
      } else if (deleteBtn) {
        const id = Number(deleteBtn.dataset.id);
        FinTrackData.deleteTransaction(id);
        FinTrackUI.showToast("Transaction deleted.", "warning");
        FinTrackUI.updateSidebarHealth();
        renderTable();
      }
    });

    document.getElementById("closeEditModal").addEventListener("click", closeEditModal);
    document.getElementById("cancelEditBtn").addEventListener("click", closeEditModal);

    document.getElementById("editTransactionForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("editTxId").value;
      FinTrackData.updateTransaction(id, {
        title: document.getElementById("editTxTitle").value.trim(),
        amount: document.getElementById("editTxAmount").value,
        date: document.getElementById("editTxDate").value,
        category: document.getElementById("editTxCategory").value,
        method: document.getElementById("editTxMethod").value,
        notes: document.getElementById("editTxNotes").value.trim()
      });
      closeEditModal();
      FinTrackUI.showToast("Transaction updated.", "success");
      FinTrackUI.updateSidebarHealth();
      renderTable();
    });

    document.getElementById("exportCsvBtn").addEventListener("click", () => {
      if (!currentFiltered.length) {
        FinTrackUI.showToast("No transactions to export.", "warning");
        return;
      }
      FinTrackUI.downloadCSV(
        "fintrack-transactions.csv",
        ["ID", "Date", "Title", "Category", "Type", "Payment Method", "Amount", "Notes"],
        currentFiltered.map((t) => [t.id, t.date, t.title, t.category, t.type, t.method, t.amount, t.notes])
      );
      FinTrackUI.showToast("Transactions exported as CSV.", "success");
    });
  });
})();
