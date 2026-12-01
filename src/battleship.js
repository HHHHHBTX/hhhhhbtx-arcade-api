
import { Hono } from 'hono';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { getDB } from './db.js';
import { requireAuth } from './auth.js';

import {
  createRandomBoard,
  isValidShot,
  updateBoard,
  isGameComplete
} from '@hhhhhbtx/arcade-core';

const games = new Hono();

const shotSchema = z.object({
  x: z.number().int().min(0).max(9),
  y: z.number().int().min(0).max(9)
});

function collection() {
  return getDB().collection('games');
}

function summary(game) {
  return {
    id: game._id.toString(),
    players: game.players,
    status: game.status,
    turn: game.turn,
    winner: game.winner,
    createdAt: game.createdAt,
    updatedAt: game.updatedAt
  };
}

function sunkShips(board) {
  return board.ships.filter(ship =>
    ship.cells.every(cell =>
      board.shots.some(shot =>
        shot.hit &&
        shot.x === cell.x &&
        shot.y === cell.y
      )
    )
  );
}

function visibleBoard(board, reveal) {
  return {
    size: board.size,
    shots: board.shots,
    ships: reveal ? board.ships : sunkShips(board),
    sunkShips: sunkShips(board)
  };
}

function gameView(game, userId) {
  const playerIndex = game.players.findIndex(
    player => player.id === userId
  );

  return {
    ...summary(game),
    playerIndex,
    boards: game.boards.map((board, index) =>
      visibleBoard(
        board,
        index === playerIndex ||
        game.status === 'finished'
      )
    )
  };
}

async function findGame(id) {
  if (!/^[a-fA-F0-9]{24}$/.test(id)) {
    return null;
  }

  return collection().findOne({
    _id: new ObjectId(id)
  });
}

// Public list of completed games
games.get('/finished', async (c) => {
  const results = await collection()
    .find({ status: 'finished' })
    .sort({ updatedAt: -1 })
    .toArray();

  return c.json({
    games: results.map(summary)
  }, 200);
});

// List available games and the user's games
games.get('/', requireAuth, async (c) => {
  const user = c.get('user');

  const results = await collection().find({
    $or: [
      { status: 'waiting' },
      { 'players.id': user.id }
    ]
  }).sort({ createdAt: -1 }).toArray();

  return c.json({
    games: results.map(summary)
  }, 200);
});

// Create a new game
games.post('/', requireAuth, async (c) => {
  const user = c.get('user');

  const game = {
    players: [user],
    boards: [
      createRandomBoard(),
      createRandomBoard()
    ],
    status: 'waiting',
    turn: user.id,
    winner: null,
    version: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const result = await collection().insertOne(game);

  return c.json(
    gameView({
      ...game,
      _id: result.insertedId
    }, user.id),
    201
  );
});

// Get a game
games.get('/:id', async (c) => {
  const game = await findGame(c.req.param('id'));

  if (!game) {
    return c.json({ error: 'Game not found' }, 404);
  }

  // Completed games can be viewed without authentication
  if (game.status === 'finished') {
    return c.json(gameView(game, null), 200);
  }

  // Unfinished games require authentication
  return requireAuth(c, async () => {
    const user = c.get('user');

    const isPlayer = game.players.some(
      player => player.id === user.id
    );

    if (!isPlayer && game.status !== 'waiting') {
      return c.json({ error: 'Forbidden' }, 403);
    }

    return c.json(gameView(game, user.id), 200);
  });
});

// Join a waiting game
games.post('/:id/players', requireAuth, async (c) => {
  const user = c.get('user');
  const game = await findGame(c.req.param('id'));

  if (!game) {
    return c.json({ error: 'Game not found' }, 404);
  }

  if (game.players.some(player => player.id === user.id)) {
    return c.json({ error: 'Already joined' }, 409);
  }

  if (game.status !== 'waiting' || game.players.length !== 1) {
    return c.json({ error: 'Game is not available' }, 409);
  }

  const updated = await collection().findOneAndUpdate(
    {
      _id: game._id,
      status: 'waiting',
      version: game.version
    },
    {
      $push: { players: user },
      $set: {
        status: 'active',
        updatedAt: new Date()
      },
      $inc: { version: 1 }
    },
    {
      returnDocument: 'after'
    }
  );

  if (!updated) {
    return c.json({ error: 'Game has changed' }, 409);
  }

  return c.json(gameView(updated, user.id), 201);
});

// Fire at the opponent's board
games.post('/:id/shots', requireAuth, async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = shotSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid coordinates' }, 400);
  }

  const { x, y } = parsed.data;
  const game = await findGame(c.req.param('id'));

  if (!game) {
    return c.json({ error: 'Game not found' }, 404);
  }

  const playerIndex = game.players.findIndex(
    player => player.id === user.id
  );

  if (playerIndex === -1) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  if (game.status !== 'active') {
    return c.json({ error: 'Game is not active' }, 409);
  }

  if (game.turn !== user.id) {
    return c.json({ error: 'Not your turn' }, 409);
  }

  const opponentIndex = 1 - playerIndex;
  const opponent = game.players[opponentIndex];
  const board = game.boards[opponentIndex];

  if (!isValidShot(board, x, y)) {
    return c.json({ error: 'Invalid or repeated shot' }, 409);
  }

  const newBoard = updateBoard(board, x, y);
  const boards = [...game.boards];

  boards[opponentIndex] = newBoard;

  const finished = isGameComplete(newBoard);

  const updated = await collection().findOneAndUpdate(
    {
      _id: game._id,
      version: game.version,
      status: 'active',
      turn: user.id
    },
    {
      $set: {
        boards,
        status: finished ? 'finished' : 'active',
        winner: finished ? user.id : null,
        turn: finished ? null : opponent.id,
        updatedAt: new Date()
      },
      $inc: { version: 1 }
    },
    {
      returnDocument: 'after'
    }
  );

  if (!updated) {
    return c.json({ error: 'Game has changed' }, 409);
  }

  return c.json({
    shot: newBoard.shots.at(-1),
    game: gameView(updated, user.id)
  }, 201);
});

export default games;
