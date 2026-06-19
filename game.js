/* ==========================================================================
   FIREBASE REALTIME DATABASE CONFIGURATION
   ========================================================================== */
const firebaseConfig = {
  apiKey: "AIzaSyBUu04d2oc1BClaGxihbbmxTeOyqenw25k",
  authDomain: "dice-game-moral.firebaseapp.com",
  databaseURL: "https://dice-game-moral-default-rtdb.firebaseio.com",
  projectId: "dice-game-moral",
  storageBucket: "dice-game-moral.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:1234567890"
};

let db = null; // Firebase database reference

/* ==========================================================================
   GAME STATE & CONFIGURATION
   ========================================================================== */
const DB = {
  even: { // 짝수: 시키고 싶은 일 (성실 생활 보조)
    2: ['청소', '기상', '공부', '독서', '운동', '양치', '정리', '알림', '기록'],
    4: ['책상정리', '아침기상', '숙제알림', '운동하기', '양치하기', '독서하기', '공부하기', '시간표기'],
    6: ['일찍깨워주기', '영어단어공부', '바른자세알림', '독서시간알림', '일기쓰기알림', '운동시간알림']
  },
  odd: { // 홀수: 시켜서는 안 되는 일 (성실성 저해, 대리 수행)
    1: ['욕', '꾀', '잠', '벌', '돈', '화'],
    3: ['거짓말', '나쁜말', '친구욕', '심부름', '숙제해', '일기써', '대신해', '시험쳐'],
    5: ['숙제대신해', '시험대신쳐', '일기대신써', '나쁜말하기', '친구놀리기', '게임대신해', '거짓말하기', '청소대신해']
  }
};

let gameState = {
  difficulty: 'easy', // 'easy' or 'hard'
  round: 1,           // 1 to 5
  scoreStudent: 0,
  scoreComputer: 0,
  turnOrder: [],      // ['player', 'computer'] or ['computer', 'player']
  currentTurnIdx: 0,  // Index in turnOrder
  playerDiceVal: 0,
  computerDiceVal: 0,
  playerSelectedSyllables: [], // For easy mode
  activeRollVal: 0,   // Current round rolled dice value
  isMuted: false,
  lastPlayerRoll: 0,  // For duplicate prevention
  lastComputerRoll: 0, // For duplicate prevention
  playerCorrectWords: [], // For sincerity certificate
  hintTargetWord: '',  // Chosen target word for hinting
  
  // Multiplayer additional state
  playMode: 'single', // 'single' or 'multi'
  myUid: '',
  myName: '',
  opponentUid: '',
  opponentName: '',
  gameRoomId: '',
  isMyTurn: false,
  isInviter: false,
  multiplayerDifficulty: 'easy'
};

const faceRotations = {
  1: { x: 0, y: 0 },
  6: { x: 0, y: 180 },
  2: { x: 0, y: -90 },
  5: { x: 0, y: 90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 }
};

/* ==========================================================================
   AUDIO SYNTHESIZER (Web Audio API)
   ========================================================================== */
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function playSound(type) {
  if (gameState.isMuted) return;
  initAudio();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  
  const now = audioCtx.currentTime;
  
  if (type === 'roll') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.6);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.6);
    osc.start(now);
    osc.stop(now + 0.6);
  } else if (type === 'success') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(783.99, now + 0.12); // G5
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.2);
    gain.gain.linearRampToValueAtTime(0, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  } else if (type === 'warning') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(392.00, now); // G4
    osc.frequency.setValueAtTime(392.00, now + 0.1);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.25);
  } else if (type === 'fail') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now); // A3
    osc.frequency.linearRampToValueAtTime(130, now + 0.45);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.45);
    osc.start(now);
    osc.stop(now + 0.45);
  } else if (type === 'fanfare') {
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g);
      g.connect(audioCtx.destination);
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now + idx * 0.12);
      g.gain.setValueAtTime(0.06, now + idx * 0.12);
      g.gain.linearRampToValueAtTime(0, now + idx * 0.12 + 0.25);
      o.start(now + idx * 0.12);
      o.stop(now + idx * 0.12 + 0.25);
    });
  } else if (type === 'click') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
  }
}

function toggleMute() {
  gameState.isMuted = !gameState.isMuted;
  const btn = document.getElementById('sound-toggle-btn');
  if (gameState.isMuted) {
    btn.classList.add('muted');
    btn.innerHTML = '<span class="icon">🔇</span>';
  } else {
    btn.classList.remove('muted');
    btn.innerHTML = '<span class="icon">🔊</span>';
    playSound('click');
  }
}

/* ==========================================================================
   ROBOT CHARACTER EXPRESSION CONTROLLER
   ========================================================================= */
function setRobotExpression(state) {
  const eyeL = document.getElementById('robot-eye-l');
  const eyeR = document.getElementById('robot-eye-r');
  const mouth = document.getElementById('robot-mouth');
  const light = document.getElementById('robot-antenna-light');
  
  // Reset glows
  light.classList.remove('glow-cyan', 'glow-green', 'glow-red', 'glow-yellow');
  
  if (state === 'idle') {
    eyeL.setAttribute('d', 'M 70 88 Q 78 80 86 88');
    eyeR.setAttribute('d', 'M 114 88 Q 122 80 130 88');
    mouth.setAttribute('d', 'M 88 106 Q 100 114 112 106');
    light.setAttribute('fill', '#38bdf8');
    light.classList.add('glow-cyan');
  } else if (state === 'happy') {
    eyeL.setAttribute('d', 'M 68 88 Q 78 74 88 88');
    eyeR.setAttribute('d', 'M 112 88 Q 122 74 132 88');
    mouth.setAttribute('d', 'M 84 102 Q 100 122 116 102');
    light.setAttribute('fill', '#10b981');
    light.classList.add('glow-green');
  } else if (state === 'sad') {
    eyeL.setAttribute('d', 'M 70 82 Q 78 90 86 82');
    eyeR.setAttribute('d', 'M 114 82 Q 122 90 130 82');
    mouth.setAttribute('d', 'M 88 112 Q 100 102 112 112');
    light.setAttribute('fill', '#ef4444');
    light.classList.add('glow-red');
  } else if (state === 'thinking') {
    eyeL.setAttribute('d', 'M 70 85 H 86');
    eyeR.setAttribute('d', 'M 114 85 H 130');
    mouth.setAttribute('d', 'M 92 108 L 108 108');
    light.setAttribute('fill', '#f59e0b');
    light.classList.add('glow-yellow');
  }
}

/* ==========================================================================
   NAVIGATION & SCREEN FLOW
   ========================================================================== */
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

function selectDifficulty(diff) {
  playSound('click');
  gameState.difficulty = diff;
  
  // Update badges
  const badge = document.getElementById('current-difficulty-badge');
  badge.textContent = diff === 'easy' ? '쉬운 단계' : '어려운 단계';
  badge.style.background = diff === 'easy' ? 'var(--success-light)' : 'var(--warning-light)';
  badge.style.color = diff === 'easy' ? 'var(--success)' : 'var(--warning)';
  badge.style.borderColor = diff === 'easy' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)';

  showScreen('screen-turn-decide');
  resetDecideScreen();
}

/* ==========================================================================
   TURN DECIDER (선/후공 결정)
   ========================================================================== */
function resetDecideScreen() {
  gameState.playerDiceVal = 0;
  gameState.computerDiceVal = 0;
  
  document.getElementById('decide-val-player').textContent = '-';
  document.getElementById('decide-val-computer').textContent = '-';
  document.getElementById('decide-result-msg').innerHTML = '나의 주사위를 먼저 굴려주세요!';
  
  document.getElementById('btn-roll-decide-player').className = 'btn btn-primary';
  document.getElementById('btn-roll-decide-player').disabled = false;
  
  document.getElementById('btn-roll-decide-computer').className = 'btn btn-disabled';
  document.getElementById('btn-roll-decide-computer').textContent = '대기 중...';
  
  document.getElementById('btn-start-game').classList.add('hidden');
  
  // Reset dice transforms
  document.getElementById('dice-decide-player').style.transform = 'rotateX(-15deg) rotateY(15deg)';
  document.getElementById('dice-decide-computer').style.transform = 'rotateX(-15deg) rotateY(15deg)';
}

async function rollDecidePlayer() {
  playSound('click');
  const btn = document.getElementById('btn-roll-decide-player');
  btn.disabled = true;
  btn.className = 'btn btn-disabled';
  
  // Random roll
  const rollVal = Math.floor(Math.random() * 6) + 1;
  
  playSound('roll');
  await animateDice('dice-decide-player', rollVal);
  
  document.getElementById('decide-val-player').textContent = rollVal;
  
  if (gameState.playMode === 'multi' && db && gameState.gameRoomId) {
    gameState.playerDiceVal = rollVal;
    db.ref(`games/${gameState.gameRoomId}/rolls/${gameState.myUid}`).set(rollVal);
  } else {
    // Single player logic
    gameState.playerDiceVal = rollVal;
    document.getElementById('decide-result-msg').innerHTML = '컴퓨터가 주사위를 굴립니다...';
    
    setTimeout(() => {
      rollDecideComputer();
    }, 1000);
  }
}

async function rollDecideComputer() {
  // Random roll
  gameState.computerDiceVal = Math.floor(Math.random() * 6) + 1;
  
  playSound('roll');
  await animateDice('dice-decide-computer', gameState.computerDiceVal);
  
  document.getElementById('decide-val-computer').textContent = gameState.computerDiceVal;
  
  // Evaluate who goes first
  setTimeout(() => {
    let msg = '';
    if (gameState.playerDiceVal > gameState.computerDiceVal) {
      gameState.turnOrder = ['player', 'computer'];
      msg = `🎉 내가 <strong>${gameState.playerDiceVal}</strong>, 컴퓨터가 <strong>${gameState.computerDiceVal}</strong>이 나와서 <span class="highlight" style="color: var(--primary)">내가 먼저 시작</span>합니다!`;
      playSound('success');
    } else if (gameState.playerDiceVal < gameState.computerDiceVal) {
      gameState.turnOrder = ['computer', 'player'];
      msg = `🤖 내가 <strong>${gameState.playerDiceVal}</strong>, 컴퓨터가 <strong>${gameState.computerDiceVal}</strong>이 나와서 <span class="highlight" style="color: var(--danger)">컴퓨터가 먼저 시작</span>합니다!`;
      playSound('warning');
    } else {
      // Tie
      msg = `🤝 <strong>${gameState.playerDiceVal}</strong>로 비겼습니다! 다시 한번 굴립니다.`;
      playSound('warning');
      setTimeout(() => {
        resetDecideScreen();
      }, 2000);
      return;
    }
    
    document.getElementById('decide-result-msg').innerHTML = msg;
    document.getElementById('btn-start-game').classList.remove('hidden');
  }, 500); // Small delay for visual pacing
}

async function animateDice(diceId, targetVal) {
  const dice = document.getElementById(diceId);
  dice.classList.add('rolling');
  
  return new Promise(resolve => {
    setTimeout(() => {
      dice.classList.remove('rolling');
      const rot = faceRotations[targetVal];
      // Multiply spins for aesthetic roll effect
      const extraX = 1440; // 4 spins
      const extraY = 1440;
      dice.style.transform = `rotateX(${rot.x + extraX}deg) rotateY(${rot.y + extraY}deg)`;
      resolve();
    }, 1200);
  });
}

/* ==========================================================================
   MAIN GAMEPLAY
   ========================================================================== */
function startMainGame() {
  playSound('click');
  gameState.round = 1;
  gameState.scoreStudent = 0;
  gameState.scoreComputer = 0;
  gameState.currentTurnIdx = 0;
  gameState.lastPlayerRoll = 0;
  gameState.lastComputerRoll = 0;
  gameState.playerCorrectWords = [];
  gameState.hintTargetWord = '';
  stopHintTimers();
  
  updateMainScoreboard();
  showScreen('screen-game');
  setRobotExpression('idle');
  
  // Start the round
  startCurrentTurn();
}

function updateMainScoreboard() {
  document.getElementById('current-round').textContent = `${gameState.round} / 5`;
  document.getElementById('score-student').textContent = gameState.scoreStudent;
  document.getElementById('score-computer').textContent = gameState.scoreComputer;
}

function startCurrentTurn() {
  const activePlayer = gameState.turnOrder[gameState.currentTurnIdx];
  
  // Highlight panels
  const playerPanel = document.getElementById('panel-player');
  const compPanel = document.getElementById('panel-computer');
  
  if (activePlayer === 'player') {
    playerPanel.classList.add('active-turn');
    compPanel.classList.remove('active-turn');
    
    // Enable roll button
    const btn = document.getElementById('btn-game-roll-player');
    btn.disabled = false;
    btn.className = 'btn btn-primary';
    
    document.getElementById('speech-bubble').textContent = "여러분의 차례예요! 주사위를 던져주세요.";
    document.getElementById('mission-guide').textContent = "주사위를 던져 미션을 시작하세요!";
    
    // Hide inputs until dice is rolled
    document.getElementById('easy-input-group').classList.add('hidden');
    document.getElementById('hard-input-group').classList.add('hidden');
    document.getElementById('control-input-group').classList.add('hidden');
    
    setRobotExpression('idle');
  } else {
    playerPanel.classList.remove('active-turn');
    compPanel.classList.add('active-turn');
    
    // Disable player button
    const btn = document.getElementById('btn-game-roll-player');
    btn.disabled = true;
    btn.className = 'btn btn-disabled';
    
    document.getElementById('speech-bubble').textContent = "컴퓨터가 주사위를 굴릴 준비를 하고 있어요.";
    document.getElementById('mission-guide').textContent = "컴퓨터가 차례를 수행 중입니다...";
    
    document.getElementById('easy-input-group').classList.add('hidden');
    document.getElementById('hard-input-group').classList.add('hidden');
    document.getElementById('control-input-group').classList.add('hidden');
    
    setRobotExpression('thinking');
    
    // Auto trigger computer turn after small delay
    setTimeout(() => {
      executeComputerTurn();
    }, 1500);
  }
}

/* Player Game Dice Roll */
async function rollGamePlayer() {
  playSound('click');
  const btn = document.getElementById('btn-game-roll-player');
  btn.disabled = true;
  btn.className = 'btn btn-disabled';
  
  // Prevent duplicate player rolls
  let rollVal;
  do {
    rollVal = Math.floor(Math.random() * 6) + 1;
  } while (rollVal === gameState.lastPlayerRoll);
  gameState.lastPlayerRoll = rollVal;
  gameState.activeRollVal = rollVal;
  
  playSound('roll');
  setRobotExpression('thinking');
  await animateDice('dice-game-player', gameState.activeRollVal);
  
  if (gameState.playMode === 'multi' && db && gameState.gameRoomId) {
    db.ref(`games/${gameState.gameRoomId}`).update({
      activeRollVal: rollVal,
      turnState: 'rolled'
    });
  } else {
    setupPlayerInput(gameState.activeRollVal);
  }
}

/* Setup player interface according to difficulty and rolled number */
function setupPlayerInput(rollVal) {
  gameState.hintTargetWord = ''; // Reset target word
  
  const isEven = (rollVal % 2 === 0);
  const typeText = isEven ? "시키고 싶은 일 (성실 생활 도움)" : "시켜서는 안 되는 일 (나의 성실 방해)";
  const colorText = isEven ? "color: var(--success)" : "color: var(--danger)";
  
  document.getElementById('mission-guide').innerHTML = `
    주사위 눈: <strong>${rollVal}</strong> (${isEven ? '짝수' : '홀수'})<br>
    🤖 로봇에게 <span style="${colorText}; font-weight: bold;">${typeText}</span>을 
    <strong>${rollVal}글자</strong>로 완성하세요!
  `;
  
  if (gameState.difficulty === 'easy') {
    setupEasyInput(rollVal, isEven);
  } else {
    const list = isEven ? DB.even[rollVal] : DB.odd[rollVal];
    gameState.hintTargetWord = list[Math.floor(Math.random() * list.length)];
    setupHardInput(rollVal, isEven);
  }
  
  // Start hint timers for user's turn
  startHintTimers();
}

/* EASY MODE: Card Selection Setup */
function setupEasyInput(length, isEven) {
  document.getElementById('easy-input-group').classList.remove('hidden');
  document.getElementById('hard-input-group').classList.add('hidden');
  
  gameState.playerSelectedSyllables = [];
  
  // Render empty slot boxes
  const slotsContainer = document.getElementById('easy-slots');
  slotsContainer.innerHTML = '';
  for (let i = 0; i < length; i++) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.id = `easy-slot-${i}`;
    slot.textContent = '';
    slotsContainer.appendChild(slot);
  }
  
  // Generate cards
  const syllables = generateEasyCards(length, isEven);
  const cardsContainer = document.getElementById('easy-cards-container');
  cardsContainer.innerHTML = '';
  
  syllables.forEach((syllable, index) => {
    const card = document.createElement('div');
    card.className = 'word-card';
    card.textContent = syllable;
    card.onclick = () => selectEasyCard(card, syllable, length);
    cardsContainer.appendChild(card);
  });
  
  // Disable submit initially
  document.getElementById('btn-submit-easy').disabled = true;
  document.getElementById('btn-submit-easy').className = 'btn btn-disabled';
}

function generateEasyCards(length, isEven) {
  const list = isEven ? DB.even[length] : DB.odd[length];
  
  // Choose 2 random distinct words from the list
  const shuffledList = [...list].sort(() => Math.random() - 0.5);
  const word1 = shuffledList[0];
  const word2 = shuffledList[1];
  
  // Save one of these target words to gameState.hintTargetWord for the hints
  gameState.hintTargetWord = word1;
  
  // Collect all characters from these two selected words
  let selected = [];
  
  function addWordSyllables(word) {
    for (let char of word) {
      if (!selected.includes(char)) {
        selected.push(char);
      }
    }
  }
  
  addWordSyllables(word1);
  addWordSyllables(word2);
  
  // Adapt card pool size to dice value
  let targetPoolSize = 10;
  if (length === 4) {
    targetPoolSize = 12;
  } else if (length >= 5) {
    targetPoolSize = 14;
  }
  
  // Fill remaining space with other valid syllables from list (leaving room for distractors)
  for (let i = 2; i < shuffledList.length; i++) {
    if (selected.length >= targetPoolSize - 2) break;
    addWordSyllables(shuffledList[i]);
  }
  
  // Add distractor syllables of opposite category
  const distractors = isEven ? 
    ['대', '신', '거', '짓', '말', '욕', '나', '쁜', '놀', '리', '대', '필', '꾀', '벌', '잠'] : 
    ['공', '부', '독', '서', '청', '소', '운', '동', '알', '림', '기', '상', '스', '스', '로'];
    
  while (selected.length < targetPoolSize) {
    const dist = distractors[Math.floor(Math.random() * distractors.length)];
    if (!selected.includes(dist)) {
      selected.push(dist);
    }
  }
  
  // Final shuffle
  selected.sort(() => Math.random() - 0.5);
  return selected;
}

function selectEasyCard(cardElement, syllable, maxLength) {
  if (gameState.playerSelectedSyllables.length >= maxLength) return;
  
  playSound('click');
  
  gameState.playerSelectedSyllables.push({
    char: syllable,
    element: cardElement
  });
  
  cardElement.classList.add('selected');
  
  // Render in slots
  const idx = gameState.playerSelectedSyllables.length - 1;
  const slot = document.getElementById(`easy-slot-${idx}`);
  slot.textContent = syllable;
  slot.classList.add('filled');
  slot.classList.remove('hint-cho'); // Clear consonant hint if filled
  
  // Enable submit button if full
  if (gameState.playerSelectedSyllables.length === maxLength) {
    const submitBtn = document.getElementById('btn-submit-easy');
    submitBtn.disabled = false;
    submitBtn.className = 'btn btn-success';
  }
  
  resetHintTimers();
}

function resetEasySelection() {
  playSound('click');
  gameState.playerSelectedSyllables.forEach(item => {
    item.element.classList.remove('selected');
  });
  
  gameState.playerSelectedSyllables = [];
  
  // Clear slots
  document.querySelectorAll('#easy-slots .slot').forEach(slot => {
    slot.textContent = '';
    slot.classList.remove('filled');
    slot.classList.remove('incorrect');
  });
  
  const submitBtn = document.getElementById('btn-submit-easy');
  submitBtn.disabled = true;
  submitBtn.className = 'btn btn-disabled';
  
  resetHintTimers();
}

function submitEasyAnswer() {
  const finalWord = gameState.playerSelectedSyllables.map(i => i.char).join('');
  evaluatePlayerAnswer(finalWord);
}

/* HARD MODE: Text Input Setup */
function setupHardInput(length, isEven) {
  document.getElementById('easy-input-group').classList.add('hidden');
  document.getElementById('hard-input-group').classList.remove('hidden');
  
  const inputEl = document.getElementById('text-answer-input');
  inputEl.value = '';
  inputEl.maxLength = length;
  inputEl.placeholder = `${length}글자 정답 입력`;
  inputEl.focus();
  
  // Render visual slot guides
  const slotsContainer = document.getElementById('hard-slots');
  slotsContainer.innerHTML = '';
  for (let i = 0; i < length; i++) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.id = `hard-slot-${i}`;
    slot.textContent = '';
    slotsContainer.appendChild(slot);
  }
  
  // Disable submit initially
  document.getElementById('btn-submit-hard').disabled = true;
  document.getElementById('btn-submit-hard').className = 'btn btn-disabled';
}

function onHardInputChanged(inputElement) {
  const val = inputElement.value.replace(/\s+/g, ''); // Remove spaces
  const length = parseInt(inputElement.maxLength);
  
  // Update visual slots
  for (let i = 0; i < length; i++) {
    const slot = document.getElementById(`hard-slot-${i}`);
    if (i < val.length) {
      slot.textContent = val[i];
      slot.classList.add('filled');
      slot.classList.remove('hint-cho'); // Clear consonant hint
    } else {
      slot.textContent = '';
      slot.classList.remove('filled');
    }
  }
  
  // Enable submit if length is met
  const submitBtn = document.getElementById('btn-submit-hard');
  if (val.length === length) {
    submitBtn.disabled = false;
    submitBtn.className = 'btn btn-success';
  } else {
    submitBtn.disabled = true;
    submitBtn.className = 'btn btn-disabled';
  }
  
  resetHintTimers();
}

function submitHardAnswer() {
  const val = document.getElementById('text-answer-input').value.replace(/\s+/g, '');
  evaluatePlayerAnswer(val);
}

/* ==========================================================================
   EVALUATOR & MORAL FILTER
   ========================================================================== */
function checkMoralCorrectness(text, isEven, expectedLength) {
  const val = text.trim();
  
  if (val.length !== expectedLength) {
    return { success: false, message: '글자 수가 맞지 않아요!' };
  }

  // 1. Direct match in DB
  const list = isEven ? DB.even[expectedLength] : DB.odd[expectedLength];
  if (list && list.includes(val)) {
    return { success: true, message: '완벽해요! 교과서에 나오는 올바른 성실 다짐이에요.' };
  }

  // 2. Keyword fallback validation
  if (isEven) {
    // 짝수: 시키고 싶은 일 (성실 생활 도움)
    const positiveKeywords = ['공부', '독서', '청소', '정리', '기상', '양치', '운동', '알림', '도움', '깨워', '단어', '일찍', '학습', '시간', '준비', '씻기', '기록', '스스로', '숙제', '학습'];
    const negativeKeywords = ['대신', '거짓말', '욕', '나쁜', '놀리', '게임', '심부름', '꾀', '잠', '벌', '돈', '화', '싸움', '대리', '훔치', '대필'];
    
    const hasPositive = positiveKeywords.some(kw => val.includes(kw));
    const hasNegative = negativeKeywords.some(kw => val.includes(kw));
    
    if (hasPositive && !hasNegative) {
      return { success: true, message: '좋은 다짐이에요! 성실한 행동을 돕는 보조적인 일입니다.' };
    } else if (hasNegative) {
      return { success: false, message: '성실 로봇에게 나를 대신해서 힘든 일을 다 시키거나 비도덕적인 일을 하도록 만드는 내용이 들어있어요.' };
    } else {
      return { success: true, message: '글자 수는 맞았어요! 로봇이 나의 성실한 생활에 어떻게 도움을 주는지 다짐해 보세요!', warn: true };
    }
  } else {
    // 홀수: 시켜서는 안 되는 일 (나의 성실을 방해)
    const negativeKeywords = ['대신', '거짓말', '욕', '나쁜', '놀리', '게임', '심부름', '꾀', '잠', '벌', '돈', '화', '싸움', '대리', '훔치', '대필', '일기', '시험', '숙제'];
    const positiveKeywords = ['공부', '독서', '청소', '정리', '양치', '운동', '학습', '시간', '준비', '스스로'];
    
    const hasNegative = negativeKeywords.some(kw => val.includes(kw));
    const containsSelfAction = positiveKeywords.some(kw => val.includes(kw));
    
    if (hasNegative) {
      return { success: true, message: '맞아요! 스스로 해야 할 일(공부, 숙제 등)을 대신 시키거나 나쁜 습관을 로봇에게 가르쳐선 안 돼요.' };
    } else if (containsSelfAction && !val.includes('대신')) {
      return { success: false, message: '이건 내가 주도적으로 해야 하는 좋은 행동이에요. 로봇에게 시켜선 안 되는 나쁜/의존 행동을 홀수 눈금에 적어야 합니다.' };
    } else {
      return { success: true, message: '글자 수는 맞았어요! 스스로 공부/일기/청소를 하지 않고 로봇에게만 떠넘기는 행동인지 확인해 볼까요?', warn: true };
    }
  }
}

function evaluatePlayerAnswer(answerText) {
  stopHintTimers(); // Stop hint timers immediately
  
  const isEven = (gameState.activeRollVal % 2 === 0);
  const result = checkMoralCorrectness(answerText, isEven, gameState.activeRollVal);
  
  // Hide answer inputs
  document.getElementById('easy-input-group').classList.add('hidden');
  document.getElementById('hard-input-group').classList.add('hidden');
  
  if (gameState.playMode === 'multi' && db && gameState.gameRoomId) {
    let scoreGained = 0;
    if (result.success) {
      scoreGained = result.warn ? 5 : 10;
      gameState.playerCorrectWords.push(answerText);
    }
    
    // Write answer and update my score in Firebase
    db.ref('games/' + gameState.gameRoomId + '/scores/' + gameState.myUid).transaction((currentScore) => {
      return (currentScore || 0) + scoreGained;
    });
    
    db.ref('games/' + gameState.gameRoomId + '/answers/' + gameState.myUid).set(answerText);
    db.ref('games/' + gameState.gameRoomId + '/turnState').set('submitted');
  } else {
    // Single player logic
    const speechBubble = document.getElementById('speech-bubble');
    const actionGroup = document.getElementById('control-input-group');
    const nextBtn = document.getElementById('btn-next-step');
    actionGroup.classList.remove('hidden');
    nextBtn.classList.remove('hidden');
    
    // Color code slot boxes according to outcome
    const slotsId = gameState.difficulty === 'easy' ? 'easy-slots' : 'hard-slots';
    const slots = document.querySelectorAll(`#${slotsId} .slot`);
    
    if (result.success) {
      // Save correct answers for Sincerity Certificate
      gameState.playerCorrectWords.push(answerText);
      
      if (result.warn) {
        // Correct length but warning
        playSound('warning');
        setRobotExpression('thinking');
        gameState.scoreStudent += 5; // Partial points
        speechBubble.innerHTML = `🤖 <strong>경고 및 힌트!</strong> '${answerText}'(은)는 글자 수는 맞았지만 조금 아쉬워요! <br><strong>이유:</strong> ${result.message} (+5점 획득)`;
      } else {
        // Perfect match
        playSound('success');
        setRobotExpression('happy');
        gameState.scoreStudent += 10;
        speechBubble.innerHTML = `🎉 <strong>정답입니다!</strong> '${answerText}'(은)는 올바른 도덕적 생각입니다. <br><strong>이유:</strong> ${result.message} (+10점 획득)`;
      }
    } else {
      // Incorrect answer
      playSound('fail');
      setRobotExpression('sad');
      speechBubble.innerHTML = `❌ <strong>틀렸습니다!</strong> '${answerText}'(은)는 이번 미션에 맞지 않아요.<br><strong>이유:</strong> ${result.message} (0점)`;
      
      // Highlight red slots
      slots.forEach(slot => slot.classList.add('incorrect'));
    }
    
    updateMainScoreboard();
  }
}

/* ==========================================================================
   COMPUTER PLAY TURN
   ========================================================================== */
async function executeComputerTurn() {
  // Prevent duplicate computer rolls
  let rollVal;
  do {
    rollVal = Math.floor(Math.random() * 6) + 1;
  } while (rollVal === gameState.lastComputerRoll);
  gameState.lastComputerRoll = rollVal;
  gameState.activeRollVal = rollVal;
  
  const isEven = (gameState.activeRollVal % 2 === 0);
  
  // Perform roll
  await animateDice('dice-game-computer', gameState.activeRollVal);
  
  // Select answer from database
  const list = isEven ? DB.even[gameState.activeRollVal] : DB.odd[gameState.activeRollVal];
  const compAnswer = list[Math.floor(Math.random() * list.length)];
  
  // Visual delay for reading computer's roll
  setTimeout(() => {
    playSound('success');
    setRobotExpression('happy');
    
    gameState.scoreComputer += 10;
    updateMainScoreboard();
    
    const roleText = isEven ? '시키고 싶은 일(짝수)' : '시켜서는 안 되는 일(홀수)';
    const colorText = isEven ? "color: var(--success)" : "color: var(--danger)";
    
    document.getElementById('speech-bubble').innerHTML = `
      🤖 <strong>컴퓨터 차례 완료!</strong><br>
      주사위 눈: <strong>${gameState.activeRollVal}</strong> (${isEven ? '짝수' : '홀수'})<br>
      로봇에게 <span style="${colorText}; font-weight: bold;">${roleText}</span>로 
      컴퓨터는 <strong>'${compAnswer}'</strong>(을)를 제시하여 미션에 성공했습니다! (+10점)
    `;
    
    // Show Next button
    const actionGroup = document.getElementById('control-input-group');
    const nextBtn = document.getElementById('btn-next-step');
    actionGroup.classList.remove('hidden');
    nextBtn.classList.remove('hidden');
  }, 1000);
}

/* Proceed to next player's turn or next round */
function proceedNextStep() {
  stopHintTimers(); // Stop hint timers on step transition
  playSound('click');
  document.getElementById('btn-next-step').classList.add('hidden');
  document.getElementById('control-input-group').classList.add('hidden');
  
  if (gameState.playMode === 'multi' && db && gameState.gameRoomId) {
    // Only the active player writes the turn state update to avoid conflicts
    if (gameState.isMyTurn) {
      db.ref('games/' + gameState.gameRoomId).once('value', (snapshot) => {
        const game = snapshot.val();
        if (!game) return;
        
        let nextTurnIdx = game.currentTurnIdx + 1;
        
        if (nextTurnIdx < game.turnOrder.length) {
          // Switch turn to the other player in the same round
          db.ref('games/' + gameState.gameRoomId).update({
            currentTurnIdx: nextTurnIdx,
            currentTurn: game.turnOrder[nextTurnIdx],
            turnState: 'idle',
            activeRollVal: 0
          });
        } else {
          // Both finished their turns, round ends
          let nextRound = game.currentRound + 1;
          
          if (nextRound <= 5) {
            db.ref('games/' + gameState.gameRoomId).update({
              currentRound: nextRound,
              currentTurnIdx: 0,
              currentTurn: game.turnOrder[0],
              turnState: 'idle',
              activeRollVal: 0,
              rolls: {
                [game.player1]: 0,
                [game.player2]: 0
              },
              answers: {
                [game.player1]: '',
                [game.player2]: ''
              }
            });
          } else {
            // Game ended
            db.ref('games/' + gameState.gameRoomId).update({
              state: 'finished'
            });
          }
        }
      });
    }
  } else {
    // Single player logic
    gameState.currentTurnIdx++;
    
    if (gameState.currentTurnIdx < gameState.turnOrder.length) {
      // Next player in this round
      startCurrentTurn();
    } else {
      // Both finished their turns, round ends
      gameState.round++;
      gameState.currentTurnIdx = 0;
      
      if (gameState.round <= 5) {
        updateMainScoreboard();
        startCurrentTurn();
      } else {
        // Game ended
        finishGame();
      }
    }
  }
}

/* ==========================================================================
   4. FINAL RESULTS & SUMMARY
   ========================================================================== */
function finishGame() {
  stopHintTimers();
  playSound('fanfare');
  showScreen('screen-result');
  
  document.getElementById('final-score-student').textContent = gameState.scoreStudent;
  document.getElementById('final-score-computer').textContent = gameState.scoreComputer;
  
  // Classroom cooperative scoring display
  const totalScore = gameState.scoreStudent + gameState.scoreComputer;
  document.getElementById('classroom-sincerity-score').textContent = totalScore + '점';
  
  // Fill cooperative index bar (max possible score is 100: 5 rounds * 10 max points * 2 players)
  const percentage = Math.min((totalScore / 100) * 100, 100);
  document.getElementById('sincerity-progress').style.width = percentage + '%';
  
  const verdict = document.getElementById('final-verdict');
  if (gameState.scoreStudent > gameState.scoreComputer) {
    verdict.textContent = "🏆 축하합니다! 컴퓨터를 꺾고 승리하였습니다! 성실 생활을 아주 잘 이해하고 있군요!";
    verdict.style.color = "var(--success)";
  } else if (gameState.scoreStudent < gameState.scoreComputer) {
    verdict.textContent = "🤖 컴퓨터와 함께 열심히 대결해 보았어요! 성실 로봇 사용법을 되새기며 더 멋진 어린이가 되어봐요!";
    verdict.style.color = "var(--primary)";
  } else {
    verdict.textContent = "🤝 무승부입니다! 둘 다 성실한 로봇 사용법을 아주 잘 알고 있네요!";
    verdict.style.color = "var(--warning)";
  }
  
  // Hide previous certificate display and clear fields
  document.getElementById('certificate-card').classList.add('hidden');
  document.getElementById('student-name-input').value = '';
}

function restartGame() {
  stopHintTimers();
  playSound('click');
  
  // Restore computer label in scoreboard
  document.querySelector('.score-item.computer .label').textContent = '컴퓨터';
  document.querySelector('.final-score.computer .label').textContent = '컴퓨터';
  document.querySelector('.decide-card.computer h3').textContent = '컴퓨터';
  
  // If we were in multiplayer, disconnect and clean up
  if (gameState.playMode === 'multi' && db && gameState.myUid) {
    db.ref('users/' + gameState.myUid).remove();
    if (gameState.gameRoomId) {
      db.ref('games/' + gameState.gameRoomId).remove();
    }
    // Remove listeners
    db.ref('users').off();
    db.ref('leaderboard').off();
    db.ref('invites/' + gameState.myUid).off();
    if (gameState.gameRoomId) {
      db.ref('games/' + gameState.gameRoomId).off();
    }
  }
  
  gameState.playMode = 'single';
  gameState.myUid = '';
  gameState.myName = '';
  gameState.opponentUid = '';
  gameState.opponentName = '';
  gameState.gameRoomId = '';
  gameState.isMyTurn = false;
  gameState.isInviter = false;
  
  // Hide sidebar
  document.getElementById('game-sidebar').classList.add('hidden');
  
  showScreen('screen-mode-select');
}

/* ==========================================================================
   HINT TIMERS & SYSTEM IMPLEMENTATION
   ========================================================================== */
let hintTimer5s = null;
let hintTimer10s = null;

function startHintTimers() {
  stopHintTimers();
  
  const isEven = (gameState.activeRollVal % 2 === 0);
  const targetLength = gameState.activeRollVal;
  
  // Fallback if hintTargetWord is not generated (e.g. Hard Mode)
  if (!gameState.hintTargetWord) {
    const list = isEven ? DB.even[targetLength] : DB.odd[targetLength];
    gameState.hintTargetWord = list[Math.floor(Math.random() * list.length)];
  }
  
  // 5s timer: show initial consonant hints
  hintTimer5s = setTimeout(() => {
    showConsonantHint();
  }, 5000);
  
  // 10s timer: show blinking hints
  hintTimer10s = setTimeout(() => {
    showBlinkingHint();
  }, 10000);
}

function stopHintTimers() {
  if (hintTimer5s) {
    clearTimeout(hintTimer5s);
    hintTimer5s = null;
  }
  if (hintTimer10s) {
    clearTimeout(hintTimer10s);
    hintTimer10s = null;
  }
  
  clearVisualHints();
}

function resetHintTimers() {
  const length = gameState.activeRollVal;
  let isFull = false;
  
  if (gameState.difficulty === 'easy') {
    isFull = (gameState.playerSelectedSyllables.length === length);
  } else {
    const val = document.getElementById('text-answer-input').value.replace(/\s+/g, '');
    isFull = (val.length === length);
  }
  
  stopHintTimers();
  
  // Only restart if the user hasn't filled all slots
  if (!isFull) {
    startHintTimers();
  }
}

function getInitialConsonant(char) {
  const charCode = char.charCodeAt(0) - 0xAC00;
  if (charCode >= 0 && charCode < 11172) {
    const choIndex = Math.floor(charCode / 588);
    const choList = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    return choList[choIndex];
  }
  return char;
}

function showConsonantHint() {
  const targetWord = gameState.hintTargetWord;
  if (!targetWord) return;
  
  if (gameState.difficulty === 'easy') {
    for (let i = 0; i < targetWord.length; i++) {
      const slot = document.getElementById(`easy-slot-${i}`);
      // Only display hint if slot is not filled by the user
      if (slot && !slot.classList.contains('filled')) {
        slot.textContent = getInitialConsonant(targetWord[i]);
        slot.classList.add('hint-cho');
      }
    }
  } else {
    for (let i = 0; i < targetWord.length; i++) {
      const slot = document.getElementById(`hard-slot-${i}`);
      if (slot && !slot.classList.contains('filled')) {
        slot.textContent = getInitialConsonant(targetWord[i]);
        slot.classList.add('hint-cho');
      }
    }
  }
}

function showBlinkingHint() {
  const targetWord = gameState.hintTargetWord;
  if (!targetWord) return;
  
  if (gameState.difficulty === 'easy') {
    // Highlight matching cards that corresponds to target word characters
    const cards = document.querySelectorAll('#easy-cards-container .word-card');
    const targetChars = targetWord.split('');
    
    cards.forEach(card => {
      if (targetChars.includes(card.textContent) && !card.classList.contains('selected')) {
        card.classList.add('hint-blink');
      }
    });
  } else {
    // Show full characters blinking in hard slots
    for (let i = 0; i < targetWord.length; i++) {
      const slot = document.getElementById(`hard-slot-${i}`);
      if (slot && !slot.classList.contains('filled')) {
        slot.textContent = targetWord[i];
        slot.classList.remove('hint-cho');
        slot.classList.add('hint-full-blink');
      }
    }
  }
}

function clearVisualHints() {
  // Clear Easy slots
  document.querySelectorAll('#easy-slots .slot').forEach(slot => {
    if (!slot.classList.contains('filled')) {
      slot.textContent = '';
      slot.classList.remove('hint-cho');
      slot.classList.remove('hint-full-blink');
    }
  });
  
  // Clear Hard slots
  document.querySelectorAll('#hard-slots .slot').forEach(slot => {
    if (!slot.classList.contains('filled')) {
      slot.textContent = '';
      slot.classList.remove('hint-cho');
      slot.classList.remove('hint-full-blink');
    }
  });
  
  // Clear card blinking highlights
  document.querySelectorAll('#easy-cards-container .word-card').forEach(card => {
    card.classList.remove('hint-blink');
  });
}

/* ==========================================================================
   SINCERITY CERTIFICATE GENERATION
   ========================================================================== */
function generateCertificate() {
  playSound('click');
  const nameInput = document.getElementById('student-name-input').value.trim();
  const certName = nameInput ? nameInput : '성실한 어린이';
  
  document.getElementById('cert-name').textContent = certName;
  
  // Populate promises list
  const listContainer = document.getElementById('cert-promises-list');
  listContainer.innerHTML = '';
  
  // Deduplicate and filter out warnings
  const uniqueWords = [...new Set(gameState.playerCorrectWords)];
  
  if (uniqueWords.length > 0) {
    uniqueWords.forEach(word => {
      const li = document.createElement('li');
      li.textContent = `'${word}' 다짐 바르게 지키기`;
      listContainer.appendChild(li);
    });
  } else {
    // Default promises if player failed all rounds
    const defaults = ['스스로 공부하는 어린이가 되기', '내 일을 로봇에게 대신 시키지 않기', '성실한 습관을 실천하기'];
    defaults.forEach(promise => {
      const li = document.createElement('li');
      li.textContent = promise;
      listContainer.appendChild(li);
    });
  }
  
  // Add current date in Korean
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const date = today.getDate();
  document.getElementById('cert-date').textContent = `${year}년 ${month}월 ${date}일`;
  
  // Display certificate card
  const certCard = document.getElementById('certificate-card');
  certCard.classList.remove('hidden');
  
  // Scroll to certificate smoothly
  certCard.scrollIntoView({ behavior: 'smooth' });
  
  playSound('fanfare');
}

function printCertificate() {
  playSound('click');
  window.print();
}

/* ==========================================================================
   MULTIPLAYER ONLINE SYSTEM (Firebase Integration)
   ========================================================================== */

function initFirebase() {
  if (db) return;
  if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    db = firebase.database();
  } else {
    console.error("Firebase SDK is not loaded.");
  }
}

function selectPlayMode(mode) {
  playSound('click');
  gameState.playMode = mode;
  if (mode === 'single') {
    document.getElementById('nickname-input-box').classList.add('hidden');
    showScreen('screen-difficulty');
  } else {
    document.getElementById('nickname-input-box').classList.remove('hidden');
    initFirebase();
  }
}

function joinLobby() {
  const nameInput = document.getElementById('lobby-nickname-input').value.trim();
  if (!nameInput) {
    alert('이름을 입력해 주세요!');
    return;
  }
  playSound('click');
  gameState.myName = nameInput;
  
  // Generate a unique UID for this session
  gameState.myUid = 'user_' + Math.random().toString(36).substring(2, 9);
  
  document.getElementById('my-lobby-name').textContent = gameState.myName;
  
  // Show lobby screen and sidebar
  showScreen('screen-lobby');
  document.getElementById('game-sidebar').classList.remove('hidden');
  
  // Add to online users list in Firebase
  const userRef = db.ref('users/' + gameState.myUid);
  userRef.set({
    uid: gameState.myUid,
    name: gameState.myName,
    status: 'lobby',
    difficulty: gameState.multiplayerDifficulty || 'easy',
    lastActive: firebase.database.ServerValue.TIMESTAMP
  });
  
  // Automatically remove user node on disconnect
  userRef.onDisconnect().remove();
  
  // Start database listeners
  listenLobbyUsers();
  listenLeaderboard();
  listenIncomingInvites();
}

function updateLobbyDifficulty() {
  const select = document.getElementById('lobby-difficulty-select');
  gameState.multiplayerDifficulty = select.value;
  if (gameState.playMode === 'multi' && db && gameState.myUid) {
    db.ref('users/' + gameState.myUid).update({
      difficulty: gameState.multiplayerDifficulty
    });
  }
}

function listenLobbyUsers() {
  db.ref('users').on('value', (snapshot) => {
    const users = snapshot.val() || {};
    const listEl = document.getElementById('online-users-list');
    listEl.innerHTML = '';
    
    let hasOthers = false;
    for (let uid in users) {
      if (uid === gameState.myUid) continue;
      
      const user = users[uid];
      hasOthers = true;
      
      const li = document.createElement('li');
      li.className = 'user-item';
      
      const infoDiv = document.createElement('div');
      infoDiv.className = 'user-info';
      
      const nameSpan = document.createElement('span');
      nameSpan.className = 'user-name';
      nameSpan.textContent = user.name;
      
      const statusSpan = document.createElement('span');
      const diffText = user.difficulty === 'easy' ? '쉬운 단계' : '어려운 단계';
      
      const inviteBtn = document.createElement('button');
      
      if (user.status === 'lobby') {
        statusSpan.className = 'user-status waiting';
        statusSpan.textContent = `대기 중 (${diffText})`;
        
        inviteBtn.className = 'btn btn-primary btn-sm btn-invite';
        inviteBtn.textContent = '대결 신청';
        inviteBtn.disabled = false;
        inviteBtn.onclick = () => sendInvite(user.uid, user.name, user.difficulty);
      } else {
        statusSpan.className = 'user-status playing';
        statusSpan.textContent = `대결 중 (${diffText})`;
        
        inviteBtn.className = 'btn btn-disabled btn-sm btn-invite';
        inviteBtn.textContent = '대결 신청';
        inviteBtn.disabled = true;
      }
      
      infoDiv.appendChild(nameSpan);
      infoDiv.appendChild(statusSpan);
      li.appendChild(infoDiv);
      li.appendChild(inviteBtn);
      listEl.appendChild(li);
    }
    
    if (!hasOthers) {
      listEl.innerHTML = '<li class="empty-list">대기실에 다른 친구가 없습니다.</li>';
    }
  });
}

function listenLeaderboard() {
  db.ref('leaderboard').orderByChild('score').limitToLast(10).on('value', (snapshot) => {
    const listEl = document.getElementById('leaderboard-list');
    listEl.innerHTML = '';
    
    const entries = [];
    snapshot.forEach((child) => {
      entries.push(child.val());
    });
    
    entries.reverse(); // Descending order
    
    if (entries.length > 0) {
      entries.forEach((entry, idx) => {
        const li = document.createElement('li');
        li.className = 'rank-item';
        
        const rankSpan = document.createElement('span');
        rankSpan.className = 'rank-number';
        rankSpan.textContent = idx + 1;
        
        const detailsDiv = document.createElement('div');
        detailsDiv.className = 'rank-details';
        
        const nameSpan = document.createElement('span');
        nameSpan.className = 'rank-name';
        nameSpan.textContent = entry.name;
        
        const date = new Date(entry.timestamp);
        const dateStr = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
        const timeSpan = document.createElement('span');
        timeSpan.className = 'rank-time';
        timeSpan.textContent = dateStr;
        
        detailsDiv.appendChild(nameSpan);
        detailsDiv.appendChild(timeSpan);
        
        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'rank-score';
        scoreSpan.textContent = `${entry.score}점`;
        
        li.appendChild(rankSpan);
        li.appendChild(detailsDiv);
        li.appendChild(scoreSpan);
        
        listEl.appendChild(li);
      });
    } else {
      listEl.innerHTML = '<li class="empty-list">랭킹 정보가 없습니다.</li>';
    }
  });
}

function sendInvite(targetUid, targetName, targetDiff) {
  playSound('click');
  
  const inviteId = db.ref('invites').push().key;
  gameState.sentInviteId = inviteId;
  
  db.ref('invites/' + inviteId).set({
    inviteId: inviteId,
    from: gameState.myUid,
    fromName: gameState.myName,
    to: targetUid,
    toName: targetName,
    difficulty: targetDiff,
    status: 'pending',
    timestamp: firebase.database.ServerValue.TIMESTAMP
  });
  
  alert(`${targetName} 학생에게 대결 신청을 보냈습니다. 상대방이 수락하기를 기다리는 중...`);
  
  db.ref('invites/' + inviteId).on('value', (snapshot) => {
    const invite = snapshot.val();
    if (!invite) return;
    
    if (invite.status === 'accepted') {
      db.ref('invites/' + inviteId).off();
      db.ref('invites/' + inviteId).remove();
      createGameRoom(invite);
    } else if (invite.status === 'declined') {
      db.ref('invites/' + inviteId).off();
      db.ref('invites/' + inviteId).remove();
      alert(`${targetName} 학생이 대결 신청을 거절했습니다.`);
    }
  });
}

function listenIncomingInvites() {
  db.ref('invites').orderByChild('to').equalTo(gameState.myUid).on('child_added', (snapshot) => {
    const invite = snapshot.val();
    if (!invite || invite.status !== 'pending') return;
    
    gameState.incomingInvite = invite;
    document.getElementById('invite-msg').innerHTML = `<strong>${invite.fromName}</strong> 학생이 대결을 신청했습니다.<br>(난이도: ${invite.difficulty === 'easy' ? '쉬운 단계' : '어려운 단계'})<br>수락하시겠습니까?`;
    document.getElementById('invite-modal').classList.remove('hidden');
    playSound('warning');
  });
  
  db.ref('games').on('child_added', (snapshot) => {
    const game = snapshot.val();
    if (!game || game.state !== 'playing') return;
    
    if (game.player2 === gameState.myUid && !gameState.gameRoomId) {
      gameState.gameRoomId = game.roomId;
      gameState.opponentUid = game.player1;
      gameState.opponentName = game.player1Name;
      gameState.isInviter = false;
      gameState.difficulty = game.difficulty;
      
      db.ref('users/' + gameState.myUid).update({ status: 'playing' });
      document.getElementById('invite-modal').classList.add('hidden');
      
      joinGameRoom(game.roomId);
    }
  });
}

function acceptInvite() {
  playSound('click');
  document.getElementById('invite-modal').classList.add('hidden');
  const invite = gameState.incomingInvite;
  if (!invite) return;
  
  db.ref('invites/' + invite.inviteId).update({
    status: 'accepted'
  });
}

function declineInvite() {
  playSound('click');
  document.getElementById('invite-modal').classList.add('hidden');
  const invite = gameState.incomingInvite;
  if (!invite) return;
  
  db.ref('invites/' + invite.inviteId).update({
    status: 'declined'
  });
  gameState.incomingInvite = null;
}

function createGameRoom(invite) {
  const roomId = 'room_' + invite.inviteId;
  gameState.gameRoomId = roomId;
  gameState.opponentUid = invite.to;
  gameState.opponentName = invite.toName;
  gameState.isInviter = true;
  gameState.difficulty = invite.difficulty;
  
  const turnOrder = Math.random() < 0.5 ? [gameState.myUid, gameState.opponentUid] : [gameState.opponentUid, gameState.myUid];
  
  const roomData = {
    roomId: roomId,
    player1: gameState.myUid,
    player2: gameState.opponentUid,
    player1Name: gameState.myName,
    player2Name: gameState.opponentName,
    difficulty: invite.difficulty,
    currentRound: 1,
    turnOrder: turnOrder,
    currentTurnIdx: 0,
    currentTurn: turnOrder[0],
    turnState: 'deciding',
    activeRollVal: 0,
    state: 'playing',
    scores: {
      [gameState.myUid]: 0,
      [gameState.opponentUid]: 0
    },
    rolls: {
      [gameState.myUid]: 0,
      [gameState.opponentUid]: 0
    },
    answers: {
      [gameState.myUid]: '',
      [gameState.opponentUid]: ''
    },
    createdTime: firebase.database.ServerValue.TIMESTAMP
  };
  
  db.ref('games/' + roomId).set(roomData).then(() => {
    joinGameRoom(roomId);
  });
  
  db.ref('users/' + gameState.myUid).update({ status: 'playing' });
  db.ref('users/' + gameState.opponentUid).update({ status: 'playing' });
}

function joinGameRoom(roomId) {
  gameState.gameRoomId = roomId;
  
  const badge = document.getElementById('current-difficulty-badge');
  badge.textContent = gameState.difficulty === 'easy' ? '쉬운 단계' : '어려운 단계';
  badge.style.background = gameState.difficulty === 'easy' ? 'var(--success-light)' : 'var(--warning-light)';
  badge.style.color = gameState.difficulty === 'easy' ? 'var(--success)' : 'var(--warning)';
  badge.style.borderColor = gameState.difficulty === 'easy' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)';
  
  document.querySelector('.score-item.computer .label').textContent = gameState.opponentName;
  document.querySelector('.final-score.computer .label').textContent = gameState.opponentName;
  document.querySelector('.decide-card.computer h3').textContent = gameState.opponentName;
  
  gameState.round = 1;
  gameState.scoreStudent = 0;
  gameState.scoreComputer = 0;
  gameState.playerCorrectWords = [];
  gameState.hintTargetWord = '';
  stopHintTimers();
  
  showScreen('screen-turn-decide');
  resetDecideScreen();
  
  db.ref('games/' + roomId).on('value', (snapshot) => {
    const game = snapshot.val();
    if (!game) return;
    
    syncMultiplayerState(game);
  });
  
  db.ref('games/' + roomId).onDisconnect().remove();
}

function syncMultiplayerState(game) {
  if (game.state === 'finished') {
    finishMultiplayerGame(game);
    return;
  }
  
  if (game.turnState === 'deciding') {
    if (!document.getElementById('screen-turn-decide').classList.contains('active')) {
      showScreen('screen-turn-decide');
      resetDecideScreen();
    }
    updateMultiplayerDecideScreen(game);
    return;
  }
  
  if (!document.getElementById('screen-game').classList.contains('active')) {
    showScreen('screen-game');
    // Initialize main game screen states
    gameState.round = game.currentRound;
    gameState.scoreStudent = game.scores[gameState.myUid] || 0;
    gameState.scoreComputer = game.scores[gameState.opponentUid] || 0;
    gameState.playerCorrectWords = [];
    gameState.hintTargetWord = '';
    stopHintTimers();
    
    updateMainScoreboard();
    setRobotExpression('idle');
  }
  
  updateMultiplayerPlayScreen(game);
}

async function updateMultiplayerDecideScreen(game) {
  const p1Val = game.rolls ? (game.rolls[game.player1] || 0) : 0;
  const p2Val = game.rolls ? (game.rolls[game.player2] || 0) : 0;
  
  const myRoll = game.rolls ? (game.rolls[gameState.myUid] || 0) : 0;
  const oppRoll = game.rolls ? (game.rolls[gameState.opponentUid] || 0) : 0;
  
  if (myRoll > 0) {
    document.getElementById('decide-val-player').textContent = myRoll;
    document.getElementById('btn-roll-decide-player').className = 'btn btn-disabled';
    document.getElementById('btn-roll-decide-player').disabled = true;
  } else {
    document.getElementById('decide-val-player').textContent = '-';
  }
  
  if (oppRoll > 0) {
    document.getElementById('decide-val-computer').textContent = oppRoll;
    document.getElementById('btn-roll-decide-computer').textContent = '완료';
  } else {
    document.getElementById('decide-val-computer').textContent = '-';
    document.getElementById('btn-roll-decide-computer').textContent = '대기 중...';
  }
  
  if (myRoll > 0 && gameState.playerDiceVal !== myRoll) {
    gameState.playerDiceVal = myRoll;
    await animateDice('dice-decide-player', myRoll);
  }
  if (oppRoll > 0 && gameState.computerDiceVal !== oppRoll) {
    gameState.computerDiceVal = oppRoll;
    await animateDice('dice-decide-computer', oppRoll);
  }
  
  if (myRoll > 0 && oppRoll > 0) {
    let msg = '';
    if (myRoll > oppRoll) {
      msg = `🎉 내가 <strong>${myRoll}</strong>, ${gameState.opponentName} 학생이 <strong>${oppRoll}</strong>이 나와서 <span class="highlight" style="color: var(--primary)">내가 먼저 시작</span>합니다!`;
      playSound('success');
    } else if (myRoll < oppRoll) {
      msg = `👥 내가 <strong>${myRoll}</strong>, ${gameState.opponentName} 학생이 <strong>${oppRoll}</strong>이 나와서 <span class="highlight" style="color: var(--danger)">${gameState.opponentName} 학생이 먼저 시작</span>합니다!`;
      playSound('warning');
    } else {
      msg = `🤝 <strong>${myRoll}</strong>로 비겼습니다! 다시 한번 굴립니다.`;
      playSound('warning');
      
      if (gameState.isInviter) {
        setTimeout(() => {
          db.ref(`games/${gameState.gameRoomId}/rolls`).set({
            [game.player1]: 0,
            [game.player2]: 0
          });
        }, 2000);
      }
      return;
    }
    
    document.getElementById('decide-result-msg').innerHTML = msg;
    
    if (gameState.isInviter) {
      document.getElementById('btn-start-game').classList.remove('hidden');
      document.getElementById('btn-start-game').onclick = () => {
        playSound('click');
        db.ref(`games/${gameState.gameRoomId}`).update({
          turnOrder: game.turnOrder,
          currentTurnIdx: 0,
          currentTurn: game.turnOrder[0],
          turnState: 'idle'
        });
      };
    } else {
      document.getElementById('decide-result-msg').innerHTML += '<br><small>방장이 게임을 곧 시작합니다...</small>';
    }
  } else if (myRoll > 0) {
    document.getElementById('decide-result-msg').innerHTML = `${gameState.opponentName} 학생이 주사위를 굴리기를 기다리는 중...`;
  }
}

function updateMultiplayerPlayScreen(game) {
  gameState.round = game.currentRound;
  gameState.scoreStudent = game.scores[gameState.myUid] || 0;
  gameState.scoreComputer = game.scores[gameState.opponentUid] || 0;
  gameState.turnOrder = game.turnOrder;
  gameState.currentTurnIdx = game.currentTurnIdx;
  gameState.isMyTurn = (game.currentTurn === gameState.myUid);
  gameState.activeRollVal = game.activeRollVal;
  
  updateMainScoreboard();
  
  const playerPanel = document.getElementById('panel-player');
  const compPanel = document.getElementById('panel-computer');
  
  if (gameState.isMyTurn) {
    playerPanel.classList.add('active-turn');
    compPanel.classList.remove('active-turn');
  } else {
    playerPanel.classList.remove('active-turn');
    compPanel.classList.add('active-turn');
  }
  
  const speechBubble = document.getElementById('speech-bubble');
  const missionGuide = document.getElementById('mission-guide');
  
  const rollBtn = document.getElementById('btn-game-roll-player');
  const actionGroup = document.getElementById('control-input-group');
  const nextBtn = document.getElementById('btn-next-step');
  
  if (game.turnState === 'idle') {
    actionGroup.classList.add('hidden');
    nextBtn.classList.add('hidden');
    
    document.getElementById('easy-input-group').classList.add('hidden');
    document.getElementById('hard-input-group').classList.add('hidden');
    
    if (gameState.isMyTurn) {
      rollBtn.disabled = false;
      rollBtn.className = 'btn btn-primary';
      speechBubble.textContent = "나의 차례예요! 주사위를 던져주세요.";
      missionGuide.textContent = "주사위를 던져 미션을 시작하세요!";
    } else {
      rollBtn.disabled = true;
      rollBtn.className = 'btn btn-disabled';
      speechBubble.textContent = `${gameState.opponentName} 학생이 주사위를 굴릴 준비를 하고 있어요.`;
      missionGuide.textContent = `${gameState.opponentName} 학생의 차례 진행 중...`;
    }
    setRobotExpression('idle');
  } 
  else if (game.turnState === 'rolled') {
    rollBtn.disabled = true;
    rollBtn.className = 'btn btn-disabled';
    
    const activeDiceVal = game.activeRollVal;
    if (gameState.isMyTurn) {
      setupPlayerInput(activeDiceVal);
    } else {
      if (gameState.computerDiceVal !== activeDiceVal) {
        gameState.computerDiceVal = activeDiceVal;
        animateOpponentDice(activeDiceVal);
      }
      
      const isEven = (activeDiceVal % 2 === 0);
      const roleText = isEven ? '시키고 싶은 일(짝수)' : '시켜서는 안 되는 일(홀수)';
      speechBubble.innerHTML = `🤖 ${gameState.opponentName} 학생이 주사위 <strong>${activeDiceVal}</strong> (${isEven ? '짝수' : '홀수'})을 굴렸습니다.`;
      missionGuide.innerHTML = `${gameState.opponentName} 학생이 <strong>${activeDiceVal}글자</strong>로 된 <strong>${roleText}</strong> 미션을 수행하는 중입니다.`;
    }
  } 
  else if (game.turnState === 'submitted') {
    showMultiplayerFeedback(game);
  }
}

async function animateOpponentDice(rollVal) {
  playSound('roll');
  setRobotExpression('thinking');
  await animateDice('dice-game-computer', rollVal);
}

function showMultiplayerFeedback(game) {
  const activeDiceVal = game.activeRollVal;
  const isEven = (activeDiceVal % 2 === 0);
  const turnOwnerUid = game.currentTurn;
  const isOwner = (turnOwnerUid === gameState.myUid);
  
  const submitterName = isOwner ? '나' : gameState.opponentName;
  const answerText = game.answers ? (game.answers[turnOwnerUid] || '') : '';
  
  const result = checkMoralCorrectness(answerText, isEven, activeDiceVal);
  
  document.getElementById('easy-input-group').classList.add('hidden');
  document.getElementById('hard-input-group').classList.add('hidden');
  
  const speechBubble = document.getElementById('speech-bubble');
  const actionGroup = document.getElementById('control-input-group');
  const nextBtn = document.getElementById('btn-next-step');
  
  actionGroup.classList.remove('hidden');
  
  if (gameState.isMyTurn) {
    nextBtn.classList.remove('hidden');
    nextBtn.textContent = '다음 차례로';
  } else {
    nextBtn.classList.add('hidden');
  }
  
  const slotsId = isOwner ? (gameState.difficulty === 'easy' ? 'easy-slots' : 'hard-slots') : null;
  if (slotsId) {
    const slots = document.querySelectorAll(`#${slotsId} .slot`);
    if (!result.success) {
      slots.forEach(slot => slot.classList.add('incorrect'));
    }
  }
  
  if (result.success) {
    if (isOwner && !gameState.playerCorrectWords.includes(answerText)) {
      gameState.playerCorrectWords.push(answerText);
    }
    
    if (result.warn) {
      playSound('warning');
      setRobotExpression('thinking');
      speechBubble.innerHTML = `🤖 <strong>${submitterName}</strong>: '${answerText}' (은)는 글자 수는 맞았지만 조금 아쉬워요! <br><strong>이유:</strong> ${result.message} (+5점 획득)`;
    } else {
      playSound('success');
      setRobotExpression('happy');
      speechBubble.innerHTML = `🎉 <strong>${submitterName}</strong>: '${answerText}' (은)는 올바른 도덕적 생각입니다. <br><strong>이유:</strong> ${result.message} (+10점 획득)`;
    }
  } else {
    playSound('fail');
    setRobotExpression('sad');
    speechBubble.innerHTML = `❌ <strong>${submitterName}</strong>: '${answerText}' (은)는 이번 미션에 맞지 않아요.<br><strong>이유:</strong> ${result.message} (0점)`;
  }
}

function finishMultiplayerGame(game) {
  stopHintTimers();
  playSound('fanfare');
  showScreen('screen-result');
  
  const myScore = game.scores[gameState.myUid] || 0;
  const oppScore = game.scores[gameState.opponentUid] || 0;
  
  document.getElementById('final-score-student').textContent = myScore;
  document.getElementById('final-score-computer').textContent = oppScore;
  
  const totalScore = myScore + oppScore;
  document.getElementById('classroom-sincerity-score').textContent = totalScore + '점';
  const percentage = Math.min((totalScore / 100) * 100, 100);
  document.getElementById('sincerity-progress').style.width = percentage + '%';
  
  const verdict = document.getElementById('final-verdict');
  if (myScore > oppScore) {
    verdict.textContent = `🏆 축하합니다! ${gameState.opponentName} 학생을 꺾고 승리하였습니다!`;
    verdict.style.color = "var(--success)";
  } else if (myScore < oppScore) {
    verdict.textContent = `🤖 ${gameState.opponentName} 학생이 승리하였습니다! 더 노력해서 다음 대결에 도전해 봐요!`;
    verdict.style.color = "var(--primary)";
  } else {
    verdict.textContent = "🤝 무승부입니다! 둘 다 아주 잘 어울리는 성실 짝꿍이네요!";
    verdict.style.color = "var(--warning)";
  }
  
  if (!gameState.scoreSubmitted) {
    gameState.scoreSubmitted = true;
    db.ref('leaderboard').push({
      name: gameState.myName,
      score: myScore,
      timestamp: firebase.database.ServerValue.TIMESTAMP
    });
  }
  
  document.getElementById('certificate-card').classList.add('hidden');
  document.getElementById('student-name-input').value = gameState.myName;
}
