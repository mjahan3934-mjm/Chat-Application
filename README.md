# Real-Time Chat Application

A real-time chat app built with React and WebSockets as a training project.

**Live demo:** add your Render link here

## Features

- Channel messaging (`#general`, `#projects`, `#random`)
- Direct messaging between users
- Online and offline presence indicators
- Typing indicators
- Auto-scrolling message stream with a "New messages" button
- Unread message counts
- Automatic reconnection
- Responsive layout

## Technologies

HTML, CSS, JavaScript, React 18, htm, Node.js and the `ws` WebSocket library.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell and library links |
| `style.css` | Styling and responsive layout |
| `script.js` | React interface and WebSocket client |
| `server.js` | Web and WebSocket server |
| `package.json` | Dependencies and start command |

## Run locally

1. Install Node.js.
2. Run `npm install`.
3. Run `npm start`.
4. Open http://localhost:3000.

## Testing

Open the app in two tabs and join with different names. Send channel and direct messages, check the typing indicator, then close one tab to see that user go offline.

## Deployment

Deploy as a Node web service (for example on Render) with build command `npm install` and start command `npm start`. GitHub Pages cannot run the server.

## Limitations

- There are no accounts or passwords.
- Messages are kept in server memory and are lost on restart.
- Only the latest 100 messages per conversation are kept.
