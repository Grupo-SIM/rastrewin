import assert from "node:assert/strict";
import { test } from "node:test";
import { carryFilters } from "./carry-filters";

const go = (qs: string) => carryFilters("/painel/eventos", new URLSearchParams(qs));

test("sem filtro, o link não muda", () => {
	assert.equal(go(""), "/painel/eventos");
});

test("conta e período seguem", () => {
	assert.equal(
		go("conta=372377664738786&periodo=14d"),
		"/painel/eventos?conta=372377664738786&periodo=14d",
	);
	assert.equal(go("conta=~sem"), "/painel/eventos?conta=%7Esem");
	assert.equal(
		go("periodo=custom&de=2026-11-01&ate=2026-11-10"),
		"/painel/eventos?periodo=custom&de=2026-11-01&ate=2026-11-10",
	);
});

test("filtros próprios da aba e valores inválidos ficam para trás", () => {
	assert.equal(
		go("afiliado=abc&q=x&tipo=Lead&envio=ok&status=aprovadas&video=v&page=3&testes=ocultar&aba=saude"),
		"/painel/eventos",
	);
	assert.equal(go("conta=act_1&periodo=7d"), "/painel/eventos?periodo=7d");
	assert.equal(go("periodo=7d&de=2026-11-01&ate=2026-11-10"), "/painel/eventos?periodo=7d");
});
