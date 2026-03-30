// ============================================================
//  server.js  –  LiveChat Advanced Server
//  Features: typing · history · seen · voice · online list
// ============================================================

const express  = require("express");
const http     = require("http");
const { Server } = require("socket.io");
const path     = require("path");

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, "public")));

// ── In-memory store ─────────────────────────────────────────
const users          = {};   // socket.id → { username, avatar }
const messageHistory = [];   // persisted across joins (max 100)
const MAX_HISTORY    = 100;

function getOnlineList() {
  return Object.entries(users).map(([id, u]) => ({
    id,
    username: u.username,
    avatar  : u.avatar
  }));
}

function now() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ── Socket.io ───────────────────────────────────────────────
io.on("connection", (socket) => {

  // 1. User joins ──────────────────────────────────────────
  socket.on("user_join", ({ username, avatar }) => {
    users[socket.id] = { username, avatar };

    // Send full chat history to THIS new user only
    socket.emit("history", messageHistory);

    // Notify everyone
    io.emit("system_message", {
      text: `${username} joined the chat 👋`,
      type: "join",
      time: now()
    });

    // Updated online list to all
    io.emit("online_list", getOnlineList());

    console.log(`✔  ${username} connected [${socket.id}]`);
  });

  // 2. Text / emoji message ────────────────────────────────
  socket.on("chat_message", (data) => {
    const user = users[socket.id];
    if (!user) return;

    const msg = {
      msgId   : `${socket.id}-${Date.now()}`,
      username: user.username,
      avatar  : user.avatar,
      text    : data.text,
      time    : now(),
      senderId: socket.id,
      type    : "text",
      seenBy  : []
    };

    messageHistory.push(msg);
    if (messageHistory.length > MAX_HISTORY) messageHistory.shift();

    io.emit("chat_message", msg);
  });

  // 3. Voice message (base64 audio) ────────────────────────
  socket.on("voice_message", (data) => {
    const user = users[socket.id];
    if (!user) return;

    const msg = {
      msgId   : `${socket.id}-${Date.now()}`,
      username: user.username,
      avatar  : user.avatar,
      audio   : data.audio,
      duration: data.duration || 0,
      time    : now(),
      senderId: socket.id,
      type    : "voice",
      seenBy  : []
    };

    messageHistory.push(msg);
    if (messageHistory.length > MAX_HISTORY) messageHistory.shift();

    io.emit("voice_message", msg);
  });

  // 4. Typing indicators ───────────────────────────────────
  socket.on("typing_start", () => {
    const user = users[socket.id];
    if (user) socket.broadcast.emit("typing_start", { username: user.username, id: socket.id });
  });

  socket.on("typing_stop", () => {
    socket.broadcast.emit("typing_stop", { id: socket.id });
  });

  // 5. Seen receipts ───────────────────────────────────────
  socket.on("seen", ({ msgId }) => {
    const user = users[socket.id];
    if (!user) return;

    const msg = messageHistory.find(m => m.msgId === msgId);
    if (msg && !msg.seenBy.includes(user.username)) {
      msg.seenBy.push(user.username);
    }

    io.emit("seen_update", { msgId, username: user.username });
  });

  // 6. Disconnect ──────────────────────────────────────────
  socket.on("disconnect", () => {
    const user = users[socket.id];
    if (user) {
      delete users[socket.id];
      io.emit("system_message", {
        text: `${user.username} left the chat`,
        type: "leave",
        time: now()
      });
      io.emit("online_list", getOnlineList());
      io.emit("typing_stop", { id: socket.id });
      console.log(`✖  ${user.username} disconnected [${socket.id}]`);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🚀  LiveChat running → http://localhost:${PORT}\n`);
});
