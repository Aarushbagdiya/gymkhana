// Utility to calculate biomechanics angles from MediaPipe landmarks
class MathUtils {
    /**
     * Calculates the angle ABC in degrees
     * @param {Object} a - First landmark {x, y}
     * @param {Object} b - Middle landmark (vertex) {x, y}
     * @param {Object} c - Second landmark {x, y}
     * @returns {number} Angle in degrees [0, 180]
     */
    static calculateAngle(a, b, c) {
        let radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
        let angle = Math.abs((radians * 180.0) / Math.PI);
        
        if (angle > 180.0) {
            angle = 360.0 - angle;
        }
        return angle;
    }

    /**
     * Calculates Euclidean distance between two points normalized by a reference length
     * useful for detecting "caving" knees
     */
    static calculateDistance(a, b) {
        return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
    }
}

// Make globally available without modules
window.MathUtils = MathUtils;
