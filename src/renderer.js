class PoseRenderer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        
        // Mediapipe POSE_CONNECTIONS standard reference
        this.CONNECTIONS = [
            [11,12], [11,13], [13,15], [12,14], [14,16], [11,23], [12,24],
            [23,24], [23,25], [24,26], [25,27], [26,28], [27,29], [28,30],
            [29,31], [30,32], [27,31], [28,32]
        ];
    }

    /**
     * @param {Object} results - MediaPipe results object
     * @param {Array} errorJoints - Array of joint indices that should be highlighted red
     */
    draw(results, errorJoints = []) {
        this.ctx.save();
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // The camera feed is mirrored, we might need to adjust, but coordinate system handles it usually
        if (results.poseLandmarks) {
            const landmarks = results.poseLandmarks;
            
            // Draw connections (bones)
            this.ctx.lineWidth = 4;
            this.CONNECTIONS.forEach(([startIdx, endIdx]) => {
                const start = landmarks[startIdx];
                const end = landmarks[endIdx];
                
                // Only draw if visibility is high enough
                if (start.visibility > 0.5 && end.visibility > 0.5) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(start.x * this.canvas.width, start.y * this.canvas.height);
                    this.ctx.lineTo(end.x * this.canvas.width, end.y * this.canvas.height);
                    
                    // If either joint is in the error list, paint the bone red, else green
                    if (errorJoints.includes(startIdx) || errorJoints.includes(endIdx)) {
                        this.ctx.strokeStyle = '#ef4444'; // Neon Red
                        this.ctx.shadowColor = 'rgba(239, 68, 68, 0.5)';
                    } else {
                        this.ctx.strokeStyle = '#10b981'; // Neon Green
                        this.ctx.shadowColor = 'rgba(16, 185, 129, 0.5)';
                    }
                    this.ctx.shadowBlur = 10;
                    this.ctx.stroke();
                }
            });

            // Draw Landmarks (joints)
            landmarks.forEach((landmark, idx) => {
                // Only draw main body landmarks (index > 10 skips facial landmarks)
                if (idx > 10 && landmark.visibility > 0.5) {
                    this.ctx.beginPath();
                    this.ctx.arc(landmark.x * this.canvas.width, landmark.y * this.canvas.height, 6, 0, 2 * Math.PI);
                    
                    if (errorJoints.includes(idx)) {
                        this.ctx.fillStyle = '#ef4444';
                        this.ctx.shadowColor = '#ef4444';
                    } else {
                        this.ctx.fillStyle = '#f8fafc'; // White joints
                        this.ctx.shadowColor = '#10b981';
                    }
                    
                    this.ctx.shadowBlur = 15;
                    this.ctx.fill();
                }
            });
        }
        this.ctx.restore();
    }
    
    resize(width, height) {
        this.canvas.width = width;
        this.canvas.height = height;
    }
}

window.PoseRenderer = PoseRenderer;
