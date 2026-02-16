
export enum UserRole {
  ADMIN = 'ADMIN',
  CAPTAIN = 'CAPTAIN',
  PLAYER = 'PLAYER'
}

export enum Competition {
  CAMPEONATO = 'Campeonato',
  CHAMPIONS = 'Liga dos Campeões',
  TACA_PORTUGAL = 'Taça de Portugal',
  TACA_CONTINENTAL = 'Taça Continental',
  SUPERTACA = 'Supertaça'
}

export interface PlayerStats {
  mvpCount: number;
  jrCount: number;
  totalPossession: number;
  gamesPlayed: number;
  levelsGained: number;
  realPossessionSum?: number; // Posse total real (soma das partes)
}

export interface SeasonHistory {
  seasonName: string;
  stats: PlayerStats;
}

export interface PlayerRecord {
  id: string;
  pseudo: string;
  currentLevel: number;
  entrySeason?: string; // Época em que ingressou
  notes?: string; // Notas do Admin/Capitão
  history: SeasonHistory[];
}

export interface SeasonPlayer {
  playerId: string;
  pseudo: string;
  initialLevel: number;
  currentLevel: number;
}

export interface GamePerformance {
  playerId: string;
  level: number;
  possession: number;
}

export interface Game {
  id: string;
  name: string;
  date: string;
  result: string;
  mvp: string;
  jr: string;
  tag: Competition;
  performances: GamePerformance[];
}

export interface Title {
  id: string;
  competition: Competition;
  rank: 1 | 2 | 3;
}

export interface Season {
  id: string;
  name: string;
  plantel: SeasonPlayer[];
  games: Game[];
  titles: Title[];
}

export interface Team {
  id: string;
  name: string;
  seasons: Season[];
}

export interface User {
  id: string;
  username: string;
  email: string;
  password?: string;
  role: UserRole;
  frNames: string[]; // Football Rivals pseudonyms linked to this account
  lastOnline?: string; // ISO Timestamp da última atividade
}

export interface Transfer {
  id: string;
  pseudo: string;
  fromTeamId: string | null;
  toTeamId: string | null;
  date: string;
  season?: string; // Época em que ocorreu a transferência
}
