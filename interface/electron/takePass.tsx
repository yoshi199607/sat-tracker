import { broadcastPassesChanged } from './main';
import { readConfigs } from './config';
import { upcomingPasses, PassInfo } from './findPasses';
import { currentTime, getTimeSpeed } from './timeUtils';
import { getSatellites } from './satelliteManager';
import { noradId, TLEEntry } from './tle';
import {
    twoline2satrec,
    degreesToRadians,
    radiansToDegrees,
    gstime,
    propagate,
    eciToEcf,
    ecfToLookAngles,
} from 'satellite.js';

let nextPassTimeout: NodeJS.Timeout | null = null;
let trackingInterval: NodeJS.Timeout | null = null;

/**
 * True from the pre-AOS positioning until LOS
 */
export function isTracking(): boolean {
    return trackingInterval !== null;
}

function stopTracking() {
    if (trackingInterval) {
        clearInterval(trackingInterval);
        trackingInterval = null;
    }
}

/**
 * Calculates azimuth and elevation for a satellite at the given time
 */
function calculateAzEl(tle: TLEEntry, stationLat: number, stationLon: number, stationHeight: number, time: Date): { az: number; el: number } {
    const satrec = twoline2satrec(tle.line1, tle.line2);
    const observer = {
        latitude: degreesToRadians(stationLat),
        longitude: degreesToRadians(stationLon),
        height: stationHeight / 1000, // km
    };

    const pv = propagate(satrec, time);
    if (!pv?.position) {
        return { az: 0, el: 0 };
    }

    const gmst = gstime(time);
    const positionEcf = eciToEcf(pv.position, gmst);
    const lookAngles = ecfToLookAngles(observer, positionEcf);

    const azimuth = radiansToDegrees(lookAngles.azimuth);
    const elevation = radiansToDegrees(lookAngles.elevation);

    return { az: azimuth, el: elevation };
}

/**
 * Executes during a satellite pass, tracking it in real-time
 */
async function takePass(passInfo: PassInfo) {
    console.log(`\n Starting pass: ${passInfo.satName}`);
    console.log(`   AOS: ${passInfo.aos.toISOString()}`);
    console.log(`   LOS: ${passInfo.los.toISOString()}`);
    console.log(`   Max Elevation: ${passInfo.maxElevation.toFixed(1)}\n`);

    const config = readConfigs();
    const station = config.station;

    // Find the TLE for this satellite
    const satellites = getSatellites();
    const satTLE = satellites.find((tle) => noradId(tle) === passInfo.satId);
    if (!satTLE) {
        console.error(`TLE not found for ${passInfo.satName}`);
        scheduleNextPass(); // Schedule next pass anyway
        return;
    }

    // Calculate initial azimuth at AOS to determine offset
    const { az: initialAz, el: initialEl } = calculateAzEl(
        satTLE,
        station.lat,
        station.lon,
        station.height,
        passInfo.aos
    );

    // Track azimuth offset for smooth wrap-around handling
    // If pass starts between 180° and 360°, subtract 360° so we get there the short instead of the long way round
    let azimuthOffset = initialAz >= 180 ? -360 : 0;
    let previousRawAz: number | null = null;

    // Pointing at AOS (logged 1 min before AOS)
    const initialAzAdjusted = initialAz + azimuthOffset;
    console.log(`Positioning for AOS: Az=${initialAzAdjusted.toFixed(1)}° El=${initialEl.toFixed(1)}°`);

    // Track the satellite every second until LOS
    trackingInterval = setInterval(() => {
        const now = currentTime().toJSDate();

        // Check if pass is over
        if (now >= passInfo.los) {
            console.log(`\n Pass complete: ${passInfo.satName}\n`);
            stopTracking();
            broadcastPassesChanged()
            scheduleNextPass(); // Schedule the next pass
            return;
        }

        // Hold at the AOS position until the satellite rises
        if (now < passInfo.aos) return;

        // Calculate current azimuth and elevation
        const { az: rawAz, el } = calculateAzEl(
            satTLE,
            station.lat,
            station.lon,
            station.height,
            now
        );

        // Handle azimuth wrap-around for smooth tracking
        let adjustedAz = rawAz;
        if (previousRawAz !== null) {
            const delta = rawAz - previousRawAz;
            // Detect wrap-around: if azimuth jumps by more than 180 degrees
            if (delta > 170) {
                // Crossed from 0° to 359° (going backwards)
                azimuthOffset -= 360;
            } else if (delta < -170) {
                // Crossed from 359° to 0° (going forwards)
                azimuthOffset += 360;
            }
        }

        adjustedAz = rawAz + azimuthOffset;
        previousRawAz = rawAz;

        console.log(`[${now.toISOString()}] ${passInfo.satName}: Az=${adjustedAz.toFixed(1)}  El=${el.toFixed(1)} \r`);
    }, 200); // Update period
}

function clearScheduledPass() {
    if (nextPassTimeout) {
        clearTimeout(nextPassTimeout);
        nextPassTimeout = null;
    }
}

/**
 * Finds the next satellite pass and schedules it, replacing any pass already scheduled.
 * Does nothing while a pass is being tracked: it reschedules itself at LOS.
 */
export async function scheduleNextPass() {
    if (isTracking()) return;
    clearScheduledPass();

    const satellites = getSatellites();
    const passes = await upcomingPasses(satellites);

    if (passes.length === 0) {
        console.log('No upcoming passes found in the next 24 hours.');
        // Retry in 1 hour (adjusted for time speed)
        const timeSpeed = getTimeSpeed();
        const realRetryTime = (60 * 60 * 1000) / timeSpeed;
        clearScheduledPass();
        nextPassTimeout = setTimeout(() => scheduleNextPass(), realRetryTime);
        return;
    }

    const nextPass = passes[0];
    const now = currentTime().toJSDate();
    const timeUntilAOS = nextPass.aos.getTime() - now.getTime();

    // Start positioning 1 minute before AOS
    const prepTime = 60 * 1000; // 1 minute in milliseconds
    const timeUntilPrep = timeUntilAOS - prepTime;

    // Adjust timeout based on simulated time speed
    const timeSpeed = getTimeSpeed();
    const realTimeUntilPrep = timeUntilPrep / timeSpeed;

    console.log(`\nNext pass scheduled:`);
    console.log(`   Satellite: ${nextPass.satName}`);
    console.log(`   AOS: ${nextPass.aos.toISOString()}`);
    console.log(`   Max Elevation: ${nextPass.maxElevation.toFixed(1)}`);
    console.log(`   Duration: ${nextPass.duration.toFixed(0)} seconds`);
    console.log(`   Starting in: ${(timeUntilAOS / 1000 / 60).toFixed(1)} minutes (simulated)`);
    console.log(`   Positioning 1 min before AOS`);
    if (timeSpeed !== 1.0) {
        console.log(`   Real-time wait: ${(realTimeUntilPrep / 1000 / 60).toFixed(1)} minutes (${timeSpeed}x speed)\n`);
    } else {
        console.log('');
    }

    clearScheduledPass();
    if (timeUntilPrep <= 0) {
        // Pass is happening now or prep time has already started
        takePass(nextPass);
    } else {
        // Schedule the pass to start 1 min before AOS (adjusted for time speed)
        nextPassTimeout = setTimeout(() => {
            nextPassTimeout = null;
            takePass(nextPass);
        }, realTimeUntilPrep);
    }
}
