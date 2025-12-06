// Gerenciador do Jogo da Velha
class TicTacToeGame {
    constructor() {
        this.socket = null;
        this.gameId = null;
        this.playerSymbol = null;
        this.currentPlayer = null;
        this.isMyTurn = false;
        this.players = [];
        
        this.initializeSocket();
        this.initializeEventListeners();
        this.showScreen('menuScreen');
    }
    
    initializeSocket() {
        // Conectar ao servidor Socket.io
        this.socket = io();
        
        // Configurar listeners do socket
        this.socket.on('connect', () => {
            this.updateConnectionStatus(true);
            this.showNotification('✅ Conectado ao servidor!', 'success');
        });
        
        this.socket.on('disconnect', () => {
            this.updateConnectionStatus(false);
            this.showNotification('❌ Desconectado do servidor', 'error');
        });
        
        this.socket.on('gameCreated', (data) => {
            this.gameId = data.gameId;
            this.playerSymbol = 'X';
            this.showGameScreen();
            this.showNotification(`🎮 Sala criada! Código: ${this.gameId}`, 'success');
            this.updateGameInfo();
        });
        
        this.socket.on('playerJoined', (data) => {
            this.showNotification('🎉 Oponente entrou na sala!', 'success');
            this.updateGameStatus('O jogo começou! Sua vez (X)');
        });
        
        this.socket.on('gameJoined', (data) => {
            this.gameId = data.gameId;
            this.playerSymbol = 'O';
            this.showGameScreen();
            this.showNotification('✅ Entrou na sala!', 'success');
            this.updateGameInfo();
        });
        
        this.socket.on('gameStart', (data) => {
            this.players = data.players;
            this.currentPlayer = data.currentPlayer;
            this.isMyTurn = this.socket.id === this.currentPlayer;
            
            this.initializeBoard(data.board);
            this.updateGameStatus(this.isMyTurn ? 'Sua vez!' : 'Vez do oponente...');
            this.updateOnlineCount();
        });
        
        this.socket.on('moveMade', (data) => {
            this.updateBoard(data);
            this.currentPlayer = data.currentPlayer;
            this.isMyTurn = this.socket.id === this.currentPlayer;
            
            if (data.gameOver) {
                if (data.winner === this.socket.id) {
                    this.showNotification('🎉 Você venceu! 🎉', 'success');
                    this.updateGameStatus('🎉 Vitória! 🎉');
                } else if (data.winner) {
                    this.showNotification('😔 Você perdeu!', 'error');
                    this.updateGameStatus('Você perdeu!');
                } else if (data.isDraw) {
                    this.showNotification('🤝 Empate!', 'info');
                    this.updateGameStatus('Empate!');
                }
                this.disableBoard();
            } else {
                this.updateGameStatus(this.isMyTurn ? 'Sua vez!' : 'Vez do oponente...');
                this.enableBoard(this.isMyTurn);
            }
        });
        
        this.socket.on('receiveMessage', (data) => {
            this.addMessage(data);
        });
        
        this.socket.on('opponentDisconnected', () => {
            this.showNotification('❌ Oponente desconectado!', 'error');
            this.updateGameStatus('Oponente desconectado. Aguardando...');
            this.disableBoard();
            
            setTimeout(() => {
                if (this.gameId) {
                    this.leaveGame();
                }
            }, 5000);
        });
        
        this.socket.on('opponentLeft', () => {
            this.showNotification('👋 Oponente saiu do jogo', 'info');
            this.leaveGame();
        });
        
        this.socket.on('availableGames', (games) => {
            this.updateGamesList(games);
        });
        
        this.socket.on('error', (message) => {
            this.showNotification(message, 'error');
        });
    }
    
    initializeEventListeners() {
        // Event listeners são configurados via onclick nos botões HTML
    }
    
    // Funções de navegação entre telas
    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        document.getElementById(screenId).classList.add('active');
    }
    
    showMainMenu() {
        this.showScreen('menuScreen');
    }
    
    showJoinScreen() {
        this.showScreen('joinScreen');
        document.getElementById('gameCodeInput').focus();
    }
    
    showPublicGames() {
        this.showScreen('publicGamesScreen');
        this.socket.emit('getAvailableGames');
    }
    
    showGameScreen() {
        this.showScreen('gameScreen');
    }
    
    // Funções do jogo
    createGame() {
        this.socket.emit('createGame');
    }
    
    joinGame() {
        const gameCode = document.getElementById('gameCodeInput').value;
        if (!gameCode || gameCode.length !== 6) {
            this.showNotification('Digite um código válido de 6 caracteres', 'error');
            return;
        }
        
        this.socket.emit('joinGame', { gameId: gameCode });
    }
    
    quickJoin() {
        this.socket.emit('getAvailableGames');
        this.showNotification('Buscando salas disponíveis...', 'info');
    }
    
    makeMove(position) {
        if (!this.isMyTurn || !this.gameId) return;
        
        this.socket.emit('makeMove', {
            gameId: this.gameId,
            position: position
        });
    }
    
    leaveGame() {
        if (this.gameId) {
            this.socket.emit('leaveGame');
        }
        this.gameId = null;
        this.playerSymbol = null;
        this.currentPlayer = null;
        this.isMyTurn = false;
        this.players = [];
        
        this.showMainMenu();
        this.showNotification('Saiu do jogo', 'info');
    }
    
    restartGame() {
        if (confirm('Deseja reiniciar o jogo? Isso criará uma nova sala.')) {
            this.leaveGame();
            setTimeout(() => this.createGame(), 500);
        }
    }
    
    // Funções do chat
    sendMessage() {
        const input = document.getElementById('chatInput');
        const message = input.value.trim();
        
        if (!message || !this.gameId) return;
        
        this.socket.emit('sendMessage', {
            gameId: this.gameId,
            message: message
        });
        
        input.value = '';
    }
    
    addMessage(data) {
        const messagesDiv = document.getElementById('chatMessages');
        const messageDiv = document.createElement('div');
        
        const isSelf = data.playerId === this.socket.id;
        messageDiv.className = `message ${isSelf ? 'self' : 'opponent'}`;
        
        const time = new Date(data.timestamp || Date.now()).toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        
        messageDiv.innerHTML = `
            <div class="message-content">
                ${data.message}
                <div class="message-time">${time}</div>
            </div>
        `;
        
        messagesDiv.appendChild(messageDiv);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }
    
    // Funções do tabuleiro
    initializeBoard(board) {
        const gameBoard = document.getElementById('gameBoard');
        gameBoard.innerHTML = '';
        
        for (let i = 0; i < 9; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.dataset.index = i;
            
            if (board[i]) {
                cell.textContent = board[i];
                cell.classList.add(board[i].toLowerCase());
                cell.classList.add('occupied');
            } else {
                cell.addEventListener('click', () => this.makeMove(i));
            }
            
            gameBoard.appendChild(cell);
        }
        
        this.enableBoard(this.isMyTurn);
    }
    
    updateBoard(data) {
        const cells = document.querySelectorAll('.cell');
        cells[data.position].textContent = data.symbol;
        cells[data.position].className = `cell ${data.symbol.toLowerCase()} occupied`;
        
        // Atualizar turno
        const currentTurn = document.getElementById('currentTurn');
        currentTurn.textContent = data.currentPlayer === this.socket.id ? 'Você' : 'Oponente';
        currentTurn.style.color = data.currentPlayer === this.socket.id ? '#28a745' : '#dc3545';
    }
    
    enableBoard(enable) {
        const cells = document.querySelectorAll('.cell');
        cells.forEach(cell => {
            if (!cell.classList.contains('occupied')) {
                if (enable) {
                    cell.style.cursor = 'pointer';
                    cell.addEventListener('click', (e) => {
                        const index = parseInt(e.target.dataset.index);
                        this.makeMove(index);
                    });
                } else {
                    cell.style.cursor = 'not-allowed';
                    cell.removeEventListener('click', () => {});
                }
            }
        });
    }
    
    disableBoard() {
        const cells = document.querySelectorAll('.cell');
        cells.forEach(cell => {
            cell.style.cursor = 'not-allowed';
            cell.removeEventListener('click', () => {});
        });
    }
    
    // Funções de UI
    updateGameInfo() {
        document.getElementById('currentGameId').textContent = this.gameId;
        document.getElementById('playerSymbol').textContent = this.playerSymbol;
        document.getElementById('playerSymbol').className = `symbol ${this.playerSymbol.toLowerCase()}`;
        document.getElementById('inviteGameCode').textContent = this.gameId;
    }
    
    updateGameStatus(status) {
        document.getElementById('gameStatus').textContent = status;
    }
    
    updateOnlineCount() {
        const count = document.getElementById('onlineCount');
        count.textContent = `${this.players.length} jogador(es) online`;
    }
    
    updateConnectionStatus(connected) {
        const dot = document.getElementById('connectionDot');
        const text = document.getElementById('connectionText');
        
        if (connected) {
            dot.className = 'dot connected';
            text.textContent = 'Conectado';
        } else {
            dot.className = 'dot disconnected';
            text.textContent = 'Desconectado';
        }
    }
    
    updateGamesList(games) {
        const gamesList = document.getElementById('gamesList');
        const gamesCount = document.getElementById('gamesCount');
        
        gamesCount.textContent = games.length;
        
        if (games.length === 0) {
            gamesList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-gamepad"></i>
                    <p>Nenhuma sala disponível no momento</p>
                    <button class="btn-primary" onclick="game.createGame()">
                        <i class="fas fa-plus"></i> Criar Sala
                    </button>
                </div>
            `;
            return;
        }
        
        gamesList.innerHTML = games.map(game => `
            <div class="game-item">
                <div class="game-item-info">
                    <h4>Sala: ${game.gameId}</h4>
                    <div class="game-item-meta">
                        Aguardando há ${game.waitingTime} segundos
                    </div>
                </div>
                <button class="join-game-btn" onclick="game.joinGameById('${game.gameId}')">
                    <i class="fas fa-sign-in-alt"></i> Entrar
                </button>
            </div>
        `).join('');
    }
    
    joinGameById(gameId) {
        document.getElementById('gameCodeInput').value = gameId;
        this.socket.emit('joinGame', { gameId: gameId });
    }
    
    refreshGamesList() {
        this.socket.emit('getAvailableGames');
        this.showNotification('Lista atualizada!', 'info');
    }
    
    // Funções de compartilhamento
    copyGameCode() {
        if (!this.gameId) return;
        
        navigator.clipboard.writeText(this.gameId)
            .then(() => {
                this.showNotification('✅ Código copiado!', 'success');
            })
            .catch(() => {
                this.showNotification('❌ Erro ao copiar', 'error');
            });
    }
    
    inviteFriend() {
        document.getElementById('inviteModal').classList.add('active');
    }
    
    closeInviteModal() {
        document.getElementById('inviteModal').classList.remove('active');
    }
    
    copyInviteCode() {
        this.copyGameCode();
    }
    
    copyInviteLink() {
        const link = `${window.location.origin}?join=${this.gameId}`;
        navigator.clipboard.writeText(link)
            .then(() => {
                this.showNotification('✅ Link copiado!', 'success');
            })
            .catch(() => {
                this.showNotification('❌ Erro ao copiar link', 'error');
            });
    }
    
    shareWhatsApp() {
        const text = `Jogue Jogo da Velha comigo! Código: ${this.gameId}\nAcesse: ${window.location.origin}`;
        const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
    }
    
    // Funções de notificação
    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        notification.textContent = message;
        notification.className = `notification ${type} show`;
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }
}

// Inicializar o jogo quando a página carregar
let game;
window.onload = function() {
    game = new TicTacToeGame();
    
    // Verificar se há código na URL para entrar automaticamente
    const urlParams = new URLSearchParams(window.location.search);
    const joinCode = urlParams.get('join');
    if (joinCode) {
        document.getElementById('gameCodeInput').value = joinCode;
        game.showJoinScreen();
    }
};

// Funções globais para chamar a partir do HTML
function createGame() { game.createGame(); }
function joinGame() { game.joinGame(); }
function quickJoin() { game.quickJoin(); }
function showJoinScreen() { game.showJoinScreen(); }
function showMainMenu() { game.showMainMenu(); }
function showPublicGames() { game.showPublicGames(); }
function leaveGame() { game.leaveGame(); }
function restartGame() { game.restartGame(); }
function inviteFriend() { game.inviteFriend(); }
function closeInviteModal() { game.closeInviteModal(); }
function copyInviteCode() { game.copyInviteCode(); }
function copyInviteLink() { game.copyInviteLink(); }
function shareWhatsApp() { game.shareWhatsApp(); }
function sendMessage() { game.sendMessage(); }
function refreshGamesList() { game.refreshGamesList(); }
function copyGameCode() { game.copyGameCode(); }