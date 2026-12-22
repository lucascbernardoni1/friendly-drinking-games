import rawData from './data.json';
import { validateTarjaPretaData } from './rules.ts';

export const tarjaPretaData = validateTarjaPretaData(rawData);
