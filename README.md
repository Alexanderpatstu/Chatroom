# 🗨️ Chatroom - Local LAN Messaging Application

A lightweight, self-contained chatroom application for local network communication with user authentication, photo sharing, and multi-server support.

## Features

- ✅ **Local LAN Chatting** - Communication across network
- ✅ **User Authentication** - Username/password login (no email required)
- ✅ **SQLite Database** - Persistent data storage
- ✅ **Photo Uploads** - Share images in chat
- ✅ **Server Management** - Create, join, and delete chat servers
- ✅ **Downloadable Standalone** - Download as HTML/JavaScript file
- ✅ **GitHub Hosted** - Also available online

## Installation

### Option 1: Run Locally (Node.js)

```bash
git clone https://github.com/Alexanderpatstu/Chatroom.git
cd Chatroom
npm install
npm start
```

Access at: `http://localhost:3000`

### Option 2: Standalone HTML Download

Download `chatroom-standalone.html` and open it in your browser.

## Default Login

- **Username**: `admin`
- **Password**: `admin123`

## Project Structure

```
chatroom/
├── server.js              # Express backend
├── database.js            # SQLite setup
├── routes/
│   ├── auth.js           # Authentication routes
│   ├── chat.js           # Chat/message routes
│   └── servers.js        # Server management
├── public/
│   ├── index.html        # Web interface
│   ├── styles.css        # Styling
│   └── app.js            # Frontend logic
├── uploads/              # Photo storage
└── package.json          # Dependencies
```

## Usage

1. **Create Account** - Register with username and password
2. **Create Server** - Start a new chat room
3. **Join Server** - Connect to existing servers
4. **Chat & Share** - Send messages and photos
5. **Manage** - Delete servers or leave rooms

## API Endpoints

- `POST /api/auth/register` - Create new user
- `POST /api/auth/login` - User login
- `GET /api/servers` - List all servers
- `POST /api/servers` - Create new server
- `DELETE /api/servers/:id` - Delete server
- `POST /api/messages` - Send message
- `GET /api/messages/:serverId` - Get server messages
- `POST /api/upload` - Upload photo

## License

MIT
