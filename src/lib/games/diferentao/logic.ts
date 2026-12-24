import { validatePrompts } from '#lib/games/vai-na-onda/rules.ts';
import rawData from './data.json';

export const diferentaoData = validatePrompts('diferentao/data.json', rawData);
