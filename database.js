const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new sqlite3.Database(path.join(__dirname, 'chatroom.db'));

// ==================== DATABASE INITIALIZATION ====================

function initDatabase() {
  db.serialize(() => {
    // Users table
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    // Servers table
    db.run(`
      CREATE TABLE IF NOT EXISTS servers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(owner_id) REFERENCES users(id)
      )
    `);
    
    // Server members table
    db.run(`
      CREATE TABLE IF NOT EXISTS server_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        server_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(server_id) REFERENCES servers(id),
        FOREIGN KEY(user_id) REFERENCES users(id),
        UNIQUE(server_id, user_id)
      )
    `);
    
    // Messages table
    db.run(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        server_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        message TEXT,
        photo_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(server_id) REFERENCES servers(id),
        FOREIGN KEY(user_id) REFERENCES users(id)
      )
    `);
    
    console.log('✅ Database initialized');
    
    // Create default admin user if it doesn't exist
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    db.run(
      `INSERT OR IGNORE INTO users (username, password) VALUES (?, ?)`,
      ['admin', hashedPassword],
      (err) => {
        if (!err) {
          console.log('✅ Default admin user created (username: admin, password: admin123)');
        }
      }
    );
  });
}

// ==================== USER FUNCTIONS ====================

function registerUser(username, password, callback) {
  const hashedPassword = bcrypt.hashSync(password, 10);
  
  db.run(
    `INSERT INTO users (username, password) VALUES (?, ?)`,
    [username, hashedPassword],
    function(err) {
      if (err) {
        return callback('Username already exists', null);
      }
      
      getUser(this.lastID, callback);
    }
  );
}

function loginUser(username, password, callback) {
  db.get(
    `SELECT * FROM users WHERE username = ?`,
    [username],
    (err, user) => {
      if (err || !user) {
        return callback('User not found', null);
      }
      
      if (!bcrypt.compareSync(password, user.password)) {
        return callback('Invalid password', null);
      }
      
      callback(null, user);
    }
  );
}

function getUser(id, callback) {
  db.get(
    `SELECT id, username, created_at FROM users WHERE id = ?`,
    [id],
    callback
  );
}

// ==================== SERVER FUNCTIONS ====================

function createServer(userId, name, description, callback) {
  db.run(
    `INSERT INTO servers (owner_id, name, description) VALUES (?, ?, ?)`,
    [userId, name, description],
    function(err) {
      if (err) {
        return callback('Failed to create server', null);
      }
      
      const serverId = this.lastID;
      
      // Add owner as member
      db.run(
        `INSERT INTO server_members (server_id, user_id) VALUES (?, ?)`,
        [serverId, userId],
        (err) => {
          if (err) {
            return callback('Failed to add owner to server', null);
          }
          
          getServer(serverId, callback);
        }
      );
    }
  );
}

function getServer(id, callback) {
  db.get(
    `SELECT * FROM servers WHERE id = ?`,
    [id],
    callback
  );
}

function getAllServers(callback) {
  db.all(
    `SELECT s.*, u.username as owner_name FROM servers s JOIN users u ON s.owner_id = u.id ORDER BY s.created_at DESC`,
    callback
  );
}

function deleteServer(userId, serverId, callback) {
  // Check if user is owner
  db.get(
    `SELECT owner_id FROM servers WHERE id = ?`,
    [serverId],
    (err, server) => {
      if (err || !server) {
        return callback('Server not found');
      }
      
      if (server.owner_id !== userId) {
        return callback('Only server owner can delete');
      }
      
      db.run(
        `DELETE FROM messages WHERE server_id = ?`,
        [serverId],
        () => {
          db.run(
            `DELETE FROM server_members WHERE server_id = ?`,
            [serverId],
            () => {
              db.run(
                `DELETE FROM servers WHERE id = ?`,
                [serverId],
                callback
              );
            }
          );
        }
      );
    }
  );
}

function getServerMembers(serverId, callback) {
  db.all(
    `SELECT u.id, u.username FROM server_members sm JOIN users u ON sm.user_id = u.id WHERE sm.server_id = ?`,
    [serverId],
    callback
  );
}

// ==================== MESSAGE FUNCTIONS ====================

function saveMessage(userId, serverId, message, photoUrl, callback) {
  // Auto-join user to server if not already member
  db.run(
    `INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`,
    [serverId, userId],
    () => {
      db.run(
        `INSERT INTO messages (server_id, user_id, message, photo_url) VALUES (?, ?, ?, ?)`,
        [serverId, userId, message, photoUrl],
        function(err) {
          if (err) {
            return callback(err, null);
          }
          
          getMessageById(this.lastID, callback);
        }
      );
    }
  );
}

function getMessages(serverId, callback) {
  db.all(
    `SELECT m.*, u.username FROM messages m JOIN users u ON m.user_id = u.id WHERE m.server_id = ? ORDER BY m.created_at ASC`,
    [serverId],
    callback
  );
}

function getMessageById(id, callback) {
  db.get(
    `SELECT m.*, u.username FROM messages m JOIN users u ON m.user_id = u.id WHERE m.id = ?`,
    [id],
    callback
  );
}

module.exports = {
  initDatabase,
  registerUser,
  loginUser,
  getUser,
  createServer,
  getServer,
  getAllServers,
  deleteServer,
  getServerMembers,
  saveMessage,
  getMessages,
  getMessageById
};
