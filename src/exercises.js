class BaseExercise {
    constructor() {
        this.reps = 0;
        this.stage = "up"; // Default resting state
        this.mistakes = [];
        this.errorJoints = [];
        this.feedback = "Good Form!";
        this.isCorrect = true;
        this.lastRepTime = 0;
        this.lastTime = 0; // Issue 2: Lunge uses this.lastTime
        
        // Exact Rep Scoring System
        this.repScores = []; 
        this.isAttempting = false; 
        this.currentAttemptFrames = 0;
        this.currentAttemptBadFrames = 0;

        // Anti-jitter: require a minimum number of frames in "down" stage
        // before a rep can be counted
        this.MIN_FRAMES_FOR_REP = 12;

        // Track the last mistake message to avoid re-adding the same one every frame
        this._lastMistakeMsg = null;
    }

    // Issue 7: addMistake now stores objects with count
    // Only increments if the message CHANGED (prevents per-frame flooding)
    addMistake(msg) {
        if (msg === this._lastMistakeMsg) return; // same error persisting — don't re-count
        this._lastMistakeMsg = msg;
        const existing = this.mistakes.find(m => m.msg === msg);
        if (existing) {
            existing.count++;
        } else {
            this.mistakes.push({ msg, count: 1 });
        }
    }

    clearMistakeTracking() {
        this._lastMistakeMsg = null;
    }

    get accuracy() {
        if (this.repScores.length === 0 && !this.isAttempting) return 100;
        
        let sum = this.repScores.reduce((a, b) => a + b, 0);
        let count = this.repScores.length;
        
        // Blend in the current live attempt so UI updates instantly
        if (this.isAttempting && this.currentAttemptFrames > 0) {
            let currentScore = Math.floor(100 - ((this.currentAttemptBadFrames / this.currentAttemptFrames) * 100));
            sum += Math.max(0, currentScore);
            count++;
        }
        
        return Math.max(0, Math.floor(sum / count));
    }
    
    startAttempt() {
        if (!this.isAttempting) {
            this.isAttempting = true;
            this.currentAttemptFrames = 0;
            this.currentAttemptBadFrames = 0;
            this.attemptMinAngle = 999;
        }
    }
    
    endAttempt() {
        if (this.isAttempting) {
            this.isAttempting = false;
            // Require a meaningful number of frames before recording a score
            if (this.currentAttemptFrames > this.MIN_FRAMES_FOR_REP) {
                let score = 100 - ((this.currentAttemptBadFrames / this.currentAttemptFrames) * 100);
                this.repScores.push(Math.max(0, Math.floor(score)));
            }
        }
    }
    
    trackAttempt(isCorrect) {
        if (this.isAttempting) {
            this.currentAttemptFrames++;
            if (!isCorrect) this.currentAttemptBadFrames++;
        }
    }

    evaluate(landmarks) {
        // To be overridden by children
        return { reps: this.reps, feedback: this.feedback, errorJoints: this.errorJoints, isCorrect: this.isCorrect };
    }
}

class Squat extends BaseExercise {
    evaluate(landmarks) {
        this.errorJoints = [];
        this.isCorrect = true;
        this.feedback = "Good Form!";

        // Issue 18: Pick the more-visible side dynamically
        const useLeft = (landmarks[23].visibility >= landmarks[24].visibility);
        const hip     = useLeft ? landmarks[23] : landmarks[24];
        const knee    = useLeft ? landmarks[25] : landmarks[26];
        const ankle   = useLeft ? landmarks[27] : landmarks[28];
        const shoulder = useLeft ? landmarks[11] : landmarks[12];

        // Also grab both knees/hips for cave detection
        const lKnee = landmarks[25];
        const rKnee = landmarks[26];
        const lHip  = landmarks[23];
        const rHip  = landmarks[24];
        
        // Calculate angles
        const kneeAngle = MathUtils.calculateAngle(hip, knee, ankle);
        const hipAngle = MathUtils.calculateAngle(shoulder, hip, knee);

        // Hysteresis: use a LOWER threshold to enter "down", a HIGHER one to exit back to "up"
        const ENTER_DOWN = 140;  // must bend past this to start a rep
        const EXIT_UP    = 165;  // must straighten past this to finish a rep

        // Start Attempt — enter "down" stage
        if (kneeAngle < ENTER_DOWN) {
            if (this.stage === 'up') {
                this.stage = 'down';
                this.startAttempt();
            }
            
            // Check form only if engaging: back should not round
            if (hipAngle < 65) {
                this.feedback = "Keep your chest up!";
                this.isCorrect = false;
                this.errorJoints = [11, 23, 25]; // Shoulder, Hip, Knee
                window.SpeechManager?.speak("Keep chest up");
            }
            
            // Issue 9: Knee cave — visibility guard and tightened threshold
            const lKneeVis = landmarks[25].visibility;
            const rKneeVis = landmarks[26].visibility;

            if (lKneeVis > 0.7 && rKneeVis > 0.7) {
                const distanceKnees = Math.abs(lKnee.x - rKnee.x);
                const distanceHips  = Math.abs(lHip.x - rHip.x);
                if (distanceKnees < distanceHips * 0.75) {
                    this.feedback = "Don't let knees cave in!";
                    this.isCorrect = false;
                    this.errorJoints = [25, 26];
                    window.SpeechManager?.speak("Push your knees out");
                }
            }
        }

        // Track absolute depth achieved this attempt
        if (this.isAttempting) {
            this.attemptMinAngle = Math.min(this.attemptMinAngle, kneeAngle);
        }

        // Complete Rep Attempt — exit back to "up" stage
        if (kneeAngle > EXIT_UP) {
            if (this.stage === 'down') {
                this.stage = 'up';
                
                // Did they go deep enough? (105 degrees is barely halfway down a squat)
                if (this.attemptMinAngle > 105) {
                    this.feedback = "Half Squat! Go much deeper next time.";
                    this.isCorrect = false;
                    this.addMistake("Incomplete Rep - Didn't go deep enough.");
                    window.SpeechManager?.speak("Half rep, go deeper.");
                    
                    // Massive form penalty (lose 80% accuracy for this rep)
                    this.currentAttemptBadFrames += this.currentAttemptFrames * 0.8; 
                }
                
                this.endAttempt();
                
                // Only count full-depth reps AND only if the attempt lasted enough frames
                if (this.attemptMinAngle <= 105 && this.currentAttemptFrames >= this.MIN_FRAMES_FOR_REP) {
                    const now = Date.now();
                    if (now - this.lastRepTime > 1000) { // 1 second debounce
                        this.reps += 1;
                        this.lastRepTime = now;
                    }
                }
            }
        }

        if (!this.isCorrect) {
            this.addMistake(this.feedback);
        } else {
            this.clearMistakeTracking();
        }
        this.trackAttempt(this.isCorrect);

        return { reps: this.reps, feedback: this.feedback, errorJoints: this.errorJoints, isCorrect: this.isCorrect };
    }
}

class BicepCurl extends BaseExercise {
    constructor() {
        super();
        this.stage = "down";
    }
    evaluate(landmarks) {
        this.errorJoints = [];
        this.isCorrect = true;
        this.feedback = "Good Form!";

        const shoulder = landmarks[12];
        const elbow = landmarks[14];
        const wrist = landmarks[16];
        const hip = landmarks[24];

        const elbowAngle = MathUtils.calculateAngle(shoulder, elbow, wrist);
        const shoulderAngle = MathUtils.calculateAngle(hip, shoulder, elbow);

        // Hysteresis thresholds
        const ENTER_UP  = 120;  // must curl past this to enter "up" stage
        const EXIT_DOWN = 150;  // must straighten past this to exit back to "down"

        // Issue 8: Lifecycle transition FIRST, then form checks
        if (elbowAngle < ENTER_UP && this.stage === "down") {
            this.stage = "up";
            this.startAttempt();
        }

        // Now check shoulder swing (isAttempting is correctly true on first frame)
        if (this.isAttempting && shoulderAngle > 25) {
            this.feedback = "Lock your elbow in place!";
            this.isCorrect = false;
            this.errorJoints = [12, 14];
            window.SpeechManager?.speak("Keep upper arm still");
        }

        // Track absolute curl peak achieved this attempt
        if (this.isAttempting) {
            this.attemptMinAngle = Math.min(this.attemptMinAngle, elbowAngle);
        }
        
        if (elbowAngle > EXIT_DOWN) {
            if (this.stage === 'up') {
                this.stage = "down";
                
                // Did they curl it up high enough?
                if (this.attemptMinAngle > 70) {
                    this.feedback = "Incomplete Curl! Bring your hand higher.";
                    this.isCorrect = false;
                    this.addMistake("Incomplete Curl - Full range of motion required.");
                    window.SpeechManager?.speak("Curl higher.");
                    this.currentAttemptBadFrames += this.currentAttemptFrames * 0.8; 
                }

                this.endAttempt();
                
                // Only count full-depth reps AND minimum frame duration
                if (this.attemptMinAngle <= 70 && this.currentAttemptFrames >= this.MIN_FRAMES_FOR_REP) {
                    const now = Date.now();
                    if (now - this.lastRepTime > 500) { 
                        this.reps += 1;
                        this.lastRepTime = now;
                    }
                }
            }
        }

        if (!this.isCorrect) {
            this.addMistake(this.feedback);
        } else {
            this.clearMistakeTracking();
        }
        this.trackAttempt(this.isCorrect);

        return { reps: this.reps, feedback: this.feedback, errorJoints: this.errorJoints, isCorrect: this.isCorrect };
    }
}

class Plank extends BaseExercise {
    constructor() {
        super();
        this.holdTime = 0;
        this.lastTime = Date.now();
        this.isHolding = false; // Issue 10: Initialize isHolding
        this.MIN_FRAMES_FOR_REP = 5; // Plank uses shorter threshold since it's time-based
    }
    evaluate(landmarks) {
        this.errorJoints = [];
        this.isCorrect = true;
        this.feedback = "Good Form! Keep holding.";

        // Issue 18: Pick the more-visible side dynamically
        const useLeft = (landmarks[11].visibility >= landmarks[12].visibility);
        const shoulder = useLeft ? landmarks[11] : landmarks[12];
        const hip      = useLeft ? landmarks[23] : landmarks[24];
        const ankle    = useLeft ? landmarks[27] : landmarks[28];

        const bodyAngle = MathUtils.calculateAngle(shoulder, hip, ankle);
        const lShoulder = landmarks[11];
        const rShoulder = landmarks[12];

        // Enforce physical constraints for a plank
        const isHorizontal = Math.abs(shoulder.y - ankle.y) < 0.35; // 35% of screen height variance allowed
        const isSideways = Math.abs(lShoulder.x - rShoulder.x) < 0.2; // Shoulders must be stacked behind each other

        if (!isHorizontal) {
            this.feedback = "Get down into a horizontal plank position!";
            this.isCorrect = false;
            this.isHolding = false;
        } else if (!isSideways) {
            this.feedback = "Turn your body completely sideways to the camera!";
            this.isCorrect = false;
            this.isHolding = false;
            this.errorJoints = [11, 12];
        } else if (bodyAngle < 165) {
            this.feedback = "Straighten your body (hips are sagging or too high)!";
            this.isCorrect = false;
            this.errorJoints = [11, 23, 27];
            window.SpeechManager?.speak("Straighten your body");
            this.isHolding = false;
        } else {
            this.isHolding = true;
        }

        // Track hold time instead of reps
        const now = Date.now();
        const delta = (now - this.lastTime) / 1000;
        this.lastTime = now;
        
        if (this.isHolding) {
            this.holdTime += delta;
            this.startAttempt(); // Plank is one massive attempt
        } else {
            this.endAttempt();
        }
        
        // Show seconds rounded as "reps" for UI consistency
        this.reps = Math.floor(this.holdTime);

        if (!this.isCorrect) {
            this.addMistake(this.feedback);
        } else {
            this.clearMistakeTracking();
        }
        this.trackAttempt(this.isCorrect);

        return { reps: this.reps, feedback: this.feedback, errorJoints: this.errorJoints, isCorrect: this.isCorrect };
    }
}

class Lunge extends BaseExercise {
    evaluate(landmarks) {
        this.errorJoints = [];
        this.isCorrect = true;
        this.feedback = "Good Form!";

        const lHip = landmarks[23];
        const lKnee = landmarks[25];
        const lAnkle = landmarks[27];

        const rHip = landmarks[24];
        const rKnee = landmarks[26];
        const rAnkle = landmarks[28];

        const lKneeAngle = MathUtils.calculateAngle(lHip, lKnee, lAnkle);
        const rKneeAngle = MathUtils.calculateAngle(rHip, rKnee, rAnkle);

        // Hysteresis thresholds
        const ENTER_DOWN = 135;  // must bend past this to start a rep
        const EXIT_UP    = 165;  // must straighten past this to finish a rep

        if (lKneeAngle < ENTER_DOWN || rKneeAngle < ENTER_DOWN) {
            if (this.stage === 'up') {
                this.stage = 'down';
                this.startAttempt();
            }
            
            // Only flag "go deeper" after a grace period (8 frames) to let the user
            // finish descending — otherwise the descent itself gets penalised
            if (Math.min(lKneeAngle, rKneeAngle) > 105 && this.currentAttemptFrames > 8) {
                this.feedback = "Go deeper!";
                this.isCorrect = false;
                this.errorJoints = [25, 26];
                if(Date.now() - this.lastTime > 2000) { window.SpeechManager?.speak("Lower your knee closer to the ground"); }
            }
        }

        // Track absolute depth achieved this attempt
        if (this.isAttempting) {
            this.attemptMinAngle = Math.min(this.attemptMinAngle, Math.min(lKneeAngle, rKneeAngle));
        }

        if (lKneeAngle > EXIT_UP && rKneeAngle > EXIT_UP) {
            if (this.stage === 'down') {
                this.stage = 'up';
                
                if (this.attemptMinAngle > 105) {
                    this.feedback = "Half Lunge! Drop your back knee lower.";
                    this.isCorrect = false;
                    this.addMistake("Incomplete Lunge - Knee remained too high.");
                    window.SpeechManager?.speak("Half lunge, drop lower.");
                    this.currentAttemptBadFrames += this.currentAttemptFrames * 0.8; 
                }

                this.endAttempt();
                
                // Only count full-depth reps AND minimum frame duration
                if (this.attemptMinAngle <= 105 && this.currentAttemptFrames >= this.MIN_FRAMES_FOR_REP) {
                    const now = Date.now();
                    if (now - this.lastRepTime > 1000) {
                        this.reps += 1;
                        this.lastRepTime = now;
                    }
                }
            }
        }

        if (!this.isCorrect) {
            this.addMistake(this.feedback);
        } else {
            this.clearMistakeTracking();
        }
        this.trackAttempt(this.isCorrect);

        return { reps: this.reps, feedback: this.feedback, errorJoints: this.errorJoints, isCorrect: this.isCorrect };
    }
}

window.Exercises = {
    squat: Squat,
    bicep_curl: BicepCurl,
    plank: Plank,
    lunge: Lunge
};
