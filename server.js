const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

let users = {};

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("join", (username) => {
    users[socket.id] = username;
    io.emit("users", users);
  });

  socket.on("disconnect", () => {
    delete users[socket.id];
    io.emit("users", users);
  });

  socket.on("call-user", (data) => {
    io.to(data.toSocketId).emit("call-request", {
      fromSocketId: socket.id,
      fromUsername: users[socket.id],
    });
  });

  socket.on("accept-call", (data) => {
    io.to(data.fromSocketId).emit("call-accepted", {
      toSocketId: socket.id,
      toUsername: users[socket.id],
    });
  });

  socket.on("reject-call", (data) => {
    io.to(data.fromSocketId).emit("call-rejected", {
      message: `${users[socket.id]} rejected or missed your call.`,
    });
  });

  socket.on("offer", (data) => {
    io.to(data.to).emit("offer", {
      offer: data.offer,
      from: socket.id,
    });
  });

  socket.on("answer", (data) => {
    io.to(data.to).emit("answer", {
      answer: data.answer,
    });
  });

  socket.on("ice-candidate", (data) => {
    io.to(data.to).emit("ice-candidate", {
      candidate: data.candidate,
    });
  });
});

app.use(express.static("public"));

server.listen(3000, '0.0.0.0', () => {
  console.log("Server running on http://0.0.0.0:3000");
});

