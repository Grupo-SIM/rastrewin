import assert from "node:assert/strict";
import { test } from "node:test";
import {
	adAccountNote,
	type AdAccountOption,
	isAdAccountParam,
	NO_AD_ACCOUNT,
	selectedAdAccount,
	sortAdAccounts,
} from "./ad-account";

const acct = (o: Partial<AdAccountOption> = {}): AdAccountOption => ({
	adAccountId: "372377664738786",
	label: "CA #002",
	meta: null,
	on: true,
	...o,
});
const two = [acct(), acct({ adAccountId: "269366881996053", label: "CA #001", meta: "desativada" })];

test("formato do ?conta=", () => {
	for (const v of ["372377664738786", "12345", NO_AD_ACCOUNT]) assert.equal(isAdAccountParam(v), true, v);
	for (const v of [
		null,
		undefined,
		"",
		"1234",
		"act_372377664738786",
		"~todos",
		"1'; drop",
		"1".repeat(26),
	])
		assert.equal(isAdAccountParam(v), false, String(v));
});

test("conta escolhida: precisa estar cadastrada e haver 2 ou mais", () => {
	assert.equal(selectedAdAccount("269366881996053", two), "269366881996053");
	assert.equal(selectedAdAccount(NO_AD_ACCOUNT, two), NO_AD_ACCOUNT);
	assert.equal(selectedAdAccount("999999999999", two), null);
	assert.equal(selectedAdAccount("abc", two), null);
	assert.equal(selectedAdAccount(null, two), null);
	assert.equal(selectedAdAccount("372377664738786", [acct()]), null);
	assert.equal(selectedAdAccount(NO_AD_ACCOUNT, [acct()]), null);
});

test("situação: painel e Meta são independentes, e o painel vence", () => {
	assert.equal(adAccountNote({ meta: null, on: true }), null);
	assert.equal(adAccountNote({ meta: "desativada", on: true }), "desativada na Meta");
	assert.equal(adAccountNote({ meta: "encerrada", on: true }), "encerrada na Meta");
	assert.equal(adAccountNote({ meta: null, on: false }), "desligada no painel");
	assert.equal(adAccountNote({ meta: "desativada", on: false }), "desligada no painel");
});

test("ordem: sem ressalva, com ressalva na Meta, desligada no painel", () => {
	const off = acct({ adAccountId: "11111", on: false });
	const meta = acct({ adAccountId: "22222", meta: "desativada" });
	const a = acct({ adAccountId: "33333" });
	const b = acct({ adAccountId: "44444" });
	assert.deepEqual(
		sortAdAccounts([off, meta, a, b]).map(o => o.adAccountId),
		["33333", "44444", "22222", "11111"],
	);
});
