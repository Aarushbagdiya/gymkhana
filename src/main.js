class AppManager {
    constructor() {
        // UI Elements
        this.videoElement = document.getElementById('input_video');
        this.canvasElement = document.getElementById('output_canvas');
        this.startBtn = document.getElementById('btn-start');
        this.stopBtn = document.getElementById('btn-stop');
        this.uiReps = document.getElementById('ui-reps');
        this.uiAccuracy = document.getElementById('ui-accuracy');
        this.loadingOverlay = document.getElementById('loading-overlay');
        this.cameraStatus = document.getElementById('camera-status');
        this.feedbackBanner = document.getElementById('feedback-banner');
        this.feedbackText = document.getElementById('feedback-text');
        this.uiInstructions = document.getElementById('ui-instructions');
        
        // Guide Overlay Elements
        this.guideBtn = document.getElementById('btn-guide');
        this.guideOverlay = document.getElementById('guide-overlay');
        this.closeGuideBtn = document.getElementById('btn-close-guide');
        
        this.instructions = {
            squat: "Stand facing the camera so your full body is visible. Lower your hips until your thighs are almost parallel to the floor, keeping your back straight and knees out.",
            bicep_curl: "Face the side or front. Keep your upper arm completely still and glued to your side. Curl your forearm up until your elbow angle is tight.",
            plank: "Get on the floor facing sideways to the camera. Keep your shoulders, hips, and ankles in a straight line. Hold this position.",
            lunge: "Face sideways to the camera. Step forward and lower your hips until both knees are bent at a near 90-degree angle. Keep your chest up."
        };
        
        // Exercise Selection
        this.exBtns = document.querySelectorAll('.ex-btn');
        this.currentExerciseType = 'squat'; // default
        
        // Modules
        this.renderer = new window.PoseRenderer('output_canvas');
        this.detector = new window.PoseDetector(this.videoElement, this.canvasElement, this.onPoseResults.bind(this));
        
        // Session State
        this.isActive = false;
        this.exerciseInstance = null;
        // Issue 15: Removed dead code totalFramesTracker / correctFramesTracker
        
        // Error Persistence Tracker
        this.errorClearTime = 0;
        
        this.bindEvents();
    }
    
    bindEvents() {
        this.exBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                if(this.isActive) return; // don't change during session
                this.exBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.currentExerciseType = btn.dataset.exercise;
                this.uiInstructions.innerText = this.instructions[this.currentExerciseType];
            });
        });
        
        this.startBtn.addEventListener('click', () => this.startSession());
        this.stopBtn.addEventListener('click', () => this.stopSession());
        
        // Guide Overlay
        this.guideBtn.addEventListener('click', () => {
            this.guideOverlay.classList.remove('hidden');
        });
        this.closeGuideBtn.addEventListener('click', () => {
            this.guideOverlay.classList.add('hidden');
        });
        
        document.getElementById('btn-close-scorecard').addEventListener('click', () => {
            document.getElementById('scorecard').classList.add('hidden');
        });
        
        // Resize canvas to match video
        this.videoElement.addEventListener('loadeddata', () => {
            this.renderer.resize(this.videoElement.videoWidth, this.videoElement.videoHeight);
        });

        // Issue 13: ResizeObserver to handle window/layout resizes
        const ro = new ResizeObserver(() => {
            if (this.videoElement.videoWidth > 0) {
                this.renderer.resize(this.videoElement.videoWidth, this.videoElement.videoHeight);
            }
        });
        ro.observe(this.videoElement);
    }
    
    async startSession() {
        this.isActive = true;
        this.startBtn.style.display = 'none';
        this.stopBtn.style.display = 'block';
        // Issue 4: Removed redundant classList.remove('active') — just show the overlay
        this.loadingOverlay.classList.add('active');
        
        // Reset state
        // Issue 15: Removed dead code totalFramesTracker / correctFramesTracker
        this.uiReps.innerText = '0';
        this.uiAccuracy.innerText = '100%';
        
        // Instantiate the logic class
        const ExClass = window.Exercises[this.currentExerciseType];
        this.exerciseInstance = new ExClass();
        
        try {
            await this.detector.start();
            this.loadingOverlay.classList.remove('active');
            this.cameraStatus.classList.add('active');
            this.cameraStatus.innerHTML = 'Tracking Active';
            window.SpeechManager?.speak(`Starting ${this.currentExerciseType.replace("_", " ")}`);
        } catch (e) {
            console.error(e);
            alert("Please allow camera access or ensure you're running this effectively (localhost / file with permissions).");
            this.stopSession();
        }
    }
    
    stopSession() {
        this.isActive = false;

        // Issue 3: Finalize plank's running attempt before capturing scorecard data
        if (this.exerciseInstance && this.exerciseInstance.isAttempting) {
            this.exerciseInstance.endAttempt();
        }

        this.detector.stop();
        this.startBtn.style.display = 'block';
        this.stopBtn.style.display = 'none';
        this.cameraStatus.classList.remove('active');
        this.cameraStatus.innerHTML = 'Camera Off';
        this.hideFeedback();
        
        // Clear canvas
        const ctx = this.canvasElement.getContext('2d');
        ctx.clearRect(0,0, this.canvasElement.width, this.canvasElement.height);
        
        this.showScorecard();
    }
    
    onPoseResults(results) {
        // Issue 12: Early return guards against async camera wind-down frames
        if (!this.isActive) return;
        
        let errorJoints = [];
        
        if (results.poseLandmarks) {
            // Evaluate Form
            const result = this.exerciseInstance.evaluate(results.poseLandmarks);
            
            // Update UI
            this.uiReps.innerText = result.reps;
            
            if (result.isCorrect) {
                // Issue 15: Removed dead correctFramesTracker increment
                
                // Only clear the error banner if 4 seconds have passed since the last error
                if (Date.now() > this.errorClearTime) {
                    this.showGoodFeedback();
                }
            } else {
                this.showErrorFeedback(result.feedback);
                this.errorClearTime = Date.now() + 4000; // 4 seconds persistent banner
                errorJoints = result.errorJoints;
            }
            
            // Live Accuracy mapping to the new accurate heuristic
            const accuracy = this.exerciseInstance.accuracy;
            this.uiAccuracy.innerText = `${accuracy}%`;
        } else {
            this.showErrorFeedback("No poses detected - adjust lighting/angle");
            this.errorClearTime = Date.now() + 2000;
        }
        
        // Draw Skeletal Overlay
        this.renderer.draw(results, errorJoints);
    }
    
    showGoodFeedback() {
        this.feedbackBanner.classList.remove('hidden', 'error');
        this.feedbackText.innerText = "Good Form!";
    }
    
    showErrorFeedback(msg) {
        this.feedbackBanner.classList.remove('hidden');
        this.feedbackBanner.classList.add('error');
        this.feedbackText.innerText = msg;
    }
    
    hideFeedback() {
        this.feedbackBanner.classList.add('hidden');
    }
    
    showScorecard() {
        const accuracy = this.exerciseInstance ? this.exerciseInstance.accuracy : 0;
        document.getElementById('score-val').innerText = `${accuracy}%`;
        document.getElementById('score-reps').innerText = this.exerciseInstance ? this.exerciseInstance.reps : 0;
        
        // Issue 7: Updated mistake rendering for counted mistake objects
        document.getElementById('score-mistakes').innerText = this.exerciseInstance
            ? this.exerciseInstance.mistakes.reduce((sum, m) => sum + m.count, 0)
            : 0;
        
        const mistakeList = document.getElementById('score-mistake-list');
        mistakeList.innerHTML = '';
        if (this.exerciseInstance && this.exerciseInstance.mistakes.length > 0) {
            this.exerciseInstance.mistakes.forEach(m => {
                const li = document.createElement('li');
                li.innerText = m.count > 1 ? `${m.msg} (×${m.count})` : m.msg;
                mistakeList.appendChild(li);
            });
        } else {
            const li = document.createElement('li');
            li.innerText = 'Flawless Form! No mistakes detected.';
            li.style.borderLeftColor = 'var(--neon-green)';
            li.style.background = 'rgba(16, 185, 129, 0.1)';
            mistakeList.appendChild(li);
        }
        
        document.getElementById('scorecard').classList.remove('hidden');
        window.SpeechManager?.speak(`Set Complete! Your form accuracy was ${accuracy} percent.`);

        // Issue 12: Null out exercise instance after scorecard data is captured
        this.exerciseInstance = null;
    }
}

// Ensure the UI is unblocked before initializing (since scripts are sync loaded at bottom of body)
document.addEventListener('DOMContentLoaded', () => {
    // Hide the loader initially
    document.getElementById('loading-overlay').classList.remove('active');
    
    // Initialize App Manager
    window.app = new AppManager();

    // Issue 16: Show speech-status notice if audio cues are unavailable
    if (!window.SpeechManager.available) {
        document.getElementById('speech-status').style.display = 'block';
    }
});
