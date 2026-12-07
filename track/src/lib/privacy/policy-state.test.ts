import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { policyState } from "./policy-state";

describe("policyState", () => {
	const changes = [
		{ changedAt: new Date("2026-11-18T17:00:00Z"), mode: "consent", version: "1" },
		{ changedAt: new Date("2026-12-08T13:15:00Z"), mode: "consent", version: "3" },
		{ changedAt: new Date("2026-12-07T22:24:50Z"), mode: "legitimate_interest", version: "2" },
	];

	it("devolve o modo e a versão ligados, com a data da versão atual", () => {
		const state = policyState({ mode: "consent", version: "3" }, changes);
		assert.equal(state.mode, "consent");
		assert.equal(state.version, "3");
		assert.equal(state.since, "2026-12-08T13:15:00.000Z");
	});

	it("ordena o histórico da mais nova para a mais antiga, sem dado pessoal", () => {
		const state = policyState({ mode: "consent", version: "3" }, changes);
		assert.deepEqual(
			state.history.map(h => h.version),
			["3", "2", "1"],
		);
		assert.deepEqual(Object.keys(state.history[0] ?? {}).sort(), ["mode", "since", "version"]);
	});

	it("sem configuração nem histórico, cai no modo com aviso, versão 1, sem data", () => {
		assert.deepEqual(policyState(undefined, []), {
			history: [],
			mode: "consent",
			since: null,
			version: "1",
		});
	});

	it("modo desconhecido vira o modo com aviso", () => {
		const state = policyState({ mode: "outro", version: "2" }, [
			{ changedAt: new Date("2026-12-07T22:24:50Z"), mode: "outro", version: "2" },
		]);
		assert.equal(state.mode, "consent");
		assert.equal(state.history[0]?.mode, "consent");
	});
});
