import assert from "node:assert/strict";
import { test } from "node:test";
import { objectsOfRows, objectsOfStructure } from "./ad-objects";

test("IDs das linhas: sem repetir o anúncio de cada dia e sem ID inválido", () => {
	const day = { adId: "333333", adsetId: "222222", campaignId: "111111" };
	assert.deepEqual(objectsOfRows([day, day, { ...day, adId: "" }, { ...day, adId: "abc" }]), [
		{ level: "campaign", objectId: "111111" },
		{ level: "adset", objectId: "222222" },
		{ level: "ad", objectId: "333333" },
	]);
	assert.deepEqual(objectsOfRows([]), []);
});

test("IDs da estrutura: os três níveis", () => {
	const item = { daily: null, end: null, lifetime: null, remaining: null, status: "ACTIVE" };
	assert.deepEqual(
		objectsOfStructure({
			ads: { "333333": { adsetId: "222222", status: "ACTIVE" } },
			adsets: { "222222": { ...item, campaignId: "111111" } },
			campaigns: { "111111": { ...item, name: "A" } },
		}),
		[
			{ level: "campaign", objectId: "111111" },
			{ level: "adset", objectId: "222222" },
			{ level: "ad", objectId: "333333" },
		],
	);
});
