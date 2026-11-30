import assert from "node:assert/strict";
import { test } from "node:test";
import { consentSchema, eventSchema, identifySchema } from "./schemas";

const base = {
	event_id: "0f8e2a1c-1234-4cde-9abc-1234567890ab",
	event_name: "Lead",
	event_source_url: "https://meusite.com.br/obrigado",
	trck_user_id: "abc123def456ghi7",
};

test("evento válido passa", () => {
	assert.equal(eventSchema.safeParse(base).success, true);
});

test("Purchase é recusado (só vem do webhook)", () => {
	assert.equal(eventSchema.safeParse({ ...base, event_name: "Purchase" }).success, false);
	assert.equal(eventSchema.safeParse({ ...base, event_name: "purchase" }).success, false);
});

test("campos estranhos ou fora do formato são recusados", () => {
	assert.equal(eventSchema.safeParse({ ...base, event_name: "<script>" }).success, false);
	assert.equal(eventSchema.safeParse({ ...base, trck_user_id: "x" }).success, false);
	assert.equal(eventSchema.safeParse({ ...base, custom_data: { value: -1 } }).success, false);
	assert.equal(eventSchema.safeParse({ ...base, custom_data: { hack: 1 } }).success, false);
});

test("params dos eventos personalizados: limitados e sem sobrescrever comércio", () => {
	const ok = eventSchema.safeParse({
		...base,
		event_name: "ScrollDepth",
		params: { button: "comecar_hero", percent: 50, section: "hero" },
	});
	assert.equal(ok.success, true);
	const bad = (params: unknown) => eventSchema.safeParse({ ...base, params }).success;
	assert.equal(bad({ Section: "x" }), false); // chave fora do formato
	assert.equal(bad({ section: "" }), false); // vazio
	assert.equal(bad({ section: "x".repeat(101) }), false); // longo demais
	assert.equal(bad({ value: 999 }), false); // não sobrescreve campo de comércio
	assert.equal(bad({ nested: { a: 1 } }), false); // só texto ou número
	assert.equal(bad(Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`p${i}`, i]))), false);
});

test("identify aceita vazio (o servidor gera o id) e normaliza vazios para null", () => {
	const r = identifySchema.safeParse({ utm_source: "" });
	assert.equal(r.success, true);
	assert.equal(r.success && r.data.utm_source, null);
});

test("evento aceita as UTMs (opcionais) com os mesmos limites do identify", () => {
	const ok = eventSchema.safeParse({
		...base,
		utm_campaign: "VSL Nov|120200000000001",
		utm_source: "facebook",
	});
	assert.equal(ok.success, true);
	assert.equal(ok.success && ok.data.utm_source, "facebook");
	const long = eventSchema.safeParse({ ...base, utm_source: "x".repeat(201) });
	assert.equal(long.success && long.data.utm_source, "x".repeat(200));
	// t.js antigo, sem UTMs no evento, continua válido
	assert.equal(eventSchema.safeParse(base).success, true);
});

test("campo auxiliar ruim não derruba o envio: vira vazio ou é cortado", () => {
	const id = identifySchema.safeParse({
		email: "ana@exemplo.com",
		fbc: "fb.1.1700000000000.abc+def",
		fbp: "nao-e-fbp",
		ga_client_id: "x",
		ga_session_id: "y",
		landing_url: `https://site.com/p?q=${"a".repeat(3000)}`,
		phone: "9".repeat(41),
		pixel_id: "abc",
		referrer: "android-app://com.google.android.googlequicksearchbox/",
		utm_campaign: 123,
	});
	assert.ok(id.success);
	assert.equal(id.data.email, "ana@exemplo.com");
	for (const k of [
		"fbc",
		"fbp",
		"ga_client_id",
		"ga_session_id",
		"phone",
		"pixel_id",
		"referrer",
		"utm_campaign",
	] as const)
		assert.equal(id.data[k], null, k);
	assert.equal(id.data.landing_url, "https://site.com/p");
	assert.equal(
		identifySchema.parse({ landing_url: `https://s.com/${"a".repeat(3000)}` }).landing_url,
		null,
	);
	assert.equal(identifySchema.parse({ utm_source: "face\0book" }).utm_source, "facebook");

	const ev = eventSchema.safeParse({ ...base, event_source_url: "javascript:alert(1)", fbc: "ruim" });
	assert.ok(ev.success);
	assert.equal(ev.data.event_source_url, null);
	assert.equal(ev.data.fbc, null);
});

test("afiliado (aff) é opcional e só aceita o formato do código", () => {
	assert.equal(eventSchema.safeParse(base).success, true); // t.js antigo, sem aff
	const ok = eventSchema.safeParse({ ...base, aff: "  Joao_Silva-9 " });
	assert.equal(ok.success && ok.data.aff, "Joao_Silva-9");
	assert.equal(identifySchema.safeParse({ aff: "abc" }).success, true);
	assert.equal(identifySchema.safeParse({ aff: null }).success && true, true);
	for (const bad of ["ab", "x".repeat(41), "a b c", "a/b", "<script>", "joão", "a@b.com", ""]) {
		assert.equal(eventSchema.safeParse({ ...base, aff: bad }).success, false, bad);
		assert.equal(identifySchema.safeParse({ aff: bad }).success, false, bad);
	}
	const none = identifySchema.safeParse({});
	assert.equal(none.success && none.data.aff, null);
});

const choice = {
	consent_id: "c0ns3nt1d2345678",
	page_url: "https://rastrewin.com/",
	version: "1",
};

test("consentimento: aceite com visitante e recusa sem visitante passam", () => {
	assert.equal(
		consentSchema.safeParse({
			...choice,
			action: "accept_all",
			marketing: true,
			trck_user_id: base.trck_user_id,
		}).success,
		true,
	);
	assert.equal(
		consentSchema.safeParse({ ...choice, action: "reject_all", marketing: false }).success,
		true,
	);
	assert.equal(
		consentSchema.safeParse({
			...choice,
			action: "revoke",
			marketing: false,
			trck_user_id: base.trck_user_id,
		}).success,
		true,
	);
});

test("consentimento: escolha incoerente ou recusa com visitante é recusada", () => {
	assert.equal(
		consentSchema.safeParse({ ...choice, action: "accept_all", marketing: false }).success,
		false,
	);
	assert.equal(
		consentSchema.safeParse({ ...choice, action: "reject_all", marketing: true }).success,
		false,
	);
	assert.equal(
		consentSchema.safeParse({
			...choice,
			action: "reject_all",
			marketing: false,
			trck_user_id: base.trck_user_id,
		}).success,
		false,
	);
});

test("captura sem o campo consent continua válida (a rota é que ignora)", () => {
	const parsed = eventSchema.safeParse(base);
	assert.equal(parsed.success, true);
	assert.equal(parsed.success && parsed.data.consent, undefined);
	assert.equal(eventSchema.safeParse({ ...base, consent: "1" }).success, true);
});

test("modo teste: o campo test é opcional e só aceita booleano", () => {
	const parsed = eventSchema.safeParse({ ...base, test: true });
	assert.equal(parsed.success && parsed.data.test, true);
	assert.equal(eventSchema.safeParse(base).success, true);
	assert.equal(eventSchema.safeParse({ ...base, test: "sim" }).success, false);
	assert.equal(identifySchema.safeParse({ test: true }).success, true);
	assert.equal(identifySchema.safeParse({ test: 1 }).success, false);
});
