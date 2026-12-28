(function (root) {
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function localDateKey(date) {
    const d = date instanceof Date ? date : new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function parseLocalDateKey(key) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function addMonths(year, monthIndex, delta) {
    const date = new Date(year, monthIndex + delta, 1);
    return { year: date.getFullYear(), monthIndex: date.getMonth() };
  }

  const api = { pad2, localDateKey, parseLocalDateKey, addMonths };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.GratitudeDates = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
