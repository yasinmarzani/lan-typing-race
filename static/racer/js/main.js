/*
 * LAN Typing Race — Main Application Controller
 * Preserves authentic Windows 98 desktop UX while orchestrating bilingual Persian/English
 * typing, IME composition, server-authoritative multiplayer, game modes, and progression.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const t = (key) => window.I18n.t(key);
  const ZWNJ = window.UnicodeUtils ? window.UnicodeUtils.ZWNJ : "\u200C";

  const net = new window.RacerSocket();
  const roomMgr = new window.RoomManager(net);

  // Core UI references
  const lobbyWindow = $("lobby-window");
  const raceWindow = $("race-window");
  const roomsModal = $("rooms-modal");
  const resultsModal = $("results-modal");
  const leaderboardModal = $("leaderboard-modal");
  const profileModal = $("profile-modal");
  const lanModal = $("lan-modal");
  const helpModal = $("help-modal");

  const playersEl = $("players");
  const spectatorsBar = $("spectators-bar");
  const viewport = $("typing-viewport");
  const typingField = $("typing-field");
  const typingInput = $("typing-input");
  const typingTextEl = $("typing-text");

  // Application state
  let currentRoom = null;
  let isSpectator = false;
  let engine = null;
  let renderer = null;
  let phase = "waiting";
  let startAt = null;
  let finishAt = null;
  let durationLimitMs = null;
  let serverClockOffset = 0;
  let ready = false;
  let selectedMode = "multiplayer";
  let lastCountdownSecond = null;
  let isComposing = false;
  let latestResults = null;

  // Player typing preferences (stored locally alongside server profile)
  const prefs = {
    caseSensitive: true,
    normalizeNumerals: true,
    sound: true,
    theme: "classic",
    uiLang: "en"
  };

  function loadLocalPrefs() {
    try {
      const saved = JSON.parse(window.localStorage.getItem("racer_prefs_v2") || "{}");
      if (typeof saved.caseSensitive === "boolean") prefs.caseSensitive = saved.caseSensitive;
      if (typeof saved.normalizeNumerals === "boolean") prefs.normalizeNumerals = saved.normalizeNumerals;
      if (typeof saved.sound === "boolean") prefs.sound = saved.sound;
      if (saved.theme === "dark" || saved.theme === "classic") prefs.theme = saved.theme;
      if (saved.uiLang === "fa" || saved.uiLang === "en") prefs.uiLang = saved.uiLang;
    } catch (_e) {
      // Ignore storage errors
    }
  }

  function saveLocalPrefs() {
    try {
      window.localStorage.setItem("racer_prefs_v2", JSON.stringify(prefs));
    } catch (_e) {
      // Ignore
    }
  }

  function applyTheme(theme) {
    prefs.theme = theme === "dark" ? "dark" : "classic";
    document.documentElement.dataset.theme = prefs.theme;
    const btn = $("quick-theme-btn");
    if (btn) btn.textContent = prefs.theme === "dark" ? "Win98 Classic" : "Win98 Dark";
    saveLocalPrefs();
  }

  // Last data shown in dynamic windows, so they can be re-rendered when the UI language changes.
  let lastProfileData = null;
  let lastLeaderboardEntries = null;
  let lastRoomsList = null;
  let lastHelpSection = null;

  function renderRoomsList(rooms) {
    window.RoomWindowUI.renderPublicRoomsList(
      $("rooms-list"),
      rooms,
      (code) => joinByCode(code, false),
      (code) => joinByCode(code, true)
    );
  }

  // Re-render every dynamic window that is currently open so its text follows the new language.
  function refreshOpenModals() {
    if (profileModal && !profileModal.hidden && lastProfileData) {
      window.RoomWindowUI.renderProfileContent($("profile-body"), lastProfileData);
    }
    if (leaderboardModal && !leaderboardModal.hidden && lastLeaderboardEntries) {
      window.RoomWindowUI.renderLeaderboardTable($("leaderboard-body"), lastLeaderboardEntries, net.playerId);
    }
    if (roomsModal && !roomsModal.hidden && lastRoomsList) {
      renderRoomsList(lastRoomsList);
    }
    if (resultsModal && !resultsModal.hidden && latestResults) {
      showResultsModal(latestResults);
    }
    if (helpModal && !helpModal.hidden && lastHelpSection) {
      openHelpModal(lastHelpSection);
    }
  }

  function applyUiLanguage(lang) {
    prefs.uiLang = lang === "fa" ? "fa" : "en";
    window.I18n.setLang(prefs.uiLang);
    const btn = $("quick-lang-btn");
    if (btn) btn.textContent = prefs.uiLang === "fa" ? "EN" : "فا";
    const connEl = $("connection-status");
    if (connEl) {
      connEl.textContent = net.socket.connected ? t("statusConnected") : t("statusDisconnected");
    }
    updateModeUI();
    if (currentRoom) {
      renderRoomHeader(currentRoom);
      renderPlayers(currentRoom.players || []);
      updateRoomButtons(currentRoom);
      updateTypingHint();
    } else {
      $("race-window-title").textContent = t("appTitle");
      setStatus(t("appSubtitle"));
      $("player-count").textContent = `0 / 8 ${t("statusPlayers")}`;
    }
    renderProfileSummary(net.playerProfile);
    refreshOpenModals();
    saveLocalPrefs();
  }

  function applySound(enabled) {
    prefs.sound = Boolean(enabled);
    window.RetroSound.setEnabled(prefs.sound);
    const btn = $("quick-sound-btn");
    if (btn) btn.textContent = prefs.sound ? "SFX: ON" : "SFX: OFF";
    saveLocalPrefs();
  }

  function setStatus(msg) {
    const el = $("status-message");
    if (el) el.textContent = msg;
  }

  function setLobbyMessage(msg, isError = true) {
    const el = $("room-message");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("msg-ok", !isError && Boolean(msg));
  }

  function setBodyState(state) {
    document.body.dataset.state = state;
  }

  function getPlayerName() {
    const val = $("player-name-input").value.trim().slice(0, 24);
    return val || "Racer";
  }

  function syncedNow() {
    return Date.now() + serverClockOffset;
  }

  // ==================== MODAL MANAGEMENT ====================

  const ALL_MODALS = [roomsModal, resultsModal, leaderboardModal, profileModal, lanModal, helpModal];

  function closeAllModals() {
    ALL_MODALS.forEach((m) => { if (m) m.hidden = true; });
  }

  function openModal(modal) {
    closeAllModals();
    if (modal) {
      modal.hidden = false;
      const closeBtn = modal.querySelector(".window-close, [data-close-modal]");
      if (closeBtn) closeBtn.focus();
    }
  }

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.closest(".modal-window");
      if (m) m.hidden = true;
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const anyOpen = ALL_MODALS.some((m) => m && !m.hidden);
      if (anyOpen) closeAllModals();
    }
  });

  // Make floating windows draggable on desktop
  [roomsModal, resultsModal, leaderboardModal, profileModal, lanModal, helpModal].forEach((el) => {
    window.RoomWindowUI.makeDraggable(el);
  });

  // ==================== LOBBY & MODE CONTROLS ====================

  function updateModeUI() {
    document.querySelectorAll("[data-mode-btn]").forEach((btn) => {
      const active = btn.dataset.modeBtn === selectedMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const isMultiplayer = selectedMode === "multiplayer";
    const isTimeTrial = selectedMode === "time_trial";
    const isCustom = selectedMode === "custom";
    const isDaily = selectedMode === "daily";
    const isQuick = selectedMode === "quick_match";
    const isH2H = selectedMode === "h2h";

    $("opt-room-name-row").hidden = !isMultiplayer;
    $("opt-visibility-row").hidden = !isMultiplayer;
    $("opt-max-players-row").hidden = !isMultiplayer;
    $("opt-duration-row").hidden = !isTimeTrial;
    $("opt-topic-row").hidden = isCustom || isDaily || isQuick;
    $("opt-difficulty-row").hidden = isCustom || isDaily || isQuick;
    $("opt-length-row").hidden = isCustom || isDaily || isQuick || isTimeTrial;
    $("opt-custom-text-row").hidden = !isCustom;
    $("opt-spectators-row").hidden = selectedMode === "solo" || isQuick;

    const actionBtn = $("primary-launch-btn");
    const labelMap = {
      multiplayer: "btnCreateAndEnter",
      quick_match: "btnFindMatch",
      solo: "btnStartSolo",
      time_trial: "btnStartTimeTrial",
      daily: "btnStartDaily",
      custom: "btnStartCustom",
      h2h: "btnCreateH2H"
    };
    actionBtn.textContent = t(labelMap[selectedMode] || "btnCreateAndEnter");
  }

  document.querySelectorAll("[data-mode-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedMode = btn.dataset.modeBtn;
      setLobbyMessage("");
      updateModeUI();
    });
  });

  function collectLaunchOptions() {
    const mode = selectedMode === "quick_match" ? "multiplayer" : selectedMode;
    return {
      name: getPlayerName(),
      roomName: $("opt-room-name").value.trim(),
      mode,
      visibility: $("opt-visibility").value,
      language: $("opt-language").value,
      topic: $("opt-topic").value,
      difficulty: $("opt-difficulty").value,
      length: $("opt-length").value,
      durationSeconds: selectedMode === "time_trial" ? Number($("opt-duration").value) || 60 : 0,
      maxPlayers: Number($("opt-max-players").value) || 8,
      allowSpectators: $("opt-spectators").checked,
      caseSensitive: $("opt-case-sensitive").checked,
      normalizeNumerals: $("opt-normalize-numerals").checked,
      customText: $("opt-custom-text").value,
      autoStart: selectedMode === "solo" || selectedMode === "time_trial" || selectedMode === "daily" || selectedMode === "custom"
    };
  }

  async function launchSelectedMode() {
    setLobbyMessage("");
    const name = getPlayerName();
    await roomMgr.updateProfile({ displayName: name });

    if (selectedMode === "quick_match") {
      const lang = $("opt-language").value;
      const res = await roomMgr.findPublicMatch(lang, name);
      if (!res.ok) return setLobbyMessage(res.error);
      enterRoom(res.room, false);
      return;
    }

    const opts = collectLaunchOptions();
    if (opts.mode === "custom" && opts.customText.trim().length < 15) {
      return setLobbyMessage("Please enter at least 15 characters for a custom passage.");
    }

    const res = await roomMgr.createRoom(opts);
    if (!res.ok) return setLobbyMessage(res.error);
    if (res.sessionToken) net.saveSessionToken(res.sessionToken);
    if (res.playerId) net.playerId = res.playerId;
    enterRoom(res.room, false);
  }

  $("primary-launch-btn").addEventListener("click", launchSelectedMode);

  $("join-room-btn").addEventListener("click", async () => {
    const code = $("room-code-input").value.trim().toUpperCase();
    if (!code) return setLobbyMessage("Enter a room code to join.");
    await joinByCode(code, false);
  });

  $("spectate-room-btn").addEventListener("click", async () => {
    const code = $("room-code-input").value.trim().toUpperCase();
    if (!code) return setLobbyMessage("Enter a room code to watch.");
    await joinByCode(code, true);
  });

  async function joinByCode(code, spectator) {
    setLobbyMessage("");
    const res = await roomMgr.joinRoom(code, getPlayerName(), spectator);
    if (!res.ok) return setLobbyMessage(res.error);
    if (res.sessionToken) net.saveSessionToken(res.sessionToken);
    if (res.playerId) net.playerId = res.playerId;
    closeAllModals();
    enterRoom(res.room, Boolean(res.spectator));
    if (res.passage && (res.room.phase === "countdown" || res.room.phase === "racing")) {
      setupTypingView(res.passage, {
        language: res.room.passageMeta?.language || res.room.settings.language,
        caseSensitive: res.room.settings.caseSensitive,
        normalizeNumerals: res.room.settings.normalizeNumerals
      });
      if (res.room.phase === "racing") {
        engine.start(res.room.startAt || syncedNow());
      }
    }
  }

  // ==================== ROOM VIEW & TRACK RENDERING ====================

  function enterRoom(room, spectatorFlag) {
    currentRoom = room;
    isSpectator = Boolean(spectatorFlag);
    phase = room.phase;
    startAt = room.startAt || null;
    durationLimitMs = room.durationLimitMs || null;
    finishAt = null;
    latestResults = null;

    net.setActiveRoom(room.code);
    lobbyWindow.hidden = true;
    raceWindow.hidden = false;
    setBodyState(phase === "racing" ? "playing" : "room");

    renderRoomHeader(room);
    renderPlayers(room.players || []);
    renderSpectators(room.spectators || []);
    updateRoomButtons(room);
    updateTypingHint();

    if (room.phase === "waiting") {
      typingTextEl.textContent = "";
      if (renderer) renderer.setCaretVisible(false);
      $("wpm-value").textContent = "0 WPM";
      $("raw-cpm-value").textContent = "0 / 0";
      $("accuracy-value").textContent = "--";
      $("time-label").textContent = t("timeStartsIn");
      $("time-value").textContent = "00:03";
    }
  }

  function renderRoomHeader(room) {
    const modeLabel = t("mode" + capitalizeMode(room.settings.mode)) || room.settings.mode;
    const langTag = room.settings.language === "fa" ? "FA" : "EN";
    const roomTitle = `${t("appTitle")} — ${room.code} · ${modeLabel} · ${langTag}`;
    $("race-window-title").textContent = roomTitle;

    const topicKey = room.settings.mode === "custom" ? "topic_custom" : "topic_" + (room.settings.topic || "any");
    const metaParts = [
      room.code,
      room.settings.visibility === "private" ? t("visPrivate") : t("visPublic"),
      room.settings.language === "fa" ? "فارسی" : "English",
      t(topicKey)
    ];
    if (room.settings.durationSeconds > 0) {
      metaParts.push(`${room.settings.durationSeconds}s`);
    }
    $("room-meta-strip").textContent = metaParts.join(" · ");
    setStatus(`${t("appTitle")} · ${room.code}`);
  }

  function capitalizeMode(m) {
    const map = {
      multiplayer: "Multiplayer",
      solo: "Solo",
      time_trial: "TimeTrial",
      daily: "Daily",
      custom: "Custom",
      h2h: "H2H"
    };
    return map[m] || "Multiplayer";
  }

  function leaveRoom() {
    if (currentRoom) {
      net.emit("room:leave");
    }
    net.setActiveRoom(null);
    currentRoom = null;
    isSpectator = false;
    engine = null;
    if (renderer) {
      renderer.destroy();
      renderer = null;
    }
    phase = "waiting";
    startAt = null;
    finishAt = null;
    durationLimitMs = null;
    ready = false;
    latestResults = null;

    raceWindow.hidden = true;
    lobbyWindow.hidden = false;
    closeAllModals();
    setBodyState("lobby");

    playersEl.replaceChildren();
    typingTextEl.replaceChildren();
    $("player-count").textContent = "0 / 8";
    setStatus(t("appSubtitle"));
    refreshProfileBadge();
  }

  function renderSpectators(spectators) {
    if (!spectators || spectators.length === 0) {
      spectatorsBar.hidden = true;
      spectatorsBar.textContent = "";
      return;
    }
    spectatorsBar.hidden = false;
    spectatorsBar.textContent = `${spectators.length} ${t("statusSpectators")}: ${spectators.map((s) => s.name).join(", ")}`;
  }

  function renderPlayers(players) {
    const maxPlayers = currentRoom?.settings?.maxPlayers || 8;
    $("player-count").textContent = `${players.length} / ${maxPlayers} ${t("statusPlayers")}`;

    // Reuse or rebuild player rows smoothly
    playersEl.replaceChildren();
    for (const player of players) {
      const row = document.createElement("div");
      row.className = "player-row";
      row.dataset.playerId = player.id;
      if (player.id === net.playerId) row.classList.add("you");
      if (!player.connected) row.classList.add("disconnected");
      if (player.finished) row.classList.add("finished");

      // Name + status tags (clean unboxed text per zero-pill discipline)
      const nameCol = document.createElement("div");
      nameCol.className = "player-name-col";
      const nameSpan = document.createElement("span");
      nameSpan.className = "name";
      const tags = [];
      if (player.id === currentRoom?.hostId) tags.push(t("hostTag"));
      if (player.id === net.playerId) tags.push(t("youTag"));
      if (phase === "waiting" && player.ready) tags.push(t("readyTag"));
      if (!player.connected) tags.push(t("offlineTag"));
      if (player.finished && player.rank) tags.push(`#${player.rank}`);
      nameSpan.textContent = tags.length ? `${player.name} (${tags.join(", ")})` : player.name;
      nameCol.appendChild(nameSpan);

      // Interactive race lane with pixel car moving smoothly along track
      const track = document.createElement("div");
      track.className = "race-lane sunken";

      const fill = document.createElement("div");
      fill.className = "lane-fill";
      const pct = Math.max(0, Math.min(100, (player.progress || 0) * 100));
      fill.style.width = `${pct}%`;

      const carWrap = document.createElement("div");
      carWrap.className = "lane-car";
      carWrap.style.left = `calc(${pct}% - ${Math.round((pct / 100) * 26)}px)`;
      carWrap.style.color = player.color || "#c00000";

      const carSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      carSvg.setAttribute("class", "car-icon");
      carSvg.setAttribute("viewBox", "0 0 12 6");
      carSvg.setAttribute("shape-rendering", "crispEdges");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#icon-car-racer");
      carSvg.appendChild(use);
      carWrap.appendChild(carSvg);

      const finishFlag = document.createElement("div");
      finishFlag.className = "lane-finish-line";
      finishFlag.setAttribute("aria-hidden", "true");

      track.append(fill, finishFlag, carWrap);

      // Speed readout
      const wpmEl = document.createElement("span");
      wpmEl.className = "wpm";
      wpmEl.textContent = `${Math.round(player.wpm || 0)} WPM`;

      row.append(nameCol, track, wpmEl);
      playersEl.appendChild(row);
    }
  }

  function patchStandings(players) {
    for (const p of players) {
      const row = playersEl.querySelector(`[data-player-id="${CSS.escape(p.id)}"]`);
      if (!row) continue;
      const pct = Math.max(0, Math.min(100, (p.progress || 0) * 100));
      const fill = row.querySelector(".lane-fill");
      const car = row.querySelector(".lane-car");
      const wpm = row.querySelector(".wpm");
      if (fill) fill.style.width = `${pct}%`;
      if (car) car.style.left = `calc(${pct}% - ${Math.round((pct / 100) * 26)}px)`;
      if (wpm) wpm.textContent = `${Math.round(p.wpm || 0)} WPM`;
      row.classList.toggle("disconnected", !p.connected);
      row.classList.toggle("finished", Boolean(p.finished));
    }
  }

  function updateRoomButtons(room) {
    const players = room.players || [];
    const me = players.find((p) => p.id === net.playerId);
    const isHost = room.hostId === net.playerId;

    ready = Boolean(me?.ready);
    $("ready-btn").hidden = isSpectator || room.settings.mode === "solo";
    $("ready-btn").textContent = ready ? t("btnNotReady") : t("btnReady");
    $("ready-btn").disabled = phase !== "waiting" || isSpectator;

    const allConnectedReady = players.filter((p) => p.connected).every((p) => p.ready);
    $("start-btn").hidden = !isHost || phase !== "waiting";
    $("start-btn").disabled =
      !isHost ||
      phase !== "waiting" ||
      players.length < 1 ||
      (players.length > 1 && !allConnectedReady);

    $("rematch-btn").hidden = !isHost || phase !== "finished";
    $("rematch-btn").disabled = !isHost || phase !== "finished";

    $("view-results-btn").hidden = !latestResults;
    $("copy-invite-btn").hidden = room.settings.mode === "solo";
  }

  function updateTypingHint() {
    const hint = $("typing-hint");
    if (isSpectator) {
      hint.textContent = t("hintSpectating");
      return;
    }
    if (phase === "waiting") {
      const isHost = currentRoom?.hostId === net.playerId;
      hint.textContent = isHost ? t("hintWaitingHost") : t("hintWaitingGuest");
    } else if (phase === "countdown") {
      hint.textContent = t("hintCountdown");
    } else if (phase === "racing") {
      const lang = engine?.language || currentRoom?.settings?.language || "en";
      hint.textContent = lang === "fa" ? t("hintRacingFa") : t("hintRacingEn");
    } else if (phase === "finished") {
      hint.textContent = t("hintFinished");
    }
  }

  // Room action button wiring
  $("ready-btn").addEventListener("click", () => {
    if (!currentRoom || phase !== "waiting" || isSpectator) return;
    ready = !ready;
    net.emit("room:ready", ready);
  });

  $("start-btn").addEventListener("click", () => {
    if (!currentRoom || phase !== "waiting") return;
    net.emit("race:start", (res) => {
      if (res && !res.ok) setStatus(res.error);
    });
  });

  $("rematch-btn").addEventListener("click", () => {
    if (!currentRoom || phase !== "finished") return;
    closeAllModals();
    net.emit("race:rematch", (res) => {
      if (res && !res.ok) setStatus(res.error);
    });
  });

  $("copy-invite-btn").addEventListener("click", async () => {
    if (!currentRoom) return;
    await roomMgr.copyInviteLink(currentRoom.code);
    setStatus(t("copiedInvite"));
  });

  $("leave-room-btn").addEventListener("click", leaveRoom);
  $("view-results-btn").addEventListener("click", () => {
    if (latestResults) showResultsModal(latestResults);
  });

  // ==================== TYPING INPUT (BILINGUAL + IME + ZWNJ) ====================

  function setupTypingView(passage, engineOpts) {
    if (renderer) renderer.destroy();
    engine = new window.TypingEngine(passage, engineOpts);
    renderer = new window.TypingRenderer(typingTextEl, viewport);
    renderer.renderAll(engine);
    typingInput.value = "";
    typingInput.dir = engine.direction;
    typingInput.lang = engine.language;
    net.resetSeq(0);

    $("wpm-value").textContent = "0 WPM";
    $("raw-cpm-value").textContent = "0 / 0";
    $("accuracy-value").textContent = "--";
  }

  function focusTypingInput() {
    if (isSpectator || phase !== "racing") return;
    typingInput.focus({ preventScroll: true });
  }

  typingField.addEventListener("click", focusTypingInput);
  viewport.addEventListener("click", focusTypingInput);

  function processAuthoritativeOp(op, value, localResult) {
    if (!localResult.accepted) return;

    renderer.apply(localResult);

    // Sound feedback
    if (op === "char" || op === "text") {
      const lastChange = localResult.changes[localResult.changes.length - 1];
      if (lastChange && lastChange.state === "wrong") window.RetroSound.keyError();
      else window.RetroSound.keyOk();
    }

    updateLiveHudStats();

    // Update local player's car immediately for zero-latency feel
    if (currentRoom && net.playerId) {
      const stats = engine.getStats(syncedNow());
      patchStandings([{
        id: net.playerId,
        connected: true,
        finished: localResult.finished,
        progress: stats.progress,
        wpm: Math.round(stats.wpm)
      }]);
    }

    const seq = net.nextSeq();
    net.emit("race:input", { seq, op, value }, (ack) => {
      if (!ack) return;
      if (!ack.ok && ack.error) {
        setStatus(ack.error);
      }
    });

    if (localResult.finished) {
      renderer.setCaretVisible(false);
      window.RetroSound.raceFinish();
      setStatus(`${t("finishedTag")}!`);
    }
  }

  // Handle IME composition cleanly (critical for Persian & non-Latin keyboards)
  typingInput.addEventListener("compositionstart", () => {
    isComposing = true;
  });

  typingInput.addEventListener("compositionend", (e) => {
    isComposing = false;
    if (!engine || phase !== "racing" || isSpectator) {
      typingInput.value = "";
      return;
    }
    const committed = e.data || typingInput.value;
    typingInput.value = "";
    if (committed && committed.length > 0) {
      const now = syncedNow();
      const op = committed.length === 1 ? "char" : "text";
      const res = op === "char" ? engine.type(committed, now) : engine.typeText(committed, now);
      processAuthoritativeOp(op, committed, res);
    }
  });

  // Handle standard & virtual keyboard text input
  typingInput.addEventListener("input", () => {
    if (isComposing) return;
    if (!engine || phase !== "racing" || isSpectator) {
      typingInput.value = "";
      return;
    }
    const text = typingInput.value;
    typingInput.value = "";
    if (!text) return;

    const now = syncedNow();
    const op = text.length === 1 ? "char" : "text";
    const res = op === "char" ? engine.type(text, now) : engine.typeText(text, now);
    processAuthoritativeOp(op, text, res);
  });

  // Handle Backspace, Ctrl+Backspace, and Shift+Space (Persian ZWNJ half-space shortcut)
  typingInput.addEventListener("keydown", (e) => {
    if (!engine || phase !== "racing" || isSpectator) return;
    if (e.isComposing || isComposing) return;

    if (e.key === "Backspace") {
      e.preventDefault();
      const op = e.ctrlKey || e.altKey ? "backspaceWord" : "backspace";
      const res = op === "backspaceWord" ? engine.backspaceWord() : engine.backspace();
      processAuthoritativeOp(op, "", res);
      return;
    }

    // Convenient universal Persian half-space shortcut: Shift+Space or Ctrl+Shift+2
    if (
      engine.language === "fa" &&
      ((e.key === " " && e.shiftKey) || (e.code === "Digit2" && e.ctrlKey && e.shiftKey))
    ) {
      e.preventDefault();
      const res = engine.type(ZWNJ, syncedNow());
      processAuthoritativeOp("char", ZWNJ, res);
      return;
    }

    if (e.key === "Tab" || e.key === "Enter") {
      e.preventDefault();
    }
  });

  // Global keydown convenience: if user starts typing while race window is active, focus hidden input
  document.addEventListener("keydown", (e) => {
    if (!engine || phase !== "racing" || isSpectator) return;
    if (document.activeElement === typingInput) return;
    if (e.target.closest?.("input, textarea, select, button, .modal-window:not([hidden])")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Backspace" || e.key.length === 1) {
      typingInput.focus({ preventScroll: true });
    }
  });

  // ==================== LIVE TIMER & STATS ====================

  function updateLiveHudStats() {
    if (!engine) return;
    const stats = engine.getStats(syncedNow());
    $("wpm-value").textContent = `${Math.round(stats.wpm)} WPM`;
    $("raw-cpm-value").textContent = `${Math.round(stats.rawWpm)} / ${Math.round(stats.cpm)}`;
    $("accuracy-value").textContent =
      stats.accuracy === null ? "--" : `${stats.accuracy.toFixed(1)}%`;
  }

  function updateTimer() {
    if (!startAt) return;
    const now = syncedNow();

    if (phase === "countdown") {
      const remMs = Math.max(0, startAt - now);
      const sec = Math.ceil(remMs / 1000);
      $("time-label").textContent = t("timeStartsIn");
      $("time-value").textContent = `00:${String(sec).padStart(2, "0")}`;
      if (sec !== lastCountdownSecond && sec > 0) {
        lastCountdownSecond = sec;
        window.RetroSound.countdownTick();
      }
    } else if (phase === "racing") {
      if (durationLimitMs) {
        const remMs = Math.max(0, startAt + durationLimitMs - now);
        const sec = Math.ceil(remMs / 1000);
        $("time-label").textContent = t("timeLeft");
        $("time-value").textContent = window.RoomWindowUI.formatDurationMs(sec * 1000);
      } else {
        $("time-label").textContent = t("timeElapsed");
        $("time-value").textContent = window.RoomWindowUI.formatDurationMs(now - startAt);
      }
      updateLiveHudStats();
    } else if (phase === "finished") {
      const end = finishAt || now;
      $("time-label").textContent = t("timeElapsed");
      $("time-value").textContent = window.RoomWindowUI.formatDurationMs(end - startAt);
    }
  }

  setInterval(updateTimer, 100);

  // ==================== SOCKET.IO EVENT HANDLERS ====================

  net.on("connect", async () => {
    $("connection-status").textContent = t("statusConnected");

    // Attempt seamless reconnection if user reloaded or lost Wi-Fi during a room/race
    const savedRoom = net.activeRoomCode || net.getSavedRoomCode();
    if (savedRoom && net.sessionToken) {
      const res = await roomMgr.reconnectRoom(savedRoom);
      if (res.ok && res.room) {
        enterRoom(res.room, false);
        if (res.passage) {
          setupTypingView(res.passage, {
            language: res.passageMeta?.language || res.room.settings.language,
            caseSensitive: res.room.settings.caseSensitive,
            normalizeNumerals: res.room.settings.normalizeNumerals
          });
          if (res.engineState) {
            engine.restoreState(res.engineState);
            renderer.renderAll(engine);
          }
          net.resetSeq(res.lastSeq || 0);
          if (res.room.phase === "racing" && !engine.isFinished) {
            renderer.setCaretVisible(true);
            focusTypingInput();
          }
        }
        setStatus(`Reconnected to room ${res.room.code}`);
      } else {
        net.setActiveRoom(null);
      }
    }
  });

  net.on("disconnect", () => {
    $("connection-status").textContent = t("statusDisconnected");
  });

  net.on("server:error", (msg) => {
    setStatus(msg);
    setLobbyMessage(msg);
  });

  net.on("rooms:list", (rooms) => {
    roomMgr.publicRooms = rooms || [];
    const countBadge = $("public-rooms-count");
    if (countBadge) countBadge.textContent = String(roomMgr.publicRooms.length);
    window.RoomWindowUI.renderPublicRoomsList(
      $("rooms-list"),
      roomMgr.publicRooms,
      (code) => joinByCode(code, false),
      (code) => joinByCode(code, true)
    );
  });

  net.on("room:state", (room) => {
    if (!currentRoom || room.code !== currentRoom.code) return;
    currentRoom = room;
    phase = room.phase;
    startAt = room.startAt || startAt;
    durationLimitMs = room.durationLimitMs || durationLimitMs;
    if (room.serverNow) serverClockOffset = room.serverNow - Date.now();

    renderRoomHeader(room);
    renderPlayers(room.players || []);
    renderSpectators(room.spectators || []);
    updateRoomButtons(room);
    updateTypingHint();
  });

  net.on("race:standings", (payload) => {
    if (!currentRoom || payload.code !== currentRoom.code) return;
    patchStandings(payload.players || []);
  });

  net.on("race:countdown", (data) => {
    if (!currentRoom || data.code !== currentRoom.code) return;
    phase = "countdown";
    startAt = data.startAt;
    durationLimitMs = data.durationLimitMs || null;
    finishAt = null;
    lastCountdownSecond = null;
    latestResults = null;
    if (data.serverNow) serverClockOffset = data.serverNow - Date.now();

    closeAllModals();
    setupTypingView(data.passage, data.engineOptions || {
      language: data.passageMeta?.language || currentRoom.settings.language
    });
    updateRoomButtons(currentRoom);
    updateTypingHint();
    setStatus(t("hintCountdown"));
    setBodyState("countdown");
    updateTimer();
  });

  net.on("race:started", (data) => {
    if (!currentRoom || data.code !== currentRoom.code) return;
    phase = "racing";
    startAt = data.startAt;
    durationLimitMs = data.durationLimitMs || null;
    if (data.serverNow) serverClockOffset = data.serverNow - Date.now();

    if (engine) engine.start(startAt);
    if (renderer && !isSpectator) renderer.setCaretVisible(true);
    window.RetroSound.raceGo();

    updateRoomButtons(currentRoom);
    updateTypingHint();
    setStatus(currentRoom.code);
    setBodyState("playing");
    focusTypingInput();
  });

  net.on("race:finished", (data) => {
    if (!currentRoom || data.code !== currentRoom.code) return;
    phase = "finished";
    finishAt = data.finishedAt || syncedNow();
    latestResults = data;

    if (renderer) renderer.setCaretVisible(false);
    updateRoomButtons(currentRoom);
    updateTypingHint();
    setBodyState("finished");
    updateTimer();
    showResultsModal(data);
    refreshProfileBadge();
  });

  // ==================== RESULTS, LEADERBOARDS, PROFILE, LAN & HELP MODALS ====================

  function showResultsModal(data) {
    window.RoomWindowUI.renderResultsTable($("results-table-wrap"), data.results || [], net.playerId);

    // Show newly unlocked achievements for current player
    const meResult = (data.results || []).find((r) => r.playerId === net.playerId);
    const achBox = $("results-achievements");
    achBox.replaceChildren();
    if (meResult && meResult.newAchievements && meResult.newAchievements.length > 0) {
      achBox.hidden = false;
      const heading = document.createElement("strong");
      heading.textContent = t("newAchievementsTitle") + " ";
      achBox.appendChild(heading);
      const isFa = prefs.uiLang === "fa";
      const names = meResult.newAchievements.map((a) => `${isFa ? a.title_fa : a.title_en} (+${a.xp_reward} XP)`);
      const span = document.createElement("span");
      span.textContent = names.join(" · ");
      achBox.appendChild(span);
    } else {
      achBox.hidden = true;
    }

    // Passage attribution & license
    const attrBox = $("results-attribution");
    const meta = data.passageMeta;
    attrBox.replaceChildren();
    if (meta) {
      const label = document.createElement("span");
      label.textContent = `${t("attributionLabel")} ${meta.source_name || ""} (${meta.license || ""})`;
      attrBox.appendChild(label);
      if (meta.attribution_url && /^https?:\/\//i.test(meta.attribution_url)) {
        const sep = document.createTextNode(" · ");
        const link = document.createElement("a");
        link.href = meta.attribution_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = meta.attribution_url;
        attrBox.append(sep, link);
      }
    }

    const isHost = currentRoom && currentRoom.hostId === net.playerId;
    $("results-rematch-btn").hidden = !isHost;
    openModal(resultsModal);
  }

  $("results-rematch-btn").addEventListener("click", () => {
    closeAllModals();
    $("rematch-btn").click();
  });

  async function openLeaderboardsModal() {
    openModal(leaderboardModal);
    await loadLeaderboard();
  }

  async function loadLeaderboard() {
    const scope = $("lb-scope").value;
    const lang = $("lb-lang").value;
    const mode = $("lb-mode").value;
    const res = await roomMgr.fetchLeaderboard({ scope, lang, mode });
    if (res.ok) {
      lastLeaderboardEntries = res.entries;
      window.RoomWindowUI.renderLeaderboardTable($("leaderboard-body"), res.entries, net.playerId);
    }
  }

  $("lb-scope").addEventListener("change", loadLeaderboard);
  $("lb-lang").addEventListener("change", loadLeaderboard);
  $("lb-mode").addEventListener("change", loadLeaderboard);

  async function openProfileModal() {
    openModal(profileModal);
    const res = await roomMgr.fetchProfile();
    if (res.ok) {
      lastProfileData = res;
      window.RoomWindowUI.renderProfileContent($("profile-body"), res);
    }
  }

  async function openLanModal() {
    openModal(lanModal);
    const list = $("lan-urls-list");
    list.textContent = "Loading...";
    const res = await roomMgr.fetchNetworkInfo();
    list.replaceChildren();
    if (res.ok && res.lanUrls && res.lanUrls.length > 0) {
      for (const item of res.lanUrls) {
        const row = document.createElement("div");
        row.className = "lan-url-row";
        const code = document.createElement("code");
        code.textContent = item.url;
        const iface = document.createElement("span");
        iface.className = "lan-iface";
        iface.textContent = `(${item.interface})`;
        row.append(code, iface);
        list.appendChild(row);
      }
    } else {
      const fallback = document.createElement("code");
      fallback.textContent = window.location.origin;
      list.appendChild(fallback);
    }
  }

  async function openHelpModal(section) {
    lastHelpSection = section;
    const isFa = prefs.uiLang === "fa";
    openModal(helpModal);
    const body = $("help-modal-body");
    body.replaceChildren();

    if (section === "licenses") {
      const res = await roomMgr.fetchSources();
      const title = document.createElement("h3");
      title.textContent = t("mLicenses");
      body.appendChild(title);
      for (const src of res.sources || []) {
        const block = document.createElement("div");
        block.className = "help-block";
        const h = document.createElement("strong");
        h.textContent = `${src.name} — ${src.license}`;
        const p = document.createElement("p");
        p.textContent = `${src.attribution_text}. ${src.notes}`;
        block.append(h, p);
        body.appendChild(block);
      }
      return;
    }

    if (section === "persian") {
      const items = isFa ? [
        ["نمایش راست‌به‌چپ و اتصال حروف فارسی", "متن فارسی به‌صورت طبیعی از راست به چپ و با اتصال درست حروف نمایش داده می‌شود و مکان‌نما هم درست حرکت می‌کند."],
        ["نیم‌فاصله (ZWNJ)", "هر وقت مکان‌نما روی یک نیم‌فاصله است، مثل «می‌شود» یا «کتاب‌ها»، کلیدهای Shift+Space (یا کلید نیم‌فاصله‌ی سیستم‌عامل) را بزن."],
        ["یکسان‌سازی حروف و ارقام", "«ي» و «ك» عربی به‌صورت خودکار با «ی» و «ک» فارسی یکی حساب می‌شوند. با فعال بودن یکسان‌سازی ارقام، هم رقم‌های فارسی (۰-۹) و هم لاتین (0-9) پذیرفته می‌شوند."]
      ] : [
        ["Persian RTL & Cursive Shaping", "Persian text renders naturally from right to left with intact contextual cursive letters and accurate RTL cursor tracking."],
        ["Half-Space (نیم‌فاصله / ZWNJ)", "Press Shift+Space (or your OS Persian half-space key) whenever the cursor highlights a half-space such as in «می‌شود» or «کتاب‌ها»."],
        ["Character & Numeral Normalization", "Arabic Yeh (ي) and Kaf (ك) match Persian (ی / ک) automatically. Both Persian digits (۰-۹) and ASCII digits (0-9) are accepted when numeral normalization is enabled."]
      ];
      for (const [heading, text] of items) {
        const div = document.createElement("div");
        div.className = "help-block";
        const h = document.createElement("strong");
        h.textContent = heading;
        const p = document.createElement("p");
        p.textContent = text;
        div.append(h, p);
        body.appendChild(div);
      }
      return;
    }

    const aboutItems = isFa ? [
      ["نحوه‌ی بازی", "یک حالت انتخاب کن (اتاق چندنفره، مسابقه عمومی، تمرین انفرادی، زمان‌دار، چالش روزانه، متن دلخواه یا ۱ به ۱). دکمه‌ی آماده را بزن و تا پایان شمارش معکوس ۳ ثانیه‌ای هماهنگ صبر کن. هر حرف را درست تایپ کن؛ با Backspace و Ctrl+Backspace می‌توانی اشتباه‌ها را اصلاح کنی."],
      ["امتیازدهی عادلانه سمت سرور", "هر ضربه‌ی کلید توسط سرور با متن اصلی اعتبارسنجی می‌شود. WPM بر پایه‌ی ۵ کاراکتر برای هر کلمه‌ی استاندارد حساب می‌شود و CPM سرعت کاراکتر مستقل از زبان را برای فارسی و انگلیسی نشان می‌دهد."],
      ["میانبرهای صفحه‌کلید", "Backspace: حذف آخرین کاراکتر · Ctrl+Backspace: حذف کلمه‌ی قبلی · Shift+Space (فارسی): درج نیم‌فاصله (ZWNJ) · Esc: بستن پنجره‌ها."]
    ] : [
      ["How to Play", "Choose a mode (Multiplayer Room, Public Matchmaking, Solo Practice, Time Trial, Daily Challenge, Custom Passage, or 1v1 Head-to-Head). Press Ready and wait for the synchronized 3-second countdown. Type every character accurately — Backspace and Ctrl+Backspace fix mistakes."],
      ["Fair Server-Authoritative Scoring", "Every keystroke is validated by the server against the official passage. WPM uses 5 characters per standard word, and CPM provides a language-neutral character rate across Persian and English."],
      ["Keyboard Shortcuts", "Backspace: delete last character · Ctrl+Backspace: delete previous word · Shift+Space (Persian): insert half-space (ZWNJ) · Esc: close dialogs."]
    ];
    for (const [heading, text] of aboutItems) {
      const div = document.createElement("div");
      div.className = "help-block";
      const h = document.createElement("strong");
      h.textContent = heading;
      const p = document.createElement("p");
      p.textContent = text;
      div.append(h, p);
      body.appendChild(div);
    }
  }

  // Quick utility buttons
  $("open-rooms-btn").addEventListener("click", () => {
    net.emit("rooms:browse", (res) => {
      if (res?.ok) {
        lastRoomsList = res.rooms;
        renderRoomsList(res.rooms);
      }
    });
    openModal(roomsModal);
  });
  $("open-leaderboards-btn").addEventListener("click", openLeaderboardsModal);
  $("open-profile-btn").addEventListener("click", openProfileModal);
  $("open-lan-btn").addEventListener("click", openLanModal);

  $("quick-lang-btn").addEventListener("click", () => {
    const next = prefs.uiLang === "en" ? "fa" : "en";
    applyUiLanguage(next);
    roomMgr.updateProfile({ preferredUiLang: next });
  });
  $("quick-theme-btn").addEventListener("click", () => {
    const next = prefs.theme === "classic" ? "dark" : "classic";
    applyTheme(next);
    roomMgr.updateProfile({ preferredTheme: next });
  });
  $("quick-sound-btn").addEventListener("click", () => {
    applySound(!prefs.sound);
  });

  // Wire Classic Win98 Menu Bar to real actions
  const menuActions = {
    solo: () => { leaveRoom(); selectedMode = "solo"; updateModeUI(); launchSelectedMode(); },
    timeTrial: () => { leaveRoom(); selectedMode = "time_trial"; updateModeUI(); launchSelectedMode(); },
    daily: () => { leaveRoom(); selectedMode = "daily"; updateModeUI(); launchSelectedMode(); },
    quickMatch: () => { leaveRoom(); selectedMode = "quick_match"; updateModeUI(); launchSelectedMode(); },
    custom: () => { leaveRoom(); selectedMode = "custom"; updateModeUI(); $("opt-custom-text").focus(); },
    rematch: () => { if (currentRoom && phase === "finished") $("rematch-btn").click(); },
    history: openProfileModal,
    createRoom: () => { leaveRoom(); selectedMode = "multiplayer"; updateModeUI(); },
    joinRoom: () => { leaveRoom(); $("room-code-input").focus(); },
    browseRooms: () => $("open-rooms-btn").click(),
    copyInvite: () => { if (currentRoom) $("copy-invite-btn").click(); else openLanModal(); },
    roomInfo: openLanModal,
    leaveRoom,
    leaderboards: openLeaderboardsModal,
    profile: openProfileModal,
    h2h: () => { leaveRoom(); selectedMode = "h2h"; updateModeUI(); launchSelectedMode(); },
    playerName: () => { leaveRoom(); $("player-name-input").focus(); },
    toggleUiLang: () => $("quick-lang-btn").click(),
    toggleTheme: () => $("quick-theme-btn").click(),
    toggleSound: () => $("quick-sound-btn").click(),
    howToPlay: () => openHelpModal("about"),
    persianGuide: () => openHelpModal("persian"),
    lanGuide: openLanModal,
    licenses: () => openHelpModal("licenses"),
    about: () => openHelpModal("about")
  };

  window.initMenuBar(menuActions);

  function renderProfileSummary(p) {
    if (!p) return;
    $("player-summary-line").textContent =
      `${p.display_name} · ${t("playerLevel")} ${p.level} · ${p.elo_rating} Elo · ${t("bestWpmShort")} ${Math.round(p.best_wpm)} WPM`;
  }

  async function refreshProfileBadge() {
    const res = await roomMgr.fetchProfile();
    if (res.ok && res.player) {
      net.playerProfile = res.player;
      renderProfileSummary(res.player);
    }
  }

  // ==================== BOOTSTRAP ====================

  async function bootstrap() {
    loadLocalPrefs();
    applyTheme(prefs.theme);
    applySound(prefs.sound);
    applyUiLanguage(prefs.uiLang);

    $("opt-case-sensitive").checked = prefs.caseSensitive;
    $("opt-normalize-numerals").checked = prefs.normalizeNumerals;

    $("opt-case-sensitive").addEventListener("change", () => {
      prefs.caseSensitive = $("opt-case-sensitive").checked;
      saveLocalPrefs();
    });
    $("opt-normalize-numerals").addEventListener("change", () => {
      prefs.normalizeNumerals = $("opt-normalize-numerals").checked;
      saveLocalPrefs();
    });

    const sessionRes = await roomMgr.initSession();
    if (sessionRes.ok && sessionRes.player) {
      $("player-name-input").value = sessionRes.player.display_name || "Racer";
      if (sessionRes.player.preferred_ui_lang) applyUiLanguage(sessionRes.player.preferred_ui_lang);
      if (sessionRes.player.preferred_theme) applyTheme(sessionRes.player.preferred_theme);
      refreshProfileBadge();
    }

    updateModeUI();
    setBodyState("lobby");

    // Check URL query parameters (?room=CODE or ?autostart=1)
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get("room");
    const autostart = params.get("autostart");

    if (inviteCode) {
      $("room-code-input").value = inviteCode.toUpperCase();
      setTimeout(() => joinByCode(inviteCode.toUpperCase(), false), 250);
    } else if (autostart === "1") {
      selectedMode = "solo";
      updateModeUI();
      setTimeout(() => launchSelectedMode(), 250);
    }
  }

  bootstrap();
})();
