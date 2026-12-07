import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cookieDomain, persistentCookies } from "./persist-cookies";

const choice = (m: boolean, id = "abcdefgh12345678") =>
	`_trck_consent=${encodeURIComponent(JSON.stringify({ id, m, v: "1" }))}`;
const ALL = ["consent", "id", "aff"];
const run = (cookies: string, keep = ALL) => persistentCookies(cookies, keep, "rastrewin.com");
const names = (cookies: string, keep = ALL) => run(cookies, keep).map(c => c.split("=")[0]);

describe("cookieDomain", () => {
	it("só os sites de produção, em https", () => {
		for (const ok of ["https://rastrewin.com", "https://vsl.rastrewin.com"])
			expect(cookieDomain(ok)).toBe("rastrewin.com");
		for (const no of [
			null,
			"http://rastrewin.com",
			"https://rastrewin.com.golpe.com",
			"https://golperastrewin.com",
			"https://rastrewin.com:8443",
			"http://localhost:3000",
		])
			expect(cookieDomain(no)).toBeNull();
	});
});

describe("persistentCookies", () => {
	it("com aceite: mesmo valor, prazo da política e domínio raiz", () => {
		expect(run(`${choice(true)}; _trck=visitante1234567; _trck_aff=UTW0r9sz`)).toEqual([
			`${choice(true)}; Path=/; Domain=rastrewin.com; Max-Age=31536000; Secure; SameSite=Lax`,
			"_trck=visitante1234567; Path=/; Domain=rastrewin.com; Max-Age=34560000; Secure; SameSite=Lax",
			"_trck_aff=UTW0r9sz; Path=/; Domain=rastrewin.com; Max-Age=2592000; Secure; SameSite=Lax",
		]);
	});

	it("sem aceite não há visitante; a escolha e o afiliado são necessários", () => {
		expect(names("_trck=visitante1234567; _trck_aff=UTW0r9sz")).toEqual(["_trck_aff"]);
		expect(names(`${choice(false)}; _trck_aff=UTW0r9sz`)).toEqual(["_trck_consent", "_trck_aff"]);
	});

	it("recusa apaga o visitante que ainda estiver no navegador", () => {
		const out = run(`${choice(false)}; _trck=visitante1234567`, ["consent"]);
		expect(out[1]).toMatch(/^_trck=; .*Max-Age=0;/);
		expect(run(`${choice(false)}; _trck=visitante1234567`, ["id"])).toEqual([]);
	});

	it("modo sem aviso (id-li): reemite o visitante sem cookie de aceite, nunca com recusa", () => {
		expect(names("_trck=visitante1234567", ["id-li"])).toEqual(["_trck"]);
		expect(names(`${choice(true)}; _trck=visitante1234567`, ["id-li"])).toEqual(["_trck"]);
		expect(run(`${choice(false)}; _trck=visitante1234567`, ["id-li"])).toEqual([]);
		// "id" continua exigindo o aceite.
		expect(run("_trck=visitante1234567", ["id"])).toEqual([]);
	});

	it("só o que foi pedido; nada que o navegador não tenha", () => {
		expect(names(`${choice(true)}; _trck=visitante1234567; _trck_aff=UTW0r9sz`, ["aff"])).toEqual([
			"_trck_aff",
		]);
		expect(run("")).toEqual([]);
		expect(run("_ga=GA1.1.1.1; outro=1")).toEqual([]);
	});

	it("valor fora do formato não é reemitido", () => {
		expect(run(`${choice(true, "x")}; _trck=visitante1234567`)).toEqual([]);
		expect(run("_trck_consent=nao-e-json; _trck_aff=a%3B%20Domain%3Dgolpe.com")).toEqual([]);
		expect(names(`${choice(true)}; _trck=curto`, ["id"])).toEqual([]);
		expect(names("x_trck_aff=UTW0r9sz")).toEqual([]);
	});

	// A imagem da VSL roda os testes só com a pasta vsl: sem o frontend ao lado, não há o que comparar.
	const site = (path: string) => new URL(`../../../frontend/${path}`, import.meta.url);
	it.skipIf(!existsSync(site("lib")))("a cópia do rastrewin.com é idêntica", () => {
		const read = (path: string | URL) => readFileSync(new URL(path, import.meta.url), "utf8");
		expect(read(site("lib/persist-cookies.ts"))).toBe(read("./persist-cookies.ts"));
		expect(read(site("app/rw/cookies/route.ts"))).toBe(read("../app/rw/cookies/route.ts"));
	});
});
