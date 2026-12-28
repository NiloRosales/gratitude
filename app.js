(function () {
  const Dates = window.GratitudeDates;
  const Storage = window.GratitudeStorage;
  const SAVE_DELAY = 220;

  const els = {
    todayDate: document.getElementById("today-date"),
    todayForm: document.getElementById("today-form"),
    todayFields: [1, 2, 3].map((n) => document.getElementById("today-" + n)),
    todayClears: [1, 2, 3].map((n) => document.getElementById("today-clear-" + n)),
    todaySaved: document.getElementById("today-saved"),
    viewToday: document.getElementById("view-today"),
    viewCalendar: document.getElementById("view-calendar"),
    tabs: Array.from(document.querySelectorAll(".tab")),
    calPrev: document.getElementById("cal-prev"),
    calNext: document.getElementById("cal-next"),
    calTitle: document.getElementById("cal-title"),
    calHeading: document.getElementById("calendar-heading"),
    calToday: document.getElementById("cal-today"),
    calWeekdays: document.getElementById("cal-weekdays"),
    calGrid: document.getElementById("cal-grid"),
    dayCard: document.getElementById("day-card"),
    picker: document.getElementById("picker"),
    pickerYear: document.getElementById("picker-year-label"),
    pickerMonths: document.getElementById("picker-months"),
    pickerPrevYear: document.getElementById("picker-prev-year"),
    pickerNextYear: document.getElementById("picker-next-year"),
    pickerClose: document.getElementById("picker-close"),
    backupExport: document.getElementById("backup-export"),
    backupImport: document.getElementById("backup-import"),
    backupFile: document.getElementById("backup-file"),
    backupStatus: document.getElementById("backup-status"),
    restoreSheet: document.getElementById("restore-sheet"),
    restoreCopy: document.getElementById("restore-copy"),
    restoreConfirm: document.getElementById("restore-confirm"),
    restoreCancel: document.getElementById("restore-cancel"),
  };

  const state = {
    tab: "today",
    todayKey: Dates.localDateKey(),
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    selectedKey: Dates.localDateKey(),
    pickerYear: new Date().getFullYear(),
    saveTimer: null,
    savedTimers: {},
    pendingBackup: null,
    midnightTimer: null,
  };

  function liveTodayKey() {
    return Dates.localDateKey();
  }

  function isLiveToday(dateKey) {
    return dateKey === liveTodayKey();
  }

  function formatLongDate(date) {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(date);
  }

  function formatMonthYear(year, monthIndex) {
    return new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
    }).format(new Date(year, monthIndex, 1));
  }

  function weekdayLabels() {
    const formatter = new Intl.DateTimeFormat(undefined, { weekday: "narrow" });
    return [0, 1, 2, 3, 4, 5, 6].map((offset) =>
      formatter.format(new Date(2026, 0, 4 + offset))
    );
  }

  function monthLabels() {
    const formatter = new Intl.DateTimeFormat(undefined, { month: "short" });
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((month) =>
      formatter.format(new Date(2026, month, 1))
    );
  }

  function autosize(field) {
    field.style.height = "auto";
    field.style.height = Math.max(field.scrollHeight, 28) + "px";
  }

  function showSaved(node) {
    node.textContent = "Saved";
    node.classList.add("is-visible");
    clearTimeout(state.savedTimers[node.id || "day"]);
    state.savedTimers[node.id || "day"] = setTimeout(() => {
      node.classList.remove("is-visible");
    }, 1400);
  }

  function setBackupStatus(message) {
    els.backupStatus.textContent = message || "";
  }

  function syncClearButtons() {
    els.todayFields.forEach((field, index) => {
      const clear = els.todayClears[index];
      const filled = Boolean(field.value.trim());
      clear.hidden = !filled;
      field.closest(".entry").classList.toggle("has-clear", filled);
    });
  }

  function fillToday() {
    const today = Dates.parseLocalDateKey(state.todayKey) || new Date();
    els.todayDate.textContent = formatLongDate(today);
    const items = Storage.getItems(state.todayKey);
    els.todayFields.forEach((field, index) => {
      if (document.activeElement !== field) {
        field.value = items[index];
      }
      autosize(field);
    });
    syncClearButtons();
  }

  function readFields(fields) {
    return fields.map((field) => field.value);
  }

  function persistToday(savedNode) {
    clearTimeout(state.saveTimer);
    const dateKey = state.todayKey;
    if (!isLiveToday(dateKey)) {
      return syncLiveDate().then(() => false);
    }
    return Storage.saveDay(dateKey, readFields(els.todayFields)).then((ok) => {
      if (ok && savedNode) showSaved(savedNode);
      if (state.tab === "calendar") renderCalendarGrid();
      return ok;
    });
  }

  function scheduleSave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      persistToday(els.todaySaved);
    }, SAVE_DELAY);
  }

  function flushSaves() {
    return persistToday(null);
  }

  function syncLiveDate() {
    const nextToday = liveTodayKey();
    if (nextToday === state.todayKey) return Promise.resolve(false);
    const previousKey = state.todayKey;
    const pending = readFields(els.todayFields);
    clearTimeout(state.saveTimer);
    return Storage.saveDay(previousKey, pending).then(() => {
      state.todayKey = nextToday;
      if (state.selectedKey === previousKey) state.selectedKey = nextToday;
      fillToday();
      if (state.tab === "calendar") renderCalendar();
      scheduleMidnightCheck();
      return true;
    });
  }

  function msUntilNextMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    return Math.max(1000, next.getTime() - now.getTime());
  }

  function scheduleMidnightCheck() {
    clearTimeout(state.midnightTimer);
    state.midnightTimer = setTimeout(() => {
      syncLiveDate().then(() => scheduleMidnightCheck());
    }, msUntilNextMidnight());
  }

  function setTab(tab) {
    flushSaves();
    state.tab = tab;
    const isToday = tab === "today";
    els.viewToday.hidden = !isToday;
    els.viewCalendar.hidden = isToday;
    els.tabs.forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    syncLiveDate().then(() => {
      if (isToday) fillToday();
      else renderCalendar();
    });
  }

  function renderWeekdays() {
    els.calWeekdays.replaceChildren(
      ...weekdayLabels().map((label) => {
        const span = document.createElement("span");
        span.textContent = label;
        return span;
      })
    );
  }

  function renderCalendarGrid() {
    const todayKey = liveTodayKey();
    els.calHeading.textContent = formatMonthYear(state.calYear, state.calMonth);
    els.calGrid.replaceChildren();

    const first = new Date(state.calYear, state.calMonth, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
    const prevDays = new Date(state.calYear, state.calMonth, 0).getDate();

    for (let i = 0; i < 42; i += 1) {
      let year = state.calYear;
      let month = state.calMonth;
      let day;
      let outside = false;

      if (i < startPad) {
        const prev = Dates.addMonths(state.calYear, state.calMonth, -1);
        year = prev.year;
        month = prev.monthIndex;
        day = prevDays - startPad + i + 1;
        outside = true;
      } else if (i >= startPad + daysInMonth) {
        const next = Dates.addMonths(state.calYear, state.calMonth, 1);
        year = next.year;
        month = next.monthIndex;
        day = i - startPad - daysInMonth + 1;
        outside = true;
      } else {
        day = i - startPad + 1;
      }

      const key = Dates.localDateKey(new Date(year, month, day));
      const button = document.createElement("button");
      button.type = "button";
      button.className = "day";
      button.textContent = String(day);
      button.dataset.key = key;
      button.setAttribute("role", "gridcell");
      button.setAttribute(
        "aria-label",
        formatLongDate(new Date(year, month, day)) + (Storage.hasEntry(key) ? ", has entries" : "")
      );
      if (outside) button.classList.add("is-outside");
      if (key === todayKey) button.classList.add("is-today");
      if (key === state.selectedKey) {
        button.classList.add("is-selected");
        button.setAttribute("aria-current", "date");
      }
      if (Storage.hasEntry(key)) button.classList.add("has-entry");
      button.addEventListener("click", () => selectDay(key));
      els.calGrid.appendChild(button);
    }
  }

  function selectDay(key) {
    flushSaves();
    const date = Dates.parseLocalDateKey(key);
    if (!date) return;
    state.selectedKey = key;
    state.calYear = date.getFullYear();
    state.calMonth = date.getMonth();
    renderCalendar();
  }

  function renderDayCard() {
    const date = Dates.parseLocalDateKey(state.selectedKey);
    if (!date) return;
    const items = Storage.getItems(state.selectedKey);
    const filled = items.some((item) => item.trim());
    const viewingToday = isLiveToday(state.selectedKey);

    els.dayCard.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = formatLongDate(date);
    els.dayCard.appendChild(heading);

    if (!filled) {
      const copy = document.createElement("p");
      copy.className = "empty-copy";
      copy.textContent = viewingToday
        ? "Nothing written for today yet."
        : "Nothing recorded for this day";
      els.dayCard.appendChild(copy);
    } else {
      const list = document.createElement("ol");
      list.className = "day-list";
      items.forEach((item, index) => {
        const li = document.createElement("li");
        const n = document.createElement("span");
        n.className = "n";
        n.textContent = String(index + 1);
        const text = document.createElement("span");
        if (item.trim()) text.textContent = item.trim();
        else {
          text.textContent = "—";
          text.className = "empty-slot";
        }
        li.append(n, text);
        list.appendChild(li);
      });
      els.dayCard.appendChild(list);
    }

    if (viewingToday) {
      const actions = document.createElement("div");
      actions.className = "day-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "text-btn";
      edit.textContent = "Edit on Today";
      edit.addEventListener("click", () => setTab("today"));
      actions.appendChild(edit);
      els.dayCard.appendChild(actions);
    }
  }

  function renderCalendar() {
    const today = new Date();
    if (!Dates.parseLocalDateKey(state.selectedKey)) {
      state.selectedKey = liveTodayKey();
    }
    if (state.calYear == null) state.calYear = today.getFullYear();
    renderCalendarGrid();
    renderDayCard();
  }

  function shiftMonth(delta) {
    flushSaves();
    const next = Dates.addMonths(state.calYear, state.calMonth, delta);
    state.calYear = next.year;
    state.calMonth = next.monthIndex;
    const selected = Dates.parseLocalDateKey(state.selectedKey);
    if (
      !selected ||
      selected.getFullYear() !== state.calYear ||
      selected.getMonth() !== state.calMonth
    ) {
      const today = new Date();
      if (today.getFullYear() === state.calYear && today.getMonth() === state.calMonth) {
        state.selectedKey = Dates.localDateKey(today);
      } else {
        state.selectedKey = Dates.localDateKey(new Date(state.calYear, state.calMonth, 1));
      }
    }
    renderCalendar();
  }

  function jumpToToday() {
    flushSaves();
    const today = new Date();
    state.todayKey = liveTodayKey();
    state.calYear = today.getFullYear();
    state.calMonth = today.getMonth();
    state.selectedKey = liveTodayKey();
    renderCalendar();
  }

  function openPicker() {
    state.pickerYear = state.calYear;
    renderPicker();
    els.picker.hidden = false;
  }

  function closePicker() {
    els.picker.hidden = true;
  }

  function renderPicker() {
    els.pickerYear.textContent = String(state.pickerYear);
    els.pickerMonths.replaceChildren(
      ...monthLabels().map((label, monthIndex) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "month-chip";
        button.textContent = label;
        if (state.pickerYear === state.calYear && monthIndex === state.calMonth) {
          button.classList.add("is-current");
        }
        button.addEventListener("click", () => {
          state.calYear = state.pickerYear;
          state.calMonth = monthIndex;
          const today = new Date();
          if (today.getFullYear() === state.calYear && today.getMonth() === state.calMonth) {
            state.selectedKey = Dates.localDateKey(today);
          } else {
            state.selectedKey = Dates.localDateKey(new Date(state.calYear, state.calMonth, 1));
          }
          closePicker();
          renderCalendar();
        });
        return button;
      })
    );
  }

  function downloadBackup() {
    const payload = Storage.exportPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "gratitude-backup-" + liveTodayKey() + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupStatus("Backup saved");
  }

  function closeRestoreSheet() {
    els.restoreSheet.hidden = true;
    state.pendingBackup = null;
    els.backupFile.value = "";
  }

  function openRestoreSheet(parsed) {
    state.pendingBackup = parsed;
    const count = parsed.validDays;
    els.restoreCopy.textContent =
      count === 1
        ? "Merge 1 day from this backup? Newer entries already on this phone stay as they are."
        : "Merge " + count + " days from this backup? Newer entries already on this phone stay as they are.";
    els.restoreSheet.hidden = false;
  }

  function confirmRestore() {
    const pending = state.pendingBackup;
    if (!pending) {
      closeRestoreSheet();
      return;
    }
    Storage.mergeBackup(pending.entries).then((result) => {
      closeRestoreSheet();
      if (!result.ok) {
        setBackupStatus("Could not restore");
        return;
      }
      fillToday();
      if (state.tab === "calendar") renderCalendar();
      if (result.added || result.updated) {
        setBackupStatus("Backup merged");
      } else {
        setBackupStatus("Already up to date");
      }
    });
  }

  function onBackupFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = Storage.parseBackup(String(reader.result || ""));
      if (!parsed.ok) {
        setBackupStatus(parsed.error || "Could not read that backup");
        els.backupFile.value = "";
        return;
      }
      openRestoreSheet(parsed);
    };
    reader.onerror = () => {
      setBackupStatus("Could not read that backup");
      els.backupFile.value = "";
    };
    reader.readAsText(file);
  }

  function bindToday() {
    els.todayFields.forEach((field, index) => {
      field.addEventListener("input", () => {
        syncLiveDate().then((changed) => {
          if (changed) return;
          autosize(field);
          syncClearButtons();
          scheduleSave();
        });
      });
      field.addEventListener("blur", () => {
        persistToday(els.todaySaved);
      });
      els.todayClears[index].addEventListener("click", () => {
        field.value = "";
        autosize(field);
        syncClearButtons();
        persistToday(els.todaySaved);
        field.focus();
      });
    });
    els.todayForm.addEventListener("submit", (event) => event.preventDefault());
  }

  function bindChrome() {
    els.tabs.forEach((button) => {
      button.addEventListener("click", () => setTab(button.dataset.tab));
    });
    els.calPrev.addEventListener("click", () => shiftMonth(-1));
    els.calNext.addEventListener("click", () => shiftMonth(1));
    els.calTitle.addEventListener("click", openPicker);
    els.calToday.addEventListener("click", jumpToToday);
    els.pickerPrevYear.addEventListener("click", () => {
      state.pickerYear -= 1;
      renderPicker();
    });
    els.pickerNextYear.addEventListener("click", () => {
      state.pickerYear += 1;
      renderPicker();
    });
    els.pickerClose.addEventListener("click", closePicker);
    els.picker.addEventListener("click", (event) => {
      if (event.target === els.picker) closePicker();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !els.picker.hidden) closePicker();
      if (event.key === "Escape" && !els.restoreSheet.hidden) closeRestoreSheet();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushSaves();
      else {
        syncLiveDate().then(() => {
          if (state.tab === "today") fillToday();
          else renderCalendar();
        });
      }
    });
    window.addEventListener("pagehide", flushSaves);
    window.addEventListener("focus", () => {
      syncLiveDate().then((changed) => {
        if (!changed && state.tab === "today") fillToday();
      });
    });
    els.backupExport.addEventListener("click", downloadBackup);
    els.backupImport.addEventListener("click", () => els.backupFile.click());
    els.backupFile.addEventListener("change", onBackupFile);
    els.restoreConfirm.addEventListener("click", confirmRestore);
    els.restoreCancel.addEventListener("click", closeRestoreSheet);
    els.restoreSheet.addEventListener("click", (event) => {
      if (event.target === els.restoreSheet) closeRestoreSheet();
    });
  }

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  function boot() {
    Storage.requestPersistence();
    return Storage.ready().then(() => {
      state.todayKey = liveTodayKey();
      state.selectedKey = state.todayKey;
      renderWeekdays();
      bindToday();
      bindChrome();
      fillToday();
      scheduleMidnightCheck();
      setInterval(() => {
        syncLiveDate();
      }, 30000);
      registerWorker();
    });
  }

  boot();
})();
