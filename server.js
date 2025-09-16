const express = require('express');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const port = 8080;

// Serve static files
app.use(express.static(path.join(__dirname)));

// Start HTTP server
const server = app.listen(port, () => {
  console.log(`HTTP server running at http://localhost:${port}`);
});

// Start WebSocket server
const wss = new WebSocket.Server({ server });

wss.on('connection', ws => {
  console.log('New client connected');

  ws.on('message', message => {
    // Broadcast message to all connected clients
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  });

  ws.on('close', () => {
    console.log('Client disconnected');
  });
});
