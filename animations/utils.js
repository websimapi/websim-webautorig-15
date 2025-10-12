import * as THREE from 'three';

/**
 * Utility: Compute a quaternion that rotates shoulder's current rest direction (to its elbow)
 * downwards along -Y (arms at the body's side). This adapts to any incoming T-pose orientation.
 * @param {Map<string, THREE.Vector3>} markerPositions - A map of bone names to their local positions.
 * @param {string} shoulderName - The name of the shoulder bone.
 * @param {string} elbowName - The name of the elbow bone.
 * @returns {THREE.Quaternion} - The calculated quaternion.
 */
export function makeArmDownQuaternion(markerPositions, shoulderName, elbowName) {
    const s = markerPositions.get(shoulderName);
    const e = markerPositions.get(elbowName);
    if (!s || !e) return new THREE.Quaternion(); // identity fallback

    const currentDir = e.clone().sub(s).normalize();   // Shoulder -> Elbow direction in rest pose
    const downDir = new THREE.Vector3(0, -1, 0);       // Desired arm direction
    // Rotate from currentDir to downDir
    const q = new THREE.Quaternion().setFromUnitVectors(currentDir, downDir);
    return q;
};

/**
 * Calculates a safe abduction angle for the arms to prevent clipping through the torso.
 * It works by raycasting horizontally through the hip area to measure torso width.
 * @param {Map<string, THREE.Vector3>} markerPositions - Marker positions in local space.
 * @param {THREE.Mesh} mesh - The character mesh to raycast against.
 * @returns {number} The calculated abduction angle in radians.
 */
export function calculateSafeAbduction(markerPositions, mesh) {
    const shoulderLPos = markerPositions.get('left_shoulder');
    const shoulderRPos = markerPositions.get('right_shoulder');
    const elbowLPos = markerPositions.get('left_elbow');
    const hipLPos = markerPositions.get('left_hip');
    const hipRPos = markerPositions.get('right_hip');

    if (!shoulderLPos || !shoulderRPos || !elbowLPos || !hipLPos || !hipRPos || !mesh) {
        return Math.PI / 18; // Fallback to 10 degrees
    }

    const raycaster = new THREE.Raycaster();
    const upperArmLength = shoulderLPos.distanceTo(elbowLPos);

    // Use average hip Y position for raycasting level
    const hipY = (hipLPos.y + hipRPos.y) / 2;

    // --- Raycast from left to right to find torso width at hip height ---
    const rayOriginL = new THREE.Vector3(shoulderLPos.x, hipY, hipLPos.z);
    raycaster.set(rayOriginL, new THREE.Vector3(1, 0, 0)); // Pointing right
    const intersectsL = raycaster.intersectObject(mesh);
    const hitPointL = intersectsL.length > 0 ? intersectsL[0].point : hipLPos;
    
    // --- Raycast from right to left ---
    const rayOriginR = new THREE.Vector3(shoulderRPos.x, hipY, hipRPos.z);
    raycaster.set(rayOriginR, new THREE.Vector3(-1, 0, 0)); // Pointing left
    const intersectsR = raycaster.intersectObject(mesh);
    const hitPointR = intersectsR.length > 0 ? intersectsR[0].point : hipRPos;

    // Torso width is the horizontal distance between the two hit points.
    const torsoWidth = Math.abs(hitPointR.x - hitPointL.x);
    // Shoulder width is the distance between the shoulder markers.
    const shoulderWidth = Math.abs(shoulderRPos.x - shoulderLPos.x);

    // The amount the torso "overhangs" relative to the shoulder.
    const overhang = (torsoWidth - shoulderWidth) / 2;

    if (overhang <= 0 || upperArmLength === 0) {
        return Math.PI / 36; // Return a minimal angle (5 degrees) if hips are narrower than shoulders
    }
    
    // Use trigonometry (SOH CAH TOA) to find the angle.
    // sin(angle) = opposite / hypotenuse = overhang / upperArmLength
    const angle = Math.asin(overhang / upperArmLength);

    // Add a small buffer angle (e.g., 5 degrees) to prevent exact touching
    const bufferAngle = Math.PI / 36; // 5 degrees
    
    // Clamp the angle to a reasonable maximum (e.g., 45 degrees)
    return Math.min(angle + bufferAngle, Math.PI / 4);
}