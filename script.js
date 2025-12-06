class TicTacToeGame {
  constructor() {
    this.socket = null;
    this.gameId = null;
    this.playerSymbol = null;
    this.isCreator = false;
    this.currentPlayer = null;
    
    this.initializeElements();
    this.initializeEventListeners();
    this.connectToServer();
  }

  initializeElements() {
    this.setupScreen = document.getElementById('setupScreen');
    this.gameScreen = document.getElementById('gameScreen');
    this.createGameBtn = document.getElementById('createGame');
    this.joinGameBtn = document.getElementById('joinGame');
    this.joinForm = document.getElementById('joinForm');
    this.gameCodeInput = document.getElementById('gameCode');
    this.submitJoinBtn = document.getElementById('submitJoin');
    this.cancelJoinBtn = document.getElementById('cancelJoin');
    
    this.currentGameIdElement = document.getElementById('currentGameId');
    this.playerSymbolElement = document.getElementById('playerSymbol');
    this.gameStatusElement = document.getElementById('gameStatus');
    this.gameBoardElement = document.getElementById('gameBoard');
    this.copyCodeBtn = document.getElementById('copyCode');
    this.restartGameBtn = document.getElementById('restartGame');
    this.leaveGameBtn = document.getElementById('leaveGame');
    
    this.chatMessagesElement = document.getElementById('chatMessages');
    this.chatInputElement = document.getElementById('chatInput');
    this.sendMessageBtn = document.getElementById('sendMessage');
    
    this.notificationElement = document.getElementById('notification');
  }

  initializeEventListeners() {
    this.createGameBtn.addEventListener('click', () => this.createGame());
    this.joinGameBtn.addEventListener('click', () => this.showJoinForm());
    this.submitJoinBtn.addEventListener('click', () => this.joinGame());
    this.cancelJoinBtn.addEventListener('click', () => this.hideJoinForm());
    this.copyCodeBtn.addEventListener('click', () => this.copyGameCode());
    this.restartGameBtn.addEventListener('click', () => this.restartGame());
    this.leaveGameBtn.addEventListener('click', () => this.leaveGame());
    
    this.chatInputElement.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.sendMessage();
    });
    this.sendMessageBtn.addEventListener('click', () => this.sendMessage());
  }

  connectToServer() {
    this.socket = io();
    
    this.socket.on('connect', () => {
      this.showNotification('Conectado ao servidor!', 'success');
    });

    this.socket.on('gameCreated', (data) => {
      this.gameId = data.gameId;
      this.playerSymbol = data.playerSymbol;
      this.isCreator = data.isCreator;
      
      this.showGameScreen();
      this.updateGameInfo();
      this.showNotification(`Jogo criado! Código: ${this.gameId}`);
    });

    this.socket.on('playerJoined', (data) => {
      this.showNotification('Oponente conectado!');
      this.updateGameStatus('Seu turno! Você começa jogando.');
      this.initializeBoard();
    });

    this.socket.on('gameJoined', (data) => {
      this.gameId = data.gameId;
      this.playerSymbol = data.playerSymbol;
      
      this.showGameScreen();
      this.updateGameInfo();
      this.showNotification('Você entrou no jogo!');
    });

    this.socket.on('gameStart', (data) => {
      this.currentPlayer = data.currentPlayer;
      this.initializeBoard();
      this.updateBoard(data.board);
      
      const isMyTurn = this.currentPlayer === this.socket.id;
      this.updateGameStatus(isMyTurn ? 'Seu turno!' : 'Turno do oponente...');
    });

    this.socket.on('moveMade', (data) => {
      this.updateBoard(data.board);
      this.currentPlayer = data.currentPlayer;
      
      if (data.gameOver) {
        if (data.winner === this.socket.id) {
          this.updateGameStatus('🎉 Você venceu! 🎉');
          this.showNotification('Parabéns! Você venceu!');
        } else if (data.winner) {
          this.updateGameStatus('😔 Você perdeu!');
          this.showNotification('Você perdeu. Tente novamente!');
        } else if (data.isDraw) {
          this.updateGameStatus('🤝 Empate!');
          this.showNotification('O jogo terminou em empate!');
        }
        this.disableBoard();
      } else {
        const isMyTurn = this.currentPlayer === this.socket.id;
        this.updateGameStatus(isMyTurn ? 'Seu turno!' : 'Turno do oponente...');
        this.enableBoard(isMyTurn);
      }
    });

    this.socket.on('gameEnded', (data) => {
      if (data.winner === this.socket.id) {
        this.showNotification('Você venceu! O jogo será reiniciado.');
      } else if (data.winner) {
        this.showNotification('Você perdeu! O jogo será reiniciado.');
      } else if (data.isDraw) {
        this.showNotification('Empate! O jogo será reiniciado.');
      }
      
      setTimeout(() => {
        this.returnToMenu();
      }, 3000);
    });

    this.socket.on('opponentDisconnected', () => {
      this.showNotification('Oponente desconectado! Retornando ao menu...', 'error');
      setTimeout(() => {
        this.returnToMenu();
      }, 2000);
    });

    this.socket.on('receiveMessage', (data) => {
      this.addMessage(data.playerId === this.socket.id ? 'self' : 'opponent', 
                     data.message);
    });

    this.socket.on('error', (message) => {
      this.showNotification(message, 'error');
    });

    this.socket.on('disconnect', () => {
      this.showNotification('Desconectado do servidor', 'error');
    });
  }

  createGame() {
    this.socket.emit('createGame');
  }

  showJoinForm() {
    this.setupScreen.style.display = 'none';
    this.joinForm.style.display = 'block';
  }

  hideJoinForm() {
    this.joinForm.style.display = 'none';
    this.setupScreen.style.display = 'block';
  }

  joinGame() {
    const gameCode = this.gameCodeInput.value.trim().toUpperCase();
    
    if (!gameCode || gameCode.length !== 6) {
      this.showNotification('Digite um código válido de 6 caracteres', 'error');
      return;
    }
    
    this.socket.emit('joinGame', gameCode);
  }

  showGameScreen() {
    this.setupScreen.style.display = 'none';
    this.joinForm.style.display = 'none';
    this.gameScreen.style.display = 'block';
  }

  updateGameInfo() {
    this.currentGameIdElement.textContent = this.gameId;
    this.playerSymbolElement.textContent = this.playerSymbol;
    this.playerSymbolElement.className = `symbol ${this.playerSymbol.toLowerCase()}`;
  }

  updateGameStatus(status) {
    this.gameStatusElement.textContent = status;
  }

  initializeBoard() {
    this.gameBoardElement.innerHTML = '';
    
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.position = i;
      cell.addEventListener('click', () => this.makeMove(i));
      this.gameBoardElement.appendChild(cell);
    }
    
    this.enableBoard(false);
  }

  updateBoard(board) {
    const cells = this.gameBoardElement.querySelectorAll('.cell');
    
    cells.forEach((cell, index) => {
      const position = parseInt(cell.dataset.position);
      
      if (board[position]) {
        cell.textContent = board[position];
        cell.className = `cell ${board[position].toLowerCase()} disabled`;
        cell.classList.add('disabled');
      } else {
        cell.textContent = '';
        cell.className = 'cell';
      }
    });
  }

  makeMove(position) {
    if (!this.gameId) return;
    
    this.socket.emit('makeMove', {
      gameId: this.gameId,
      position: position
    });
  }

  enableBoard(enable) {
    const cells = this.gameBoardElement.querySelectorAll('.cell');
    
    cells.forEach(cell => {
      if (!cell.textContent) {
        if (enable) {
          cell.classList.remove('disabled');
          cell.style.cursor = 'pointer';
        } else {
          cell.classList.add('disabled');
          cell.style.cursor = 'not-allowed';
        }
      }
    });
  }

  disableBoard() {
    const cells = this.gameBoardElement.querySelectorAll('.cell');
    cells.forEach(cell => {
      cell.classList.add('disabled');
      cell.style.cursor = 'not-allowed';
    });
  }

  copyGameCode() {
    navigator.clipboard.writeText(this.gameId)
      .then(() => {
        this.showNotification('Código copiado para a área de transferência!');
      })
      .catch(err => {
        this.showNotification('Erro ao copiar código', 'error');
      });
  }

  restartGame() {
    if (confirm('Deseja iniciar um novo jogo?')) {
      this.returnToMenu();
    }
  }

  leaveGame() {
    if (confirm('Deseja sair do jogo atual?')) {
      this.returnToMenu();
    }
  }

  returnToMenu() {
    this.gameId = null;
    this.playerSymbol = null;
    this.isCreator = false;
    this.currentPlayer = null;
    
    this.gameScreen.style.display = 'none';
    this.setupScreen.style.display = 'block';
    this.joinForm.style.display = 'none';
    this.gameCodeInput.value = '';
    this.chatMessagesElement.innerHTML = `
      <div class="message system">
        <span>Bem-vindo ao jogo! Use o chat para conversar com seu oponente.</span>
      </div>
    `;
  }

  sendMessage() {
    const message = this.chatInputElement.value.trim();
    
    if (!message || !this.gameId) return;
    
    this.socket.emit('sendMessage', {
      gameId: this.gameId,
      message: message
    });
    
    this.addMessage('self', message);
    this.chatInputElement.value = '';
  }

  addMessage(type, message) {
    const messageElement = document.createElement('div');
    messageElement.className = `message ${type}`;
    messageElement.innerHTML = `<span>${message}</span>`;
    
    this.chatMessagesElement.appendChild(messageElement);
    this.chatMessagesElement.scrollTop = this.chatMessagesElement.scrollHeight;
  }

  showNotification(message, type = 'info') {
    const colors = {
      'success': '#4CAF50',
      'error': '#F44336',
      'info': '#2196F3'
    };
    
    this.notificationElement.textContent = message;
    this.notificationElement.style.backgroundColor = colors[type] || colors.info;
    this.notificationElement.classList.add('show');
    
    setTimeout(() => {
      this.notificationElement.classList.remove('show');
    }, 3000);
  }
}

// Inicializar o jogo quando a página carregar
document.addEventListener('DOMContentLoaded', () => {
  new TicTacToeGame();
});