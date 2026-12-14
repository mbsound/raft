// Every test the app offers. A test is a list of steps; see cable-loss.js for
// the shape. Add a new one here and it appears in the left-hand list.
import cableLoss from './cable-loss.js';
import { cableVswr, dipoleVswr, helicalVswr, attenuatorVswr } from './vswr.js';
import { passiveLpdaVswr, activeLpdaVswr, passiveOmniVswr, activeOmniVswr } from './antennas.js';
import attenuator from './attenuator.js';
import distribution, { distributionIsolation, distributionSuite } from './distribution.js';
import { filterResponse, filterReturnLoss, filterSuite } from './filter.js';

export const TESTS = [cableLoss, cableVswr, passiveLpdaVswr, activeLpdaVswr, passiveOmniVswr, activeOmniVswr, dipoleVswr, helicalVswr, attenuator, attenuatorVswr, filterResponse, filterReturnLoss, distribution, distributionIsolation, distributionSuite, filterSuite];
