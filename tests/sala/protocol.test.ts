import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRoomGameId, parseClientMessage } from '#lib/sala/protocol.ts';

test('join: nome aparado; reclaim padrão false', () => {
	assert.deepEqual(parseClientMessage('{"t":"join","name":"  Ana  "}'), { t: 'join', name: 'Ana', reclaim: false });
	assert.deepEqual(parseClientMessage('{"t":"join","name":"Ana","reclaim":true}'), {
		t: 'join',
		name: 'Ana',
		reclaim: true
	});
});

test('join: nome vazio ou com mais de 20 caracteres é recusado', () => {
	assert.equal(parseClientMessage('{"t":"join","name":"   "}'), null);
	assert.equal(parseClientMessage(JSON.stringify({ t: 'join', name: 'a'.repeat(21) })), null);
	assert.deepEqual(parseClientMessage(JSON.stringify({ t: 'join', name: 'a'.repeat(20) })), {
		t: 'join',
		name: 'a'.repeat(20),
		reclaim: false
	});
});

test('mensagens sem campo extra', () => {
	for (const t of ['leave', 'start', 'finish']) {
		assert.deepEqual(parseClientMessage(JSON.stringify({ t })), { t });
	}
});

test('remove leva o id do lugar', () => {
	assert.deepEqual(parseClientMessage('{"t":"remove","memberId":"c2"}'), { t: 'remove', memberId: 'c2' });
});

test('switch leva um gameId de sala válido', () => {
	assert.deepEqual(parseClientMessage('{"t":"switch","gameId":"cao"}'), { t: 'switch', gameId: 'cao' });
	assert.equal(parseClientMessage('{"t":"switch","gameId":"quiz"}'), null);
	assert.equal(parseClientMessage('{"t":"switch"}'), null);
});

test('game/settings/carry repassam o conteúdo sem validar (é com o módulo)', () => {
	assert.deepEqual(parseClientMessage('{"t":"game","action":{"type":"guess","value":3}}'), {
		t: 'game',
		action: { type: 'guess', value: 3 }
	});
	assert.deepEqual(parseClientMessage('{"t":"settings","settings":{"n":1}}'), { t: 'settings', settings: { n: 1 } });
	assert.deepEqual(parseClientMessage('{"t":"carry","carry":[1]}'), { t: 'carry', carry: [1] });
});

test('lixo vira null', () => {
	for (const raw of [
		'',
		'oi',
		'[]',
		'null',
		'{"t":"nada"}',
		'{"t":"remove"}',
		'{"t":"remove","memberId":3}',
		'{"t":"join"}',
		'{"t":"join","name":5}'
	]) {
		assert.equal(parseClientMessage(raw), null, raw);
	}
});

test('isRoomGameId', () => {
	assert.equal(isRoomGameId('chutometro'), true);
	assert.equal(isRoomGameId('impostor'), true);
	assert.equal(isRoomGameId('paleta'), true);
	assert.equal(isRoomGameId('sintonia'), true);
	assert.equal(isRoomGameId('cao'), true);
	assert.equal(isRoomGameId('meia-palavra'), true);
	assert.equal(isRoomGameId('quem-da-roda'), true);
	assert.equal(isRoomGameId('vai-na-onda'), true);
	assert.equal(isRoomGameId('relampago'), true);
	assert.equal(isRoomGameId('tarja-preta'), true);
	assert.equal(isRoomGameId('se-passou'), true);
	assert.equal(isRoomGameId('diferentao'), true);
	assert.equal(isRoomGameId('quiz'), false);
	assert.equal(isRoomGameId(3), false);
});
