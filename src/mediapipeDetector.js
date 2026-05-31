class PoseDetector {
    constructor(videoElement, canvasElement, onResultsCallback) {
        this.videoElement = videoElement;
        this.canvasElement = canvasElement;
        this.onResultsCallback = onResultsCallback;
        
        this.pose = new window.Pose({locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`;
        }});
        
        this.pose.setOptions({
            modelComplexity: 1,
            smoothLandmarks: true,
            enableSegmentation: false,
            minDetectionConfidence: 0.6,
            minTrackingConfidence: 0.6
        });
        
        this.pose.onResults((results) => {
            this.onResultsCallback(results);
        });
        
        this.camera = null;
    }

    start() {
        return new Promise((resolve, reject) => {
            let resolved = false;
            try {
                this.camera = new window.Camera(this.videoElement, {
                    onFrame: async () => {
                        if (!resolved) {
                            resolved = true;
                            resolve();
                        }
                        await this.pose.send({ image: this.videoElement });
                    },
                    width: 1280,
                    height: 720
                });
                this.camera.start();
            } catch(e) {
                reject(e);
            }
        });
    }

    stop() {
        if (this.camera) {
            this.camera.stop();
        }
    }
}

window.PoseDetector = PoseDetector;
