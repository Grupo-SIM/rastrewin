import assert from "node:assert/strict";
import { test } from "node:test";
import { testModeLinks } from "./test-mode";

test("testModeLinks: um link de ligar por site e o de desligar no primeiro", () => {
	assert.deepEqual(testModeLinks(["https://vsl.exemplo.com", "https://exemplo.com"]), {
		off: "https://vsl.exemplo.com/?rw_teste=0",
		on: ["https://vsl.exemplo.com/?rw_teste=1", "https://exemplo.com/?rw_teste=1"],
	});
});

test("testModeLinks: sem site (ou só inválidos) não há link; repetidos saem uma vez", () => {
	assert.deepEqual(testModeLinks([]), { off: null, on: [] });
	assert.deepEqual(testModeLinks(["não é url"]), { off: null, on: [] });
	assert.deepEqual(testModeLinks(["https://a.com", "https://a.com"]).on, ["https://a.com/?rw_teste=1"]);
});
