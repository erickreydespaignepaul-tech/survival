import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Heart,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';

type Screen = 'start' | 'playing' | 'paused' | 'gameover';
type Difficulty = 'steady' | 'rush' | 'zen';

interface FallingWord {
  id: number;
  text: string;
  x: number;
  y: number;
  speed: number;
}

const WORD_BANK = [
  'orbit', 'signal', 'comet', 'lumen', 'shield', 'gravity', 'pulse', 'solar',
  'anchor', 'meteor', 'aurora', 'vector', 'ignite', 'cosmos', 'quasar', 'repair',
  'planet', 'impact', 'bright', 'voyage', 'radius', 'kernel', 'starlight', 'thrive',
  'deflect', 'horizon', 'current', 'beacon', 'kinetic', 'sustain',
];

const MODE_INFO: Record<Difficulty, { label: string; detail: string; speed: number; spawn: number }> = {
  zen: { label: 'Zen orbit', detail: 'slower descent', speed: 7.1, spawn: 2450 },
  steady: { label: 'Steady state', detail: 'the intended pace', speed: 9.1, spawn: 2100 },
  rush: { label: 'Rush hour', detail: 'fast and unforgiving', speed: 11.4, spawn: 1670 },
};

const readNumber = (key: string): number => {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
};

const readScores = (): number[] => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem('word-survival-scores') ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((score): score is number => typeof score === 'number').slice(0, 5) : [];
  } catch {
    return [];
  }
};

function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [difficulty, setDifficulty] = useState<Difficulty>('steady');
  const [words, setWords] = useState<FallingWord[]>([]);
  const [typed, setTyped] = useState('');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(() => readNumber('word-survival-streak'));
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [bestScore, setBestScore] = useState(() => readNumber('word-survival-best'));
  const [scores, setScores] = useState<number[]>(readScores);
  const [feedback, setFeedback] = useState('');
  const [dangerFlash, setDangerFlash] = useState(false);
  const [soundOn, setSoundOn] = useState(() => {
    try { return window.localStorage.getItem('word-survival-sound') !== 'off'; } catch { return true; }
  });
  const [newHighScore, setNewHighScore] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const wordsRef = useRef<FallingWord[]>([]);
  const screenRef = useRef<Screen>('start');
  const difficultyRef = useRef<Difficulty>('steady');
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const livesRef = useRef(3);
  const elapsedRef = useRef(0);
  const levelRef = useRef(1);
  const wordIdRef = useRef(0);
  const feedbackTimeoutRef = useRef<number | undefined>(undefined);

  useEffect(() => { screenRef.current = screen; }, [screen]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);
  useEffect(() => { scoreRef.current = score; }, [score]);
  useEffect(() => { streakRef.current = streak; }, [streak]);
  useEffect(() => { livesRef.current = lives; }, [lives]);
  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);
  useEffect(() => { levelRef.current = level; }, [level]);

  const focusInput = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, []);

  const showFeedback = useCallback((message: string) => {
    setFeedback('');
    window.requestAnimationFrame(() => setFeedback(message));
    if (feedbackTimeoutRef.current) window.clearTimeout(feedbackTimeoutRef.current);
    feedbackTimeoutRef.current = window.setTimeout(() => setFeedback(''), 1100);
  }, []);

  const makeWord = useCallback((mode: Difficulty, currentLevel: number): FallingWord => {
    const wordPool = WORD_BANK.filter((word) => currentLevel < 3 || word.length >= 5);
    const text = wordPool[Math.floor(Math.random() * wordPool.length)];
    const speed = MODE_INFO[mode].speed + Math.min(currentLevel - 1, 9) * 0.72;
    return {
      id: wordIdRef.current++,
      text,
      x: 7 + Math.random() * 82,
      y: -6 - Math.random() * 8,
      speed,
    };
  }, []);

  const finishGame = useCallback(() => {
    const finalScore = scoreRef.current;
    const finalStreak = streakRef.current;
    const previousBest = readNumber('word-survival-best');
    const personalBest = finalScore > previousBest;
    const nextScores = [...readScores(), finalScore].sort((a, b) => b - a).slice(0, 5);
    try {
      window.localStorage.setItem('word-survival-best', String(Math.max(previousBest, finalScore)));
      window.localStorage.setItem('word-survival-streak', String(Math.max(readNumber('word-survival-streak'), finalStreak)));
      window.localStorage.setItem('word-survival-scores', JSON.stringify(nextScores));
    } catch {
      // The game remains fully playable when storage is unavailable.
    }
    setBestScore(Math.max(previousBest, finalScore));
    setBestStreak(Math.max(readNumber('word-survival-streak'), finalStreak));
    setScores(nextScores);
    setNewHighScore(personalBest && finalScore > 0);
    setScreen('gameover');
    wordsRef.current = [];
    setWords([]);
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let spawnClock = 0;
    let uiClock = 0;

    const tick = (now: number) => {
      const delta = Math.min(now - last, 50);
      last = now;
      if (screenRef.current === 'playing') {
        spawnClock += delta;
        uiClock += delta;
        elapsedRef.current += delta;
        const nextLevel = Math.floor(elapsedRef.current / 18000) + 1;
        if (nextLevel !== levelRef.current) {
          levelRef.current = nextLevel;
          setLevel(nextLevel);
          showFeedback(`LEVEL ${nextLevel}`);
        }
        const mode = difficultyRef.current;
        const spawnRate = Math.max(820, MODE_INFO[mode].spawn - (nextLevel - 1) * 115);
        let nextWords = wordsRef.current.map((word) => ({
          ...word,
          y: word.y + (word.speed * delta) / 1000,
        }));
        if (spawnClock >= spawnRate) {
          spawnClock = 0;
          nextWords = [...nextWords, makeWord(mode, nextLevel)];
        }
        const missed = nextWords.filter((word) => word.y >= 88);
        if (missed.length > 0) {
          nextWords = nextWords.filter((word) => word.y < 88);
          const nextLives = Math.max(0, livesRef.current - missed.length);
          livesRef.current = nextLives;
          setLives(nextLives);
          setStreak(0);
          streakRef.current = 0;
          setDangerFlash(true);
          window.setTimeout(() => setDangerFlash(false), 420);
          showFeedback(nextLives === 0 ? 'ORBIT LOST' : 'ATMOSPHERE HIT');
          if (nextLives === 0) {
            nextWords = [];
            finishGame();
          }
        }
        wordsRef.current = nextWords;
        setWords(nextWords);
        if (uiClock >= 100) {
          uiClock = 0;
          setElapsed(elapsedRef.current);
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [finishGame, makeWord, showFeedback]);

  const startGame = useCallback((mode: Difficulty = difficultyRef.current) => {
    difficultyRef.current = mode;
    setDifficulty(mode);
    scoreRef.current = 0;
    streakRef.current = 0;
    livesRef.current = 3;
    elapsedRef.current = 0;
    levelRef.current = 1;
    wordIdRef.current = 0;
    setScore(0);
    setStreak(0);
    setLives(3);
    setLevel(1);
    setElapsed(0);
    setTyped('');
    setFeedback('');
    setDangerFlash(false);
    setNewHighScore(false);
    const initialWord = makeWord(mode, 1);
    wordsRef.current = [initialWord];
    setWords([initialWord]);
    setScreen('playing');
    focusInput();
  }, [focusInput, makeWord]);

  const handleSubmit = useCallback(() => {
    const answer = typed.trim().toLowerCase();
    if (!answer) return;
    const hit = wordsRef.current.find((word) => word.text === answer);
    if (!hit) {
      if (wordsRef.current.some((word) => word.text.startsWith(answer))) return;
      showFeedback('KEEP LOOKING');
      return;
    }
    const points = hit.text.length * 10 + Math.min(streakRef.current, 12) * 3;
    const nextScore = scoreRef.current + points;
    const nextStreak = streakRef.current + 1;
    scoreRef.current = nextScore;
    streakRef.current = nextStreak;
    setScore(nextScore);
    setStreak(nextStreak);
    setBestStreak((current) => Math.max(current, nextStreak));
    wordsRef.current = wordsRef.current.filter((word) => word.id !== hit.id);
    setWords(wordsRef.current);
    setTyped('');
    showFeedback(`+${points}  ORBIT STABLE`);
    focusInput();
  }, [focusInput, showFeedback, typed]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === ' ' && screenRef.current !== 'start' && screenRef.current !== 'gameover') {
        event.preventDefault();
        setScreen((current) => current === 'playing' ? 'paused' : 'playing');
        if (screenRef.current === 'paused') focusInput();
      }
      if (event.key === 'Enter' && screenRef.current === 'start') startGame();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [focusInput, startGame]);

  const toggleSound = () => {
    setSoundOn((current) => {
      const next = !current;
      try { window.localStorage.setItem('word-survival-sound', next ? 'on' : 'off'); } catch { /* no-op */ }
      return next;
    });
  };

  const pauseGame = () => {
    setScreen('paused');
  };

  const currentBest = Math.max(bestScore, score);
  const minutes = Math.floor(elapsed / 60000);
  const seconds = Math.floor((elapsed % 60000) / 1000).toString().padStart(2, '0');

  return (
    <main className="game-app" data-testid="app-word-survival">
      <div className="game-shell">
        <header className="topbar">
          <button className="brand" onClick={() => setScreen('start')} data-testid="button-home">
            <span className="brand-mark" aria-hidden="true" />
            <span>WORD SURVIVAL</span>
            <span className="wordmark-sub">orbit protocol 01</span>
          </button>
          <div className="control-row">
            <span className="help-text">{screen === 'playing' ? 'space to pause' : 'protect the little world'}</span>
            <button className="icon-button" onClick={toggleSound} aria-label={soundOn ? 'Mute sound' : 'Enable sound'} data-testid="button-toggle-sound">
              {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
          </div>
        </header>

        {screen === 'start' && (
          <section className="intro" data-testid="screen-start">
            <div className="eyebrow"><Shield size={13} /> keep the orbit alive</div>
            <h1>WORDS<br /><span>FALLING.</span></h1>
            <p className="intro-copy">
              A tiny world is counting on your hands. Type each word before it reaches the atmosphere. Every clean hit restores its light.
            </p>
            <div className="start-panel">
              <div className="panel mode-panel">
                <div className="panel-label">Choose your pressure</div>
                <div className="mode-grid">
                  {(Object.keys(MODE_INFO) as Difficulty[]).map((mode) => (
                    <button
                      key={mode}
                      className={`mode-option ${difficulty === mode ? 'active' : ''}`}
                      onClick={() => setDifficulty(mode)}
                      data-testid={`button-mode-${mode}`}
                    >
                      <span className="mode-name">{MODE_INFO[mode].label}</span>
                      <span className="mode-detail">{MODE_INFO[mode].detail}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="panel high-score" data-testid="panel-high-score">
                <div className="panel-label"><Trophy size={12} /> high orbit</div>
                <strong className="score-number" data-testid="text-high-score">{bestScore.toString().padStart(4, '0')}</strong>
                <span className="score-caption">best signal captured</span>
              </div>
            </div>
            <button className="primary-button start-button" onClick={() => startGame(difficulty)} data-testid="button-start-game">
              Initiate survival <ArrowRight size={17} />
            </button>
            <div className="keyboard-note"><Keyboard size={14} /> type the falling word <kbd>enter</kbd> to submit</div>
            <div className="start-footer"><span>3 lives</span><span>local high scores</span><span>no signal lost</span></div>
          </section>
        )}

        {(screen === 'playing' || screen === 'paused' || screen === 'gameover') && (
          <section className="game-screen" data-testid="screen-game">
            <div className="hud">
              <div className="hud-block">
                <div className="hud-label">score</div>
                <div className="hud-value lime" data-testid="text-score">{score.toString().padStart(4, '0')}</div>
              </div>
              <div className="hud-center">
                <div className="hud-label">level {level}</div>
                <div className="hud-value" data-testid="text-timer">{minutes}:{seconds}</div>
              </div>
              <div className="hud-right">
                <div>
                  <div className="hud-label">shield</div>
                  <div className="lives" aria-label={`${lives} lives remaining`} data-testid="status-lives">
                    {[0, 1, 2].map((life) => <span className={`life ${life >= lives ? 'dead' : ''}`} key={life} />)}
                  </div>
                </div>
                <button className="icon-button" onClick={pauseGame} aria-label="Pause game" data-testid="button-pause-game"><Pause size={17} /></button>
              </div>
            </div>
            <div className={`game-frame ${dangerFlash ? 'shaking' : ''}`} data-testid="game-field">
              <div className="scene-stars" aria-hidden="true" />
              <div className="scene-grid" aria-hidden="true" />
              <div className="orbit" aria-hidden="true" />
              <div className="planet" aria-label="The protected planet" data-testid="graphic-planet" />
              {words.map((word) => {
                const matched = typed.length > 0 && word.text.startsWith(typed.toLowerCase());
                const typedPart = matched ? word.text.slice(0, typed.length) : '';
                return (
                  <div
                    key={word.id}
                    className={`word ${matched ? 'target' : ''} ${word.y > 72 ? 'danger' : ''}`}
                    style={{ left: `${word.x}%`, top: `${word.y}%` }}
                    data-testid={`word-falling-${word.id}`}
                  >
                    {matched ? <><span className="typed">{typedPart}</span>{word.text.slice(typed.length)}</> : word.text}
                  </div>
                );
              })}
              {feedback && <div className="feedback" key={feedback} data-testid="status-feedback">{feedback}</div>}
              {dangerFlash && <div className="danger-flash" data-testid="status-danger" />}
              {screen === 'playing' && (
                <form className="typing-dock" onSubmit={(event) => { event.preventDefault(); handleSubmit(); }}>
                  <input
                    ref={inputRef}
                    className="typing-input"
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    placeholder="type a word..."
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-label="Type the falling word"
                    data-testid="input-typing"
                  />
                </form>
              )}
              {screen === 'paused' && (
                <div className="pause-overlay" data-testid="overlay-paused">
                  <div className="modal-card">
                    <div className="modal-kicker">signal held</div>
                    <h2>Orbit paused.</h2>
                    <p>The world is safe for now. Take a breath, then get back to the falling words.</p>
                    <div className="modal-actions">
                      <button className="primary-button" onClick={() => { setScreen('playing'); focusInput(); }} data-testid="button-resume-game"><Play size={15} /> Resume</button>
                      <button className="secondary-button" onClick={() => startGame(difficulty)} data-testid="button-restart-paused"><RotateCcw size={15} /> Restart</button>
                    </div>
                  </div>
                </div>
              )}
              {screen === 'gameover' && (
                <div className="gameover-overlay" data-testid="overlay-gameover">
                  <div className="modal-card">
                    <div className="modal-kicker">{newHighScore ? 'new high orbit' : 'signal ended'}</div>
                    <h2>{newHighScore ? 'You held it.' : 'Orbit lost.'}</h2>
                    <p>{newHighScore ? 'A new mark for this tiny world. The signal is yours now.' : 'The atmosphere gave way, but the next run starts with everything you learned.'}</p>
                    <div className="stats-row">
                      <div className="stat-cell"><strong data-testid="text-final-score">{score}</strong><span>score</span></div>
                      <div className="stat-cell"><strong data-testid="text-final-streak">{streak}</strong><span>streak</span></div>
                      <div className="stat-cell"><strong data-testid="text-final-level">{level}</strong><span>level</span></div>
                    </div>
                    <div className="modal-actions">
                      <button className="primary-button" onClick={() => startGame(difficulty)} data-testid="button-play-again"><RotateCcw size={15} /> Play again</button>
                      <button className="secondary-button" onClick={() => setScreen('start')} data-testid="button-return-start">Exit</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="bottom-meta">
              <span><Zap size={11} /> streak <strong data-testid="text-streak">{streak}x</strong></span>
              <span><Target size={11} /> best <strong data-testid="text-best-score">{currentBest.toString().padStart(4, '0')}</strong></span>
              <span><Heart size={11} /> best run <strong>{bestStreak}x</strong></span>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

export default App;