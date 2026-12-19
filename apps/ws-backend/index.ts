import { WebSocketServer } from 'ws';


const port = process.env.PORT as string || 8080;

const wss = new WebSocketServer({ port: 8080 });

wss.on('connection', (ws: WebSocket) => {

  ws.onmessage = async (event) => {
      

  };

  ws.onclose = (data) => {
    console.log(data)
    console.log('Client disconnected');
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };



});




console.log(`WebSocket server is running on ws://localhost:${port}`);