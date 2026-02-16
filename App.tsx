
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { User, Team, PlayerRecord, UserRole, Transfer, Season, Competition, Title, Game, SeasonPlayer, SeasonHistory } from './types';
import { INITIAL_TEAMS, INITIAL_PLAYERS, INITIAL_USERS, INITIAL_TRANSFERS } from './constants';
import { supabase } from './lib/supabase';
import Layout from './components/Layout';
import AuthView from './components/AuthView';
import HomeView from './components/HomeView';
import TeamDetailView from './components/TeamDetailView';
import SeasonDetailView from './components/SeasonDetailView';
import MuseumView from './components/MuseumView';
import CalculatorView from './components/CalculatorView';
import TransferHistoryView from './components/TransferHistoryView';
import AdminView from './components/AdminView';
import ProfileView from './components/ProfileView';

const App: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('home');
  
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [lastSync, setLastSync] = useState<Date>(new Date());
  
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);

  const fetchUsersOnly = useCallback(async () => {
    try {
      const { data } = await supabase.from('users').select('*');
      if (data) {
        setUsers(data);
        setLastSync(new Date());
      }
    } catch (e) {
      console.error('Erro ao sincronizar utilizadores:', e);
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const fetchTable = async (table: string, fallback: any[]) => {
        try {
          const { data, error } = await supabase.from(table).select('*');
          if (error || !data || data.length === 0) return fallback;
          return data;
        } catch (e) {
          return fallback;
        }
      };

      const [uData, tData, pData, trData] = await Promise.all([
        fetchTable('users', INITIAL_USERS),
        fetchTable('teams', INITIAL_TEAMS),
        fetchTable('players', INITIAL_PLAYERS),
        fetchTable('transfers', INITIAL_TRANSFERS)
      ]);

      setUsers(uData);
      setTeams(tData);
      setPlayers(pData);
      setTransfers(trData);
      setLastSync(new Date());

      const savedUser = localStorage.getItem('fr_user_session');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        const found = uData.find((u: any) => u.id === parsed.id);
        if (found) setCurrentUser(found);
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Heartbeat Presence System + Global Sync (Frequência aumentada para 15s)
  useEffect(() => {
    if (currentUser) {
      const updatePresence = async () => {
        const now = new Date().toISOString();
        await supabase.from('users').update({ lastOnline: now }).eq('id', currentUser.id);
        await fetchUsersOnly();
      };

      updatePresence();
      const interval = setInterval(updatePresence, 15000); 
      return () => clearInterval(interval);
    }
  }, [currentUser?.id, fetchUsersOnly]);

  const handleUpdateSeasonPlayer = async (teamId: string, seasonId: string, playerId: string, updates: Partial<SeasonPlayer>) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        const updatedPlantel = s.plantel.map(p => {
          if (p.playerId === playerId) {
            return { ...p, ...updates };
          }
          return p;
        });
        return { ...s, plantel: updatedPlantel };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
       setTeams(prev => prev.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
       
       if (updates.currentLevel !== undefined) {
         await supabase.from('players').update({ currentLevel: updates.currentLevel }).eq('id', playerId);
         setPlayers(prev => prev.map(p => p.id === playerId ? { ...p, currentLevel: updates.currentLevel! } : p));
       }
    }
  };

  const handleUpdateGamePerformance = async (teamId: string, seasonId: string, gameId: string, playerId: string, possession: number) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        const updatedGames = s.games.map(g => {
          if (g.id === gameId) {
            const existingPerfIdx = g.performances.findIndex(p => p.playerId === playerId);
            const newPerfs = [...g.performances];
            if (existingPerfIdx > -1) {
              newPerfs[existingPerfIdx] = { ...newPerfs[existingPerfIdx], possession };
            } else {
              const playerRecord = players.find(p => p.id === playerId);
              newPerfs.push({ playerId, level: playerRecord?.currentLevel || 0, possession });
            }
            return { ...g, performances: newPerfs };
          }
          return g;
        });
        return { ...s, games: updatedGames };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleTransferPlayer = async (playerId: string, teamId: string, seasonId: string, targetTeamId: string | null) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;

    const season = team.seasons.find(s => s.id === seasonId);
    if (!season) return;

    const seasonPlayer = season.plantel.find(p => p.playerId === playerId);
    if (!seasonPlayer) return;

    const playerRecord = players.find(p => p.id === playerId);
    if (!playerRecord) return;

    const playerGames = season.games.filter(g => g.performances.some(perf => perf.playerId === playerId));
    const mvpCount = season.games.filter(g => g.mvp === seasonPlayer.pseudo).length;
    const jrCount = season.games.filter(g => g.jr === seasonPlayer.pseudo).length;
    
    let weightedSum = 0;
    playerGames.forEach(g => {
      const perf = g.performances.find(p => p.playerId === playerId);
      if (perf && perf.level > 0) {
        weightedSum += (perf.possession / perf.level) * 100;
      }
    });
    const avgWeighted = playerGames.length > 0 ? Math.round(weightedSum / playerGames.length) : 0;
    
    const historyEntry: SeasonHistory = {
      seasonName: `${season.name} (${team.name}) - ${targetTeamId ? 'Transferido' : 'Dispensado'}`,
      stats: {
        mvpCount,
        jrCount,
        totalPossession: avgWeighted,
        gamesPlayed: playerGames.length,
        levelsGained: seasonPlayer.currentLevel - seasonPlayer.initialLevel
      }
    };

    const updatedHistory = [historyEntry, ...(playerRecord.history || [])];
    await supabase.from('players').update({ history: updatedHistory }).eq('id', playerId);

    const updatedSourceSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        return { ...s, plantel: s.plantel.filter(p => p.playerId !== playerId) };
      }
      return s;
    });
    await supabase.from('teams').update({ seasons: updatedSourceSeasons }).eq('id', teamId);

    let updatedTargetSeasons = null;
    if (targetTeamId) {
      const targetTeam = teams.find(t => t.id === targetTeamId);
      if (targetTeam) {
        let targetSeasonIndex = targetTeam.seasons.findIndex(s => s.name === season.name);
        if (targetSeasonIndex === -1 && targetTeam.seasons.length > 0) {
          targetSeasonIndex = targetTeam.seasons.length - 1;
        }

        if (targetSeasonIndex !== -1) {
          const targetSeason = targetTeam.seasons[targetSeasonIndex];
          if (!targetSeason.plantel.some(p => p.playerId === playerId)) {
             const newPlayerEntry: SeasonPlayer = {
                playerId: playerId,
                pseudo: seasonPlayer.pseudo,
                initialLevel: seasonPlayer.currentLevel,
                currentLevel: seasonPlayer.currentLevel
             };

             updatedTargetSeasons = [...targetTeam.seasons];
             updatedTargetSeasons[targetSeasonIndex] = {
                ...targetSeason,
                plantel: [...targetSeason.plantel, newPlayerEntry]
             };
             
             await supabase.from('teams').update({ seasons: updatedTargetSeasons }).eq('id', targetTeamId);
          }
        }
      }
    }

    const newTransfer: Transfer = {
      id: Math.random().toString(36).substr(2, 9),
      pseudo: seasonPlayer.pseudo,
      fromTeamId: teamId,
      toTeamId: targetTeamId,
      date: new Date().toISOString(),
      season: season.name
    };
    await supabase.from('transfers').insert(newTransfer);

    setTeams(prevTeams => prevTeams.map(t => {
      if (t.id === teamId) return { ...t, seasons: updatedSourceSeasons };
      if (targetTeamId && t.id === targetTeamId && updatedTargetSeasons) return { ...t, seasons: updatedTargetSeasons };
      return t;
    }));
    
    setPlayers(prevPlayers => prevPlayers.map(p => p.id === playerId ? { ...p, history: updatedHistory } : p));
    setTransfers([newTransfer, ...transfers]);
  };

  const handleDeleteTransfer = async (id: string) => {
    const { error } = await supabase.from('transfers').delete().eq('id', id);
    if (!error) {
      setTransfers(transfers.filter(t => t.id !== id));
    }
  };

  const handleAddTeam = async (name: string) => {
    const newTeam: Team = { id: Math.random().toString(36).substr(2, 9), name, seasons: [] };
    const { error } = await supabase.from('teams').insert(newTeam);
    if (!error) setTeams([...teams, newTeam]);
  };

  const handleDeleteTeam = async (id: string) => {
    const { error } = await supabase.from('teams').delete().eq('id', id);
    if (!error) setTeams(teams.filter(t => t.id !== id));
  };

  const handleAddSeason = async (teamId: string, name: string, copyFromSeasonId?: string) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;
    
    let initialPlantel: SeasonPlayer[] = [];
    if (copyFromSeasonId) {
      const sourceSeason = team.seasons.find(s => s.id === copyFromSeasonId);
      if (sourceSeason) {
        initialPlantel = sourceSeason.plantel.map(p => ({
          ...p,
          initialLevel: p.currentLevel
        }));
      }
    }

    const newSeason: Season = { 
      id: Math.random().toString(36).substr(2, 9), 
      name, 
      plantel: initialPlantel, 
      games: [], 
      titles: [] 
    };
    
    const updatedSeasons = [...team.seasons, newSeason];
    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) setTeams(teams.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
  };

  const handleDeleteSeason = async (teamId: string, seasonId: string) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;
    const updatedSeasons = team.seasons.filter(s => s.id !== seasonId);
    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) setTeams(teams.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
  };

  const handleAddGame = async (teamId: string, seasonId: string, gameData: Partial<Game>) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return false;

    const newGame: Game = {
      id: Math.random().toString(36).substr(2, 9),
      name: gameData.name || 'Jogo Sem Nome',
      date: gameData.date || new Date().toISOString().split('T')[0],
      result: gameData.result || '0-0',
      mvp: gameData.mvp || '',
      jr: gameData.jr || '',
      tag: gameData.tag || Competition.CAMPEONATO,
      performances: gameData.performances || []
    };

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        return { ...s, games: [newGame, ...s.games] };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleEditGame = async (teamId: string, seasonId: string, gameId: string, updatedData: Partial<Game>) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return false;

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        const updatedGames = s.games.map(g => {
          if (g.id === gameId) {
            return { ...g, ...updatedData };
          }
          return g;
        });
        return { ...s, games: updatedGames };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleDeleteGame = async (teamId: string, seasonId: string, gameId: string) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return false;

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        return { ...s, games: s.games.filter(g => g.id !== gameId) };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleAddTitle = async (teamId: string, seasonId: string, titleData: { competition: Competition, rank: 1 | 2 | 3 }) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return false;

    const newTitle: Title = {
      id: Math.random().toString(36).substr(2, 9),
      competition: titleData.competition,
      rank: titleData.rank
    };

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        return { ...s, titles: [...s.titles, newTitle] };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(teams.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleEditTitle = async (teamId: string, seasonId: string, titleId: string, titleData: { competition: Competition, rank: 1 | 2 | 3 }) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return false;

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        return { 
          ...s, 
          titles: s.titles.map(t => t.id === titleId ? { ...t, ...titleData } : t) 
        };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(teams.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleDeleteTitle = async (teamId: string, seasonId: string, titleId: string) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return false;

    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        return { ...s, titles: s.titles.filter(t => t.id !== titleId) };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) {
      setTeams(teams.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
      return true;
    }
    return false;
  };

  const handleAddPlayerToSeason = async (teamId: string, seasonId: string, player: PlayerRecord) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;
    
    const updatedSeasons = team.seasons.map(s => {
      if (s.id === seasonId) {
        if (s.plantel.some(p => p.playerId === player.id)) return s;
        const newMember: SeasonPlayer = {
          playerId: player.id,
          pseudo: player.pseudo,
          initialLevel: player.currentLevel,
          currentLevel: player.currentLevel
        };
        return { ...s, plantel: [...s.plantel, newMember] };
      }
      return s;
    });

    const { error } = await supabase.from('teams').update({ seasons: updatedSeasons }).eq('id', teamId);
    if (!error) setTeams(teams.map(t => t.id === teamId ? { ...t, seasons: updatedSeasons } : t));
  };

  const handleAddPlayer = async (pseudo: string, level: number, entrySeason: string) => {
    const newPlayer: PlayerRecord = { 
      id: Math.random().toString(36).substr(2, 9), 
      pseudo, 
      currentLevel: level, 
      entrySeason,
      history: [] 
    };
    const { error } = await supabase.from('players').insert(newPlayer);
    if (!error) setPlayers([...players, newPlayer]);
  };

  const handleDeletePlayer = async (id: string) => {
    const { error } = await supabase.from('players').delete().eq('id', id);
    if (!error) setPlayers(players.filter(p => p.id !== id));
  };
  
  const handleUpdatePlayer = async (id: string, updates: Partial<PlayerRecord>) => {
    const { error } = await supabase.from('players').update(updates).eq('id', id);
    if (!error) {
      setPlayers(prevPlayers => prevPlayers.map(p => p.id === id ? { ...p, ...updates } : p));
    }
  };

  const handleDeletePlayerHistory = async (playerId: string, historyItem: any) => {
    if (historyItem.source === 'static') {
      const player = players.find(p => p.id === playerId);
      if (!player || !player.history) return;

      const updatedHistory = [...player.history];
      updatedHistory.splice(historyItem.index, 1);

      const { error } = await supabase.from('players').update({ history: updatedHistory }).eq('id', playerId);
      if (!error) {
        setPlayers(prevPlayers => prevPlayers.map(p => p.id === playerId ? { ...p, history: updatedHistory } : p));
      }
    } else {
      alert("Para remover uma época em curso, remova o jogador diretamente na gestão da Equipa.");
    }
  };

  const handleUpdateUserRole = async (id: string, role: UserRole) => {
    const { error } = await supabase.from('users').update({ role }).eq('id', id);
    if (!error) setUsers(users.map(u => u.id === id ? { ...u, role } : u));
  };

  const handleDeleteUser = async (id: string) => {
    const { error } = await supabase.from('users').delete().eq('id', id);
    if (!error) setUsers(users.filter(u => u.id !== id));
  };

  const handleUpdateUser = async (updated: User) => {
    const { error } = await supabase.from('users').update({
      password: updated.password,
      frNames: updated.frNames,
      email: updated.email
    }).eq('id', updated.id);

    if (!error) {
      setUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
      setCurrentUser(updated);
      alert("Perfil atualizado!");
    }
  };

  const handleRestoreBackup = async (data: any) => {
    setLoading(true);
    try {
      if (!data.users || !data.teams || !data.players || !data.transfers) {
         throw new Error("Formato de backup inválido.");
      }

      await supabase.from('transfers').delete().neq('id', '0');
      await supabase.from('players').delete().neq('id', '0');
      await supabase.from('teams').delete().neq('id', '0');
      await supabase.from('users').delete().neq('id', '0');

      if (data.users.length > 0) await supabase.from('users').insert(data.users);
      if (data.teams.length > 0) await supabase.from('teams').insert(data.teams);
      if (data.players.length > 0) await supabase.from('players').insert(data.players);
      if (data.transfers.length > 0) await supabase.from('transfers').insert(data.transfers);

      setUsers(data.users);
      setTeams(data.teams);
      setPlayers(data.players);
      setTransfers(data.transfers);

      alert("Backup restaurado com sucesso! A base de dados foi atualizada.");
    } catch (err) {
      console.error(err);
      alert("Erro crítico ao restaurar backup. Verifica o ficheiro.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (identifier: string, password: string) => {
    const user = users.find(u => (u.username.toLowerCase() === identifier.toLowerCase() || u.email.toLowerCase() === identifier.toLowerCase()) && u.password === password);
    if (user) { 
      const now = new Date().toISOString();
      await supabase.from('users').update({ lastOnline: now }).eq('id', user.id);
      const updatedUser = { ...user, lastOnline: now };
      setCurrentUser(updatedUser); 
      setActiveTab('home'); 
      localStorage.setItem('fr_user_session', JSON.stringify(updatedUser));
      await fetchUsersOnly();
    } else { 
      alert("Credenciais inválidas!"); 
    }
  };

  const handleRegister = async (username: string, email: string, password: string, frNames: string[]) => {
    const exists = users.some(u => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === email.toLowerCase());
    if (exists) { alert("Utilizador já existe!"); return; }
    const now = new Date().toISOString();
    const newUser: User = { id: Math.random().toString(36).substr(2, 9), username, email, password, role: UserRole.PLAYER, frNames, lastOnline: now };
    const { error } = await supabase.from('users').insert(newUser);
    if (!error) { 
      setUsers([...users, newUser]); 
      setCurrentUser(newUser); 
      setActiveTab('home'); 
      localStorage.setItem('fr_user_session', JSON.stringify(newUser));
      await fetchUsersOnly();
    }
  };

  const visibleTeams = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.CAPTAIN) return teams;
    const userNamesNormalized = currentUser.frNames.map(n => n.toLowerCase().trim());
    return teams.filter(team => 
      team.seasons.some(season => 
        season.plantel.some(sp => 
          userNamesNormalized.includes(sp.pseudo.toLowerCase().trim())
        )
      )
    );
  }, [currentUser, teams]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center z-[5000]">
        <div className="w-16 h-16 border-4 border-gold-dark border-t-gold rounded-full animate-spin mb-6"></div>
        <h2 className="text-gold font-heading font-black text-xl tracking-widest uppercase">Chaves SJ</h2>
      </div>
    );
  }

  const renderContent = () => {
    if (!currentUser) return <AuthView onLogin={handleLogin} onRegister={handleRegister} />;
    
    if (selectedTeamId && selectedSeasonId) {
      const team = teams.find(t => t.id === selectedTeamId);
      const season = team?.seasons.find(s => s.id === selectedSeasonId);
      if (!team || !season) { setSelectedTeamId(null); setSelectedSeasonId(null); return null; }
      return (
        <SeasonDetailView 
          team={team} 
          season={season} 
          onBack={() => setSelectedSeasonId(null)} 
          currentUser={currentUser} 
          onAddGame={(gameData) => handleAddGame(team.id, season.id, gameData)} 
          onEditGame={(gameId, gameData) => handleEditGame(team.id, season.id, gameId, gameData)}
          onDeleteGame={(gameId) => handleDeleteGame(team.id, season.id, gameId)}
          onAddTitle={(titleData) => handleAddTitle(team.id, season.id, titleData)} 
          onEditTitle={(titleId, titleData) => handleEditTitle(team.id, season.id, titleId, titleData)}
          onDeleteTitle={(titleId) => handleDeleteTitle(team.id, season.id, titleId)}
          onTransferPlayer={(pId, targetId) => handleTransferPlayer(pId, team.id, season.id, targetId)} 
          onAddPlayerToSeason={(p) => handleAddPlayerToSeason(team.id, season.id, p)}
          onUpdateSeasonPlayer={(pId, updates) => handleUpdateSeasonPlayer(team.id, season.id, pId, updates)}
          allPlayers={players}
          teams={teams} 
        />
      );
    }
    
    if (selectedTeamId) {
      const team = teams.find(t => t.id === selectedTeamId);
      if (!team) { setSelectedTeamId(null); return null; }
      return <TeamDetailView team={team} onBack={() => setSelectedTeamId(null)} onSelectSeason={(sId) => setSelectedSeasonId(sId)} onAddSeason={handleAddSeason} onDeleteSeason={(sId) => handleDeleteSeason(team.id, sId)} currentUser={currentUser} />;
    }

    switch (activeTab) {
      case 'home': return <HomeView teams={visibleTeams} onSelectTeam={setSelectedTeamId} onAddTeam={handleAddTeam} onDeleteTeam={handleDeleteTeam} currentUser={currentUser} />;
      case 'museum': return <MuseumView players={players} teams={teams} />;
      case 'calculators': return <CalculatorView teams={teams} currentUser={currentUser} onUpdatePerformance={handleUpdateGamePerformance} />;
      case 'transfers': return <TransferHistoryView transfers={transfers} teams={teams} onDeleteTransfer={handleDeleteTransfer} currentUser={currentUser} />;
      case 'admin': return <AdminView users={users} players={players} teams={teams} transfers={transfers} currentUser={currentUser} onAddPlayer={handleAddPlayer} onDeletePlayer={handleDeletePlayer} onUpdatePlayer={handleUpdatePlayer} onUpdateUserRole={handleUpdateUserRole} onDeleteUser={handleDeleteUser} onRestoreBackup={handleRestoreBackup} onDeletePlayerHistory={handleDeletePlayerHistory} onRefreshUsers={fetchUsersOnly} lastSync={lastSync} />;
      case 'profile': return <ProfileView user={currentUser} onUpdateUser={handleUpdateUser} />;
      default: return <HomeView teams={visibleTeams} onSelectTeam={setSelectedTeamId} onAddTeam={handleAddTeam} onDeleteTeam={handleDeleteTeam} currentUser={currentUser} />;
    }
  };

  return (
    <Layout 
      activeTab={activeTab} 
      setActiveTab={(tab) => {
        setActiveTab(tab);
        setSelectedTeamId(null);
        setSelectedSeasonId(null);
      }} 
      currentUser={currentUser} 
      onLogout={() => {
        setCurrentUser(null);
        localStorage.removeItem('fr_user_session');
      }}
    >
      {renderContent()}
    </Layout>
  );
};

export default App;
