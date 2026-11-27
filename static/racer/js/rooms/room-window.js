/*
 * RoomWindow & Modal utilities: Win98 draggable windows, modal manager,
 * Public Room Browser renderer, Leaderboards, Profile & Achievements,
 * LAN Connection Guide, and Dataset Attribution modals.
 */
(function (root) {
  "use strict";

  function makeDraggable(windowEl) {
    if (!windowEl) return;
    const bar = windowEl.querySelector(".title-bar");
    if (!bar) return;

    let offsetX = 0;
    let offsetY = 0;
    let dragging = false;

    bar.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button, select, input")) return;
      if (window.innerWidth < 720) return;

      const rect = windowEl.getBoundingClientRect();
      windowEl.style.transform = "none";
      windowEl.style.left = `${rect.left}px`;
      windowEl.style.top = `${rect.top}px`;
      windowEl.style.right = "auto";
      windowEl.style.bottom = "auto";
      dragging = true;
      offsetX = event.clientX - rect.left;
      offsetY = event.clientY - rect.top;
      bar.setPointerCapture(event.pointerId);
    });

    bar.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const x = Math.max(0, Math.min(window.innerWidth - windowEl.offsetWidth, event.clientX - offsetX));
      const y = Math.max(0, Math.min(window.innerHeight - 36, event.clientY - offsetY));
      windowEl.style.left = `${x}px`;
      windowEl.style.top = `${y}px`;
    });

    const stop = () => { dragging = false; };
    bar.addEventListener("pointerup", stop);
    bar.addEventListener("pointercancel", stop);
  }

  function escapeText(str) {
    return String(str ?? "");
  }

  function formatDurationMs(ms) {
    const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function modeLabel(t, mode) {
    const keys = {
      multiplayer: "modeMultiplayer",
      quick_match: "modeQuickMatch",
      solo: "modeSolo",
      time_trial: "modeTimeTrial",
      daily: "modeDaily",
      custom: "modeCustom"
    };
    return keys[mode] ? t(keys[mode]) : mode;
  }

  function renderPublicRoomsList(container, rooms, onJoin, onSpectate) {
    const t = root.I18n.t;
    container.replaceChildren();

    if (!rooms || rooms.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = t("noPublicRooms");
      container.appendChild(empty);
      return;
    }

    for (const room of rooms) {
      const entry = document.createElement("div");
      entry.className = "room-entry";

      const info = document.createElement("div");
      info.className = "room-entry-info";

      const topLine = document.createElement("div");
      topLine.className = "room-entry-title";
      const codeEl = document.createElement("strong");
      codeEl.textContent = `${room.name || room.code} (${room.code})`;
      topLine.appendChild(codeEl);

      const meta = document.createElement("div");
      meta.className = "room-entry-meta";
      const langLabel = room.language === "fa" ? "فا" : "EN";
      const phaseLabel = room.phase === "waiting" ? "Open" : room.phase;
      meta.textContent = `${room.players}/${room.maxPlayers} ${t("statusPlayers")} · ${langLabel} · ${t("topic_" + (room.topic || "any"))} · ${phaseLabel} · ${room.host}`;

      info.append(topLine, meta);

      const btnGroup = document.createElement("div");
      btnGroup.className = "room-entry-actions";

      if (room.phase === "waiting" && room.players < room.maxPlayers) {
        const joinBtn = document.createElement("button");
        joinBtn.className = "btn default";
        joinBtn.textContent = t("btnJoinCode");
        joinBtn.addEventListener("click", () => onJoin(room.code, false));
        btnGroup.appendChild(joinBtn);
      }

      if (room.allowSpectators) {
        const watchBtn = document.createElement("button");
        watchBtn.className = "btn";
        watchBtn.textContent = t("btnSpectate");
        watchBtn.addEventListener("click", () => onSpectate(room.code, true));
        btnGroup.appendChild(watchBtn);
      }

      entry.append(info, btnGroup);
      container.appendChild(entry);
    }
  }

  function renderLeaderboardTable(container, entries, currentPlayerId) {
    const t = root.I18n.t;
    container.replaceChildren();

    if (!entries || entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = t("noLeaderboardData");
      container.appendChild(empty);
      return;
    }

    const table = document.createElement("table");
    table.className = "win98-table";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    [t("colRank"), t("colPlayer"), t("colWpm"), t("colCpm"), t("colAccuracy"), t("statElo"), t("statRaces")].forEach((label, ci) => {
      const th = document.createElement("th");
      if (ci !== 1) th.className = "num-cell";
      th.textContent = label;
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    entries.forEach((row, idx) => {
      const tr = document.createElement("tr");
      if (row.player_id === currentPlayerId) tr.classList.add("row-highlight");

      const cells = [
        String(idx + 1),
        `${escapeText(row.player_name)} (${t("playerLevel")} ${row.level || 1})`,
        `${Math.round(row.best_wpm || 0)}`,
        `${Math.round(row.best_cpm || 0)}`,
        `${Number(row.avg_accuracy || 0).toFixed(1)}%`,
        `${row.elo_rating || 1200}`,
        `${row.races_count || 0}`
      ];
      cells.forEach((val, ci) => {
        const td = document.createElement("td");
        if (ci !== 1) td.className = "num-cell";
        td.textContent = val;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    container.appendChild(table);
  }

  function renderResultsTable(container, results, currentPlayerId) {
    const t = root.I18n.t;
    container.replaceChildren();

    const table = document.createElement("table");
    table.className = "win98-table";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    [
      t("colRank"),
      t("colPlayer"),
      t("colWpm"),
      t("colRawWpm"),
      t("colCpm"),
      t("colAccuracy"),
      t("colErrors"),
      t("colConsistency"),
      t("colTime"),
      t("colRewards")
    ].forEach((label, ci) => {
      const th = document.createElement("th");
      if (ci !== 1) th.className = "num-cell";
      th.textContent = label;
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const r of results || []) {
      const tr = document.createElement("tr");
      if (r.playerId === currentPlayerId) tr.classList.add("row-highlight");

      const eloText = r.eloDelta ? (r.eloDelta > 0 ? `+${r.eloDelta}` : `${r.eloDelta}`) : "0";
      const cells = [
        `#${r.rank || "-"}`,
        escapeText(r.playerName),
        `${Math.round(r.wpm || 0)}`,
        `${Math.round(r.rawWpm || 0)}`,
        `${Math.round(r.cpm || 0)}`,
        `${Number(r.accuracy || 0).toFixed(1)}%`,
        `${r.incorrectKeystrokes || 0}`,
        r.consistency !== null && r.consistency !== undefined ? `${Number(r.consistency).toFixed(0)}%` : "--",
        formatDurationMs(r.elapsedMs),
        `+${r.xpEarned || 0} XP / ${eloText}`
      ];

      cells.forEach((val, ci) => {
        const td = document.createElement("td");
        if (ci !== 1) td.className = "num-cell";
        td.textContent = val;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    container.appendChild(table);
  }

  function renderProfileContent(container, data) {
    const t = root.I18n.t;
    const isFa = root.I18n.getLang() === "fa";
    container.replaceChildren();

    const p = data.player;
    if (!p) return;

    const grid = document.createElement("div");
    grid.className = "profile-stats-grid";
    const items = [
      [t("statXp"), `${p.xp} XP · ${t("playerLevel")} ${p.level}`],
      [t("statElo"), String(p.elo_rating)],
      [t("statBestWpm"), `${Math.round(p.best_wpm)} (EN: ${Math.round(p.best_wpm_en)} / FA: ${Math.round(p.best_wpm_fa)})`],
      [t("statAvgAcc"), `${Number(p.avg_accuracy || 0).toFixed(1)}%`],
      [t("statRaces"), `${p.total_races} (${p.total_wins} ${t("winShort")} / ${p.total_losses} ${t("lossShort")})`],
      [t("statStreak"), `${p.current_streak} (${t("maxLabel")} ${p.best_streak})`]
    ];
    for (const [label, val] of items) {
      const box = document.createElement("div");
      box.className = "readout sunken";
      const l = document.createElement("div");
      l.className = "label";
      l.textContent = label;
      const v = document.createElement("div");
      v.className = "value small-val";
      v.textContent = val;
      box.append(l, v);
      grid.appendChild(box);
    }
    container.appendChild(grid);

    // Achievements
    const achField = document.createElement("fieldset");
    achField.className = "group";
    const achLegend = document.createElement("legend");
    achLegend.textContent = t("achievementsHeading");
    achField.appendChild(achLegend);

    const achList = document.createElement("div");
    achList.className = "achievements-grid";
    for (const ach of data.achievements || []) {
      const card = document.createElement("div");
      card.className = `ach-item ${ach.unlocked_at ? "unlocked" : "locked"}`;
      const title = document.createElement("strong");
      title.textContent = (isFa ? ach.title_fa : ach.title_en) + (ach.unlocked_at ? " ✓" : "");
      const desc = document.createElement("div");
      desc.className = "ach-desc";
      desc.textContent = isFa ? ach.description_fa : ach.description_en;
      card.append(title, desc);
      achList.appendChild(card);
    }
    achField.appendChild(achList);
    container.appendChild(achField);

    // Head-to-Head
    if (data.headToHead && data.headToHead.length > 0) {
      const h2hField = document.createElement("fieldset");
      h2hField.className = "group";
      const h2hLegend = document.createElement("legend");
      h2hLegend.textContent = t("h2hHeading");
      h2hField.appendChild(h2hLegend);

      const tbl = document.createElement("table");
      tbl.className = "win98-table";
      const tb = document.createElement("tbody");
      for (const row of data.headToHead) {
        const tr = document.createElement("tr");
        const tdName = document.createElement("td");
        tdName.textContent = row.opponent_name;
        const tdRec = document.createElement("td");
        tdRec.className = "num-cell";
        tdRec.textContent = `${row.wins} ${t("winShort")} - ${row.losses} ${t("lossShort")} (${row.matches})`;
        tr.append(tdName, tdRec);
        tb.appendChild(tr);
      }
      tbl.appendChild(tb);
      h2hField.appendChild(tbl);
      container.appendChild(h2hField);
    }

    // Recent Races
    const histField = document.createElement("fieldset");
    histField.className = "group";
    const histLegend = document.createElement("legend");
    histLegend.textContent = t("recentRacesHeading");
    histField.appendChild(histLegend);

    if (!data.history || data.history.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = t("noHistory");
      histField.appendChild(empty);
    } else {
      const tbl = document.createElement("table");
      tbl.className = "win98-table";
      const thead = document.createElement("thead");
      const hr = document.createElement("tr");
      [t("colRank"), t("raceLanguage"), t("colWpm"), t("colAccuracy"), t("colTime")].forEach((h) => {
        const th = document.createElement("th");
        th.textContent = h;
        hr.appendChild(th);
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      const tb = document.createElement("tbody");
      for (const h of data.history) {
        const tr = document.createElement("tr");
        const vals = [
          `#${h.rank}/${h.player_count}`,
          `${h.language === "fa" ? "فا" : "EN"} · ${modeLabel(t, h.mode)}`,
          `${Math.round(h.wpm)} WPM`,
          `${Number(h.accuracy || 0).toFixed(1)}%`,
          formatDurationMs(h.elapsed_ms)
        ];
        vals.forEach((v, ci) => {
          const td = document.createElement("td");
          if (ci >= 2) td.className = "num-cell";
          td.textContent = v;
          tr.appendChild(td);
        });
        tb.appendChild(tr);
      }
      tbl.appendChild(tb);
      histField.appendChild(tbl);
    }
    container.appendChild(histField);
  }

  root.RoomWindowUI = {
    makeDraggable,
    formatDurationMs,
    renderPublicRoomsList,
    renderLeaderboardTable,
    renderResultsTable,
    renderProfileContent
  };
})(window);
