const express = require('express');
const session = require('express-session');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./database');

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  cors: { origin: '*' }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(session({
  secret: 'chatroom-secret-key',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false }
}));

// Ensure uploads directory exists
if (!fs.existsSync(path.join(__dirname, 'uploads'))) {
  fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
}

app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// Initialize database
db.initDatabase();

// ==================== AUTHENTICATION ROUTES ====================

app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  
  db.registerUser(username, password, (err, user) => {
    if (err) {
      return res.status(400).json({ error: err });
    }
    req.session.userId = user.id;
    res.json({ success: true, user });
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  
  db.loginUser(username, password, (err, user) => {
    if (err) {
      return res.status(400).json({ error: err });
    }
    req.session.userId = user.id;
    res.json({ success: true, user });
  });
});

app.get('/api/auth/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.get('/api/auth/current', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  db.getUser(req.session.userId, (err, user) => {
    if (err) {
      return res.status(500).json({ error: err });
    }
    res.json(user);
  });
});

// ==================== SERVER MANAGEMENT ROUTES ====================

app.get('/api/servers', (req, res) => {
  db.getAllServers((err, servers) => {
    if (err) {
      return res.status(500).json({ error: err });
    }
    res.json(servers);
  });
});

app.post('/api/servers', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  const { name, description } = req.body;
  
  db.createServer(req.session.userId, name, description, (err, server) => {
    if (err) {
      return res.status(400).json({ error: err });
    }
    res.json(server);
  });
});

app.delete('/api/servers/:id', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  db.deleteServer(req.session.userId, req.params.id, (err) => {
    if (err) {
      return res.status(400).json({ error: err });
    }
    res.json({ success: true });
  });
});

app.get('/api/servers/:id/members', (req, res) => {
  db.getServerMembers(req.params.id, (err, members) => {
    if (err) {
      return res.status(500).json({ error: err });
    }
    res.json(members);
  });
});

// ==================== MESSAGE ROUTES ====================

app.get('/api/messages/:serverId', (req, res) => {
  db.getMessages(req.params.serverId, (err, messages) => {
    if (err) {
      return res.status(500).json({ error: err });
    }
    res.json(messages);
  });
});

// ==================== PHOTO UPLOAD ====================

app.post('/api/upload', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  const { imageData, serverId } = req.body;
  
  if (!imageData || !serverId) {
    return res.status(400).json({ error: 'Image and server ID required' });
  }
  
  try {
    const base64Data = imageData.replace(/^data:image\/(png|jpg|jpeg|gif);base64,/, '');
    const filename = `photo_${Date.now()}_${Math.random().toString(36).substring(7)}.png`;
    const filepath = path.join(__dirname, 'uploads', filename);
    
    fs.writeFileSync(filepath, base64Data, 'base64');
    
    db.saveMessage(req.session.userId, serverId, null, `/uploads/${filename}`, (err, message) => {
      if (err) {
        return res.status(500).json({ error: err });
      }
      res.json({ success: true, url: `/uploads/${filename}`, message });
    });
  } catch (error) {
    res.status(500).json({ error: 'Upload failed' });
  }
});

// ==================== SOCKET.IO REAL-TIME CHAT ====================

const activeUsers = {}; // Track online users
const userServers = {}; // Track which servers users are in

io.on('connection', (socket) => {
  console.log('New connection:', socket.id);
  
  socket.on('join-server', (data) => {
    const { serverId, userId } = data;
    
    socket.join(`server-${serverId}`);
    userServers[socket.id] = { serverId, userId };
    activeUsers[userId] = true;
    
    io.to(`server-${serverId}`).emit('user-joined', {
      userId,
      message: `User joined the chat`,
      timestamp: new Date()
    });
  });
  
  socket.on('send-message', (data) => {
    const { serverId, userId, username, message } = data;
    
    db.saveMessage(userId, serverId, message, null, (err, msg) => {
      if (!err) {
        io.to(`server-${serverId}`).emit('new-message', {
          id: msg.id,
          userId,
          username,
          message,
          photo: null,
          timestamp: new Date(msg.created_at)
        });
      }
    });
  });
  
  socket.on('send-photo', (data) => {
    const { serverId, userId, username, imageData } = data;
    
    try {
      const base64Data = imageData.replace(/^data:image\/(png|jpg|jpeg|gif);base64,/, '');
      const filename = `photo_${Date.now()}_${Math.random().toString(36).substring(7)}.png`;
      const filepath = path.join(__dirname, 'uploads', filename);
      
      fs.writeFileSync(filepath, base64Data, 'base64');
      
      db.saveMessage(userId, serverId, null, `/uploads/${filename}`, (err, msg) => {
        if (!err) {
          io.to(`server-${serverId}`).emit('new-message', {
            id: msg.id,
            userId,
            username,
            message: null,
            photo: `/uploads/${filename}`,
            timestamp: new Date(msg.created_at)
          });
        }
      });
    } catch (error) {
      socket.emit('error', 'Photo upload failed');
    }
  });
  
  socket.on('disconnect', () => {
    const userInfo = userServers[socket.id];
    if (userInfo) {
      io.to(`server-${userInfo.serverId}`).emit('user-left', {
        userId: userInfo.userId,
        message: `User left the chat`,
        timestamp: new Date()
      });
      delete userServers[socket.id];
    }
    delete activeUsers[socket.id];
  });
});

// ==================== START SERVER ====================

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Chatroom server running on http://localhost:${PORT}`);
  console.log(`📡 LAN accessible at http://${getLocalIP()}:${PORT}`);
});

function getLocalIP() {
  const os = require('os');
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}
