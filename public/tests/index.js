// Every test the app offers. A test is a list of steps; see cable-loss.js for
// the shape. Add a new one here and it appears in the left-hand list.
import cableLoss from './cable-loss.js';
import { cableVswr, antennaVswr, dipoleVswr, helicalVswr, attenuatorVswr } from './vswr.js';
import attenuator from './attenuator.js';
import distribution from './distribution.js';

export const TESTS = [cableLoss, cableVswr, antennaVswr, dipoleVswr, helicalVswr, attenuator, attenuatorVswr, distribution];
