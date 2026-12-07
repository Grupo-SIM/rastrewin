import assert from "node:assert/strict";
import { test } from "node:test";
import { captureBasis, nextPolicyVersion, toPrivacyMode } from "./mode";

test("toPrivacyMode: só legitimate_interest liga o modo sem aviso", () => {
	assert.equal(toPrivacyMode("legitimate_interest"), "legitimate_interest");
	for (const value of ["consent", null, undefined, "", "LEGITIMATE_INTEREST", 1])
		assert.equal(toPrivacyMode(value), "consent");
});

test("captureBasis: sem a versão do texto nada é gravado, em nenhum modo", () => {
	for (const mode of ["consent", "legitimate_interest"] as const) {
		assert.equal(captureBasis({}, mode), null);
		assert.equal(captureBasis({ basis: "legitimate_interest", consent: "" }, mode), null);
	}
});

test("captureBasis: t.js antigo (sem basis) só envia depois do aceite", () => {
	assert.equal(captureBasis({ consent: "2" }, "consent"), "consent");
	assert.equal(captureBasis({ consent: "2" }, "legitimate_interest"), "consent");
});

test("captureBasis: legítimo interesse só vale com o painel no modo sem aviso", () => {
	assert.equal(
		captureBasis({ basis: "legitimate_interest", consent: "3" }, "legitimate_interest"),
		"legitimate_interest",
	);
	assert.equal(captureBasis({ basis: "legitimate_interest", consent: "3" }, "consent"), null);
});

test("captureBasis: aceite vale nos dois modos", () => {
	assert.equal(captureBasis({ basis: "consent", consent: "3" }, "consent"), "consent");
	assert.equal(captureBasis({ basis: "consent", consent: "3" }, "legitimate_interest"), "consent");
});

test("nextPolicyVersion: a maior versão já usada mais 1", () => {
	assert.equal(nextPolicyVersion("2", ["1", "2"]), "3");
	assert.equal(nextPolicyVersion("1", []), "2");
});

test("nextPolicyVersion: nunca repete uma versão antiga do histórico", () => {
	// Voltou à versão 1 à mão depois da 4: a próxima é a 5, não a 2.
	assert.equal(nextPolicyVersion("1", ["1", "2", "3", "4"]), "5");
});

test("nextPolicyVersion: versões que não são número inteiro não contam", () => {
	assert.equal(nextPolicyVersion("2026-11", ["v2", "1"]), "2");
	assert.equal(nextPolicyVersion("2026-11", []), "1");
});
