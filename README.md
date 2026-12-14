
# Arcade API - Project 3

CS5610 Web Development - Fall 2026

## Project Overview

This project provides the backend API for a multiplayer Battleship game.
It supports user registration, authentication, game creation, joining games,
turn-based gameplay, persistent game state, and public viewing of completed games.

The backend is built with Hono and Node.js, with MongoDB Atlas used for
persistent storage.

## Live Deployment

- Frontend: https://hhhhhbtx-arcade-web.onrender.com
- Backend: https://hhhhhbtx-arcade-api.onrender.com
- Health Check: https://hhhhhbtx-arcade-api.onrender.com/api/health

## GitHub Repositories

- Frontend: https://github.com/HHHHHBTX/arcade
- Backend: https://github.com/HHHHHBTX/hhhhhbtx-arcade-api
- Core Library: https://github.com/HHHHHBTX/arcade-core

## Technologies Used

- Node.js
- Hono
- MongoDB Atlas
- bcrypt
- Zod
- dotenv
- SvelteKit
- Render
- @hhhhhbtx/arcade-core

## Local Installation

Clone the repository:

```bash
git clone https://github.com/HHHHHBTX/hhhhhbtx-arcade-api.git
cd hhhhhbtx-arcade-api
npm ci
```

Create a `.env` file in the project root:

```env
MONGODB_URI=your_mongodb_connection_string
DB_NAME=arcade
PORT=3000
FRONTEND_URL=http://localhost:5173
```

Do not commit the `.env` file or database credentials to GitHub.

Start the development server:

```bash
npm run dev
```

Start the production server:

```bash
npm start
```

The local API is available at:

http://localhost:3000

## Authentication

Users register with an email address and password.

Passwords must contain at least eight characters and must not exceed
72 bytes in UTF-8 encoding.

Passwords are hashed using bcrypt with a cost factor of 12.

After successful login, the API generates a random session token.
Only the SHA-256 hash of the token is stored in MongoDB.

Sessions expire after seven days.

Protected API endpoints require the following HTTP header:

```http
Authorization: Bearer YOUR_SESSION_TOKEN
```

The SvelteKit frontend stores the session token in an HTTP-only cookie
and forwards authenticated requests through its server-side API proxy.

Logging out invalidates the session in the database.

## API Endpoints

### General Endpoints

| Method | Endpoint | Authentication | Description |
| --- | --- | --- | --- |
| GET | / | No | Check API availability |
| GET | /api/health | No | Check API and database connectivity |

### Authentication Endpoints

| Method | Endpoint | Authentication | Description |
| --- | --- | --- | --- |
| POST | /api/auth/signup | No | Register a new user |
| POST | /api/auth/login | No | Log in and create a session |
| POST | /api/auth/logout | Yes | Invalidate the current session |
| GET | /api/auth/me | Yes | Get the current user |

### Battleship Endpoints

| Method | Endpoint | Authentication | Description |
| --- | --- | --- | --- |
| GET | /api/games | Yes | List waiting games and the user's games |
| GET | /api/games/finished | No | List completed games |
| POST | /api/games | Yes | Create a new game |
| GET | /api/games/:id | Conditional | Retrieve game details |
| POST | /api/games/:id/players | Yes | Join a waiting game |
| POST | /api/games/:id/shots | Yes | Fire a shot at the opponent |

Completed games can be viewed without authentication.

Unfinished games require authentication. Active games can only be
viewed by their participants.

## Request Examples

### Register a User

POST /api/auth/signup

```json
{
  "email": "player@example.com",
  "password": "ExamplePassword123!"
}
```

Successful response: HTTP 201 Created.

### Log In

POST /api/auth/login

```json
{
  "email": "player@example.com",
  "password": "ExamplePassword123!"
}
```

Successful response: HTTP 200 OK.

The response contains a session token, expiration date, and user information.

### Get Current User

GET /api/auth/me

Include the Authorization header with a valid session token.

Successful response: HTTP 200 OK.

### Create a Game

POST /api/games

Include the Authorization header.

No request body is required.

Successful response: HTTP 201 Created.

The server creates two randomly generated boards and initializes
the game with a waiting status.

### Join a Game

POST /api/games/:id/players

Include the Authorization header.

No request body is required.

Successful response: HTTP 201 Created.

The game becomes active after the second player joins.

### Fire a Shot

POST /api/games/:id/shots

Include the Authorization header and a JSON request body:

```json
{
  "x": 3,
  "y": 5
}
```

Both coordinates must be integers between 0 and 9.

Successful response: HTTP 201 Created.

The response contains the shot result and updated game state.

## Battleship Game Rules

- Each player has a 10 by 10 board.
- Ships are placed randomly by the server.
- A game supports two players.
- The game creator takes the first turn.
- Players alternate turns when firing shots.
- A player cannot fire outside their turn.
- Repeated shots are not allowed.
- Shots are recorded as hits or misses.
- A ship is sunk when all its cells have been hit.
- The game ends when all opponent ship cells have been hit.
- The winning player's ID is stored in the game state.

During an unfinished game, players can see their own ships,
previous shots, and the opponent's sunk ships.

After the game ends, both boards become visible to spectators.

## Game Status

The server supports three game states:

| Status | Description |
| --- | --- |
| waiting | Waiting for a second player |
| active | Two players are playing |
| finished | The game has ended |

## Database Structure

MongoDB stores information in three collections:

### users

- Email address
- Password hash
- Account creation date

### sessions

- Session token hash
- User ID
- Creation date
- Expiration date

### games

- Players
- Boards
- Game status
- Current turn
- Winner
- Version
- Creation date
- Last update date

Game state is stored on the server and remains available after
a browser refresh.

## Core Library

The API uses the published npm package:

@hhhhhbtx/arcade-core

The Battleship implementation uses the following exported functions:

- createRandomBoard
- isValidShot
- updateBoard
- isGameComplete

These functions provide board generation, shot validation,
board updates, and game completion detection.

## Security

The application implements the following security measures:

- Password hashing with bcrypt.
- Cryptographically generated session tokens.
- SHA-256 hashing of stored session tokens.
- Session expiration and invalidation.
- Input validation using Zod.
- Authentication middleware for protected endpoints.
- Player membership and turn validation.
- Server-side game state management.
- Hidden opponent ship locations during active games.
- Version-based database updates to prevent conflicting game actions.
- Environment variables for database credentials.
- HTTP-only session cookies in the SvelteKit frontend.

## HTTP Status Codes

| Status | Description |
| --- | --- |
| 200 | Successful request |
| 201 | Resource created or game action accepted |
| 400 | Invalid request or coordinates |
| 401 | Missing or invalid authentication |
| 403 | Access forbidden |
| 404 | Resource not found |
| 409 | Conflicting request or invalid game action |
| 500 | Internal server error |

## Deployment

The backend and frontend are deployed as separate Render web services.

MongoDB Atlas provides persistent database storage.

Backend build command:

```bash
npm ci
```

Backend start command:

```bash
node src/index.js
```

## Additional Features

The frontend periodically requests updated game state so players
can see their opponent's actions without manually refreshing the page.

Completed games are available in a public spectator mode.

## Author

Hang Liu

CS5610 Web Development

Northeastern University
# Project 4 integration draft

Game: Liar's Dice. Challenge: Canvas and Animation. Extra credit attempted: high scores.

Copy the three directories into your existing Project4 directories, preserving .git and .env. In arcade and hhhhhbtx-arcade-api run npm install (frontend lockfile needs updating). In API .env retain MONGODB_URI and add SOCKET_SECRET (generate a random 32-byte hex secret using node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"). Start API with npm start and frontend with npm run dev. Open /games/liarsdice after signing in. Create a room and share its link with two other distinct accounts in separate browser profiles. Start, bid, challenge, advance rounds and reconnect. For Render use separate Node services; frontend build npm install && npm run build, start node build; API build npm install, start npm start. Set API_URL, PUBLIC_WS_URL (wss://API_HOST/ws/dice), ORIGIN (frontend HTTPS origin), and API FRONTEND_URL, MONGODB_URI, SOCKET_SECRET. Do not commit secrets.

Protocol: JSON {type,payload}. Client auth {ticket}, create {}, join {id}, start {}, bid {quantity,face}, challenge {}, next {}. Server ready {}, state (personalized snapshot), error {message}. Tickets expire in 30 seconds and are single-use. Rooms live in memory. Disconnected players forfeit after 30 seconds; completed results are written to MongoDB. Bids compare quantity then face; ones are wild. Canvas uses requestAnimationFrame for dice rotation, bid progress and challenge bounce; incoming snapshots cancel the previous frame; reduced motion draws the final frame immediately. HTML controls and text remain available.

Not verified: dependency installation, Svelte build, browser integration, Render deployment, Lighthouse, three-account demo. Late join returns a socket error rather than HTTP 409. Spectator and chat not implemented. Review and test before submitting. Writeup must describe actual experience, time, AI use and observed bugs; do not invent these.
