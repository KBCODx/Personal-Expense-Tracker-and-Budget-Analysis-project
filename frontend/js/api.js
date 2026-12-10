/**
 * FinTrack Backend REST API Client
 * Communicates with Flask + Oracle Database endpoints.
 */
(function (global) {
  async function request(url, options = {}) {
    if (window.location.protocol === "file:") {
      throw new Error(
        "Opened via file://. Start Flask (`python backend/app.py`) and open http://127.0.0.1:5000/ in Chrome."
      );
    }

    let response;
    try {
      response = await fetch(url, {
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {})
        },
        ...options
      });
    } catch {
      throw new Error(
        "Unable to reach Flask backend server at " +
          window.location.origin +
          ". Run `.\\.venv\\Scripts\\python.exe backend\\app.py` and open http://127.0.0.1:5000/."
      );
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      if (response.status === 404) {
        throw new Error(
          "API endpoint not found (HTTP 404). Make sure you opened the Flask server URL (http://127.0.0.1:5000/), not a static file server."
        );
      }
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
