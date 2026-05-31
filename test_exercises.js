#!/usr/bin/env node
'use strict';

// ============================================================
// Gymkhana Exercise Logic — Comprehensive Dataset Test
// Tests: Squat, BicepCurl, Plank, Lunge
// Metrics: Rep counting accuracy, Form accuracy scoring
// ============================================================

// === 1. Mock Browser Globals ===
let mockTime = 1000000;
global.window = { SpeechManager: { speak: () => {}, available: true } };
const _origDateNow = Date.now;
Date.now = () => mockTime;

// === 2. Load Source Files ===
const fs = require('fs');

eval(fs.readFileSync('d:/Aarush_Backup_7th_november_24/kxr/src/mathUtils.js', 'utf8'));
// Make MathUtils available as a bare global (source files reference it without window.)
global.MathUtils = window.MathUtils;
eval(fs.readFileSync('d:/Aarush_Backup_7th_november_24/kxr/src/exercises.js', 'utf8'));

// === 3. Geometry Helpers ===

/** Create blank 33-landmark array (default positions, good visibility). */
function createBaseLandmarks() {
    const lm = [];
    for (let i = 0; i < 33; i++) {
        lm.push({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 });
    }
    // Left side = higher visibility (so exercises that pick "more visible" side use left)
    [11, 13, 15, 23, 25, 27].forEach(i => { lm[i].visibility = 0.95; });
    [12, 14, 16, 24, 26, 28].forEach(i => { lm[i].visibility = 0.85; });
    return lm;
}

/**
 * Given two known points A and B (vertex), compute C so that
 * MathUtils.calculateAngle(A, B, C) === targetAngleDeg.
 */
function computeThirdPoint(ax, ay, bx, by, targetAngleDeg, armLen) {
    const aDir = Math.atan2(ay - by, ax - bx);
    const cDir = aDir + (targetAngleDeg * Math.PI / 180);
    return { x: bx + armLen * Math.cos(cDir), y: by + armLen * Math.sin(cDir), z: 0, visibility: 0.95 };
}

// ── Squat Landmark Generator ──
function createSquatLandmarks(kneeAngleDeg, hipAngleDeg) {
    const lm = createBaseLandmarks();
    const legLen = 0.22;

    // Chain: shoulder → hip → knee → ankle
    const kneeX = 0.50, kneeY = 0.70;
    const hipX = kneeX, hipY = kneeY - legLen;          // hip directly above knee

    // Ankle for desired knee angle: angle(hip, knee, ankle)
    const ankle = computeThirdPoint(hipX, hipY, kneeX, kneeY, kneeAngleDeg, legLen);

    // Shoulder for desired hip angle: angle(shoulder, hip, knee)
    const kneeFromHipDir = Math.atan2(kneeY - hipY, kneeX - hipX);
    const shoulderDir = kneeFromHipDir - hipAngleDeg * Math.PI / 180;
    const shoulderX = hipX + 0.25 * Math.cos(shoulderDir);
    const shoulderY = hipY + 0.25 * Math.sin(shoulderDir);

    // Left side (primary)
    lm[11] = { x: shoulderX, y: shoulderY, z: 0, visibility: 0.95 };
    lm[23] = { x: hipX, y: hipY, z: 0, visibility: 0.95 };
    lm[25] = { x: kneeX, y: kneeY, z: 0, visibility: 0.95 };
    lm[27] = { ...ankle, visibility: 0.95 };

    // Right side (offset, lower vis) — needed for knee cave checks
    lm[12] = { x: shoulderX + 0.06, y: shoulderY, z: 0, visibility: 0.85 };
    lm[24] = { x: hipX + 0.06, y: hipY, z: 0, visibility: 0.85 };
    lm[26] = { x: kneeX + 0.06, y: kneeY, z: 0, visibility: 0.85 };
    lm[28] = { ...ankle, x: ankle.x + 0.06, visibility: 0.85 };

    return lm;
}

// ── BicepCurl Landmark Generator ──
// BicepCurl hardcodes RIGHT side: shoulder[12], elbow[14], wrist[16], hip[24]
function createBicepCurlLandmarks(elbowAngleDeg, elbowOffset = 0) {
    const lm = createBaseLandmarks();
    const armLen = 0.15;

    const shoulderX = 0.55, shoulderY = 0.25;
    const elbowX = 0.55 + elbowOffset, elbowY = 0.40;   // offset > 0 → shoulder swing
    const hipX = 0.53, hipY = 0.50;

    const wrist = computeThirdPoint(shoulderX, shoulderY, elbowX, elbowY, elbowAngleDeg, armLen);

    lm[12] = { x: shoulderX, y: shoulderY, z: 0, visibility: 0.90 };
    lm[14] = { x: elbowX, y: elbowY, z: 0, visibility: 0.90 };
    lm[16] = { ...wrist, visibility: 0.90 };
    lm[24] = { x: hipX, y: hipY, z: 0, visibility: 0.90 };
    return lm;
}

// ── Plank Landmark Generator ──
function createPlankLandmarks(bodyAngleDeg) {
    const lm = createBaseLandmarks();
    const armLen = 0.20;

    const hipX = 0.50, hipY = 0.50;
    const shoulderX = hipX - armLen, shoulderY = hipY;   // shoulder to the left
    const ankle = computeThirdPoint(shoulderX, shoulderY, hipX, hipY, bodyAngleDeg, armLen);

    lm[11] = { x: shoulderX, y: shoulderY, z: 0, visibility: 0.95 };
    lm[23] = { x: hipX, y: hipY, z: 0, visibility: 0.95 };
    lm[27] = { ...ankle, visibility: 0.95 };

    lm[12] = { x: shoulderX, y: shoulderY + 0.05, z: 0, visibility: 0.85 };
    lm[24] = { x: hipX, y: hipY + 0.05, z: 0, visibility: 0.85 };
    lm[28] = { ...ankle, y: ankle.y + 0.05, visibility: 0.85 };
    return lm;
}

// ── Lunge Landmark Generator ──
function createLungeLandmarks(lKneeAngleDeg, rKneeAngleDeg) {
    const lm = createBaseLandmarks();
    const legLen = 0.22;

    // Left leg
    const lKneeX = 0.45, lKneeY = 0.70;
    const lHipX = lKneeX, lHipY = lKneeY - legLen;
    const lAnkle = computeThirdPoint(lHipX, lHipY, lKneeX, lKneeY, lKneeAngleDeg, legLen);
    lm[23] = { x: lHipX, y: lHipY, z: 0, visibility: 0.95 };
    lm[25] = { x: lKneeX, y: lKneeY, z: 0, visibility: 0.95 };
    lm[27] = { ...lAnkle, visibility: 0.95 };

    // Right leg
    const rKneeX = 0.55, rKneeY = 0.70;
    const rHipX = rKneeX, rHipY = rKneeY - legLen;
    const rAnkle = computeThirdPoint(rHipX, rHipY, rKneeX, rKneeY, rKneeAngleDeg, legLen);
    lm[24] = { x: rHipX, y: rHipY, z: 0, visibility: 0.90 };
    lm[26] = { x: rKneeX, y: rKneeY, z: 0, visibility: 0.90 };
    lm[28] = { ...rAnkle, visibility: 0.90 };

    return lm;
}

// === 4. Test Harness ===

function advanceTime(ms) { mockTime += ms; }

/** Evaluate N frames with given landmarks, advancing clock 33ms per frame. */
function runFrames(exercise, landmarks, count, intervalMs = 33) {
    let last;
    for (let i = 0; i < count; i++) {
        last = exercise.evaluate(landmarks);
        advanceTime(intervalMs);
    }
    return last;
}

const results = [];

function record(exercise, testName, expectedReps, actualReps, accLo, accHi, actualAcc, notes) {
    const repsOK = actualReps === expectedReps;
    const accOK  = actualAcc >= accLo && actualAcc <= accHi;
    results.push({ exercise, testName, expectedReps, actualReps, accLo, accHi, actualAcc, repsOK, accOK, pass: repsOK && accOK, notes });
}

// === 5. SQUAT TESTS ===
function testSquats() {
    // 5.1 Standing still — no reps
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        runFrames(ex, createSquatLandmarks(178, 175), 60);
        record('Squat', 'Standing still (60 fr)', 0, ex.reps, 100, 100, ex.accuracy, 'No motion → 0 reps, 100% acc');
    }

    // 5.2 One full proper squat (85°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        runFrames(ex, createSquatLandmarks(178, 175), 15);         // stand
        runFrames(ex, createSquatLandmarks(130, 120), 5);          // descending
        runFrames(ex, createSquatLandmarks(85, 100), 25);          // deep hold
        runFrames(ex, createSquatLandmarks(170, 175), 15);         // rise
        record('Squat', '1 full squat (85°)', 1, ex.reps, 90, 100, ex.accuracy, 'Good depth + form');
    }

    // 5.3 Three consecutive squats
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        for (let i = 0; i < 3; i++) {
            runFrames(ex, createSquatLandmarks(178, 175), 10);
            runFrames(ex, createSquatLandmarks(130, 120), 5);
            runFrames(ex, createSquatLandmarks(85, 100), 25);
            runFrames(ex, createSquatLandmarks(170, 175), 10);
            advanceTime(1500);
        }
        record('Squat', '3 full squats', 3, ex.reps, 90, 100, ex.accuracy, '3 good-depth reps');
    }

    // 5.4 Half squat (120°) — should NOT count
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        runFrames(ex, createSquatLandmarks(178, 175), 10);
        runFrames(ex, createSquatLandmarks(130, 140), 5);
        runFrames(ex, createSquatLandmarks(120, 130), 25);         // 120° > 105° threshold
        runFrames(ex, createSquatLandmarks(170, 175), 10);
        record('Squat', 'Half squat (120°)', 0, ex.reps, 0, 30, ex.accuracy, 'Penalised, not counted');
    }

    // 5.5 Jitter around OLD threshold (148-152°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        for (let i = 0; i < 60; i++) {
            runFrames(ex, createSquatLandmarks(i % 2 === 0 ? 148 : 152, 175), 1);
        }
        record('Squat', 'Jitter 148-152° (old thr)', 0, ex.reps, 100, 100, ex.accuracy,
            'Above ENTER_DOWN=140 → never enters down');
    }

    // 5.6 Jitter around NEW threshold (138-142°), then back to standing
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        runFrames(ex, createSquatLandmarks(178, 175), 10);
        for (let i = 0; i < 30; i++) {
            runFrames(ex, createSquatLandmarks(i % 2 === 0 ? 138 : 142, 175), 1);
        }
        runFrames(ex, createSquatLandmarks(178, 175), 10);
        record('Squat', 'Jitter 138-142° (new thr)', 0, ex.reps, 10, 30, ex.accuracy,
            'Enters down, min>105 → half-squat penalty, no rep');
    }

    // 5.7 Bad form — chest rounds forward (hipAngle < 65°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        runFrames(ex, createSquatLandmarks(178, 175), 10);
        runFrames(ex, createSquatLandmarks(130, 60), 5);
        runFrames(ex, createSquatLandmarks(85, 55), 25);           // deep but bad form
        runFrames(ex, createSquatLandmarks(170, 175), 10);
        record('Squat', 'Bad form (chest forward)', 1, ex.reps, 0, 50, ex.accuracy,
            'Rep counts but accuracy hammered');
    }

    // 5.8 Five rapid micro-jitters that cross 140 for 1 frame each
    {
        mockTime = 1e6;
        const ex = new window.Exercises.squat();
        for (let i = 0; i < 5; i++) {
            runFrames(ex, createSquatLandmarks(135, 175), 2);  // 2 frames below 140
            runFrames(ex, createSquatLandmarks(170, 175), 5);  // 5 frames above EXIT_UP
        }
        record('Squat', '5 micro-jitters (2fr each)', 0, ex.reps, 100, 100, ex.accuracy,
            '2 frames < MIN_FRAMES_FOR_REP → nothing counted');
    }
}

// === 6. BICEP CURL TESTS ===
function testBicepCurls() {
    // 6.1 Arms hanging still
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        runFrames(ex, createBicepCurlLandmarks(170), 60);
        record('BicepCurl', 'Standing still (60 fr)', 0, ex.reps, 100, 100, ex.accuracy, 'No motion');
    }

    // 6.2 One full curl (50°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        runFrames(ex, createBicepCurlLandmarks(170), 10);
        runFrames(ex, createBicepCurlLandmarks(110), 5);
        runFrames(ex, createBicepCurlLandmarks(50), 20);
        runFrames(ex, createBicepCurlLandmarks(160), 10);
        record('BicepCurl', '1 full curl (50°)', 1, ex.reps, 90, 100, ex.accuracy, 'Full ROM');
    }

    // 6.3 Three full curls
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        for (let i = 0; i < 3; i++) {
            runFrames(ex, createBicepCurlLandmarks(170), 8);
            runFrames(ex, createBicepCurlLandmarks(110), 5);
            runFrames(ex, createBicepCurlLandmarks(50), 18);
            runFrames(ex, createBicepCurlLandmarks(160), 8);
            advanceTime(800);
        }
        record('BicepCurl', '3 full curls', 3, ex.reps, 90, 100, ex.accuracy, 'Three good reps');
    }

    // 6.4 Half curl (90° > 70°) — should NOT count
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        runFrames(ex, createBicepCurlLandmarks(170), 10);
        runFrames(ex, createBicepCurlLandmarks(110), 5);
        runFrames(ex, createBicepCurlLandmarks(90), 20);           // didn't curl enough
        runFrames(ex, createBicepCurlLandmarks(160), 10);
        record('BicepCurl', 'Half curl (90°)', 0, ex.reps, 0, 30, ex.accuracy, 'Not deep enough');
    }

    // 6.5 Jitter around OLD threshold (128-132°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        for (let i = 0; i < 60; i++) {
            runFrames(ex, createBicepCurlLandmarks(i % 2 === 0 ? 128 : 132), 1);
        }
        record('BicepCurl', 'Jitter 128-132° (old thr)', 0, ex.reps, 100, 100, ex.accuracy,
            'ENTER_UP=120 → never enters up stage');
    }

    // 6.6 Bad form — shoulder swing (elbow offset forward)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        runFrames(ex, createBicepCurlLandmarks(170, 0), 10);
        runFrames(ex, createBicepCurlLandmarks(110, 0.15), 5);    // start curling + swing
        runFrames(ex, createBicepCurlLandmarks(50, 0.15), 20);    // curled but elbow drifted
        runFrames(ex, createBicepCurlLandmarks(160, 0), 10);
        record('BicepCurl', 'Bad form (shoulder swing)', 1, ex.reps, 0, 50, ex.accuracy,
            'Rep counts but form penalised');
    }

    // 6.7 Five micro-jitters across 120° (2 frames each)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.bicep_curl();
        for (let i = 0; i < 5; i++) {
            runFrames(ex, createBicepCurlLandmarks(115), 2);  // below ENTER_UP
            runFrames(ex, createBicepCurlLandmarks(155), 5);  // above EXIT_DOWN
        }
        record('BicepCurl', '5 micro-jitters (2fr each)', 0, ex.reps, 100, 100, ex.accuracy,
            'Too few frames per attempt');
    }
}

// === 7. PLANK TESTS ===
function testPlank() {
    // 7.1 Good hold for ~3 seconds
    {
        mockTime = 1e6;
        const ex = new window.Exercises.plank();
        runFrames(ex, createPlankLandmarks(180), 90, 33);          // 90 frames ≈ 3s
        // holdTime ≈ 89 * 0.033 ≈ 2.94s → floor = 2
        record('Plank', 'Good hold 3s (180°)', 2, ex.reps, 95, 100, ex.accuracy,
            'holdTime ≈ 2.94s → reps = 2');
    }

    // 7.2 Bad form — hips sagging (140° < 160°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.plank();
        runFrames(ex, createPlankLandmarks(140), 90, 33);
        record('Plank', 'Bad form - sagging (140°)', 0, ex.reps, 100, 100, ex.accuracy,
            'isHolding=false entire time → no hold, no attempt');
    }

    // 7.3 Mixed: 1s good → 1s bad → 1s good
    {
        mockTime = 1e6;
        const ex = new window.Exercises.plank();
        runFrames(ex, createPlankLandmarks(180), 30, 33);          // ~1s good
        runFrames(ex, createPlankLandmarks(140), 30, 33);          // ~1s bad
        runFrames(ex, createPlankLandmarks(180), 30, 33);          // ~1s good
        // holdTime ≈ (29 + 30) * 0.033 ≈ 1.95s → reps = 1
        record('Plank', 'Mixed 1s/1s/1s', 1, ex.reps, 95, 100, ex.accuracy,
            'Bad frames are outside attempts → acc stays high');
    }

    // 7.4 Good hold for ~10 seconds
    {
        mockTime = 1e6;
        const ex = new window.Exercises.plank();
        runFrames(ex, createPlankLandmarks(175), 300, 33);         // 300 frames ≈ 10s
        // holdTime ≈ 299 * 0.033 ≈ 9.87s → reps = 9
        record('Plank', 'Good hold 10s (175°)', 9, ex.reps, 95, 100, ex.accuracy,
            '10s hold with good form');
    }
}

// === 8. LUNGE TESTS ===
function testLunges() {
    // 8.1 Standing still
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        runFrames(ex, createLungeLandmarks(178, 178), 60);
        record('Lunge', 'Standing still (60 fr)', 0, ex.reps, 100, 100, ex.accuracy, 'No motion');
    }

    // 8.2 One full lunge (left knee 85°)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        runFrames(ex, createLungeLandmarks(178, 178), 10);
        runFrames(ex, createLungeLandmarks(120, 178), 5);
        runFrames(ex, createLungeLandmarks(85, 178), 25);
        runFrames(ex, createLungeLandmarks(178, 178), 10);
        record('Lunge', '1 full lunge (85°)', 1, ex.reps, 90, 100, ex.accuracy, 'Deep lunge');
    }

    // 8.3 Three lunges
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        for (let i = 0; i < 3; i++) {
            runFrames(ex, createLungeLandmarks(178, 178), 10);
            runFrames(ex, createLungeLandmarks(120, 178), 5);
            runFrames(ex, createLungeLandmarks(85, 178), 25);
            runFrames(ex, createLungeLandmarks(178, 178), 10);
            advanceTime(1500);
        }
        record('Lunge', '3 full lunges', 3, ex.reps, 90, 100, ex.accuracy, '3 deep reps');
    }

    // 8.4 Half lunge (115° > 105°) — should NOT count
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        runFrames(ex, createLungeLandmarks(178, 178), 10);
        runFrames(ex, createLungeLandmarks(125, 178), 5);
        runFrames(ex, createLungeLandmarks(115, 178), 25);
        runFrames(ex, createLungeLandmarks(178, 178), 10);
        record('Lunge', 'Half lunge (115°)', 0, ex.reps, 0, 30, ex.accuracy, 'Not deep enough');
    }

    // 8.5 Jitter 143-147° (above ENTER_DOWN=135)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        for (let i = 0; i < 60; i++) {
            runFrames(ex, createLungeLandmarks(i % 2 === 0 ? 143 : 147, 178), 1);
        }
        record('Lunge', 'Jitter 143-147° (above thr)', 0, ex.reps, 100, 100, ex.accuracy,
            'Above ENTER_DOWN=135 → never enters down');
    }

    // 8.6 Right knee lunge instead of left
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        runFrames(ex, createLungeLandmarks(178, 178), 10);
        runFrames(ex, createLungeLandmarks(178, 120), 5);          // right knee bends
        runFrames(ex, createLungeLandmarks(178, 85), 25);
        runFrames(ex, createLungeLandmarks(178, 178), 10);
        record('Lunge', '1 right-knee lunge (85°)', 1, ex.reps, 90, 100, ex.accuracy,
            'Either knee entering counts');
    }

    // 8.7 Five micro-jitters across 135 (2 frames each)
    {
        mockTime = 1e6;
        const ex = new window.Exercises.lunge();
        for (let i = 0; i < 5; i++) {
            runFrames(ex, createLungeLandmarks(130, 178), 2);
            runFrames(ex, createLungeLandmarks(170, 178), 5);
        }
        record('Lunge', '5 micro-jitters (2fr each)', 0, ex.reps, 100, 100, ex.accuracy,
            'Too few frames per attempt');
    }
}

// === 9. Run All ===
testSquats();
testBicepCurls();
testPlank();
testLunges();

// === 10. Print Results ===
const W = 130;
console.log('\n' + '='.repeat(W));
console.log(' GYMKHANA EXERCISE LOGIC — COMPREHENSIVE TEST RESULTS');
console.log('='.repeat(W));

const groups = [...new Set(results.map(r => r.exercise))];

for (const g of groups) {
    const rows = results.filter(r => r.exercise === g);
    console.log(`\n  ── ${g.toUpperCase()} ${'─'.repeat(W - g.length - 6)}`);
    console.log(
        '  ' +
        'Test'.padEnd(36) + '│ ' +
        'ExpR'.padEnd(5)  + '│ ' +
        'ActR'.padEnd(5)  + '│ ' +
        'ExpAcc%'.padEnd(10) + '│ ' +
        'ActAcc%'.padEnd(8) + '│ ' +
        'Reps'.padEnd(5)   + '│ ' +
        'Acc'.padEnd(5)    + '│ ' +
        'Result'
    );
    console.log('  ' + '─'.repeat(W - 4));

    for (const r of rows) {
        const accRange = `${r.accLo}-${r.accHi}%`;
        console.log(
            '  ' +
            r.testName.padEnd(36) + '│ ' +
            String(r.expectedReps).padEnd(5) + '│ ' +
            String(r.actualReps).padEnd(5) + '│ ' +
            accRange.padEnd(10) + '│ ' +
            (r.actualAcc + '%').padEnd(8) + '│ ' +
            (r.repsOK ? ' ✓  ' : ' ✗  ').padEnd(5) + '│ ' +
            (r.accOK  ? ' ✓  ' : ' ✗  ').padEnd(5) + '│ ' +
            (r.pass ? '✓ PASS' : '✗ FAIL')
        );
    }
}

// Summary
const total  = results.length;
const passed = results.filter(r => r.pass).length;
const failed = total - passed;

console.log(`\n${'='.repeat(W)}`);
console.log(` SUMMARY: ${passed}/${total} passed   ${failed > 0 ? `(${failed} FAILED)` : '(ALL PASSED ✓)'}`);
console.log('='.repeat(W));

if (failed > 0) {
    console.log('\n FAILURES:');
    for (const r of results.filter(r => !r.pass)) {
        console.log(`   ✗ [${r.exercise}] ${r.testName}`);
        if (!r.repsOK) console.log(`     Rep mismatch: expected ${r.expectedReps}, got ${r.actualReps}`);
        if (!r.accOK)  console.log(`     Accuracy ${r.actualAcc}% outside expected range [${r.accLo}%, ${r.accHi}%]`);
        console.log(`     Note: ${r.notes}`);
    }
}

// Restore
Date.now = _origDateNow;
