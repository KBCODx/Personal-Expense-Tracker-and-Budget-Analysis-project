/**
 * FinTrack Sample Data Store (Frontend Prototype — No Database Connected Yet)
 * Stores transactions and budgets in localStorage so every page shares live state.
 */
(function (global) {
  const STORAGE_KEY = "fintrack_demo_state_v1";

  const CATEGORIES = [
    { name: "Housing & Rent", color: "#4f46e5" },
    { name: "Food & Dining", color: "#0d9488" },
    { name: "Transportation", color: "#f59e0b" },
    { name: "Utilities", color: "#0284c7" },
    { name: "Shopping", color: "#ec4899" },
    { name: "Healthcare", color: "#10b981" },
    { name: "Entertainment", color: "#8b5cf6" }
  ];

  const MONTHS = [
    { key: "2026-12", label: "December 2026" },
    { key: "2026-11", label: "November 2026" },
    { key: "2026-10", label: "October 2026" },
    { key: "2026-09", label: "September 2026" },
    { key: "2026-08", label: "August 2026" },
    { key: "2026-07", label: "July 2026" }
  ];

  function createDefaultState() {
    return {
      selectedMonth: "2026-12",
      monthlyBudget: 3500,
      categoryBudgets: {
        "Housing & Rent": 1400,
        "Food & Dining": 600,
        "Transportation": 320,
        "Utilities": 260,
        "Shopping": 400,
        "Healthcare": 220,
        "Entertainment": 300
      },
      transactions: [
        // December 2026 (Total Income: $6,500 | Total Expenses: $2,985 -> 85.3% of $3,500 budget)
        { id: 101, date: "2026-12-01", title: "Monthly Salary Deposit", category: "Income", type: "income", method: "Bank Transfer", amount: 5800.00, notes: "Primary employer payroll" },
        { id: 102, date: "2026-12-01", title: "Apartment Rent", category: "Housing & Rent", type: "expense", method: "Bank Transfer", amount: 1350.00, notes: "December monthly lease" },
        { id: 103, date: "2026-12-02", title: "Whole Foods Market", category: "Food & Dining", type: "expense", method: "Credit Card", amount: 184.50, notes: "Weekly groceries & produce" },
        { id: 104, date: "2026-12-03", title: "Electric & Water Bill", category: "Utilities", type: "expense", method: "Debit Card", amount: 148.00, notes: "Winter utility statement" },
        { id: 105, date: "2026-12-04", title: "Freelance UI Consultation", category: "Income", type: "income", method: "Bank Transfer", amount: 700.00, notes: "Design system audit" },
        { id: 106, date: "2026-12-05", title: "Metro Transit Pass & Fuel", category: "Transportation", type: "expense", method: "Debit Card", amount: 165.00, notes: "Monthly transit + tank refill" },
        { id: 107, date: "2026-12-06", title: "Winter Jacket & Boots", category: "Shopping", type: "expense", method: "Credit Card", amount: 342.00, notes: "Seasonal apparel" },
        { id: 108, date: "2026-12-07", title: "Dental Checkup & Pharmacy", category: "Healthcare", type: "expense", method: "Credit Card", amount: 135.00, notes: "Routine checkup" },
        { id: 109, date: "2026-12-08", title: "Dinner at Saffron Bistro", category: "Food & Dining", type: "expense", method: "Credit Card", amount: 118.50, notes: "Weekend dinner" },
        { id: 110, date: "2026-12-08", title: "Fiber Internet & Mobile", category: "Utilities", type: "expense", method: "Bank Transfer", amount: 92.00, notes: "Monthly telecom bundle" },
        { id: 111, date: "2026-12-09", title: "Concert Tickets & Streaming", category: "Entertainment", type: "expense", method: "Credit Card", amount: 215.00, notes: "Live show + subscriptions" },
        { id: 112, date: "2026-12-09", title: "Trader Joe's & Coffee", category: "Food & Dining", type: "expense", method: "Debit Card", amount: 125.00, notes: "Pantry restock" },
        { id: 113, date: "2026-12-10", title: "Airport Cab & Parking", category: "Transportation", type: "expense", method: "Credit Card", amount: 110.00, notes: "Client travel" },

        // November 2026
        { id: 91, date: "2026-11-01", title: "Monthly Salary Deposit", category: "Income", type: "income", method: "Bank Transfer", amount: 5800.00, notes: "November payroll" },
        { id: 92, date: "2026-11-01", title: "Apartment Rent", category: "Housing & Rent", type: "expense", method: "Bank Transfer", amount: 1350.00, notes: "November lease" },
        { id: 93, date: "2026-11-08", title: "Groceries & Dining", category: "Food & Dining", type: "expense", method: "Credit Card", amount: 465.00, notes: "Monthly food total" },
        { id: 94, date: "2026-11-12", title: "Fuel & Commute", category: "Transportation", type: "expense", method: "Debit Card", amount: 220.00, notes: "Commute expenses" },
        { id: 95, date: "2026-11-18", title: "Power, Gas & Internet", category: "Utilities", type: "expense", method: "Bank Transfer", amount: 215.00, notes: "Monthly utilities" },
        { id: 96, date: "2026-11-23", title: "Home Electronics", category: "Shopping", type: "expense", method: "Credit Card", amount: 260.00, notes: "Desk lamp & accessories" },
        { id: 97, date: "2026-11-26", title: "Cinema & Games", category: "Entertainment", type: "expense", method: "Credit Card", amount: 140.00, notes: "Weekend leisure" },

        // October 2026
        { id: 81, date: "2026-10-01", title: "Monthly Salary Deposit", category: "Income", type: "income", method: "Bank Transfer", amount: 5800.00, notes: "October payroll" },
        { id: 82, date: "2026-10-01", title: "Apartment Rent", category: "Housing & Rent", type: "expense", method: "Bank Transfer", amount: 1350.00, notes: "October lease" },
        { id: 83, date: "2026-10-10", title: "Groceries & Cafes", category: "Food & Dining", type: "expense", method: "Credit Card", amount: 410.00, notes: "Food expenses" },
        { id: 84, date: "2026-10-15", title: "Utilities & Internet", category: "Utilities", type: "expense", method: "Bank Transfer", amount: 205.00, notes: "Monthly bills" },
        { id: 85, date: "2026-10-19", title: "Transit & Rideshare", category: "Transportation", type: "expense", method: "Debit Card", amount: 190.00, notes: "City travel" },
        { id: 86, date: "2026-10-25", title: "Clinic Visit", category: "Healthcare", type: "expense", method: "Credit Card", amount: 120.00, notes: "Annual wellness" },

        // September 2026
        { id: 71, date: "2026-09-01", title: "Monthly Salary Deposit", category: "Income", type: "income", method: "Bank Transfer", amount: 5600.00, notes: "September payroll" },
        { id: 72, date: "2026-09-01", title: "Apartment Rent", category: "Housing & Rent", type: "expense", method: "Bank Transfer", amount: 1350.00, notes: "September lease" },
        { id: 73, date: "2026-09-12", title: "Groceries & Takeout", category: "Food & Dining", type: "expense", method: "Credit Card", amount: 490.00, notes: "Food & dining" },
        { id: 74, date: "2026-09-17", title: "Utilities Bundle", category: "Utilities", type: "expense", method: "Bank Transfer", amount: 225.00, notes: "Electricity & water" },
        { id: 75, date: "2026-09-24", title: "Autumn Wardrobe", category: "Shopping", type: "expense", method: "Credit Card", amount: 310.00, notes: "Apparel" },

        // August 2026
        { id: 61, date: "2026-08-01", title: "Monthly Salary Deposit", category: "Income", type: "income", method: "Bank Transfer", amount: 5600.00, notes: "August payroll" },
        { id: 62, date: "2026-08-01", title: "Apartment Rent", category: "Housing & Rent", type: "expense", method: "Bank Transfer", amount: 1350.00, notes: "August lease" },
        { id: 63, date: "2026-08-11", title: "Summer Road Trip Fuel", category: "Transportation", type: "expense", method: "Credit Card", amount: 295.00, notes: "Travel & tolls" },
        { id: 64, date: "2026-08-15", title: "Groceries & Restaurants", category: "Food & Dining", type: "expense", method: "Credit Card", amount: 530.00, notes: "Dining & groceries" },
        { id: 65, date: "2026-08-22", title: "Streaming & Events", category: "Entertainment", type: "expense", method: "Credit Card", amount: 245.00, notes: "Festival & cinema" },

        // July 2026
        { id: 51, date: "2026-07-01", title: "Monthly Salary Deposit", category: "Income", type: "income", method: "Bank Transfer", amount: 5600.00, notes: "July payroll" },
        { id: 52, date: "2026-07-01", title: "Apartment Rent", category: "Housing & Rent", type: "expense", method: "Bank Transfer", amount: 1350.00, notes: "July lease" },
        { id: 53, date: "2026-07-09", title: "Groceries & Produce", category: "Food & Dining", type: "expense", method: "Debit Card", amount: 440.00, notes: "Monthly groceries" },
        { id: 54, date: "2026-07-16", title: "AC & Electric Bill", category: "Utilities", type: "expense", method: "Bank Transfer", amount: 245.00, notes: "Summer cooling" },
        { id: 55, date: "2026-07-21", title: "Transit & Ride Shares", category: "Transportation", type: "expense", method: "Credit Card", amount: 175.00, notes: "Local transit" }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = createDefaultState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.transactions)) {
        throw new Error("Invalid state");
      }
      return parsed;
    } catch {
      const initial = createDefaultState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function resetState() {
    const fresh = createDefaultState();
    saveState(fresh);
    return fresh;
  }

  function getCategoryColor(categoryName) {
    const found = CATEGORIES.find((c) => c.name === categoryName);
    return found ? found.color : "#64748b";
  }

  function addTransaction(tx) {
    const state = loadState();
    const nextId = state.transactions.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const record = {
      id: nextId,
      date: tx.date,
      title: tx.title.trim(),
      category: tx.type === "income" ? "Income" : tx.category,
      type: tx.type,
      method: tx.method,
      amount: Number(parseFloat(tx.amount).toFixed(2)),
      notes: (tx.notes || "").trim()
    };
    state.transactions.unshift(record);
    saveState(state);
    return record;
  }

  function updateTransaction(id, updates) {
    const state = loadState();
    const idx = state.transactions.findIndex((t) => t.id === Number(id));
    if (idx === -1) return null;
    state.transactions[idx] = {
      ...state.transactions[idx],
      ...updates,
      amount: Number(parseFloat(updates.amount).toFixed(2))
    };
    saveState(state);
    return state.transactions[idx];
  }

  function deleteTransaction(id) {
    const state = loadState();
    state.transactions = state.transactions.filter((t) => t.id !== Number(id));
    saveState(state);
  }

  function updateOverallBudget(amount) {
    const state = loadState();
    state.monthlyBudget = Number(parseFloat(amount).toFixed(2));
    saveState(state);
  }

  function updateCategoryBudget(category, amount) {
    const state = loadState();
    state.categoryBudgets[category] = Number(parseFloat(amount).toFixed(2));
    saveState(state);
  }

  function setSelectedMonth(monthKey) {
    const state = loadState();
    state.selectedMonth = monthKey;
    saveState(state);
  }

  function getMonthSummary(monthKey) {
    const state = loadState();
    const targetMonth = monthKey || state.selectedMonth;
    const txForMonth = state.transactions.filter((t) => t.date.startsWith(targetMonth));

    const totalIncome = txForMonth
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + t.amount, 0);

    const totalExpenses = txForMonth
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);

    const remainingBalance = totalIncome - totalExpenses;
    const monthlyBudget = state.monthlyBudget;
    const budgetUsedPct = monthlyBudget > 0 ? (totalExpenses / monthlyBudget) * 100 : 0;

    const categoryTotals = {};
    CATEGORIES.forEach((cat) => {
      categoryTotals[cat.name] = 0;
    });
    txForMonth
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
      });

    const categoryWarnings = Object.keys(state.categoryBudgets)
      .map((cat) => {
        const limit = state.categoryBudgets[cat] || 0;
        const spent = categoryTotals[cat] || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        return { category: cat, spent, limit, pct };
      })
      .filter((item) => item.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    return {
      monthKey: targetMonth,
      totalIncome,
      totalExpenses,
      remainingBalance,
      monthlyBudget,
      budgetUsedPct,
      categoryTotals,
      categoryBudgets: state.categoryBudgets,
      categoryWarnings,
      transactions: txForMonth.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    };
  }

  function getMonthlySeries() {
    const state = loadState();
    const orderedMonths = [...MONTHS].reverse();
    return orderedMonths.map((m) => {
      const monthTx = state.transactions.filter((t) => t.date.startsWith(m.key));
      const expenses = monthTx
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);
      const income = monthTx
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);
      return {
        key: m.key,
        shortLabel: m.label.split(" ")[0].slice(0, 3) + " " + m.label.split(" ")[1].slice(2),
        label: m.label,
        expenses,
        income,
        budget: state.monthlyBudget
      };
    });
  }

  global.FinTrackData = {
    CATEGORIES,
    MONTHS,
    loadState,
    saveState,
    resetState,
    getCategoryColor,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    updateOverallBudget,
    updateCategoryBudget,
    setSelectedMonth,
    getMonthSummary,
    getMonthlySeries
  };
})(window);
