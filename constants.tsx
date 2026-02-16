
import React from 'react';
import { UserRole, Competition, Team, PlayerRecord, User, Transfer } from './types';

export const INITIAL_TEAMS: Team[] = [
  {
    id: '1',
    name: 'Chaves SJ',
    seasons: [
      {
        id: 's1',
        name: 'Época 2024',
        plantel: [
          { playerId: 'p1', pseudo: 'Maciel', initialLevel: 1500, currentLevel: 1545 },
          { playerId: 'p2', pseudo: 'Silva', initialLevel: 1200, currentLevel: 1210 }
        ],
        games: [
          {
            id: 'g1',
            name: 'Benfica vs Sporting',
            date: '2024-05-10',
            result: '3-2',
            mvp: 'Maciel',
            jr: 'Silva',
            tag: Competition.CAMPEONATO,
            performances: [
              { playerId: 'p1', level: 1545, possession: 45.5 },
              { playerId: 'p2', level: 1210, possession: 12.3 }
            ]
          }
        ],
        titles: [{ id: 't1', competition: Competition.CAMPEONATO, rank: 1 }]
      }
    ]
  }
];

export const INITIAL_PLAYERS: PlayerRecord[] = [
  { id: 'p1', pseudo: 'Maciel', currentLevel: 1545, history: [] },
  { id: 'p2', pseudo: 'Silva', currentLevel: 1210, history: [] },
  { id: 'p3', pseudo: 'Ronaldo', currentLevel: 2100, history: [] }
];

// Added missing required 'email' property to each object in INITIAL_USERS
export const INITIAL_USERS: User[] = [
  { id: 'u1', username: 'admin', email: 'admin@example.com', role: UserRole.ADMIN, frNames: ['Maciel'] },
  { id: 'u2', username: 'captain1', email: 'captain1@example.com', role: UserRole.CAPTAIN, frNames: ['Silva'] },
  { id: 'u3', username: 'player1', email: 'player1@example.com', role: UserRole.PLAYER, frNames: ['Ronaldo'] }
];

export const INITIAL_TRANSFERS: Transfer[] = [
  { id: 'tr1', pseudo: 'Maciel', fromTeamId: null, toTeamId: '1', date: '2024-01-01' }
];
