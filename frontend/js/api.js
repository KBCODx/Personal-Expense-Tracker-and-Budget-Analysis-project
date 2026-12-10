/**
 * FinTrack Backend REST API Client
 * Communicates with Flask + Oracle Database endpoints.
 */
(function (global) {
  async function request(url, options = {}) {
    let response;
    try {
      response = await fetch(url, {
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {})
        },
        ...options
      });
    } catch (networkErr) {
      throw new Error(
        "Unable to reach Flask backend server. Make sure `python backend/app.py` is running."
      );
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      throw new Error(`Unexpected server response (HTTP ${response.status}).`);
    }

    if (!response.ok || (data && data.success === false)) {
      const msg =
        (data && (data.message || data.error)) ||
        `Request failed with HTTP ${response.status}`;
      const err = new Error(msg);
      err.status = response.status;
      err.payload = data;
      throw err;
    }

    return data;
  }

  function buildQuery(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== "" && value !== "all") {
        qs.set(key, String(value).trim());
      }
    });
    const str = qs.toString();
    return str ? `?${str}` : "";
  }

  global.FinTrackAPI = {
    getDashboard(month) {
      return request(`/api/dashboard${buildQuery({ month })}`);
    },
    getCategories(type) {
      return request(`/api/categories${buildQuery({ type })}`);
    },
    listTransactions(filters = {}) {
      return request(`/api/transactions${buildQuery(filters)}`);
    },
    getTransaction(id) {
      return request(`/api/transactions/${encodeURIComponent(id)}`);
    },
    createTransaction(payload) {
      return request("/api/transactions", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    },
    categorizeExpense(description) {
      return request("/api/transactions/categorize", {
        method: "POST",
        body: JSON.stringify({ description })
      });
    },
    updateTransaction(id, payload) {
      return request(`/api/transactions/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
    },
    deleteTransaction(id) {
      return request(`/api/transactions/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
    },
    getBudgetOverview(month) {
      return request(`/api/budgets/overview${buildQuery({ month })}`);
    },
    setOverallBudget(monthly_budget, budget_month) {
      return request("/api/budgets/overall", {
        method: "POST",
        body: JSON.stringify({ monthly_budget, budget_month })
      });
    },
    setCategoryBudget(category_id, monthly_limit, budget_month) {
      return request("/api/budgets/category", {
        method: "POST",
        body: JSON.stringify({ category_id, monthly_limit, budget_month })
      });
    },
    checkCategoryBudget(category_id, month) {
      return request(`/api/budgets/check${buildQuery({ category_id, month })}`);
    },
    getReportsAnalysis(filters = {}) {
      return request(`/api/reports/analysis${buildQuery(filters)}`);
    },
    getReportExportUrl(type, filters = {}) {
      return `/api/reports/export${buildQuery({ type, ...filters })}`;
    },
    checkDbHealth() {
      return request("/api/health/db");
    }
  };
})(window);
