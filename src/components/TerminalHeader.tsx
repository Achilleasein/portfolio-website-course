// components/TerminalHeader.tsx
//
// A terminal, drawn as live text, that types
// touch -> vim (writes the program) -> gcc -> ./hello_world.
// Real text, so it stays sharp and readable at any screen size.
// Users who prefer reduced motion see the final frame immediately.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'styles/elements/terminal-header.css';

// ---- Script ---------------------------------------------------------------

type Seg = { t: string; c?: 'pre' | 'type' | 'str' | 'kw' | 'num' };

// hello_world.c as shown in vim, split into syntax-coloured segments.
const CODE: Seg[][] = [
    [{ t: '#include <stdio.h>', c: 'pre' }],
    [],
    [{ t: 'int', c: 'type' }, { t: ' main(){' }],
    [{ t: '    printf(' }, { t: '"Hello, world!\\n"', c: 'str' }, { t: ');' }],
    [{ t: '    printf(' }, { t: '"Welcome to my site :)\\n"', c: 'str' }, { t: ');' }],
    [{ t: '    ' }, { t: 'return', c: 'kw' }, { t: ' ' }, { t: '0', c: 'num' }, { t: ';' }],
    [{ t: '}' }],
];
const WELCOME_LINE = 4; // typed slowly after the rest of the file
const lineLength = (segs: Seg[]) => segs.reduce((n, s) => n + s.t.length, 0);

const PROGRAM_OUTPUT = ['Hello, world!', 'Welcome to my site :)'];

type HistoryLine = { cmd: string } | { out: string };

interface Frame {
    mode: 'shell' | 'vim';
    history: HistoryLine[];
    input: string;
    vimChars: number[]; // visible characters per CODE line (-1 = not yet typed)
    vimCursor: number; // CODE line holding the cursor (-1 = none)
    vimStatus: string;
    delay: number; // ms to wait before showing this frame
}

// Typing speeds. Constant on purpose: the original GIF's frame rate varied
// (its size limit dropped frames), and so did this recreation at first.
const TYPE_MS = 70; // a person typing: shell commands and the Welcome line
const PASTE_MS = 18; // vim writing the rest of the file, one character a step

// Precompute every frame of the animation once.
function buildFrames(): Frame[] {
    const frames: Frame[] = [];
    let f: Frame = { mode: 'shell', history: [], input: '', vimChars: CODE.map(() => -1), vimCursor: -1, vimStatus: '', delay: 0 };
    const push = (patch: Partial<Frame>, delay: number) => {
        f = { ...f, ...patch, vimChars: patch.vimChars ?? f.vimChars, delay };
        frames.push(f);
    };

    const typeCommand = (cmd: string) => {
        for (let i = 1; i <= cmd.length; i++) push({ input: cmd.slice(0, i) }, TYPE_MS);
        push({ history: [...f.history, { cmd }], input: '' }, 450); // Enter
    };

    push({}, 600);
    typeCommand('touch hello_world.c');
    typeCommand('vim hello_world.c');

    // vim: write the file (fast), then add the Welcome line (typing speed)
    push({ mode: 'vim', vimStatus: '"hello_world.c" 0L, 0B' }, 500);
    push({ vimStatus: '-- INSERT --' }, 500);
    CODE.forEach((segs, line) => {
        if (line === WELCOME_LINE) return;
        const len = lineLength(segs);
        for (let i = 0; i <= len; i++) {
            const chars = [...f.vimChars];
            chars[line] = i;
            push({ vimChars: chars, vimCursor: line }, PASTE_MS);
        }
    });
    push({ vimStatus: '' }, 700);
    push({ vimStatus: '-- INSERT --' }, 400);
    const welcomeLen = lineLength(CODE[WELCOME_LINE]);
    for (let i = 0; i <= welcomeLen; i++) {
        const chars = [...f.vimChars];
        chars[WELCOME_LINE] = i;
        push({ vimChars: chars, vimCursor: WELCOME_LINE }, TYPE_MS);
    }
    push({ vimStatus: '' }, 500);
    for (const s of [':', ':w', ':wq']) push({ vimStatus: s, vimCursor: -1 }, 180);
    push({ vimStatus: '"hello_world.c" [New] 7L, 108B written' }, 400);

    // back to the shell
    push({ mode: 'shell' }, 600);
    typeCommand('gcc hello_world.c -o hello_world');
    typeCommand('./hello_world');
    push({ history: [...f.history, ...PROGRAM_OUTPUT.map((out) => ({ out }))] }, 250);
    return frames;
}

// ---- Rendering --------------------------------------------------------------

const Prompt: React.FC = () => (
    <>
        <span className="lt-user">yourname</span>
        <span className="lt-host">@demo</span>
        <span className="lt-sep">:</span>
        <span className="lt-path">~</span>
        <span className="lt-sep">$ </span>
    </>
);

const Cursor: React.FC = () => <span className="lt-cursor" />;

const CodeLine: React.FC<{ segs: Seg[]; chars: number; cursor: boolean }> = ({ segs, chars, cursor }) => {
    let remaining = chars;
    return (
        <div className="lt-line">
            {segs.map((s, i) => {
                if (remaining <= 0) return null;
                const text = s.t.slice(0, remaining);
                remaining -= s.t.length;
                return (
                    <span key={i} className={s.c ? `lt-${s.c}` : undefined}>
                        {text}
                    </span>
                );
            })}
            {cursor && <Cursor />}
            {'​'}
        </div>
    );
};

// Rows of the file view, not counting the status line. 7 + status fits the
// 200px header at the largest font size; 8 pushed #include out of view.
const VIM_ROWS = 7;

// ---- The sl joke ------------------------------------------------------------
// `sl` is what you get when you type `ls` too fast: on Linux, the sl package
// drives a steam locomotive across the terminal. The D51 locomotive, its coal
// car, the six wheel frames and the smoke rules below are from sl by Toyoda
// Masashi (https://github.com/mtoyoda/sl), redrawn here one frame at a time.
const D51_BODY = [
    '      ====        ________                ___________ ',
    '  _D _|  |_______/        \\__I_I_____===__|_________| ',
    '   |(_)---  |   H\\________/ |   |        =|___ ___|   ',
    '   /     |  |   H  |  |     |   |         ||_| |_||   ',
    '  |      |  |   H  |__--------------------| [___] |   ',
    '  | ________|___H__/__|_____/[][]~\\_______|       |   ',
    '  |/ |   |-----------I_____I [][] []  D   |=======|__ ',
];
const D51_WHEELS = [
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ', ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ', '  \\_/      \\O=====O=====O=====O_/      \\_/            '],
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ', ' |/-=|___|=O=====O=====O=====O   |_____/~\\___/        ', '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-O=====O=====O=====O \\ ____Y___________|__ ', ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ', '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-~O=====O=====O=====O\\ ____Y___________|__ ', ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ', '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ', ' |/-=|___|=   O=====O=====O=====O|_____/~\\___/        ', '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ', ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ', '  \\_/      \\_O=====O=====O=====O/      \\_/            '],
];
const COAL = [
    '                              ',
    '                              ',
    '    _________________         ',
    '   _|                \\_____A  ',
    ' =|                        |  ',
    ' -|                        |  ',
    '__|________________________|_ ',
    '|__________________________|_ ',
    '   |_D__D__D_|  |_D__D__D_|   ',
    '    \\_/   \\_/    \\_/   \\_/    ',
];
const SMOKE = [
    ['(   )', '(    )', '(    )', '(   )', '(  )', '(  )', '( )', '( )', '()', '()', 'O', 'O', 'O', 'O', 'O', ' '],
    ['(@@@)', '(@@@@)', '(@@@@)', '(@@@)', '(@@)', '(@@)', '(@)', '(@)', '@@', '@@', '@', '@', '@', '@', '@', ' '],
];
// How each puff moves at each step of its life: up, then drifting back.
const SMOKE_DY = [2, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const SMOKE_DX = [-2, -1, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3];
const D51_LENGTH = 83; // locomotive + coal car, in columns
const D51_HEIGHT = 10;
const COAL_OFFSET = 53;
const FUNNEL = 7; // column of the chimney
const CROSSING_MS = 6000; // about this long to cross, whatever the width
const STEP_MS = { min: 16, max: 40 }; // per column (sl: 40 ms)
const ERROR_MS = 1800; // how long "command not found" stays up

type Shell = { kind: 'ready' } | { kind: 'error'; cmd: string } | { kind: 'train' };
type Puff = { y: number; x: number; ptrn: number; kind: number };
const mod = (n: number, m: number) => ((n % m) + m) % m;

/** sl's main loop: the train moves one column left, every 4th column it puffs. */
class SlScene {
    x: number;
    puffs: Puff[] = [];
    puffCount = 0; // alternates the two kinds of smoke
    constructor(readonly cols: number, readonly rows: number) {
        this.x = cols - 1;
    }
    get done() {
        return this.x < -D51_LENGTH;
    }
    get top() {
        return Math.max(0, this.rows - D51_HEIGHT); // on the bottom, so the smoke has room
    }
    step() {
        this.x -= 1;
        if (mod(this.x, 4) === 0) {
            for (const p of this.puffs) {
                p.y -= SMOKE_DY[p.ptrn];
                p.x += SMOKE_DX[p.ptrn];
                if (p.ptrn < SMOKE[0].length - 1) p.ptrn += 1;
            }
            this.puffs = this.puffs.filter((p) => p.y >= 0 && p.x < this.cols);
            this.puffs.push({ y: this.top - 1, x: this.x + FUNNEL, ptrn: 0, kind: this.puffCount++ % 2 });
        }
    }
    draw(): string[] {
        const grid = Array.from({ length: this.rows }, () => Array<string>(this.cols).fill(' '));
        const put = (y: number, x: number, s: string) => {
            if (y < 0 || y >= this.rows) return;
            for (let i = 0; i < s.length; i++) if (x + i >= 0 && x + i < this.cols) grid[y][x + i] = s[i];
        };
        const loco = [...D51_BODY, ...D51_WHEELS[mod(D51_LENGTH + this.x, D51_WHEELS.length)]];
        loco.forEach((row, i) => {
            put(this.top + i, this.x, row);
            put(this.top + i, this.x + COAL_OFFSET, COAL[i]);
        });
        for (const p of this.puffs) put(p.y, p.x, SMOKE[p.kind][p.ptrn]);
        return grid.map((r) => r.join(''));
    }
}

const Train: React.FC<{ still: boolean; onDone: () => void }> = ({ still, onDone }) => {
    const boxRef = useRef<HTMLDivElement>(null);
    const probeRef = useRef<HTMLSpanElement>(null);
    const [lines, setLines] = useState<string[]>([]);
    useEffect(() => {
        const box = boxRef.current;
        const probe = probeRef.current;
        if (!box || !probe) return;
        // How many characters fit, measured in the train's own font.
        const charW = probe.getBoundingClientRect().width / 10 || 6;
        const lineH = probe.getBoundingClientRect().height || 10;
        const scene = new SlScene(Math.max(20, Math.floor(box.clientWidth / charW)), Math.max(D51_HEIGHT, Math.floor(box.clientHeight / lineH)));
        if (still) {
            // Reduced motion: no movement, the train stands in the middle for a moment.
            const stop = Math.floor((scene.cols - D51_LENGTH) / 2);
            while (scene.x > stop) scene.step();
            setLines(scene.draw());
            const t = setTimeout(onDone, 2500);
            return () => clearTimeout(t);
        }
        const stepMs = Math.min(STEP_MS.max, Math.max(STEP_MS.min, CROSSING_MS / (scene.cols + D51_LENGTH)));
        const id = setInterval(() => {
            scene.step();
            if (scene.done) {
                clearInterval(id);
                onDone();
                return;
            }
            setLines(scene.draw());
        }, stepMs);
        return () => clearInterval(id);
    }, [still, onDone]);
    return (
        <div className="lt-train" ref={boxRef}>
            <span className="lt-train-probe" ref={probeRef}>MMMMMMMMMM</span>
            {lines.map((l, i) => (
                <div className="lt-train-line" key={i}>{l}</div>
            ))}
        </div>
    );
};

// Window state, remembered for the rest of the visit (sessionStorage).
type WindowState = 'open' | 'minimized' | 'closed';
const STATE_KEY = 'terminalWindow';

const readState = (): WindowState => {
    try {
        const v = sessionStorage.getItem(STATE_KEY);
        return v === 'minimized' || v === 'closed' ? v : 'open';
    } catch {
        return 'open';
    }
};

const saveState = (v: WindowState) => {
    try {
        sessionStorage.setItem(STATE_KEY, v);
    } catch {
        // storage blocked: the state just isn't remembered
    }
};

const TerminalHeader: React.FC = () => {
    const frames = useMemo(buildFrames, []);
    const reducedMotion = useMemo(
        () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
        [],
    );
    const [index, setIndex] = useState(reducedMotion ? frames.length - 1 : 0);
    const [state, setState] = useState<WindowState>(readState);
    // Maximized = the browser's real full-screen mode where it exists (not on
    // iPhones), otherwise the window is stretched over the page with CSS.
    const [maximized, setMaximized] = useState(false);
    const windowRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    // After the animation, the last prompt takes real input (the sl joke).
    const [typed, setTyped] = useState('');
    const [shell, setShell] = useState<Shell>({ kind: 'ready' });
    const [announce, setAnnounce] = useState('');
    const finished = index >= frames.length - 1;

    useEffect(() => {
        if (index >= frames.length - 1) return;
        const timer = setTimeout(() => setIndex((i) => i + 1), frames[index + 1].delay);
        return () => clearTimeout(timer);
    }, [index, frames]);

    const changeState = (v: WindowState) => {
        setState(v);
        saveState(v);
    };

    // Leaving full screen with Esc (or the browser's own UI) un-maximizes.
    useEffect(() => {
        const onChange = () => {
            if (!document.fullscreenElement) setMaximized(false);
        };
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    // Esc also restores the CSS fallback.
    useEffect(() => {
        if (!maximized || document.fullscreenElement) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMaximized(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [maximized]);

    const toggleMaximize = useCallback(async () => {
        if (maximized) {
            if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
            setMaximized(false);
            return;
        }
        if (state === 'minimized') changeState('open');
        const el = windowRef.current;
        if (el?.requestFullscreen) {
            try {
                await el.requestFullscreen();
            } catch {
                // refused (e.g. inside an iframe): fall back to CSS below
            }
        }
        setMaximized(true);
    }, [maximized, state]);

    // "command not found" goes away by itself, back to the previous state.
    useEffect(() => {
        if (shell.kind !== 'error') return;
        const t = setTimeout(() => setShell({ kind: 'ready' }), ERROR_MS);
        return () => clearTimeout(t);
    }, [shell]);

    // Like a real terminal, keep the newest line in view.
    useEffect(() => {
        const el = bodyRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [shell, typed, index]);

    const trainDone = useCallback(() => {
        setShell({ kind: 'ready' });
        setAnnounce('');
    }, []);

    const runCommand = () => {
        const cmd = typed.trim();
        setTyped('');
        if (!cmd) return;
        if (cmd === 'sl') {
            setShell({ kind: 'train' });
            setAnnounce('A steam locomotive drives across the terminal. You probably meant ls.');
        } else {
            setShell({ kind: 'error', cmd });
            setAnnounce(`bash: ${cmd}: command not found`);
        }
    };

    if (state === 'closed') {
        return (
            <div className="lt-closed">
                <button type="button" className="lt-reopen" onClick={() => changeState('open')}>
                    $ reopen terminal
                </button>
            </div>
        );
    }

    const f = frames[index];
    const minimized = state === 'minimized';
    const classes = ['lt-header', minimized && 'is-minimized', maximized && 'is-maximized'].filter(Boolean).join(' ');

    return (
        <div className={classes}>
            <div className="lt-window" ref={windowRef}>
                <div className="lt-titlebar">
                    <span className="lt-title-dot" aria-hidden="true" />
                    <span className="lt-title" aria-hidden="true">you@demo: ~</span>
                    <span className="lt-controls">
                        <button
                            type="button"
                            className="lt-control"
                            onClick={() => changeState(minimized ? 'open' : 'minimized')}
                            aria-label={minimized ? 'Restore terminal' : 'Minimize terminal'}
                            aria-expanded={!minimized}
                        >
                            ─
                        </button>
                        <button
                            type="button"
                            className="lt-control"
                            onClick={toggleMaximize}
                            aria-label={maximized ? 'Exit full screen' : 'Maximize terminal'}
                            aria-pressed={maximized}
                        >
                            □
                        </button>
                        <button
                            type="button"
                            className="lt-control lt-control-close"
                            onClick={() => {
                                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                                setMaximized(false);
                                changeState('closed');
                            }}
                            aria-label="Close terminal"
                        >
                            ✕
                        </button>
                    </span>
                </div>
                {!minimized && (
                    <div
                        className={`lt-body${finished ? ' is-interactive' : ''}`}
                        ref={bodyRef}
                        onClick={() => finished && inputRef.current?.focus()}
                    >
                        {finished && (
                            <>
                                {/* Real input behind the drawn prompt, so phones open their keyboard too */}
                                <input
                                    ref={inputRef}
                                    className="lt-input"
                                    type="text"
                                    value={typed}
                                    maxLength={60}
                                    autoComplete="off"
                                    autoCapitalize="off"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    aria-label="Terminal: type a command and press Enter"
                                    disabled={shell.kind !== 'ready'}
                                    onChange={(e) => setTyped(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            runCommand();
                                        }
                                    }}
                                />
                                <span className="visually-hidden" role="status">{announce}</span>
                            </>
                        )}
                        <span className="visually-hidden">
                            Terminal animation: creating, compiling and running hello_world.c, which prints
                            'Hello, world!' and 'Welcome to my site :)'
                        </span>
                        {shell.kind === 'train' && <Train still={reducedMotion} onDone={trainDone} />}
                        {/* The screen clears while the train passes, as with the real sl */}
                        <div className="lt-body-inner" aria-hidden="true" style={shell.kind === 'train' ? { display: 'none' } : undefined}>
                            {f.mode === 'shell' ? (
                                <>
                                    {f.history.map((h, i) =>
                                        'cmd' in h ? (
                                            <div className="lt-line" key={i}>
                                                <Prompt />
                                                {h.cmd}
                                            </div>
                                        ) : (
                                            <div className="lt-line" key={i}>
                                                {h.out}
                                            </div>
                                        ),
                                    )}
                                    {shell.kind === 'error' && (
                                        <>
                                            <div className="lt-line">
                                                <Prompt />
                                                {shell.cmd}
                                            </div>
                                            <div className="lt-line">bash: {shell.cmd}: command not found</div>
                                        </>
                                    )}
                                    <div className="lt-line">
                                        <Prompt />
                                        {finished ? typed : f.input}
                                        <Cursor />
                                    </div>
                                </>
                            ) : (
                                <>
                                    {CODE.map((segs, i) =>
                                        f.vimChars[i] >= 0 ? (
                                            <CodeLine key={i} segs={segs} chars={f.vimChars[i]} cursor={i === f.vimCursor} />
                                        ) : null,
                                    )}
                                    {Array.from({ length: Math.max(0, VIM_ROWS - f.vimChars.filter((c) => c >= 0).length) }, (_, i) => (
                                        <div className="lt-line lt-tilde" key={`t${i}`}>~</div>
                                    ))}
                                    <div className="lt-line lt-status">
                                        {f.vimStatus}
                                        {f.vimStatus.startsWith(':') && <Cursor />}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TerminalHeader;
