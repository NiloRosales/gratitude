(function () {
  const Dates = window.GratitudeDates;
  const STORAGE_PREFIX = "gratitude.v1.";
  const SAVE_DELAY = 220;

  const els = {
    todayDate: document.getElementById("today-date"),
    todayForm: document.getElementById("today-form"),
    todayFields: [1, 2, 3].map((n) => document.getElementById("today-" + n)),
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
  };

  const state = {
    tab: "today",
    todayKey: Dates.localDateKey(),
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    selectedKey: Dates.localDateKey(),
    editingDay: false,
    pickerYear: new Date().getFullYear(),
    saveTimers: {},
    savedTimers: {},
  };

  function emptyItems() {
    return ["", "", ""];
  }

  function loadItems(dateKey) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + dateKey);
      if (!raw) return emptyItems();
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed) ? parsed : parsed && parsed.items;
      return [0, 1, 2].map((i) => (typeof items?.[i] === "string" ? items[i] : ""));
    } catch (err) {
      return emptyItems();
    }
  }

  function hasEntry(dateKey) {
    return loadItems(dateKey).some((item) => item.trim());
  }

  function saveItems(dateKey, items) {
    const cleaned = [0, 1, 2].map((i) => String(items[i] ?? ""));
    try {
      if (cleaned.some((item) => item.trim())) {
        localStorage.setItem(
          STORAGE_PREFIX + dateKey,
          JSON.stringify({ items: cleaned, updatedAt: Date.now() })
        );
      } else {
        localStorage.removeItem(STORAGE_PREFIX + dateKey);
      }
      return true;
    } catch (err) {
      return false;
    }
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

  function fillToday() {
    state.todayKey = Dates.localDateKey();
    const today = Dates.parseLocalDateKey(state.todayKey) || new Date();
    els.todayDate.textContent = formatLongDate(today);
    const items = loadItems(state.todayKey);
    els.todayFields.forEach((field, index) => {
      if (document.activeElement !== field) {
        field.value = items[index];
      }
      autosize(field);
    });
  }

  function readFields(fields) {
    return fields.map((field) => field.value);
  }

  function scheduleSave(dateKey, fields, savedNode) {
    clearTimeout(state.saveTimers[dateKey]);
    state.saveTimers[dateKey] = setTimeout(() => {
      persist(dateKey, fields, savedNode);
    }, SAVE_DELAY);
  }

  function persist(dateKey, fields, savedNode) {
    clearTimeout(state.saveTimers[dateKey]);
    const ok = saveItems(dateKey, readFields(fields));
    if (ok && savedNode) showSaved(savedNode);
    if (state.tab === "calendar") renderCalendarGrid();
  }

  function flushSaves() {
    persist(state.todayKey, els.todayFields, null);
    if (state.editingDay) {
      const fields = Array.from(els.dayCard.querySelectorAll("textarea"));
      if (fields.length === 3) persist(state.selectedKey, fields, null);
    }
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
    if (isToday) fillToday();
    else {
      state.editingDay = false;
      renderCalendar();
    }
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
    const todayKey = Dates.localDateKey();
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
        formatLongDate(new Date(year, month, day)) + (hasEntry(key) ? ", has entries" : "")
      );
      if (outside) button.classList.add("is-outside");
      if (key === todayKey) button.classList.add("is-today");
      if (key === state.selectedKey) {
        button.classList.add("is-selected");
        button.setAttribute("aria-current", "date");
      }
      if (hasEntry(key)) button.classList.add("has-entry");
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
    state.editingDay = false;
    renderCalendar();
  }

  function startEditingSelectedDay() {
    state.editingDay = true;
    renderDayCard();
    const first = els.dayCard.querySelector("textarea");
    if (first) first.focus();
  }

  function renderDayCard() {
    const date = Dates.parseLocalDateKey(state.selectedKey);
    if (!date) return;
    const items = loadItems(state.selectedKey);
    const filled = items.some((item) => item.trim());

    els.dayCard.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = formatLongDate(date);
    els.dayCard.appendChild(heading);

    if (state.editingDay) {
      const form = document.createElement("form");
      form.className = "entries";
      form.autocomplete = "off";
      const fields = [];
      for (let i = 0; i < 3; i += 1) {
        const label = document.createElement("label");
        label.className = "entry";
        const num = document.createElement("span");
        num.className = "num";
        num.setAttribute("aria-hidden", "true");
        num.textContent = String(i + 1);
        const field = document.createElement("textarea");
        field.rows = 1;
        field.maxLength = 400;
        field.placeholder = "Something small or large";
        field.value = items[i];
        field.setAttribute("aria-label", "Gratitude " + (i + 1));
        label.append(num, field);
        form.appendChild(label);
        fields.push(field);
      }
      els.dayCard.appendChild(form);

      const saved = document.createElement("p");
      saved.className = "saved";
      saved.id = "day-saved";
      saved.setAttribute("aria-live", "polite");
      els.dayCard.appendChild(saved);

      fields.forEach((field) => {
        autosize(field);
        field.addEventListener("input", () => {
          autosize(field);
          scheduleSave(state.selectedKey, fields, saved);
        });
        field.addEventListener("blur", () => persist(state.selectedKey, fields, saved));
      });

      const actions = document.createElement("div");
      actions.className = "day-actions";
      const done = document.createElement("button");
      done.type = "button";
      done.className = "text-btn";
      done.textContent = "Done";
      done.addEventListener("click", () => {
        persist(state.selectedKey, fields, saved);
        state.editingDay = false;
        renderCalendar();
      });
      actions.appendChild(done);
      els.dayCard.appendChild(actions);
      return;
    }

    if (!filled) {
      const copy = document.createElement("p");
      copy.className = "empty-copy";
      copy.textContent = "Nothing written for this day yet.";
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

    const actions = document.createElement("div");
    actions.className = "day-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "text-btn";
    edit.textContent = filled ? "Edit" : "Add entries";
    edit.addEventListener("click", startEditingSelectedDay);
    actions.appendChild(edit);
    els.dayCard.appendChild(actions);
  }

  function renderCalendar() {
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
    state.editingDay = false;
    renderCalendar();
  }

  function jumpToToday() {
    flushSaves();
    const today = new Date();
    state.calYear = today.getFullYear();
    state.calMonth = today.getMonth();
    state.selectedKey = Dates.localDateKey(today);
    state.editingDay = false;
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
          state.editingDay = false;
          closePicker();
          renderCalendar();
        });
        return button;
      })
    );
  }

  function bindToday() {
    els.todayFields.forEach((field, index) => {
      field.addEventListener("input", () => {
        autosize(field);
        scheduleSave(state.todayKey, els.todayFields, els.todaySaved);
      });
      field.addEventListener("blur", () => {
        persist(state.todayKey, els.todayFields, els.todaySaved);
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
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushSaves();
      else if (state.tab === "today") fillToday();
    });
    window.addEventListener("pagehide", flushSaves);
    window.addEventListener("focus", () => {
      const nextToday = Dates.localDateKey();
      if (nextToday !== state.todayKey) {
        flushSaves();
        fillToday();
        if (state.tab === "calendar") jumpToToday();
      }
    });
  }

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  renderWeekdays();
  bindToday();
  bindChrome();
  fillToday();
  registerWorker();
})();
