// ============================================================
//  script.js  –  LiveChat Advanced Client
//  Features: typing · history · seen · emoji · voice · theme
// ============================================================

const socket = io();

// ── DOM refs ────────────────────────────────────────────────
const joinScreen       = document.getElementById("join-screen");
const chatScreen       = document.getElementById("chat-screen");
const usernameInput    = document.getElementById("username-input");
const joinBtn          = document.getElementById("join-btn");
const joinError        = document.getElementById("join-error");
const messagesContainer= document.getElementById("messages-container");
const messageInput     = document.getElementById("message-input");
const sendBtn          = document.getElementById("send-btn");
const onlineCountEl    = document.getElementById("online-count");
const headerSubEl      = document.getElementById("header-sub");
const myNameDisplay    = document.getElementById("my-name-display");
const myAvatarEl       = document.getElementById("my-avatar");
const leaveBtn         = document.getElementById("leave-btn");
const mobileMenuBtn    = document.getElementById("mobile-menu-btn");
const sidebar          = document.getElementById("sidebar");
const typingBar        = document.getElementById("typing-bar");
const onlineListEl     = document.getElementById("online-list");
const emojiBtn         = document.getElementById("emoji-btn");
const emojiPicker      = document.getElementById("emoji-picker");
const emojiGrid        = document.getElementById("emoji-grid");
const voiceBtn         = document.getElementById("voice-btn");
const voiceOverlay     = document.getElementById("voice-overlay");
const voiceTimer       = document.getElementById("voice-timer");
const themeToggle      = document.getElementById("theme-toggle");
const themeToggleHeader= document.getElementById("theme-toggle-header");
const avatarColorsEl   = document.getElementById("avatar-colors");

// ── App state ────────────────────────────────────────────────
let myUsername  = "";
let myColor     = "#6c63ff";
let mySocketId  = "";
let typingTimeout = null;
let isTyping    = false;
let typingUsers = {}; // id → username

// ── Voice recording state ────────────────────────────────────
let mediaRecorder  = null;
let audioChunks    = [];
let recordingStart = null;
let recordTimerInt = null;
let cancelRecording= false;

// ── Emoji data ───────────────────────────────────────────────
const EMOJIS = {
  smileys: ["😀","😂","😍","🥰","😎","🤩","😢","😭","😡","🤔","😴","🥳","😇","🤯","😱","🙄","😅","🤣","😋","😜"],
  hands:   ["👋","👍","👎","👏","🙌","🤝","✌️","🤞","👌","🤙","💪","🙏","🤲","🫶","👐","🫵","☝️","✋","🖐","🤚"],
  hearts:  ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","💗","💖","💘","💝","❤️‍🔥","💟"],
  nature:  ["🌸","🌺","🌻","🌹","🍀","🌿","🌱","🌲","🌴","🍁","🌙","⭐","🌟","☀️","🌈","⛅","❄️","🔥","💧","🌊"],
  food:    ["🍕","🍔","🍟","🌮","🍜","🍣","🍩","🍦","🎂","🍫","🍿","🥤","☕","🍺","🥂","🍓","🍇","🍉","🥑","🧁"],
  symbols: ["✨","⚡","💥","🎉","🎊","🏆","🎮","💎","🔑","❓","❗","💯","🔥","⚽","🎵","🎶","📱","💻","🌍","🚀"]
};
let currentEmojiCat = "smileys";


// ════════════════════════════════════════════════════════════
//  THEME
// ════════════════════════════════════════════════════════════
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("lc_theme", theme);
  const icon = theme === "dark" ? "🌙" : "☀️";
  if (themeToggle) themeToggle.textContent = icon;
  if (themeToggleHeader) themeToggleHeader.textContent = icon;
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
}

// Restore saved theme
applyTheme(localStorage.getItem("lc_theme") || "dark");
themeToggle?.addEventListener("click", toggleTheme);
themeToggleHeader?.addEventListener("click", toggleTheme);


// ════════════════════════════════════════════════════════════
//  AVATAR COLOUR PICKER
// ════════════════════════════════════════════════════════════
avatarColorsEl?.querySelectorAll(".av-color").forEach(btn => {
  btn.addEventListener("click", () => {
    avatarColorsEl.querySelectorAll(".av-color").forEach(b => b.classList.remove("selected"));
    btn.classList.add("selected");
    myColor = btn.dataset.color;
  });
});


// ════════════════════════════════════════════════════════════
//  JOIN
// ════════════════════════════════════════════════════════════
function attemptJoin() {
  const name = usernameInput.value.trim();
  if (!name) { showJoinError("Please enter a display name."); return; }
  if (name.length < 2) { showJoinError("Name must be at least 2 characters."); return; }

  myUsername = name;
  socket.emit("user_join", { username: myUsername, avatar: myColor });

  joinScreen.classList.add("hidden");
  chatScreen.classList.remove("hidden");

  myNameDisplay.textContent = myUsername;
  myAvatarEl.textContent    = myUsername.charAt(0).toUpperCase();
  myAvatarEl.style.background = myColor;

  messageInput.focus();
}

function showJoinError(msg) {
  joinError.textContent = msg;
}

joinBtn.addEventListener("click", attemptJoin);
usernameInput.addEventListener("keydown", e => { if (e.key === "Enter") attemptJoin(); });
usernameInput.addEventListener("input",   () => { joinError.textContent = ""; });


// ════════════════════════════════════════════════════════════
//  SENDING MESSAGES
// ════════════════════════════════════════════════════════════
function sendMessage() {
  const text = messageInput.value.trim();
  if (!text) return;
  socket.emit("chat_message", { text });
  messageInput.value = "";
  stopTyping();
  messageInput.focus();
}

sendBtn.addEventListener("click", sendMessage);
messageInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});

// Typing events
messageInput.addEventListener("input", () => {
  if (messageInput.value.trim() && !isTyping) {
    isTyping = true;
    socket.emit("typing_start");
  }
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(stopTyping, 2000);
});

function stopTyping() {
  if (isTyping) {
    isTyping = false;
    socket.emit("typing_stop");
  }
  clearTimeout(typingTimeout);
}


// ════════════════════════════════════════════════════════════
//  SOCKET EVENTS
// ════════════════════════════════════════════════════════════
socket.on("connect", () => { mySocketId = socket.id; });

// Full history on join
socket.on("history", (history) => {
  history.forEach(msg => {
    if (msg.type === "voice") renderVoiceMessage(msg, msg.senderId === socket.id);
    else                      renderMessage(msg, msg.senderId === socket.id);
  });
  scrollToBottom();
});

// New chat message
socket.on("chat_message", (msg) => {
  renderMessage(msg, msg.senderId === socket.id);
  scrollToBottom();
  // Send seen receipt if this is not our own message
  if (msg.senderId !== socket.id) {
    socket.emit("seen", { msgId: msg.msgId });
  }
});

// Voice message
socket.on("voice_message", (msg) => {
  renderVoiceMessage(msg, msg.senderId === socket.id);
  scrollToBottom();
  if (msg.senderId !== socket.id) {
    socket.emit("seen", { msgId: msg.msgId });
  }
});

// System messages
socket.on("system_message", (data) => {
  renderSystemMessage(data.text, data.type);
  scrollToBottom();
});

// Online list
socket.on("online_list", (list) => {
  onlineCountEl.textContent = list.length;
  headerSubEl.textContent   = `${list.length} ${list.length === 1 ? "person" : "people"} online`;
  renderOnlineList(list);
});

// Typing indicator
socket.on("typing_start", ({ username, id }) => {
  typingUsers[id] = username;
  updateTypingBar();
});

socket.on("typing_stop", ({ id }) => {
  delete typingUsers[id];
  updateTypingBar();
});

// Seen update
socket.on("seen_update", ({ msgId, username }) => {
  const seenEl = document.querySelector(`[data-msgid="${msgId}"] .msg-seen`);
  if (seenEl) {
    seenEl.textContent = "✓✓";
    seenEl.classList.add("double");
    seenEl.title = `Seen by ${username}`;
  }
});


// ════════════════════════════════════════════════════════════
//  RENDER HELPERS
// ════════════════════════════════════════════════════════════
function renderMessage(msg, mine) {
  const wrapper = document.createElement("div");
  wrapper.classList.add("msg-wrapper", mine ? "sent" : "recv");
  wrapper.dataset.msgid = msg.msgId;

  if (!mine) {
    const header = document.createElement("div");
    header.classList.add("msg-header");

    const av = document.createElement("div");
    av.classList.add("msg-av");
    av.textContent   = msg.username.charAt(0).toUpperCase();
    av.style.background = msg.avatar || "#6c63ff";
    header.appendChild(av);

    const un = document.createElement("div");
    un.classList.add("msg-username");
    un.textContent = msg.username;
    header.appendChild(un);

    wrapper.appendChild(header);
  }

  const bubble = document.createElement("div");
  bubble.classList.add("msg-bubble");
  bubble.textContent = msg.text;
  wrapper.appendChild(bubble);

  const footer = document.createElement("div");
  footer.classList.add("msg-footer");

  const timeEl = document.createElement("span");
  timeEl.classList.add("msg-time");
  timeEl.textContent = msg.time;
  footer.appendChild(timeEl);

  if (mine) {
    const seenEl = document.createElement("span");
    seenEl.classList.add("msg-seen");
    seenEl.textContent = "✓";
    footer.appendChild(seenEl);
  }

  wrapper.appendChild(footer);
  messagesContainer.appendChild(wrapper);
}

function renderVoiceMessage(msg, mine) {
  const wrapper = document.createElement("div");
  wrapper.classList.add("msg-wrapper", mine ? "sent" : "recv");
  wrapper.dataset.msgid = msg.msgId;

  if (!mine) {
    const header = document.createElement("div");
    header.classList.add("msg-header");
    const av = document.createElement("div");
    av.classList.add("msg-av");
    av.textContent      = msg.username.charAt(0).toUpperCase();
    av.style.background = msg.avatar || "#6c63ff";
    header.appendChild(av);
    const un = document.createElement("div");
    un.classList.add("msg-username");
    un.textContent = msg.username;
    header.appendChild(un);
    wrapper.appendChild(header);
  }

  // Decode base64 audio
  const audioSrc = `data:audio/webm;base64,${msg.audio}`;
  const audioObj = new Audio(audioSrc);

  const bubble = document.createElement("div");
  bubble.classList.add("voice-bubble");

  const playBtn = document.createElement("button");
  playBtn.classList.add("voice-play-btn");
  playBtn.innerHTML = "▶";
  playBtn.addEventListener("click", () => {
    if (audioObj.paused) {
      audioObj.play();
      playBtn.innerHTML = "⏸";
    } else {
      audioObj.pause();
      audioObj.currentTime = 0;
      playBtn.innerHTML = "▶";
    }
  });
  audioObj.addEventListener("ended", () => { playBtn.innerHTML = "▶"; });

  const waveform = document.createElement("div");
  waveform.classList.add("voice-waveform");
  for (let i = 0; i < 8; i++) {
    const span = document.createElement("span");
    const heights = [8,14,20,16,10,18,12,6];
    span.style.height = heights[i] + "px";
    waveform.appendChild(span);
  }

  const dur = document.createElement("span");
  dur.classList.add("voice-duration");
  dur.textContent = formatDuration(msg.duration);

  bubble.appendChild(playBtn);
  bubble.appendChild(waveform);
  bubble.appendChild(dur);
  wrapper.appendChild(bubble);

  const footer = document.createElement("div");
  footer.classList.add("msg-footer");
  const timeEl = document.createElement("span");
  timeEl.classList.add("msg-time");
  timeEl.textContent = msg.time;
  footer.appendChild(timeEl);
  if (mine) {
    const seenEl = document.createElement("span");
    seenEl.classList.add("msg-seen");
    seenEl.textContent = "✓";
    footer.appendChild(seenEl);
  }
  wrapper.appendChild(footer);

  messagesContainer.appendChild(wrapper);
}

function renderSystemMessage(text, type) {
  const el = document.createElement("div");
  el.classList.add("system-msg", type);
  el.textContent = text;
  messagesContainer.appendChild(el);
}

function renderOnlineList(list) {
  onlineListEl.innerHTML = "";
  list.forEach(user => {
    const div = document.createElement("div");
    div.classList.add("online-user");

    const av = document.createElement("div");
    av.classList.add("ou-avatar");
    av.textContent = user.username.charAt(0).toUpperCase();
    av.style.background = user.avatar || "#6c63ff";

    const name = document.createElement("div");
    name.classList.add("ou-name");
    name.textContent = user.username;

    div.appendChild(av);
    div.appendChild(name);

    if (user.id === socket.id) {
      const me = document.createElement("span");
      me.classList.add("ou-me");
      me.textContent = "you";
      div.appendChild(me);
    }

    onlineListEl.appendChild(div);
  });
}

function updateTypingBar() {
  const names = Object.values(typingUsers);
  if (names.length === 0) {
    typingBar.textContent = "";
  } else if (names.length === 1) {
    typingBar.textContent = `${names[0]} is typing…`;
  } else if (names.length === 2) {
    typingBar.textContent = `${names[0]} and ${names[1]} are typing…`;
  } else {
    typingBar.textContent = `${names.length} people are typing…`;
  }
}

function scrollToBottom() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function formatDuration(seconds) {
  const s = Math.round(seconds || 0);
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
}


// ════════════════════════════════════════════════════════════
//  EMOJI PICKER
// ════════════════════════════════════════════════════════════
function loadEmojiGrid(cat) {
  emojiGrid.innerHTML = "";
  (EMOJIS[cat] || []).forEach(em => {
    const btn = document.createElement("button");
    btn.classList.add("eg-emoji");
    btn.textContent = em;
    btn.addEventListener("click", () => {
      messageInput.value += em;
      messageInput.focus();
    });
    emojiGrid.appendChild(btn);
  });
}

emojiBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  emojiPicker.classList.toggle("open");
  if (emojiPicker.classList.contains("open")) loadEmojiGrid(currentEmojiCat);
});

document.querySelectorAll(".etab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".etab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentEmojiCat = tab.dataset.cat;
    loadEmojiGrid(currentEmojiCat);
  });
});

document.addEventListener("click", (e) => {
  if (!emojiPicker.contains(e.target) && e.target !== emojiBtn) {
    emojiPicker.classList.remove("open");
  }
});


// ════════════════════════════════════════════════════════════
//  VOICE RECORDING
// ════════════════════════════════════════════════════════════
voiceBtn.addEventListener("mousedown",  startRecording);
voiceBtn.addEventListener("touchstart", startRecording, { passive: true });
voiceBtn.addEventListener("mouseup",    stopRecording);
voiceBtn.addEventListener("touchend",   stopRecording);
voiceBtn.addEventListener("mouseleave", () => { if (mediaRecorder && mediaRecorder.state === "recording") { cancelRecording = true; stopRecording(); }});

async function startRecording(e) {
  e.preventDefault();
  cancelRecording = false;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks  = [];
    mediaRecorder = new MediaRecorder(stream);

    mediaRecorder.addEventListener("dataavailable", e => { audioChunks.push(e.data); });
    mediaRecorder.addEventListener("stop", () => {
      stream.getTracks().forEach(t => t.stop());
      if (!cancelRecording && audioChunks.length) {
        const blob   = new Blob(audioChunks, { type: "audio/webm" });
        const duration = (Date.now() - recordingStart) / 1000;
        blobToBase64(blob, (b64) => {
          socket.emit("voice_message", { audio: b64, duration });
        });
      }
      hideVoiceOverlay();
    });

    mediaRecorder.start();
    recordingStart = Date.now();
    voiceBtn.classList.add("recording");
    showVoiceOverlay();

    let secs = 0;
    voiceTimer.textContent = "0s";
    recordTimerInt = setInterval(() => {
      secs++;
      voiceTimer.textContent = `${secs}s`;
      if (secs >= 60) stopRecording(); // max 60s
    }, 1000);

  } catch {
    alert("Microphone access denied. Please allow microphone permission.");
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
  }
  voiceBtn.classList.remove("recording");
  clearInterval(recordTimerInt);
}

function showVoiceOverlay() {
  voiceOverlay.classList.remove("hidden");
}
function hideVoiceOverlay() {
  voiceOverlay.classList.add("hidden");
}

// Swipe up on overlay to cancel
voiceOverlay.addEventListener("touchmove", (e) => {
  const touch = e.touches[0];
  if (touch && touch.clientY < window.innerHeight * 0.6) {
    cancelRecording = true;
    stopRecording();
  }
});

function blobToBase64(blob, callback) {
  const reader = new FileReader();
  reader.onloadend = () => callback(reader.result.split(",")[1]);
  reader.readAsDataURL(blob);
}


// ════════════════════════════════════════════════════════════
//  MOBILE SIDEBAR
// ════════════════════════════════════════════════════════════
mobileMenuBtn.addEventListener("click", () => sidebar.classList.toggle("open"));
messagesContainer.addEventListener("click", () => sidebar.classList.remove("open"));


// ════════════════════════════════════════════════════════════
//  LEAVE
// ════════════════════════════════════════════════════════════
leaveBtn.addEventListener("click", () => {
  socket.disconnect();
  chatScreen.classList.add("hidden");
  joinScreen.classList.remove("hidden");
  usernameInput.value = "";
  messagesContainer.innerHTML = '<div class="day-divider"><span>Today</span></div>';
  myUsername = "";
  socket.connect();
});
