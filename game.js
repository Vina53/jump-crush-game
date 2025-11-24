// O canvas e o contexto
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- CONSTANTES DO JOGO ---
const PLAYER_SIZE = 30;
const PLAYER_JUMP_STRENGTH = -10;
const PLAYER_GRAVITY = 0.5;
const MAX_JUMPS = 2; // Duplo pulo

const OBSTACLE_WIDTH = 20;
const GROUND_OBSTACLE_HEIGHT = 30;
const AIR_OBSTACLE_HEIGHT = 20;
const GROUND_Y = 330 - GROUND_OBSTACLE_HEIGHT; 
const AIR_Y = 250; 

const INITIAL_OBSTACLE_SPEED = 5; 
const INITIAL_SPAWN_RATE = 100;

// --- ESTADOS DO JOGO ---
const GAME_STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    GAMEOVER: 'GAMEOVER',
    SHOP: 'SHOP'
};
let gameState = GAME_STATE.MENU; // O jogo AGORA COMEÇA no menu

// --- VARIÁVEIS DE JOGABILIDADE ---
let player = {
    x: 50,
    y: 330 - PLAYER_SIZE / 2, 
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    vy: 0,
    gravity: PLAYER_GRAVITY,
    jumpStrength: PLAYER_JUMP_STRENGTH,
    isJumping: false,
};
let score = 0;
let highestScore = 0;
let obstacles = [];
let frameCount = 0;
let jumpsRemaining = MAX_JUMPS; 

let currentSpeed = INITIAL_OBSTACLE_SPEED;
let currentSpawnRate = INITIAL_SPAWN_RATE;
let scorePopups = [];
let gameLoop; 

// --- VARIÁVEIS DE MONETIZAÇÃO / UX ---
let coins = 0;
let currentMount = 'initial'; 
let unlockedMounts = ['initial']; 
let unlockPopup = null;
let currentVolume = 0.5; 
let bgMusic = null; 

const MOUNTS_DATA = {
    'initial': { name: 'Doce Padrão', price: 0, color: ['#ff99cc', '#ff66b2'], stroke: '#993366' },
    'carrinho': { name: 'Carrinho Azul', price: 100, color: ['#a3d9ff', '#66ccff'], stroke: '#336699' },
    'dragaozinho': { name: 'Dragãozinho Verde', price: 300, color: ['#8cff66', '#4d9900'], stroke: '#336600' }
};

let menuButtons = []; // Armazena as áreas clicáveis do menu/shop

// --- FUNÇÕES DE PERSISTÊNCIA ---

function loadGameData() {
    const savedScore = localStorage.getItem('candyCrushCloneHighScore');
    if (savedScore) {
        highestScore = parseInt(savedScore);
    }
    const savedCoins = localStorage.getItem('candyCrushCloneCoins');
    if (savedCoins) {
        coins = parseInt(savedCoins);
    }
    const savedMounts = localStorage.getItem('candyCrushCloneMounts');
    if (savedMounts) {
        unlockedMounts = JSON.parse(savedMounts);
    }
    const savedMount = localStorage.getItem('candyCrushCloneCurrentMount');
    if (savedMount) {
        currentMount = savedMount;
    }
}

function saveGameData() {
    localStorage.setItem('candyCrushCloneHighScore', highestScore);
    localStorage.setItem('candyCrushCloneCoins', coins);
    localStorage.setItem('candyCrushCloneMounts', JSON.stringify(unlockedMounts));
    localStorage.setItem('candyCrushCloneCurrentMount', currentMount);
}

// --- FUNÇÕES DE ÁUDIO E VIBRAÇÃO ---

function playSound(id) {
    const sound = document.getElementById(id);
    if (sound) {
        sound.volume = currentVolume; // Ajusta volume
        sound.currentTime = 0; 
        sound.play().catch(e => console.log(`Erro ao tocar som: ${id}`, e));
    }
}

function triggerVibration(pattern) {
    if ("vibrate" in navigator) {
        navigator.vibrate(pattern);
    }
}

function toggleVolume() {
    if (!bgMusic) return;

    if (bgMusic.volume > 0) {
        bgMusic.volume = 0;
        currentVolume = 0;
        bgMusic.pause();
    } else {
        currentVolume = 0.5;
        bgMusic.volume = 0.5;
        bgMusic.play().catch(e => console.log('Música retomada.'));
    }
}

// --- UTILS PARA BOTÕES E INTERAÇÃO ---

function drawRoundedRect(x, y, w, h, r, color) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#4d004d'; 
    ctx.lineWidth = 3;
    ctx.stroke();
}

function drawButton(x, y, w, h, text, action, isSelected = false) {
    const color = isSelected ? '#33cc33' : '#ff9900'; 
    drawRoundedRect(x, y, w, h, 10, color);

    ctx.font = '24px Impact';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 2;
    ctx.fillStyle = 'white';
    
    ctx.strokeText(text, x + w / 2, y + h / 2 + 8);
    ctx.fillText(text, x + w / 2, y + h / 2 + 8);

    menuButtons.push({ x, y, w, h, action });
}

function handleMountAction(mountId, isBuying) {
    if (isBuying) {
        const data = MOUNTS_DATA[mountId];
        if (!unlockedMounts.includes(mountId) && coins >= data.price) {
            coins -= data.price;
            unlockedMounts.push(mountId);
            currentMount = mountId; 
            saveGameData();
            playSound('unlockSound');
        }
    } else {
        if (unlockedMounts.includes(mountId)) {
            currentMount = mountId;
            saveGameData();
        }
    }
}

// --- DESENHO DE TELAS DE ESTADO ---

function drawMenu() {
    menuButtons = []; 
    ctx.fillStyle = '#e6f9ff'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Título Principal
    ctx.font = '60px Impact';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#993366';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#ffcc00';
    ctx.strokeText('JUMP CRUSH', canvas.width / 2, 80);
    ctx.fillText('JUMP CRUSH', canvas.width / 2, 80);

    // Exibição de Moedas e Recorde
    ctx.font = '24px Arial';
    ctx.fillStyle = '#333';
    ctx.fillText(`Moedas: ${coins}`, canvas.width / 2, 120);
    ctx.fillText(`Recorde Local: ${highestScore}`, canvas.width / 2, 150);

    // Botões
    const buttonWidth = 280;
    const buttonHeight = 50;
    let yPos = 180;

    drawButton(canvas.width / 2 - buttonWidth / 2, yPos, buttonWidth, buttonHeight, 'INICIAR NOVO JOGO', 'start');
    yPos += 70;

    drawButton(canvas.width / 2 - buttonWidth / 2, yPos, buttonWidth, buttonHeight, 'LOJA DE SKINS', 'shop');
    yPos += 70;

    drawButton(canvas.width / 2 - buttonWidth / 2, yPos, buttonWidth, buttonHeight, 'PONTUAÇÃO GLOBAL (A FAZER)', 'leaderboard_placeholder');
    yPos += 70;

    const volText = (bgMusic && bgMusic.volume > 0.1) ? 'MUTAR ÁUDIO' : 'AUMENTAR ÁUDIO';
    drawButton(canvas.width / 2 - buttonWidth / 2, yPos, buttonWidth, buttonHeight, volText, 'toggle_volume');
}

function drawShop() {
    menuButtons = [];
    ctx.fillStyle = '#e6f9ff'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Título
    ctx.font = '40px Impact';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#993366';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#ffcc00';
    ctx.strokeText('LOJA DE SKINS', canvas.width / 2, 60);
    ctx.fillText('LOJA DE SKINS', canvas.width / 2, 60);

    // Moedas Atuais
    ctx.font = '24px Arial';
    ctx.fillStyle = '#333';
    ctx.fillText(`Moedas: ${coins}`, canvas.width / 2, 100);

    // Lista de Mounts
    const startY = 140;
    const itemHeight = 60;
    let yPos = startY;

    Object.keys(MOUNTS_DATA).forEach(id => {
        const data = MOUNTS_DATA[id];
        const isUnlocked = unlockedMounts.includes(id);
        const isSelected = currentMount === id;

        const buttonText = isSelected ? 'SELECIONADO' : 
                         isUnlocked ? 'SELECIONAR' : 
                         `COMPRAR (${data.price})`;
        
        const action = isUnlocked ? `select_${id}` : `buy_${id}`;
        
        // Desenha o nome do item
        ctx.textAlign = 'left';
        ctx.font = '20px Arial';
        ctx.fillStyle = isSelected ? '#006600' : '#333';
        ctx.fillText(`${data.name}`, 50, yPos + 25);
        
        // Desenha o botão de Ação/Status
        drawButton(canvas.width - 150, yPos, 130, itemHeight - 10, buttonText, action, isSelected);
        
        yPos += itemHeight;
    });

    // Botão Voltar
    drawButton(canvas.width / 2 - 100, canvas.height - 50, 200, 40, 'VOLTAR AO MENU', 'back_to_menu');
}

// --- FUNÇÕES DE JOGABILIDADE ---

function drawGroundTiles() {
    const tileHeight = canvas.height - 330 + 10; 
    const tileWidth = 40; 
    const colors = ['#a55eea', '#7743b6']; 

    for (let x = 0; x < canvas.width; x += tileWidth) {
        const colorIndex = Math.floor(x / tileWidth) % colors.length;
        const drawnX = x - (frameCount * currentSpeed * 0.1) % tileWidth; 

        ctx.fillStyle = colors[colorIndex];
        ctx.fillRect(drawnX, 330, tileWidth, tileHeight);

        if (drawnX < 0) {
            ctx.fillRect(drawnX + tileWidth, 330, tileWidth, tileHeight);
        }
    }

    ctx.strokeStyle = '#ffcc00'; 
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 330);
    ctx.lineTo(canvas.width, 330);
    ctx.stroke();
    ctx.closePath();
}

function drawPlayer() {
    const centerX = player.x + player.width / 2;
    const centerY = player.y + player.height / 2;
    const radius = player.width / 2;

    const data = MOUNTS_DATA[currentMount];
    let fillColor = data.color;
    let strokeColor = data.stroke;
    
    // Cria Gradiente
    const gradient = ctx.createRadialGradient(centerX - radius/4, centerY - radius/4, 0, centerX, centerY, radius);
    gradient.addColorStop(0, fillColor[0]); 
    gradient.addColorStop(1, fillColor[1]); 
    
    // Desenha o círculo
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2, false);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
    ctx.closePath();
}

function drawObstacles() {
    obstacles.forEach(obstacle => {
        const radius = 5; 
        
        let fillColor1, fillColor2, strokeColor;
        
        if (obstacle.isAir) {
            fillColor1 = '#66ccff';
            fillColor2 = '#3399ff';
            strokeColor = '#0066cc';
        } else {
            fillColor1 = '#ff9966';
            fillColor2 = '#9933cc';
            strokeColor = '#660099'; 
        }

        const gradient = ctx.createLinearGradient(obstacle.x, obstacle.y, obstacle.x, obstacle.y + obstacle.height);
        gradient.addColorStop(0, fillColor1); 
        gradient.addColorStop(1, fillColor2);
        ctx.fillStyle = gradient;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2;
        
        // Desenho de retângulo arredondado
        ctx.beginPath();
        ctx.moveTo(obstacle.x + radius, obstacle.y);
        ctx.lineTo(obstacle.x + obstacle.width - radius, obstacle.y);
        ctx.arcTo(obstacle.x + obstacle.width, obstacle.y, obstacle.x + obstacle.width, obstacle.y + radius, radius);
        ctx.lineTo(obstacle.x + obstacle.width, obstacle.y + obstacle.height - radius);
        ctx.arcTo(obstacle.x + obstacle.width, obstacle.y + obstacle.height, obstacle.x + obstacle.width - radius, obstacle.y + obstacle.height, radius);
        ctx.lineTo(obstacle.x + radius, obstacle.y + obstacle.height);
        ctx.arcTo(obstacle.x, obstacle.y + obstacle.height, obstacle.x, obstacle.y + obstacle.height - radius, radius);
        ctx.lineTo(obstacle.x, obstacle.y + radius);
        ctx.arcTo(obstacle.x, obstacle.y, obstacle.x + radius, obstacle.y, radius);
        ctx.closePath();
        
        ctx.fill();
        ctx.stroke();
    });
}

function drawScorePopups() {
    ctx.textAlign = 'left';
    ctx.font = '20px Impact'; 
    ctx.lineWidth = 1;

    scorePopups.forEach(popup => {
        const gradient = ctx.createLinearGradient(0, popup.y, 0, popup.y + 20);
        gradient.addColorStop(0, '#ffffa3'); 
        gradient.addColorStop(1, '#ffcc00');
        ctx.fillStyle = gradient;
        
        ctx.strokeStyle = 'black'; 
        ctx.strokeText(popup.text, popup.x, popup.y);
        ctx.fillText(popup.text, popup.x, popup.y);
    });
}

function drawUnlockPopup() {
    if (!unlockPopup) return;

    // Fundo do popup
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillRect(50, 100, canvas.width - 100, 150);

    // Borda (Cor de Ouro)
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 5;
    ctx.strokeRect(50, 100, canvas.width - 100, 150);

    // Texto Principal (RECOMPENSA!)
    ctx.font = '30px Impact';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#cc3300'; 
    ctx.lineWidth = 4;
    
    ctx.fillStyle = '#ffcc00'; 
    
    ctx.strokeText('RECOMPENSA!', canvas.width / 2, 140);
    ctx.fillText('RECOMPENSA!', canvas.width / 2, 140);

    // Texto Secundário
    ctx.font = '24px Arial';
    ctx.fillStyle = '#333333';
    ctx.fillText(unlockPopup.title, canvas.width / 2, 190);
}


// --- LÓGICA DO JOGO ---

function checkCollision() {
    obstacles.forEach(obstacle => {
        if (player.x < obstacle.x + obstacle.width && 
            player.x + player.width > obstacle.x &&   
            player.y < obstacle.y + obstacle.height && 
            player.y + player.height > obstacle.y) {   
            
            gameOver();
        }
    });
}

function checkMountUnlock() {
    const totalScore = Math.floor(score / 10);
    
    // Antiga lógica de desbloqueio por pontuação, agora é só cosmético de popup
    if (totalScore >= 50 && !unlockedMounts.includes('carrinho')) {
        // Agora, se não comprou, apenas exibe a sugestão de compra (opcional)
    } else if (totalScore >= 150 && !unlockedMounts.includes('dragaozinho')) {
        // A lógica principal de compra/desbloqueio está na loja.
    }
}


function update() {
    if (gameState !== GAME_STATE.PLAYING) return;
    
    // 1. Lógica do Jogador
    player.vy += player.gravity;
    player.y += player.vy;
    
    // Colisão com o chão
    if (player.y > 330 - player.height / 2) {
        player.y = 330 - player.height / 2;
        player.vy = 0;
        player.isJumping = false;
        jumpsRemaining = MAX_JUMPS; 
    }
    
    // 2. Lógica dos Obstáculos e Pontuação
    obstacles.forEach(obstacle => {
        obstacle.x -= currentSpeed; 
        
        if (!obstacle.passed && obstacle.x + obstacle.width < player.x) {
            obstacle.passed = true;
            score += 10; 
            coins++; 
            saveGameData(); 

            playSound('scoreSound');
            triggerVibration(20); 
            
            scorePopups.push({
                x: player.x + player.width, 
                y: player.y, 
                text: '+10', 
                life: 30 
            });
        }
    });

    obstacles = obstacles.filter(obstacle => obstacle.x + obstacle.width > 0);
    
    // 3. Geração de Obstáculos
    frameCount++;
    if (frameCount % currentSpawnRate === 0) { 
        const isAirObstacle = Math.random() < 0.3; 
        let obsY, obsH;
        
        if (isAirObstacle) {
            obsY = AIR_Y;
            obsH = AIR_OBSTACLE_HEIGHT;
        } else {
            obsY = GROUND_Y;
            obsH = GROUND_OBSTACLE_HEIGHT;
        }
        
        const newObstacle = {
            x: canvas.width, 
            y: obsY, 
            width: OBSTACLE_WIDTH,
            height: obsH,
            passed: false, 
            isAir: isAirObstacle 
        };
        obstacles.push(newObstacle);
    }
    
    // 4. AUMENTO PROGRESSIVO DA DIFICULDADE
    if (score % 500 === 0 && score > 0) {
        currentSpeed = Math.min(currentSpeed + 0.5, 15); 
        currentSpawnRate = Math.max(currentSpawnRate - 5, 40); 
    }

    // 5. Atualiza Popups de Pontuação
    scorePopups.forEach(popup => popup.y -= 2); 
    scorePopups = scorePopups.filter(popup => popup.life > 0); 
    scorePopups.forEach(popup => popup.life -= 1); 
    
    // 6. Atualiza o Popup de Desbloqueio
    if (unlockPopup) {
        unlockPopup.life--;
        if (unlockPopup.life <= 0) {
            unlockPopup = null;
        }
    }
    
    // 7. Progressão da Música
    if (bgMusic && bgMusic.volume > 0) {
        bgMusic.playbackRate = 1.0 + (currentSpeed - INITIAL_OBSTACLE_SPEED) * 0.1;
    }

    checkMountUnlock(); 
    checkCollision();
    
    // Atualiza a pontuação base (1 ponto por frame, 10 pontos por obstáculo)
    score++;
}


function gameOver() {
    cancelAnimationFrame(gameLoop); 
    gameState = GAME_STATE.GAMEOVER;

    if (bgMusic) {
        bgMusic.pause(); 
        bgMusic.currentTime = 0;
    }
    
    // Salva o high score
    const finalScore = Math.floor(score / 10);
    if (finalScore > highestScore) {
        highestScore = finalScore;
        saveGameData(); // Salva high score e moedas
    }
    
    playSound('gameOverSound');
    triggerVibration(200); 

    // Desenha a tela de Game Over
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(0, 0, canvas.width, canvas.height); 
    
    ctx.font = '50px Impact'; 
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'white'; 
    ctx.lineWidth = 3;
    
    ctx.fillStyle = '#ff3333'; 
    ctx.strokeText('GAME OVER!', canvas.width / 2, canvas.height / 2 - 50);
    ctx.fillText('GAME OVER!', canvas.width / 2, canvas.height / 2 - 50);
    
    ctx.font = '30px Arial';
    ctx.fillStyle = 'white';
    ctx.fillText('Score: ' + finalScore, canvas.width / 2, canvas.height / 2 + 10);

    ctx.font = '24px Arial';
    ctx.fillStyle = '#ffcc00'; 
    ctx.fillText('Clique ou Toque para Reiniciar!', canvas.width / 2, canvas.height / 2 + 70);
}

function resetGame() {
    isGameOver = false;
    score = 0;
    
    player.y = 330 - player.height / 2;
    player.vy = 0;
    player.isJumping = false;
    jumpsRemaining = MAX_JUMPS;

    obstacles = [];
    frameCount = 0;
    currentSpeed = INITIAL_OBSTACLE_SPEED;
    currentSpawnRate = INITIAL_SPAWN_RATE;

    if (!bgMusic) {
        bgMusic = document.getElementById('bgMusic');
    }
    if (bgMusic && currentVolume > 0) {
        bgMusic.volume = currentVolume;
        bgMusic.playbackRate = 1.0; 
        bgMusic.play().catch(e => console.log('Música iniciada no reset.'));
    }

    // Reinicia o loop do jogo
    if (gameState === GAME_STATE.PLAYING) {
        gameLoop = requestAnimationFrame(gameCycle);
    }
}

// --- LOOP PRINCIPAL DO JOGO ---
function gameCycle() {
    // 1. Limpa a tela
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (gameState === GAME_STATE.MENU) {
        drawMenu();
    } else if (gameState === GAME_STATE.SHOP) {
        drawShop();
    } else if (gameState === GAME_STATE.GAMEOVER) {
        // A função gameOver já desenha e não precisamos rodar o update
        // A próxima interação do usuário chamará resetGame()
        gameOver(); 
    } else if (gameState === GAME_STATE.PLAYING) {
        
        // Desenho e Lógica
        drawGroundTiles(); 
        update();

        drawPlayer();
        drawObstacles(); 
        drawScorePopups(); 
        drawUnlockPopup(); 
        
        // Desenha a Pontuação
        ctx.textAlign = 'right';
        ctx.font = '24px Arial';
        ctx.fillStyle = '#333333';
        const currentScoreDisplay = Math.floor(score / 10);
        ctx.fillText('SCORE: ' + currentScoreDisplay, canvas.width - 20, 40);

        ctx.textAlign = 'right';
        ctx.font = '16px Arial';
        ctx.fillStyle = '#cc0000'; 
        ctx.fillText('MAX: ' + highestScore, canvas.width - 20, 65);
    }
    
    // Chama o loop do jogo, independente do estado
    gameLoop = requestAnimationFrame(gameCycle);
}

// --- LÓGICA DE INICIALIZAÇÃO ---

// Carrega os dados salvos e inicia o loop principal
window.onload = function() {
    bgMusic = document.getElementById('bgMusic');
    // Adiciona o listener de clique/toque (o clique do corpo é definido no index.html)
    document.addEventListener('mousedown', handleJump);
    document.addEventListener('touchstart', handleJump); 
    
    loadGameData();
    gameCycle();
};
