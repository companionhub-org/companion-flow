export const initial = () => ({ level: 2, progress: 0, streak: 0, active: 0, serial: 0 });
export function step(old, a, threshold, variant = 'normal') {
    const s = { ...old };
    let output;
    switch (a.kind) {
        case 'ask':
            if (!s.active || variant === 'duplicate') {
                s.serial++;
                s.active = s.serial;
            }
            output = s.active;
            break;
        case 'grade': {
            const valid = s.active > 0 && (s.active === a.id || variant === 'wrong-id') && (a.score === 0 || a.score === 1 || variant === 'invalid-score');
            if (valid) {
                s.active = 0;
                if (a.score === 1) {
                    s.progress++;
                    s.streak++;
                    if (s.streak >= threshold) {
                        s.streak = 0;
                        s.level = variant === 'uncapped' ? s.level + 1 : Math.min(4, s.level + 1);
                    }
                }
                else {
                    s.streak = 0;
                    s.level = Math.max(1, s.level - 1);
                    if (variant === 'lost-progress')
                        s.progress--;
                }
            }
            output = variant === 'missing-output' ? null : valid;
            break;
        }
        case 'cancel': {
            const valid = s.active > 0 && (a.id === s.active || variant === 'wrong-cancel');
            if (valid)
                s.active = 0;
            output = valid;
            break;
        }
    }
    return { state: s, output };
}
export function run(actions, threshold, variant = 'normal') { let s = initial(); return actions.map(a => { const o = step(s, a, threshold, variant); s = o.state; return o; }); }
