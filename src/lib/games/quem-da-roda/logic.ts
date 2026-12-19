import rawData from './data.json';
import { validateQuemDaRodaData } from './rules.ts';

export const quemDaRodaData = validateQuemDaRodaData(rawData);
