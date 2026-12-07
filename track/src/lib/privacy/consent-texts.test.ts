import assert from "node:assert/strict";
import { test } from "node:test";
import {
	DEFAULT_CONSENT_TEXTS,
	LEGITIMATE_INTEREST_TEXTS,
	resolveConsentTexts,
	savedConsentTexts,
	withModeTexts,
} from "./consent-texts";

test("sem texto salvo, usa o padrão de cada modo", () => {
	assert.deepEqual(resolveConsentTexts(null, "consent"), DEFAULT_CONSENT_TEXTS);
	assert.deepEqual(resolveConsentTexts(null, "legitimate_interest"), LEGITIMATE_INTEREST_TEXTS);
});

test("o padrão do modo sem aviso tem os botões e o texto aprovados", () => {
	assert.equal(LEGITIMATE_INTEREST_TEXTS.reject, "Desligar tudo");
	assert.equal(LEGITIMATE_INTEREST_TEXTS.accept, "Manter ligado");
	assert.match(LEGITIMATE_INTEREST_TEXTS.body, /legítimo interesse/);
	assert.doesNotMatch(LEGITIMATE_INTEREST_TEXTS.body, /só são ativados se você aceitar/);
	assert.equal(LEGITIMATE_INTEREST_TEXTS.marketingDescription, DEFAULT_CONSENT_TEXTS.marketingDescription);
});

test("texto do painel substitui só o campo trocado, só no próprio modo; vazio volta ao padrão", () => {
	const saved = { consent: { accept: "Concordo", reject: "" } };
	const consent = resolveConsentTexts(saved, "consent");
	assert.equal(consent.accept, "Concordo");
	assert.equal(consent.reject, DEFAULT_CONSENT_TEXTS.reject);
	assert.equal(consent.body, DEFAULT_CONSENT_TEXTS.body);
	assert.deepEqual(resolveConsentTexts(saved, "legitimate_interest"), LEGITIMATE_INTEREST_TEXTS);
});

test("valor inválido ou formato antigo salvo no banco não quebra o banner", () => {
	assert.deepEqual(resolveConsentTexts({ consent: { accept: 123 } }, "consent"), DEFAULT_CONSENT_TEXTS);
	assert.deepEqual(resolveConsentTexts({ accept: "Concordo" }, "consent"), DEFAULT_CONSENT_TEXTS);
	assert.deepEqual(resolveConsentTexts("texto", "legitimate_interest"), LEGITIMATE_INTEREST_TEXTS);
});

test("salvar os textos de um modo mantém os do outro", () => {
	const saved = { consent: { accept: "Concordo" } };
	const next = withModeTexts(saved, "legitimate_interest", { title: "Privacidade" });
	assert.deepEqual(next, {
		consent: { accept: "Concordo" },
		legitimate_interest: { title: "Privacidade" },
	});
});

test("campo vazio ou igual ao padrão do modo não é guardado", () => {
	assert.equal(
		withModeTexts(null, "legitimate_interest", {
			accept: LEGITIMATE_INTEREST_TEXTS.accept,
			body: "",
			reject: LEGITIMATE_INTEREST_TEXTS.reject,
		}),
		null,
	);
	assert.equal(withModeTexts({ consent: { accept: "Concordo" } }, "consent", { accept: "" }), null);
});

test("textos guardados de um modo: só os campos válidos e preenchidos", () => {
	assert.deepEqual(savedConsentTexts({ consent: { accept: "Ok", reject: "" } }, "consent"), {
		accept: "Ok",
	});
	assert.deepEqual(savedConsentTexts(null, "consent"), {});
});
