const socket = io();

let username = null;
let mySocketId = null;
let peerConnection = null;
let localStream = null;
let remoteSocketId = null;
let remoteUsername = null;

document.getElementById("loginBtn").onclick = () => {
  username = document.getElementById("usernameInput").value.trim();
  if (username) {
    socket.emit("join", username);
  }
};

socket.on("connect", () => {
  mySocketId = socket.id;
});

socket.on("users", (users) => {
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("lobbyScreen").classList.remove("hidden");
  document.getElementById("welcome").textContent = `Welcome, ${username}!`;

  const container = document.getElementById("usersContainer");
  container.innerHTML = "";

  for (let id in users) {
    if (id !== mySocketId) {
      const card = document.createElement("div");
      card.className = "user-card";

      const icons = ["🌸", "🐻", "🐼", "🦊", "🐰", "🌷"];
      const icon = icons[Math.floor(Math.random() * icons.length)];

      const iconDiv = document.createElement("div");
      iconDiv.className = "user-icon";
      iconDiv.textContent = icon;

      const nameDiv = document.createElement("div");
      nameDiv.className = "user-name";
      nameDiv.textContent = users[id];

      const callBtn = document.createElement("button");
      callBtn.textContent = "Call";
      callBtn.onclick = () => {
        remoteSocketId = id;
        remoteUsername = users[id];
        showNotification(`Calling ${users[id]}...`);
        socket.emit("call-user", {
          toSocketId: id,
          fromUsername: username,
        });
      };

      card.appendChild(iconDiv);
      card.appendChild(nameDiv);
      card.appendChild(callBtn);
      container.appendChild(card);
    }
  }
});

socket.on("call-request", (data) => {
  clearNotification();

  remoteSocketId = data.fromSocketId;
  remoteUsername = data.fromUsername;

  const notif = document.createElement("div");
  notif.className = "call-request-box";
  notif.innerHTML = `
    <p>${data.fromUsername} is calling you…</p>
    <button id="acceptBtn">Accept</button>
    <button id="rejectBtn">Reject</button>
  `;

  document.getElementById("notifications").appendChild(notif);

  document.getElementById("acceptBtn").onclick = () => {
    socket.emit("accept-call", {
      fromSocketId: data.fromSocketId,
    });
    startCall(false);
    notif.remove();
  };

  document.getElementById("rejectBtn").onclick = () => {
    socket.emit("reject-call", {
      fromSocketId: data.fromSocketId,
    });
    endCall();
    notif.remove();
  };
});

socket.on("call-accepted", (data) => {
  remoteSocketId = data.toSocketId;
  remoteUsername = data.toUsername;
  startCall(true);
});

socket.on("call-rejected", (data) => {
  showNotification(data.message);
  endCall();
});

socket.on("offer", async (data) => {
  if (!peerConnection) startCall(false);

  await peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  socket.emit("answer", {
    to: data.from,
    answer: peerConnection.localDescription,
  });
});

socket.on("answer", async (data) => {
  if (peerConnection) {
    await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
  }
});

socket.on("ice-candidate", async (data) => {
  if (peerConnection) {
    await peerConnection.addIceCandidate(data.candidate);
  }
});

function startCall(isCaller) {
  cleanupOldCall();

  document.getElementById("callSection").classList.remove("hidden");
  document.getElementById("callTitle").textContent = `In Call with ${remoteUsername}`;

  navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then(stream => {
    localStream = stream;
    document.getElementById("localVideo").srcObject = stream;

    peerConnection = createPeerConnection();

    localStream.getTracks().forEach(track => {
      peerConnection.addTrack(track, localStream);
    });

    if (isCaller) {
      peerConnection.createOffer().then(offer => {
        peerConnection.setLocalDescription(offer);
        socket.emit("offer", {
          to: remoteSocketId,
          offer: offer,
        });
      });
    }
  });

  document.getElementById("muteButton").onclick = toggleMute;
  document.getElementById("cameraButton").onclick = toggleCamera;
  document.getElementById("endCallButton").onclick = endCall;
  document.getElementById("fullscreenButton").onclick = toggleFullscreen;
}

function cleanupOldCall() {
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;
  }
  document.getElementById("localVideo").srcObject = null;
  document.getElementById("remoteVideo").srcObject = null;
  document.getElementById("muteStatus").textContent = "";
  document.getElementById("cameraStatus").textContent = "";
}

function endCall() {
  if (remoteSocketId) {
    socket.emit("reject-call", {
      fromSocketId: remoteSocketId,
    });
  }
  showNotification("Call ended.");
  cleanupOldCall();
  document.getElementById("callSection").classList.add("hidden");
  remoteSocketId = null;
  remoteUsername = null;
}

function createPeerConnection() {
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
  });

  pc.ontrack = (e) => {
    document.getElementById("remoteVideo").srcObject = e.streams[0];
  };

  pc.onicecandidate = (event) => {
    if (event.candidate && remoteSocketId) {
      socket.emit("ice-candidate", {
        to: remoteSocketId,
        candidate: event.candidate,
      });
    }
  };

  return pc;
}

function toggleMute() {
  const audioTrack = localStream?.getAudioTracks()[0];
  if (!audioTrack) return;

  audioTrack.enabled = !audioTrack.enabled;

  const isMuted = !audioTrack.enabled;
  document.getElementById("muteButton").textContent = isMuted ? "Unmute" : "Mute";
  document.getElementById("muteStatus").textContent = isMuted ? "You are muted" : "";
}

function toggleCamera() {
  const videoTrack = localStream?.getVideoTracks()[0];
  if (!videoTrack) return;

  videoTrack.enabled = !videoTrack.enabled;

  const isCameraOff = !videoTrack.enabled;
  document.getElementById("cameraButton").textContent = isCameraOff ? "Camera On" : "Camera Off";
  document.getElementById("cameraStatus").textContent = isCameraOff ? "Your camera is off" : "";
}

function toggleFullscreen() {
  const videoContainer = document.querySelector(".videos");
  if (!document.fullscreenElement) {
    videoContainer.requestFullscreen();
  } else {
    document.exitFullscreen();
  }
}

function showNotification(msg) {
  clearNotification();
  const notif = document.createElement("div");
  notif.className = "notification-box";
  notif.textContent = msg;
  document.getElementById("notifications").appendChild(notif);
}

function clearNotification() {
  document.getElementById("notifications").innerHTML = "";
}
