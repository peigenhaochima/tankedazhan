const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.querySelector('#score span');
const livesEl = document.querySelector('#lives span');
const levelEl = document.querySelector('#level span');
const enemiesEl = document.querySelector('#enemies span');
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOver');
const finalScoreEl = document.getElementById('finalScore');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');

const TILE_SIZE = 26;
const COLS = 30;
const ROWS = 22;
const CANVAS_WIDTH = COLS * TILE_SIZE;
const CANVAS_HEIGHT = ROWS * TILE_SIZE;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const DIR_UP = 0, DIR_RIGHT = 1, DIR_DOWN = 2, DIR_LEFT = 3;
const TANK_SPEED = 2;
const BULLET_SPEED = 5;
const BULLET_COOLDOWN = 300;

let game = {
    running: false,
    paused: false,
    score: 0,
    lives: 3,
    level: 1,
    maxEnemies: 0,
    spawnTimer: 0,
    spawnInterval: 2000,
    enemiesKilled: 0,
    enemiesSpawned: 0,
    enemiesPerLevel: 20
};

let player = null;
let bullets = [];
let enemyBullets = [];
let enemies = [];
let walls = [];
let particles = [];
let spawnPoints = [];
let keys = {};

const playerImg = new Image();
playerImg.src = 'TempDragFile_20260521_181217.png';
const enemyImg = new Image();
enemyImg.src = 'TempDragFile_20260521_181205.png';

class Tank {
    constructor(x, y, color, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.width = TILE_SIZE * 2;
        this.height = TILE_SIZE * 2;
        this.color = color;
        this.direction = DIR_UP;
        this.speed = TANK_SPEED;
        this.isPlayer = isPlayer;
        this.alive = true;
        this.lastShot = 0;
        this.moveTimer = 0;
    }

    move(dx, dy) {
        const newX = this.x + dx;
        const newY = this.y + dy;

        if (newX < 0 || newX + this.width > CANVAS_WIDTH) return;
        if (newY < 0 || newY + this.height > CANVAS_HEIGHT) return;

        for (const wall of walls) {
            if (rectIntersect(newX, newY, this.width, this.height, wall.x, wall.y, wall.width, wall.height)) {
                return;
            }
        }

        if (!this.isPlayer) {
            for (const e of enemies) {
                if (e !== this && e.alive && rectIntersect(newX, newY, this.width, this.height, e.x, e.y, e.width, e.height)) {
                    return;
                }
            }
            if (player && player.alive && rectIntersect(newX, newY, this.width, this.height, player.x, player.y, player.width, player.height)) {
                return;
            }
        } else {
            for (const e of enemies) {
                if (e.alive && rectIntersect(newX, newY, this.width, this.height, e.x, e.y, e.width, e.height)) {
                    return;
                }
            }
        }

        this.x = newX;
        this.y = newY;
    }

    updateDirection(dx, dy) {
        if (dx > 0) this.direction = DIR_RIGHT;
        else if (dx < 0) this.direction = DIR_LEFT;
        else if (dy > 0) this.direction = DIR_DOWN;
        else if (dy < 0) this.direction = DIR_UP;
    }

    shoot() {
        const now = Date.now();
        if (now - this.lastShot < BULLET_COOLDOWN) return;
        this.lastShot = now;

        let bx = this.x + this.width / 2 - 3;
        let by = this.y + this.height / 2 - 3;
        let bdx = 0, bdy = 0;

        switch (this.direction) {
            case DIR_UP: bdy = -BULLET_SPEED; by = this.y - 6; break;
            case DIR_DOWN: bdy = BULLET_SPEED; by = this.y + this.height; break;
            case DIR_LEFT: bdx = -BULLET_SPEED; bx = this.x - 6; break;
            case DIR_RIGHT: bdx = BULLET_SPEED; bx = this.x + this.width; break;
        }

        const bullet = { x: bx, y: by, dx: bdx, dy: bdy, width: 6, height: 6, fromPlayer: this.isPlayer };
        if (this.isPlayer) {
            bullets.push(bullet);
        } else {
            enemyBullets.push(bullet);
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        ctx.rotate(this.direction * Math.PI / 2);
        ctx.translate(-this.width / 2, -this.height / 2);

        const img = this.isPlayer ? playerImg : enemyImg;
        if (img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, 0, 0, this.width, this.height);
        } else {
            // fallback: 代码绘制
            ctx.fillStyle = this.color;
            ctx.fillRect(2, 2, this.width - 4, this.height - 4);
            ctx.fillStyle = '#333';
            ctx.fillRect(0, 0, 4, this.height);
            ctx.fillRect(this.width - 4, 0, 4, this.height);
            ctx.fillStyle = this.isPlayer ? '#4a90d9' : '#d94a4a';
            ctx.fillRect(this.width / 2 - 8, this.height / 2 - 8, 16, 16);
            ctx.fillStyle = '#555';
            ctx.fillRect(this.width / 2 - 3, 0, 6, this.height / 2 - 5);
        }

        ctx.restore();
    }
}

class EnemyTank extends Tank {
    constructor(x, y) {
        super(x, y, '#cc4444', false);
        this.changeDirTimer = 0;
        this.shootTimer = 0;
        this.shootInterval = 1500 + Math.random() * 2000;
    }

    update() {
        if (!this.alive) return;

        this.changeDirTimer++;
        if (this.changeDirTimer > 60 + Math.random() * 120) {
            this.changeDirTimer = 0;
            this.direction = Math.floor(Math.random() * 4);
        }

        let dx = 0, dy = 0;
        switch (this.direction) {
            case DIR_UP: dy = -this.speed; break;
            case DIR_DOWN: dy = this.speed; break;
            case DIR_LEFT: dx = -this.speed; break;
            case DIR_RIGHT: dx = this.speed; break;
        }

        const oldX = this.x, oldY = this.y;
        this.move(dx, dy);

        // 如果撞墙了，换个方向
        if (this.x === oldX && this.y === oldY) {
            this.direction = Math.floor(Math.random() * 4);
            this.changeDirTimer = 0;
        }

        // 向玩家方向射击
        this.shootTimer++;
        if (this.shootTimer > this.shootInterval / 16) {
            this.shootTimer = 0;
            if (player && player.alive && Math.random() < 0.4) {
                // 尝试瞄准玩家
                const dx = player.x - this.x;
                const dy = player.y - this.y;
                if (Math.abs(dx) > Math.abs(dy)) {
                    this.direction = dx > 0 ? DIR_RIGHT : DIR_LEFT;
                } else {
                    this.direction = dy > 0 ? DIR_DOWN : DIR_UP;
                }
            }
            this.shoot();
        }
    }
}

function createWalls(level) {
    walls = [];
    spawnPoints = [];

    // 边界墙
    for (let c = 0; c < COLS; c++) {
        walls.push({ x: c * TILE_SIZE, y: 0, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
        walls.push({ x: c * TILE_SIZE, y: (ROWS - 1) * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
    }
    for (let r = 1; r < ROWS - 1; r++) {
        walls.push({ x: 0, y: r * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
        walls.push({ x: (COLS - 1) * TILE_SIZE, y: r * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
    }

    // 生成砖墙地图
    const patterns = [
        // 内部障碍
        { start: 4, end: 6, rows: [4, 5, 6, 7] },
        { start: 10, end: 12, rows: [3, 4, 5] },
        { start: 18, end: 20, rows: [4, 5, 6, 7] },
        { start: 24, end: 26, rows: [3, 4, 5] },
        { start: 4, end: 6, rows: [14, 15, 16, 17] },
        { start: 10, end: 12, rows: [16, 17, 18] },
        { start: 18, end: 20, rows: [14, 15, 16, 17] },
        { start: 24, end: 26, rows: [16, 17, 18] },
        { start: 7, end: 9, rows: [10, 11] },
        { start: 21, end: 23, rows: [10, 11] },
        { start: 14, end: 16, rows: [8, 9, 10, 11, 12] },
    ];

    // 根据关卡添加不同数量的砖墙
    const patternCount = Math.min(patterns.length, 4 + level * 2);
    for (let i = 0; i < patternCount; i++) {
        const p = patterns[i % patterns.length];
        for (let c = p.start; c <= p.end; c++) {
            for (const r of p.rows) {
                if (c > 1 && c < COLS - 2 && r > 1 && r < ROWS - 2) {
                    walls.push({ x: c * TILE_SIZE, y: r * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'brick' });
                }
            }
        }
    }

    // 添加一些钢墙
    if (level >= 2) {
        for (let c = 8; c <= 10; c++) walls.push({ x: c * TILE_SIZE, y: 8 * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
        for (let c = 19; c <= 21; c++) walls.push({ x: c * TILE_SIZE, y: 14 * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
    }
    if (level >= 3) {
        for (let r = 8; r <= 13; r++) walls.push({ x: 14 * TILE_SIZE, y: r * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
        for (let r = 8; r <= 13; r++) walls.push({ x: 15 * TILE_SIZE, y: r * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'steel' });
    }

    // 生成点
    spawnPoints = [
        { x: 2 * TILE_SIZE, y: 2 * TILE_SIZE },
        { x: (COLS - 4) * TILE_SIZE, y: 2 * TILE_SIZE },
        { x: 2 * TILE_SIZE, y: (ROWS - 4) * TILE_SIZE },
        { x: (COLS - 4) * TILE_SIZE, y: (ROWS - 4) * TILE_SIZE },
    ];
}

function spawnEnemy() {
    if (game.enemiesSpawned >= game.enemiesPerLevel) return;
    if (enemies.length >= 5) return;

    const spawn = spawnPoints[game.enemiesSpawned % spawnPoints.length];
    const enemy = new EnemyTank(spawn.x, spawn.y);
    enemies.push(enemy);
    game.enemiesSpawned++;
    game.maxEnemies = game.enemiesPerLevel - game.enemiesSpawned + enemies.length;
}

function rectIntersect(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

function createExplosion(x, y, color = '#ff6600') {
    for (let i = 0; i < 12; i++) {
        particles.push({
            x: x, y: y,
            dx: (Math.random() - 0.5) * 6,
            dy: (Math.random() - 0.5) * 6,
            life: 20 + Math.random() * 15,
            maxLife: 35,
            color: color,
            size: 3 + Math.random() * 4
        });
    }
}

function updateBullets() {
    // 玩家子弹
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.dx;
        b.y += b.dy;

        // 出界
        if (b.x < 0 || b.x > CANVAS_WIDTH || b.y < 0 || b.y > CANVAS_HEIGHT) {
            bullets.splice(i, 1);
            continue;
        }

        // 击中墙壁
        let hitWall = false;
        for (let j = walls.length - 1; j >= 0; j--) {
            const w = walls[j];
            if (rectIntersect(b.x, b.y, b.width, b.height, w.x, w.y, w.width, w.height)) {
                if (w.type === 'brick') {
                    walls.splice(j, 1);
                    createExplosion(w.x + w.width / 2, w.y + w.height / 2, '#cc8844');
                }
                hitWall = true;
                break;
            }
        }
        if (hitWall) {
            bullets.splice(i, 1);
            continue;
        }

        // 击中敌人
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (e.alive && rectIntersect(b.x, b.y, b.width, b.height, e.x, e.y, e.width, e.height)) {
                e.alive = false;
                enemies.splice(j, 1);
                bullets.splice(i, 1);
                createExplosion(e.x + e.width / 2, e.y + e.height / 2);
                game.score += 100;
                game.enemiesKilled++;
                break;
            }
        }
    }

    // 敌人子弹
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        b.x += b.dx;
        b.y += b.dy;

        if (b.x < 0 || b.x > CANVAS_WIDTH || b.y < 0 || b.y > CANVAS_HEIGHT) {
            enemyBullets.splice(i, 1);
            continue;
        }

        let hitWall = false;
        for (let j = walls.length - 1; j >= 0; j--) {
            const w = walls[j];
            if (rectIntersect(b.x, b.y, b.width, b.height, w.x, w.y, w.width, w.height)) {
                if (w.type === 'brick') {
                    walls.splice(j, 1);
                    createExplosion(w.x + w.width / 2, w.y + w.height / 2, '#cc8844');
                }
                hitWall = true;
                break;
            }
        }
        if (hitWall) {
            enemyBullets.splice(i, 1);
            continue;
        }

        // 击中玩家
        if (player && player.alive && rectIntersect(b.x, b.y, b.width, b.height, player.x, player.y, player.width, player.height)) {
            player.alive = false;
            enemyBullets.splice(i, 1);
            createExplosion(player.x + player.width / 2, player.y + player.height / 2);
            game.lives--;
            if (game.lives > 0) {
                setTimeout(() => respawnPlayer(), 1000);
            }
            break;
        }
    }
}

function respawnPlayer() {
    player = new Tank((COLS / 2 - 1) * TILE_SIZE, (ROWS - 4) * TILE_SIZE, '#4488cc', true);
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.dx;
        p.y += p.dy;
        p.life--;
        p.dx *= 0.95;
        p.dy *= 0.95;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawWalls() {
    for (const w of walls) {
        if (w.type === 'brick') {
            ctx.fillStyle = '#cc8844';
            ctx.fillRect(w.x, w.y, w.width, w.height);
            ctx.strokeStyle = '#aa6622';
            ctx.lineWidth = 1;
            ctx.strokeRect(w.x, w.y, w.width, w.height);
            // 砖纹
            ctx.beginPath();
            ctx.moveTo(w.x + w.width / 2, w.y);
            ctx.lineTo(w.x + w.width / 2, w.y + w.height);
            ctx.moveTo(w.x, w.y + w.height / 2);
            ctx.lineTo(w.x + w.width / 2, w.y + w.height / 2);
            ctx.moveTo(w.x + w.width / 2, w.y + w.height / 2);
            ctx.lineTo(w.x + w.width, w.y + w.height / 2);
            ctx.stroke();
        } else {
            ctx.fillStyle = '#888888';
            ctx.fillRect(w.x, w.y, w.width, w.height);
            ctx.strokeStyle = '#666666';
            ctx.lineWidth = 2;
            ctx.strokeRect(w.x + 2, w.y + 2, w.width - 4, w.height - 4);
            ctx.beginPath();
            ctx.moveTo(w.x + 2, w.y + 2);
            ctx.lineTo(w.x + w.width - 2, w.y + w.height - 2);
            ctx.moveTo(w.x + w.width - 2, w.y + 2);
            ctx.lineTo(w.x + 2, w.y + w.height - 2);
            ctx.stroke();
        }
    }
}

function drawBullets() {
    ctx.fillStyle = '#ffcc00';
    for (const b of bullets) {
        ctx.fillRect(b.x, b.y, b.width, b.height);
    }
    ctx.fillStyle = '#ff4444';
    for (const b of enemyBullets) {
        ctx.fillRect(b.x, b.y, b.width, b.height);
    }
}

function drawParticles() {
    for (const p of particles) {
        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
}

function drawSpawnPoints() {
    const time = Date.now() / 200;
    for (const sp of spawnPoints) {
        ctx.strokeStyle = `rgba(255, 100, 100, ${0.3 + Math.sin(time) * 0.2})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(sp.x - 2, sp.y - 2, TILE_SIZE * 2 + 4, TILE_SIZE * 2 + 4);
    }
}

function updateUI() {
    scoreEl.textContent = game.score;
    livesEl.textContent = game.lives;
    levelEl.textContent = game.level;
    enemiesEl.textContent = game.enemiesPerLevel - game.enemiesKilled;
}

function checkLevelComplete() {
    if (game.enemiesKilled >= game.enemiesPerLevel && enemies.length === 0) {
        game.level++;
        game.enemiesKilled = 0;
        game.enemiesSpawned = 0;
        game.enemiesPerLevel = 15 + game.level * 5;
        startLevel();
    }
}

function checkGameOver() {
    if (game.lives <= 0 && (!player || !player.alive)) {
        game.running = false;
        finalScoreEl.textContent = game.score;
        gameOverScreen.classList.remove('hidden');
    }
}

function startLevel() {
    createWalls(game.level);
    if (!player || !player.alive) {
        respawnPlayer();
    } else {
        player.x = (COLS / 2 - 1) * TILE_SIZE;
        player.y = (ROWS - 4) * TILE_SIZE;
        player.direction = DIR_UP;
    }
    bullets = [];
    enemyBullets = [];
    enemies = [];
    particles = [];
    game.spawnTimer = 0;
    updateUI();
}

function initGame() {
    game = {
        running: true,
        paused: false,
        score: 0,
        lives: 3,
        level: 1,
        maxEnemies: 0,
        spawnTimer: 0,
        spawnInterval: Math.max(800, 2000 - 100),
        enemiesKilled: 0,
        enemiesSpawned: 0,
        enemiesPerLevel: 15
    };
    startLevel();
}

function update() {
    if (!game.running || game.paused) return;

    // 玩家移动
    if (player && player.alive) {
        let dx = 0, dy = 0;
        if (keys['ArrowUp'] || keys['w'] || keys['W']) dy = -player.speed;
        if (keys['ArrowDown'] || keys['s'] || keys['S']) dy = player.speed;
        if (keys['ArrowLeft'] || keys['a'] || keys['A']) dx = -player.speed;
        if (keys['ArrowRight'] || keys['d'] || keys['D']) dx = player.speed;
        if (dx !== 0 || dy !== 0) {
            player.updateDirection(dx, dy);
            player.move(dx, dy);
        }
    }

    // 敌人更新
    for (const e of enemies) e.update();

    // 生成敌人
    game.spawnTimer++;
    const currentInterval = Math.max(30, 120 - game.level * 10);
    if (game.spawnTimer > currentInterval) {
        game.spawnTimer = 0;
        spawnEnemy();
    }

    updateBullets();
    updateParticles();
    checkLevelComplete();
    checkGameOver();
    updateUI();
}

function draw() {
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    drawSpawnPoints();
    drawWalls();
    if (player && player.alive) player.draw();
    for (const e of enemies) if (e.alive) e.draw();
    drawBullets();
    drawParticles();

    if (game.paused) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 36px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText('暂停', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
    }
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

// 事件监听
document.addEventListener('keydown', (e) => {
    keys[e.key] = true;
    if (e.key === ' ' && game.running && !game.paused && player && player.alive) {
        e.preventDefault();
        player.shoot();
    }
    if (e.key === 'p' || e.key === 'P') {
        if (game.running) game.paused = !game.paused;
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

startBtn.addEventListener('click', () => {
    startScreen.classList.add('hidden');
    initGame();
});

restartBtn.addEventListener('click', () => {
    gameOverScreen.classList.add('hidden');
    initGame();
});

// 启动游戏循环
requestAnimationFrame(gameLoop);
