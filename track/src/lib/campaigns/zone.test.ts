import assert from "node:assert/strict";
import { test } from "node:test";
import { zoneNotes } from "./zone";

const SP = "America/Sao_Paulo";
const now = new Date("2026-11-30T15:00:00Z");
const notes = (timeZone: string | null, panel = SP) =>
	zoneNotes([{ label: "CA #002", timeZone }], panel, now);

test("conta uma hora à frente: fecha às 23:00 do painel e a última hora vai para o dia seguinte", () => {
	const [n] = notes("America/Noronha");
	assert.equal(n.short, "CA #002 fecha o dia às 23:00 do painel");
	assert.equal(
		n.full,
		"CA #002 fecha o dia às 23:00 do painel (fuso Fernando de Noronha): o gasto da última hora entra no dia seguinte.",
	);
});

test("conta atrás do painel: as primeiras horas vão para o dia anterior", () => {
	assert.equal(
		notes("America/Rio_Branco")[0].full,
		"CA #002 fecha o dia às 02:00 do painel (fuso Acre): o gasto das primeiras 2 horas entra no dia anterior.",
	);
});

test("mesmo horário, fuso não lido ou desconhecido: sem nota", () => {
	assert.deepEqual(notes(SP), []);
	assert.deepEqual(notes("America/Bahia"), []); // outro nome, mesma hora
	assert.deepEqual(notes(null), []);
	assert.deepEqual(notes("Fuso/Inventado"), []);
});
