// Global State
let socket;
let currentUser = null;
let currentServer = null;
let servers = [];
const API_URL = window.location.origin;

// ==================== INITIALIZATION ====================

window.addEventListener('load', () => {
  checkAuth();
});

async function checkAuth() {
  try {
    const response = await fetch(`${API_URL}/api/auth/current`);
    if (response.ok) {
      const user = await response.json();
      currentUser = user;
      showMainScreen();
      initSocket();
      loadServers();
    } else {
      showAuthScreen();
    }
  } catch (error) {
    console.error('Auth check failed:', error);
    showAuthScreen();
  }
}

// ==================== AUTH FUNCTIONS ====================

function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.auth-form').forEach(el => el.classList.remove('active'));
  
  document.querySelector(`.auth-tab[onclick="switchAuthTab('${tab}')"]`).classList.add('active');
  document.getElementById(`${tab}Form`).classList.add('active');
}

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value;
  const password = document.getElementById('loginPassword').value;
  
  try {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    
    const data = await response.json();
    if (response.ok) {
      currentUser = data.user;
      showMainScreen();
      initSocket();
      loadServers();
    } else {
      document.getElementById('loginError').textContent = data.error;
    }
  } catch (error) {
    document.getElementById('loginError').textContent = 'Login failed';
  }
});

document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('registerUsername').value;
  const password = document.getElementById('registerPassword').value;
  const confirm = document.getElementById('registerConfirm').value;
  
  if (password !== confirm) {
    document.getElementById('registerError').textContent = 'Passwords do not match';
    return;
  }
  
  try {
    const response = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    
    const data = await response.json();
    if (response.ok) {
      currentUser = data.user;
      showMainScreen();
      initSocket();
      loadServers();
    } else {
      document.getElementById('registerError').textContent = data.error;
    }
  } catch (error) {
    document.getElementById('registerError').textContent = 'Registration failed';
  }
});

function logout() {
  fetch(`${API_URL}/api/auth/logout`);
  currentUser = null;
  currentServer = null;
  if (socket) socket.disconnect();
  showAuthScreen();
}

// ==================== SCREEN MANAGEMENT ====================

function showAuthScreen() {
  document.getElementById('authScreen').classList.add('active');
  document.getElementById('mainScreen').classList.remove('active');
}

function showMainScreen() {
  document.getElementById('authScreen').classList.remove('active');
  document.getElementById('mainScreen').classList.add('active');
  document.getElementById('currentUsername').textContent = currentUser.username;
}

// ==================== SOCKET.IO ====================

function initSocket() {
  socket = io();
  
  socket.on('connect', () => {
    console.log('Connected to server');
  });
  
  socket.on('new-message', (data) => {
    if (data.userId === currentUser.id) {
      data.own = true;
    }
    addMessage(data);
  });
  
  socket.on('user-joined', (data) => {
    addSystemMessage(`User joined the chat`);
  });
  
  socket.on('user-left', (data) => {
    addSystemMessage(`User left the chat`);
  });
  
  socket.on('error', (error) => {
    console.error('Socket error:', error);
  });
}

// ==================== SERVER MANAGEMENT ====================

async function loadServers() {
  try {
    const response = await fetch(`${API_URL}/api/servers`);
    servers = await response.json();
    renderServersList();
  } catch (error) {
    console.error('Failed to load servers:', error);
  }
}

function renderServersList() {
  const list = document.getElementById('serversList');
  list.innerHTML = '';
  
  servers.forEach(server => {
    const li = document.createElement('li');
    li.textContent = server.name;
    li.onclick = () => selectServer(server);
    if (currentServer && currentServer.id === server.id) {
      li.classList.add('active');
    }
    list.appendChild(li);
  });
}

function selectServer(server) {
  currentServer = server;
  renderServersList();
  
  document.getElementById('selectServerView').classList.remove('active');
  document.getElementById('chatView').classList.add('active');
  
  document.getElementById('currentServerName').textContent = server.name;
  document.getElementById('serverDescription').textContent = server.description || '';
  
  loadMessages();
  socket.emit('join-server', { serverId: server.id, userId: currentUser.id });
}

function showCreateServer() {
  openModal('createServerModal');
}

async function createServer() {
  const name = document.getElementById('serverName').value;
  const description = document.getElementById('serverDesc').value;
  
  if (!name) {
    alert('Please enter a server name');
    return;
  }
  
  try {
    const response = await fetch(`${API_URL}/api/servers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description })
    });
    
    if (response.ok) {
      const server = await response.json();
      servers.push(server);
      renderServersList();
      closeModal('createServerModal');
      document.getElementById('serverName').value = '';
      document.getElementById('serverDesc').value = '';
      selectServer(server);
    }
  } catch (error) {
    alert('Failed to create server');
  }
}

function showDeleteServer() {
  openModal('deleteServerModal');
}

async function confirmDelete() {
  if (!currentServer) return;
  
  try {
    const response = await fetch(`${API_URL}/api/servers/${currentServer.id}`, {
      method: 'DELETE'
    });
    
    if (response.ok) {
      servers = servers.filter(s => s.id !== currentServer.id);
      currentServer = null;
      renderServersList();
      closeModal('deleteServerModal');
      document.getElementById('selectServerView').classList.add('active');
      document.getElementById('chatView').classList.remove('active');
      document.getElementById('messagesContainer').innerHTML = '';
      loadServers();
    }
  } catch (error) {
    alert('Failed to delete server');
  }
}

// ==================== MESSAGING ====================

async function loadMessages() {
  if (!currentServer) return;
  
  try {
    const response = await fetch(`${API_URL}/api/messages/${currentServer.id}`);
    const messages = await response.json();
    const container = document.getElementById('messagesContainer');
    container.innerHTML = '';
    
    messages.forEach(msg => {
      const messageData = {
        userId: msg.user_id,
        username: msg.username,
        message: msg.message,
        photo: msg.photo_url,
        timestamp: new Date(msg.created_at),
        own: msg.user_id === currentUser.id
      };
      addMessage(messageData);
    });
    
    container.scrollTop = container.scrollHeight;
  } catch (error) {
    console.error('Failed to load messages:', error);
  }
}

function addMessage(data) {
  const container = document.getElementById('messagesContainer');
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${data.own ? 'own' : ''}`;
  
  let content = `
    <div class="message-header">
      <span>${data.username}</span>
      <span>${new Date(data.timestamp).toLocaleTimeString()}</span>
    </div>
    <div class="message-bubble">
  `;
  
  if (data.message) {
    content += `<div class="message-text">${escapeHtml(data.message)}</div>`;
  }
  
  if (data.photo) {
    content += `<img src="${data.photo}" class="message-photo" onclick="openPhotoModal('${data.photo}')">`;
  }
  
  content += `</div>`;
  
  messageDiv.innerHTML = content;
  container.appendChild(messageDiv);
  container.scrollTop = container.scrollHeight;
}

function addSystemMessage(text) {
  const container = document.getElementById('messagesContainer');
  const div = document.createElement('div');
  div.className = 'system-message';
  div.textContent = text;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function sendMessage() {
  const input = document.getElementById('messageInput');
  const message = input.value.trim();
  
  if (!message || !currentServer) return;
  
  socket.emit('send-message', {
    serverId: currentServer.id,
    userId: currentUser.id,
    username: currentUser.username,
    message
  });
  
  input.value = '';
}

document.getElementById('messageInput')?.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// ==================== PHOTO UPLOAD ====================

function uploadPhoto() {
  document.getElementById('photoInput').click();
}

document.getElementById('photoInput')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !currentServer) return;
  
  const reader = new FileReader();
  reader.onload = (event) => {
    socket.emit('send-photo', {
      serverId: currentServer.id,
      userId: currentUser.id,
      username: currentUser.username,
      imageData: event.target.result
    });
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});

// ==================== MEMBERS ====================

async function showServerMembers() {
  if (!currentServer) return;
  
  try {
    const response = await fetch(`${API_URL}/api/servers/${currentServer.id}/members`);
    const members = await response.json();
    
    const list = document.getElementById('membersList');
    list.innerHTML = '';
    
    members.forEach(member => {
      const li = document.createElement('li');
      li.textContent = member.username;
      list.appendChild(li);
    });
    
    openModal('membersModal');
  } catch (error) {
    alert('Failed to load members');
  }
}

// ==================== MODALS ====================

function openModal(id) {
  document.getElementById(id).classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

window.onclick = (event) => {
  if (event.target.classList.contains('modal')) {
    event.target.classList.remove('active');
  }
};

// ==================== UTILITIES ====================

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function openPhotoModal(url) {
  const modal = document.createElement('div');
  modal.className = 'modal active';
  modal.innerHTML = `
    <div class="modal-content" style="max-width: 600px;">
      <img src="${url}" style="width: 100%; border-radius: 8px; max-height: 80vh; object-fit: contain;">
      <button onclick="this.parentElement.parentElement.remove()" class="btn-primary" style="margin-top: 15px; width: 100%;">Close</button>
    </div>
  `;
  document.body.appendChild(modal);
}
