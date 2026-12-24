// Jogos de sala que o servidor conhece. Só o servidor importa os dados (JSON) dos jogos.
import { caoData } from '#lib/games/cao/logic.ts';
import { createCaoModule } from '#lib/games/cao/module.ts';
import { createChutometroModule } from '#lib/games/chutometro/module.ts';
import { diferentaoData } from '#lib/games/diferentao/logic.ts';
import { createDiferentaoModule } from '#lib/games/diferentao/module.ts';
import { impostorData } from '#lib/games/impostor/logic.ts';
import { createImpostorModule } from '#lib/games/impostor/module.ts';
import { meiaPalavraData } from '#lib/games/meia-palavra/logic.ts';
import { createMeiaPalavraModule } from '#lib/games/meia-palavra/module.ts';
import { PALETA_FIGURAS } from '#lib/games/paleta/catalog.ts';
import { createPaletaModule } from '#lib/games/paleta/module.ts';
import { quemDaRodaData } from '#lib/games/quem-da-roda/logic.ts';
import { createQuemDaRodaModule } from '#lib/games/quem-da-roda/module.ts';
import { createRelampagoModule } from '#lib/games/relampago/module.ts';
import { sePassouData } from '#lib/games/se-passou/logic.ts';
import { createSePassouModule } from '#lib/games/se-passou/module.ts';
import { sintoniaData } from '#lib/games/sintonia/logic.ts';
import { createSintoniaModule } from '#lib/games/sintonia/module.ts';
import { tarjaPretaData } from '#lib/games/tarja-preta/logic.ts';
import { createTarjaPretaModule } from '#lib/games/tarja-preta/module.ts';
import { vaiNaOndaData } from '#lib/games/vai-na-onda/logic.ts';
import { createVaiNaOndaModule } from '#lib/games/vai-na-onda/module.ts';
import type { AnyGameModule } from '#lib/sala/module.ts';
import type { RoomGameId } from '#lib/sala/protocol.ts';

export const MODULES: Record<RoomGameId, AnyGameModule> = {
	chutometro: createChutometroModule(sePassouData),
	impostor: createImpostorModule(impostorData),
	paleta: createPaletaModule(PALETA_FIGURAS),
	sintonia: createSintoniaModule(sintoniaData),
	cao: createCaoModule(caoData),
	'meia-palavra': createMeiaPalavraModule(meiaPalavraData),
	'quem-da-roda': createQuemDaRodaModule(quemDaRodaData),
	'vai-na-onda': createVaiNaOndaModule(vaiNaOndaData),
	relampago: createRelampagoModule(),
	'tarja-preta': createTarjaPretaModule(tarjaPretaData),
	'se-passou': createSePassouModule(sePassouData),
	diferentao: createDiferentaoModule(diferentaoData)
};
