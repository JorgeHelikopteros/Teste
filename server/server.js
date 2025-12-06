const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;

// Configurar caminhos
const publicPath = path.join(__dirname, '..', 'public');
console.log('📁 Pasta pública:', publicPath);

app.use(express.static(publicPath));

// Rota principal
app.get('/', (req, res) => {
    res.sendFile(path.join(publicPath, 'index.html'));
});

// Rota para teste
app.get('/test', (req, res) => {
    res.json({ 
        status: 'online', 
        games: Array.from(games.keys()),
        timestamp: new Date().toISOString() 
    });
});

// Armazenamento de jogos
const games = new Map(); // gameId -> game object
const players = new Map(); // socketId -> gameId

// Gerar ID do jogo
function generateGameId() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// Verificar vencedor
function checkWinner(board) {
    const winningCombinations = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8], // linhas
        [0, 3, 6], [1, 4, 7], [2, 5, 8], // colunas
        [0, 4, 8], [2, 4, 6]             // diagonais
    ];

    for (const combination of winningCombinations) {
        const [a, b, c] = combination;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a]; // Retorna 'X' ou 'O'
        }
    }
    return null;
}

// Socket.io events
io.on('connection', (socket) => {
    console.log(`🔗 Novo cliente conectado: ${socket.id}`);
    
    // Enviar confirmação de conexão
    socket.emit('connected', { 
        socketId: socket.id,
        message: 'Conectado ao servidor'
    });

    // 1. CRIAR NOVO JOGO
    socket.on('createGame', () => {
        console.log(`🎮 Recebido createGame de ${socket.id}`);
        
        const gameId = generateGameId();
        
        const game = {
            id: gameId,
            players: [socket.id],
            board: Array(9).fill(''),
            currentPlayer: socket.id,
            symbols: { [socket.id]: 'X' },
            status: 'waiting',
            movesCount: 0,
            createdAt: Date.now(),
            playerNames: { [socket.id]: 'Jogador 1' }
        };
        
        games.set(gameId, game);
        players.set(socket.id, gameId);
        socket.join(gameId);
        
        console.log(`✅ Jogo criado: ${gameId}`);
        console.log(`   Criador: ${socket.id}`);
        console.log(`   Total de jogos ativos: ${games.size}`);
        
        // Enviar resposta para o criador
        socket.emit('gameCreated', {
            gameId: gameId,
            playerSymbol: 'X',
            playerId: socket.id
        });
    });

    // 2. ENTRAR EM JOGO EXISTENTE
    socket.on('joinGame', (data) => {
        const gameId = (data.gameId || '').toUpperCase().trim();
        console.log(`🎮 Recebido joinGame: ${gameId} de ${socket.id}`);
        
        if (!gameId) {
            socket.emit('error', { message: 'Código do jogo não fornecido' });
            return;
        }
        
        const game = games.get(gameId);
        
        if (!game) {
            console.log(`❌ Jogo não encontrado: ${gameId}`);
            socket.emit('error', { message: 'Jogo não encontrado!' });
            return;
        }
        
        if (game.status !== 'waiting') {
            console.log(`❌ Jogo não está esperando: ${gameId}`);
            socket.emit('error', { message: 'Jogo já está em andamento!' });
            return;
        }
        
        if (game.players.length >= 2) {
            console.log(`❌ Jogo cheio: ${gameId}`);
            socket.emit('error', { message: 'Jogo já está cheio!' });
            return;
        }
        
        if (game.players.includes(socket.id)) {
            console.log(`❌ Jogador já está no jogo: ${socket.id}`);
            socket.emit('error', { message: 'Você já está neste jogo!' });
            return;
        }
        
        // ADICIONAR SEGUNDO JOGADOR
        game.players.push(socket.id);
        game.symbols[socket.id] = 'O';
        game.status = 'playing';
        game.playerNames[socket.id] = 'Jogador 2';
        
        players.set(socket.id, gameId);
        socket.join(gameId);
        
        console.log(`✅ Jogador ${socket.id} entrou no jogo ${gameId}`);
        console.log(`   Jogadores no jogo: ${game.players.join(', ')}`);
        
        // NOTIFICAR O CRIADOR DO JOGO
        const creatorSocketId = game.players[0];
        const creatorSocket = io.sockets.sockets.get(creatorSocketId);
        
        if (creatorSocket) {
            creatorSocket.emit('playerJoined', {
                gameId: gameId,
                opponentId: socket.id,
                playerSymbol: 'X'
            });
        }
        
        // NOTIFICAR O SEGUNDO JOGADOR
        socket.emit('gameJoined', {
            gameId: gameId,
            playerSymbol: 'O',
            opponentId: creatorSocketId
        });
        
        // INICIAR O JOGO PARA AMBOS
        io.to(gameId).emit('gameStarted', {
            gameId: gameId,
            board: game.board,
            currentPlayer: game.currentPlayer,
            players: game.players,
            symbols: game.symbols,
            playerNames: game.playerNames
        });
        
        console.log(`🚀 Jogo ${gameId} iniciado com 2 jogadores`);
    });

    // 3. FAZER JOGADA
    socket.on('makeMove', (data) => {
        const { gameId, position } = data;
        console.log(`🎯 Movimento recebido: jogo=${gameId}, pos=${position}, de=${socket.id}`);
        
        const game = games.get(gameId);
        
        if (!game) {
            socket.emit('error', { message: 'Jogo não encontrado' });
            return;
        }
        
        if (game.status !== 'playing') {
            socket.emit('error', { message: 'Jogo não está em andamento' });
            return;
        }
        
        if (!game.players.includes(socket.id)) {
            socket.emit('error', { message: 'Você não está neste jogo' });
            return;
        }
        
        if (game.currentPlayer !== socket.id) {
            socket.emit('error', { message: 'Não é sua vez de jogar!' });
            return;
        }
        
        if (position < 0 || position > 8) {
            socket.emit('error', { message: 'Posição inválida' });
            return;
        }
        
        if (game.board[position] !== '') {
            socket.emit('error', { message: 'Posição já ocupada!' });
            return;
        }
        
        // FAZER A JOGADA
        const symbol = game.symbols[socket.id];
        game.board[position] = symbol;
        game.movesCount++;
        
        // VERIFICAR VENCEDOR
        const winnerSymbol = checkWinner(game.board);
        let winnerId = null;
        
        if (winnerSymbol) {
            // Encontrar o jogador que tem este símbolo
            for (const [playerId, playerSymbol] of Object.entries(game.symbols)) {
                if (playerSymbol === winnerSymbol) {
                    winnerId = playerId;
                    break;
                }
            }
        }
        
        const isDraw = game.movesCount === 9 && !winnerSymbol;
        const gameOver = !!winnerSymbol || isDraw;
        
        // ALTERAR JOGADOR ATUAL
        game.currentPlayer = game.players.find(p => p !== socket.id);
        
        // ATUALIZAR STATUS SE O JOGO TERMINOU
        if (gameOver) {
            game.status = 'finished';
            game.winner = winnerId;
            
            // Remover jogo após 30 segundos
            setTimeout(() => {
                if (games.has(gameId)) {
                    game.players.forEach(playerId => {
                        players.delete(playerId);
                    });
                    games.delete(gameId);
                    console.log(`🗑️ Jogo ${gameId} removido após término`);
                }
            }, 30000);
        }
        
        // ENVIAR ATUALIZAÇÃO PARA TODOS NO JOGO
        io.to(gameId).emit('moveMade', {
            gameId: gameId,
            board: game.board,
            position: position,
            symbol: symbol,
            currentPlayer: game.currentPlayer,
            winner: winnerId,
            winnerSymbol: winnerSymbol,
            isDraw: isDraw,
            gameOver: gameOver
        });
        
        console.log(`✅ Movimento registrado: ${symbol} na posição ${position}`);
        console.log(`   Próximo jogador: ${game.currentPlayer}`);
        if (winnerId) {
            console.log(`   🏆 Vencedor: ${winnerId} (${winnerSymbol})`);
        } else if (isDraw) {
            console.log(`   🤝 Empate!`);
        }
    });

    // 4. SAIR DO JOGO
    socket.on('leaveGame', () => {
        const gameId = players.get(socket.id);
        
        if (gameId) {
            const game = games.get(gameId);
            
            if (game) {
                // Remover jogador do jogo
                game.players = game.players.filter(id => id !== socket.id);
                
                // Se ainda há outro jogador, notificá-lo
                if (game.players.length > 0) {
                    const opponentId = game.players[0];
                    io.to(opponentId).emit('opponentLeft', {
                        gameId: gameId
                    });
                } else {
                    // Se não há mais jogadores, remover o jogo
                    games.delete(gameId);
                }
                
                // Remover do mapeamento de jogadores
                players.delete(socket.id);
                socket.leave(gameId);
                
                console.log(`👋 Jogador ${socket.id} saiu do jogo ${gameId}`);
            }
        }
    });

    // 5. OBTER JOGOS DISPONÍVEIS
    socket.on('getAvailableGames', () => {
        const availableGames = [];
        
        games.forEach((game, gameId) => {
            if (game.status === 'waiting') {
                availableGames.push({
                    gameId: gameId,
                    createdAt: game.createdAt,
                    waitingTime: Math.floor((Date.now() - game.createdAt) / 1000)
                });
            }
        });
        
        socket.emit('availableGames', {
            games: availableGames,
            count: availableGames.length
        });
    });

    // 6. CHAT
    socket.on('sendMessage', (data) => {
        const { gameId, message } = data;
        const game = games.get(gameId);
        
        if (game && game.players.includes(socket.id)) {
            io.to(gameId).emit('receiveMessage', {
                playerId: socket.id,
                playerName: game.playerNames[socket.id] || 'Jogador',
                message: message,
                timestamp: Date.now()
            });
        }
    });

    // 7. DESCONEXÃO
    socket.on('disconnect', () => {
        console.log(`❌ Cliente desconectado: ${socket.id}`);
        
        const gameId = players.get(socket.id);
        if (gameId) {
            const game = games.get(gameId);
            
            if (game) {
                // Remover jogador do jogo
                game.players = game.players.filter(id => id !== socket.id);
                
                // Se ainda há outro jogador, notificá-lo
                if (game.players.length > 0) {
                    const opponentId = game.players[0];
                    io.to(opponentId).emit('opponentDisconnected', {
                        gameId: gameId
                    });
                } else {
                    // Se não há mais jogadores, remover o jogo
                    games.delete(gameId);
                }
                
                // Remover do mapeamento de jogadores
                players.delete(socket.id);
                
                console.log(`🗑️ Jogo ${gameId} atualizado após desconexão`);
                console.log(`   Jogadores restantes: ${game.players.length}`);
            }
        }
    });
});

// Limpar jogos antigos periodicamente
setInterval(() => {
    const now = Date.now();
    const maxAge = 30 * 60 * 1000; // 30 minutos
    
    games.forEach((game, gameId) => {
        if (now - game.createdAt > maxAge) {
            game.players.forEach(playerId => {
                players.delete(playerId);
            });
            games.delete(gameId);
            console.log(`🧹 Jogo ${gameId} removido por inatividade`);
        }
    });
}, 5 * 60 * 1000); // A cada 5 minutos

// Iniciar servidor
server.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log(`🚀 SERVIDOR INICIADO NA PORTA ${PORT}`);
    console.log(`🌐 ACESSE: http://localhost:${PORT}`);
    console.log(`📊 TESTE: http://localhost:${PORT}/test`);
    console.log('='.repeat(50));
});

// Exportar para testes
module.exports = { server, games, players };