const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-memory room store
const rooms = new Map();

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 9; i++) {
    if (i === 3 || i === 6) code += '-';
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code; // e.g. "ABC-DEF-GHI"
}

// REST: Create room
app.post('/api/rooms', (req, res) => {
  const { name, description, privacy, password, maxParticipants, settings } = req.body;
  const id = uuidv4();
  const code = generateCode();
  const room = {
    id,
    code,
    name: name || 'My Meeting',
    description: description || '',
    privacy: privacy || 'public',
    password: password || null,
    maxParticipants: maxParticipants || 10,
    settings: settings || { chat: true, screen: true, camera: true, mic: true, waitingRoom: false },
    participants: [],
    createdAt: Date.now(),
    host: null
  };
  rooms.set(code, room);
  // Auto-clean after 4 hours of inactivity
  room._cleanup = setTimeout(() => rooms.delete(code), 4 * 60 * 60 * 1000);
  res.json({ id, code, link: `/join/${code}` });
});

// REST: Get room info
app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.get(req.params.code.toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const { password, ...safe } = room;
  res.json({ ...safe, hasPassword: !!password, participantCount: room.participants.length });
});

// REST: List public rooms
app.get('/api/rooms', (req, res) => {
  const public_rooms = [];
  for (const [code, room] of rooms.entries()) {
    if (room.privacy === 'public') {
      public_rooms.push({
        code,
        name: room.name,
        participantCount: room.participants.length,
        maxParticipants: room.maxParticipants,
        createdAt: room.createdAt
      });
    }
  }
  res.json(public_rooms);
});

// Serve join page via URL
app.get('/join/:code', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Catch-all
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Socket.IO - WebRTC signaling + chat + presence
io.on('connection', (socket) => {
  let currentRoom = null;
  let currentUser = null;

  socket.on('join-room', ({ code, user, password }) => {
    code = code.toUpperCase();
    const room = rooms.get(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });
    if (room.password && room.password !== password) return socket.emit('error', { message: 'Wrong password' });
    if (room.participants.length >= room.maxParticipants) return socket.emit('error', { message: 'Room is full' });

    currentRoom = code;
    currentUser = { id: socket.id, name: user.name || 'Guest', initials: user.initials || 'G', color: user.color || '#4F46E5' };

    if (!room.host) room.host = socket.id;
    room.participants.push(currentUser);
    clearTimeout(room._cleanup);

    socket.join(code);

    // Tell the joiner about existing participants
    socket.emit('room-joined', {
      room: { ...room, password: undefined },
      you: currentUser,
      participants: room.participants.filter(p => p.id !== socket.id)
    });

    // Tell others a new user joined
    socket.to(code).emit('user-joined', currentUser);
  });

  // WebRTC signaling
  socket.on('offer', ({ to, offer }) => {
    io.to(to).emit('offer', { from: socket.id, offer });
  });

  socket.on('answer', ({ to, answer }) => {
    io.to(to).emit('answer', { from: socket.id, answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    io.to(to).emit('ice-candidate', { from: socket.id, candidate });
  });

  // Chat
  socket.on('chat-message', ({ message }) => {
    if (!currentRoom || !currentUser) return;
    const payload = {
      id: uuidv4(),
      user: currentUser,
      message,
      timestamp: Date.now()
    };
    io.to(currentRoom).emit('chat-message', payload);
  });

  // Media state updates (mute/camera toggle)
  socket.on('media-state', ({ audio, video }) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('peer-media-state', { id: socket.id, audio, video });
  });

  // Screen share
  socket.on('screen-share-start', () => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('peer-screen-share', { id: socket.id, sharing: true });
  });

  socket.on('screen-share-stop', () => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('peer-screen-share', { id: socket.id, sharing: false });
  });

  // Raise hand
  socket.on('raise-hand', ({ raised }) => {
    if (!currentRoom || !currentUser) return;
    io.to(currentRoom).emit('peer-raised-hand', { id: socket.id, name: currentUser.name, raised });
  });

  // Disconnect
  socket.on('disconnect', () => {
    if (currentRoom) {
      const room = rooms.get(currentRoom);
      if (room) {
        room.participants = room.participants.filter(p => p.id !== socket.id);
        socket.to(currentRoom).emit('user-left', { id: socket.id });
        if (room.participants.length === 0) {
          room._cleanup = setTimeout(() => rooms.delete(currentRoom), 10 * 60 * 1000);
        } else if (room.host === socket.id) {
          room.host = room.participants[0]?.id || null;
          io.to(currentRoom).emit('host-changed', { newHost: room.host });
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Nexus Meet running on port ${PORT}`);
});
