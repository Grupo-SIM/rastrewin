import assert from "node:assert/strict";
import { test } from "node:test";
import { saleHasConsent, saleMarketingAllowed } from "./marketing";

const accepted = { consentMarketing: true, marketingBasis: "consent" };
const legitimate = { consentMarketing: true, marketingBasis: "legitimate_interest" };
const refused = { consentMarketing: false, marketingBasis: "legitimate_interest" };
const legacy = { consentMarketing: null, marketingBasis: null };
const base = { erased: false, rejected: false };

test("modo com aviso: só com o aceite do visitante (como antes do plano 0011)", () => {
	const mode = "consent" as const;
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: accepted }), true);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: refused }), false);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: legacy }), false);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: null }), false);
});

test("modo sem aviso: visitante que não recusou e venda sem visitante (D2)", () => {
	const mode = "legitimate_interest" as const;
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: legitimate }), true);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: accepted }), true);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: legacy }), true);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: null }), true);
	assert.equal(saleMarketingAllowed({ ...base, mode, visitor: refused }), false);
});

test("recusa no cadastro e exclusão do titular barram em qualquer modo", () => {
	for (const mode of ["consent", "legitimate_interest"] as const) {
		for (const visitor of [accepted, null]) {
			assert.equal(saleMarketingAllowed({ erased: false, mode, rejected: true, visitor }), false);
			assert.equal(saleMarketingAllowed({ erased: true, mode, rejected: false, visitor }), false);
		}
	}
});

test("GA4 só declara consentimento quando houve aceite", () => {
	assert.equal(saleHasConsent(accepted), true);
	assert.equal(saleHasConsent({ consentMarketing: true, marketingBasis: null }), true);
	assert.equal(saleHasConsent(legitimate), false);
	assert.equal(saleHasConsent(refused), false);
	assert.equal(saleHasConsent(null), false);
	assert.equal(saleHasConsent(undefined), false);
});
