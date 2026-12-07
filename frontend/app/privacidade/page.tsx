import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CookiePreferencesButton } from "@/components/CookiePreferencesButton";
import { Logo } from "@/components/Logo";
import {
	formatPolicyDate,
	getPolicyState,
	type PolicyMode,
	type PolicyVersion,
	TEXT_APPROVED_AT,
	versionStart,
} from "@/lib/privacy-policy";

export const metadata: Metadata = { title: "Política de Privacidade | Rastrewin" };

// O modo de privacidade troca pelo painel do track; a página relê o estado a cada 60 s (lib/privacy-policy.ts).
export const revalidate = 60;

/*
 * Política de privacidade (LGPD). Descreve o que o sistema faz de fato (banner, track, prazos).
 * Guarda os DOIS textos aprovados pelo jurídico e mostra o do modo ligado no painel do track (plano 0012):
 * - modo com aviso (consentimento): versão 1, aprovada em 20/11/2026;
 * - modo sem aviso (legítimo interesse; plano 0011): versão 2, aprovada em 07/12/2026
 *   (docs/politica-legitimo-interesse-rascunho.md, com os ajustes das seções 10, 12 e 13).
 * O número da versão e a data vêm do track: cada troca de modo sobe a versão sozinha. Mudar qualquer um dos
 * dois textos continua exigindo o jurídico, o código e um deploy (atualize também TEXT_APPROVED_AT).
 * Guia do que foi construído: track/docs/lgpd.md.
 */

// Canal do encarregado (DPO): só o e-mail, sem nome de pessoa, por orientação do jurídico. Para nomear alguém,
// preencha ENCARREGADO com o nome.
const CONTACT_EMAIL = "contatosimintermediacoes@gmail.com";
const ENCARREGADO = "";
// Razão social, CNPJ e endereço do controlador (aparecem na seção 1).
const CONTROLADOR = {
	cnpj: "38.486.051/0001-48",
	endereco: "Beco Neutel Maia, 21, Bosque, Rio Branco/AC, CEP 69900-430",
	razaoSocial: "SIM INTERMEDIACOES LTDA",
};
/** Como cada modo aparece em "Versões anteriores". */
const MODE_SUMMARY: Record<PolicyMode, string> = {
	consent: "com aviso de cookies, com base no consentimento.",
	legitimate_interest:
		'sem aviso de cookies, com base no legítimo interesse; a recusa fica em "Preferências de cookies".',
};

interface Section {
	title: string;
	body: ReactNode[];
	/** Botão logo depois do texto (ex.: abrir as preferências de cookies). */
	action?: ReactNode;
	list?: ReactNode[];
	table?: { caption: string; head: string[]; rows: string[][] };
	after?: ReactNode[];
}

const link = (href: string, label: string) => (
	<a href={href} style={{ textDecoration: "underline" }}>
		{label}
	</a>
);

// Quem responde pelos dados é a empresa; sem razão social, o texto fala só da Rastrewin.
const controllerName = CONTROLADOR.razaoSocial
	? `${[
			`A Rastrewin é um serviço da ${CONTROLADOR.razaoSocial}`,
			CONTROLADOR.cnpj && `inscrita no CNPJ ${CONTROLADOR.cnpj}`,
			CONTROLADOR.endereco && `com sede em ${CONTROLADOR.endereco}`,
		]
			.filter(Boolean)
			.join(", ")}, que é a controladora`
	: "A Rastrewin é a controladora";

/** Seções da política. `li` = modo sem aviso (versão 2); senão, o texto do modo com aviso (versão 1). */
const sections = (li: boolean): Section[] => [
	{
		body: [
			`${controllerName} dos dados pessoais tratados por meio do site https://rastrewin.com/, da página de apresentação em https://vsl.rastrewin.com/ e dos serviços digitais associados, nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018, "LGPD").`,
			<>
				{ENCARREGADO
					? `O encarregado pelo tratamento de dados pessoais é ${ENCARREGADO}, `
					: "O canal do encarregado pelo tratamento de dados pessoais é "}
				o e-mail {link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}.
			</>,
		],
		title: "1. Quem Somos (Controlador)",
	},
	{
		after: [
			"Se você recusar, guardamos apenas a sua escolha (no seu navegador) e um registro anônimo de que ela foi feita, com data, versão deste texto e página. Esse registro não tem IP, navegador ou qualquer dado que identifique você.",
		],
		body: [
			"Tratamos apenas os dados necessários para cada finalidade. Eles chegam até nós de cinco formas:",
		],
		list: [
			"Fornecidos por você no cadastro: nome, e-mail, CPF, telefone (WhatsApp), cidade, chave PIX (quando informada) e o plano escolhido.",
			"Gerados pelo uso do serviço: senha (armazenada somente em formato criptografado, nunca em texto puro), status e vigência da assinatura, participações em sorteios, resultados e registros de verificação do telefone e de recuperação de senha.",
			"Recebidos do gateway de pagamento: identificação do pedido, nome, e-mail e telefone do comprador, valor e situação da cobrança. Não recebemos nem armazenamos dados de cartão.",
			li ? (
				<>
					Coletados na navegação,{" "}
					<b>a menos que você recuse em &quot;Preferências de cookies&quot;</b> (no rodapé de todas
					as páginas): um identificador aleatório do visitante, as páginas e ações no site (como
					iniciar o cadastro ou o pagamento), a origem da visita (parâmetros de campanha, como
					utm_source, e o identificador do clique em anúncios da Meta), o quanto você assistiu do
					vídeo de apresentação, o endereço IP e o navegador (usados para estimar cidade e estado e
					para a plataforma de anúncios reconhecer a visita) e, quando você informa seu e-mail no
					site ou se cadastra, e-mail, telefone e nome, para ligar a compra à visita que a originou.
				</>
			) : (
				<>
					Coletados na navegação{" "}
					<b>somente se você aceitar &quot;Marketing e medição&quot; no aviso de cookies</b>: um
					identificador aleatório do visitante, as páginas e ações no site (como iniciar o cadastro
					ou o pagamento), a origem da visita (parâmetros de campanha, como utm_source, e o
					identificador do clique em anúncios da Meta), o quanto você assistiu do vídeo de
					apresentação, o endereço IP e o navegador (usados para estimar cidade e estado e para a
					plataforma de anúncios reconhecer a visita) e, quando você informa seu e-mail no site ou
					se cadastra, e-mail, telefone e nome, para ligar a compra à visita que a originou.
				</>
			),
			"Coletado na navegação independentemente do aviso de cookies: se você chegar por um link de afiliado, apenas o código do afiliado (cookie necessário _trck_aff), sem identificador seu.",
		],
		title: "2. Dados que Coletamos",
	},
	{
		body: ["Cada finalidade abaixo se apoia em uma base legal prevista na LGPD:"],
		list: [
			"Criar e manter sua conta, liberar o acesso após a confirmação do pagamento e enviar suas credenciais por e-mail — execução de contrato (art. 7º, V).",
			"Processar pagamentos, renovações e cancelamentos — execução de contrato.",
			"Inscrever você em sorteios, apurar vencedores e entrar em contato para a entrega de prêmios, incluindo o uso da chave PIX — execução de contrato.",
			"Confirmar que o telefone cadastrado é seu e recuperar sua senha — prevenção a fraudes e segurança da conta (legítimo interesse, art. 7º, IX).",
			li ? (
				<>
					Medir de onde vêm as visitas e as compras, avaliar nossos anúncios e informar à Meta e ao
					Google as compras concluídas: <b>legítimo interesse (art. 7º, IX, e art. 10)</b>. Fizemos
					uma avaliação que considera a finalidade, a necessidade de cada dado, o que você pode
					esperar e as salvaguardas abaixo. Você pode se opor a qualquer momento em
					&quot;Preferências de cookies&quot;, no rodapé, sem prejuízo do uso do site. Se você já
					tinha aceitado o aviso de cookies, o seu consentimento continua registrado.
				</>
			) : (
				"Medir de onde vêm as visitas e as compras, avaliar nossos anúncios e informar à Meta e ao Google as compras concluídas — consentimento (art. 7º, I), que você dá ou recusa no aviso de cookies e pode revogar a qualquer momento, sem prejuízo do uso do site."
			),
			"Exibir o vídeo da página de apresentação pelo player do Vimeo — legítimo interesse (art. 7º, IX). O player é configurado para não gravar cookies de estatística do Vimeo.",
			"Guardar a prova da sua escolha sobre cookies e atender seus pedidos de acesso e exclusão — cumprimento de obrigação legal (art. 7º, II, e art. 8º, §2º).",
			"Guardar o código do afiliado que indicou você (cookie _trck_aff) e repassá-lo ao pagamento, para apurar e pagar a comissão devida ao afiliado — execução de contrato (a afiliação) e legítimo interesse (art. 7º, V e IX). Não depende do aviso de cookies.",
			"Cumprir obrigações legais, fiscais e regulatórias, e exercer direitos em processos judiciais, administrativos ou arbitrais — obrigação legal e exercício regular de direitos (art. 7º, II e VI).",
			"Responder a dúvidas e solicitações enviadas por você — execução de contrato e legítimo interesse.",
		],
		title: "3. Para que Usamos seus Dados e Bases Legais",
	},
	{
		after: [
			li
				? 'A Meta e o Google tratam esses dados também conforme as políticas de privacidade deles. Quem recusa em "Preferências de cookies" não tem nenhum dado de navegação ou de compra enviado a essas plataformas a partir da recusa. Compras feitas sem que o site tenha registrado a sua visita (por exemplo, com bloqueador de anúncios) também são informadas à Meta e ao Google, com e-mail, telefone e nome embaralhados (hash), exceto se você tiver recusado no cadastro.'
				: "A Meta e o Google tratam esses dados também conforme as políticas de privacidade deles. Quem recusa o aviso de cookies não tem nenhum dado de navegação ou de compra enviado a essas plataformas.",
		],
		body: [
			"Não vendemos nem alugamos seus dados pessoais. O compartilhamento ocorre somente na medida necessária, com:",
		],
		list: [
			<>
				<b>
					Meta (Facebook e Instagram),{" "}
					{li ? "a menos que você recuse:" : "só com o seu consentimento:"}
				</b>{" "}
				eventos de navegação, de pagamento (como a geração do Pix) e de compra, pelo Pixel no seu
				navegador e pela Conversions API no nosso servidor. E-mail, telefone, nome, cidade e estado
				são enviados embaralhados (hash SHA-256), nunca em texto. O IP, o navegador e os
				identificadores da própria Meta (cookies _fbp e _fbc) seguem como são, porque a Meta precisa
				deles para reconhecer a visita.
			</>,
			<>
				<b>
					Google (Google Analytics),{" "}
					{li ? "a menos que você recuse:" : "só com o seu consentimento:"}
				</b>{" "}
				eventos de navegação, pelo seu navegador, e a compra, pelo nosso servidor, com o identificador
				do próprio Google Analytics, a localização aproximada e o tipo de aparelho. Não enviamos
				e-mail, telefone ou nome ao Google.
			</>,
			<>
				<b>Vimeo, que exibe o vídeo da página de apresentação (vsl.rastrewin.com):</b> ao abrir a
				página, o player do Vimeo é carregado e recebe, como todo conteúdo incorporado de outro site,
				o seu endereço IP e o seu navegador. Isso acontece mesmo sem aceite no aviso de cookies,
				porque é o que permite exibir o vídeo. Configuramos o player para não gravar cookies de
				estatística nem de identificação do Vimeo no seu navegador. O Vimeo trata esses dados conforme
				a política de privacidade dele.
			</>,
			"Gateway de pagamento: processa as cobranças e nos informa o resultado.",
			"Provedor de e-mail (SMTP): envia credenciais de acesso, códigos de recuperação de senha e links de confirmação dos pedidos de privacidade.",
			"Provedor de mensagens do WhatsApp: recebe a mensagem que você envia ao nosso número para verificar o telefone.",
			"Provedores de hospedagem e infraestrutura que mantêm o site e os bancos de dados em funcionamento.",
			"Autoridades públicas, quando houver determinação legal ou ordem judicial.",
		],
		title: "4. Com Quem Compartilhamos",
	},
	{
		body: [
			"Quando você é o vencedor de um sorteio, o seu nome pode ser exibido no site como resultado. Não divulgamos publicamente seu CPF, e-mail, telefone ou chave PIX. Se tiver objeções à divulgação do seu nome, entre em contato pelo canal indicado nesta política.",
		],
		title: "5. Exibição Pública de Vencedores",
	},
	{
		action: <CookiePreferencesButton className="btn-dark" label="Abrir preferências de cookies" />,
		after: [
			"Você também pode apagar ou bloquear cookies nas configurações do navegador. Bloquear os necessários pode impedir o login.",
		],
		body: li
			? [
					<>
						Usamos cookies de <b>marketing e medição</b> desde a sua primeira visita, com base no
						nosso legítimo interesse (seção 3), e você pode desligá-los quando quiser: pelo botão
						abaixo ou por &quot;Preferências de cookies&quot;, no rodapé de todas as páginas. Ao
						desligar, apagamos os cookies de marketing do seu navegador, paramos de enviar dados à
						Meta e ao Google e guardamos a sua escolha por 1 ano. O site funciona do mesmo jeito.
						O cookie necessário <b>_trck_aff</b> continua como hoje: se você chegar por um link de
						afiliado, ele guarda somente o código do afiliado, por 30 dias, para que a comissão
						devida a ele possa ser apurada e paga.
					</>,
				]
			: [
					<>
						Na primeira visita, um aviso pergunta se você aceita os cookies de{" "}
						<b>marketing e medição</b>. Recusar é tão simples quanto aceitar, e o site funciona do
						mesmo jeito. Antes da sua escolha, nenhum cookie de marketing é gravado e nada é
						enviado à Meta ou ao Google. A única exceção é o cookie necessário <b>_trck_aff</b>:
						se você chegar por um link de afiliado, ele guarda somente o código do afiliado, por
						30 dias, para que a comissão devida a ele possa ser apurada e paga. Não guarda
						identificador de visitante, origem da campanha nem dado pessoal, continua valendo se
						você recusar o aviso e só é enviado ao pagamento, nunca à Meta ou ao Google.
					</>,
					'Você pode mudar de ideia a qualquer momento, pelo botão abaixo ou por "Preferências de cookies" no rodapé do site. Se retirar o consentimento, apagamos os cookies de marketing do seu navegador e paramos de usar os identificadores de marketing ligados a você.',
				],
		table: {
			caption: "Cookies e itens de armazenamento local que usamos",
			head: ["Nome", "De quem", "Para quê", "Duração", "Categoria"],
			rows: [
				["_trck_consent", "Rastrewin", "Guardar a sua escolha sobre cookies", "1 ano", "Necessário"],
				[
					"_trck_aff",
					"Rastrewin",
					"Guardar o código do afiliado que indicou o site, para apurar e pagar a comissão devida a ele (somente o código)",
					"30 dias",
					"Necessário",
				],
				[
					"__cf_bm, cf_clearance, __cf_ob",
					"Vimeo (via Cloudflare)",
					"Proteger o player do vídeo contra acessos automatizados (robôs)",
					"Definida pelo Vimeo: __cf_bm, 30 minutos; __cf_ob, até fechar o navegador; cf_clearance, até 1 ano",
					"Necessário",
				],
				[
					"userId, userToken (armazenamento local)",
					"Rastrewin",
					"Manter você conectado à sua conta",
					"Até você sair",
					"Necessário",
				],
				[
					"registrationToken (armazenamento local)",
					"Rastrewin",
					"Reconhecer o cadastro feito neste navegador, para que só ele possa corrigir os dados antes do pagamento",
					"Até você limpar os dados do navegador",
					"Necessário",
				],
				[
					"_trck (cookie e armazenamento local)",
					"Rastrewin",
					"Identificador aleatório do visitante",
					"400 dias",
					"Marketing e medição",
				],
				[
					"_trck_utm (armazenamento local)",
					"Rastrewin",
					"Origem da visita (campanha)",
					"90 dias",
					"Marketing e medição",
				],
				[
					"_fbp",
					"Meta",
					"Reconhecer o navegador nas campanhas da Meta",
					"90 dias",
					"Marketing e medição",
				],
				[
					"_fbc",
					"Meta",
					"Registrar o clique em um anúncio da Meta",
					"90 dias",
					"Marketing e medição",
				],
				[
					"_ga, _ga_*",
					"Google",
					"Google Analytics (visitas e sessões)",
					"Até 2 anos",
					"Marketing e medição",
				],
			],
		},
		title: "6. Cookies e Armazenamento Local",
	},
	{
		after: [
			"Depois do encerramento ou da exclusão da conta, mantemos apenas o que a lei exige (como pedido, valor e data das compras, para fins fiscais), sem identificar você. Códigos de verificação e de recuperação de senha expiram em minutos.",
		],
		body: [
			"Mantemos os dados da sua conta enquanto ela estiver ativa e pelo tempo necessário às finalidades acima. Os demais dados têm prazos fixos, aplicados automaticamente todos os dias:",
		],
		table: {
			caption: "Prazos de retenção",
			head: ["Dado", "Prazo", "Depois do prazo"],
			rows: [
				["Conteúdo técnico enviado à Meta e ao Google em cada evento", "14 dias", "Apagado"],
				["Endereço IP e navegador", "90 dias", "Apagados"],
				[
					"Cópia bruta da confirmação de pagamento (traz nome, e-mail e telefone)",
					"90 dias",
					"Apagada",
				],
				[
					"Dados de navegação de quem não volta ao site (identificadores e e-mail)",
					"13 meses sem atividade",
					"Apagados",
				],
				[
					"Dados pessoais ligados às compras",
					"5 anos",
					"Anonimizados (valor e data ficam, sem identificar você)",
				],
				["Registro das suas escolhas de cookies", "5 anos", "Apagado"],
				["Pedidos de acesso e links de confirmação não usados", "30 dias", "Apagados"],
			],
		},
		title: "7. Por Quanto Tempo Guardamos",
	},
	{
		body: [
			"Adotamos medidas técnicas e organizacionais para proteger seus dados contra acesso não autorizado, perda, alteração ou divulgação indevida, entre elas: senhas armazenadas com hash, credenciais de integração cifradas, dados de contato enviados às plataformas de anúncios somente embaralhados (hash), acesso aos painéis restrito e controlado por permissões no banco de dados, e limitação de tentativas nas operações sensíveis.",
			"Nenhum sistema é totalmente imune a incidentes. Se ocorrer um incidente de segurança que possa causar risco ou dano relevante a você, comunicaremos você e a Autoridade Nacional de Proteção de Dados (ANPD) nos termos da lei.",
		],
		title: "8. Segurança",
	},
	{
		body: ["Conforme o art. 18 da LGPD, você pode solicitar a qualquer momento:"],
		list: [
			"confirmação de que tratamos seus dados e acesso a eles;",
			"correção de dados incompletos, inexatos ou desatualizados;",
			"anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade com a lei;",
			"portabilidade dos dados, mediante requisição expressa;",
			"eliminação dos dados tratados com base no seu consentimento;",
			"informações sobre com quais entidades compartilhamos seus dados;",
			"informação sobre a possibilidade de não fornecer consentimento e suas consequências, e revogação do consentimento;",
			"oposição a tratamento realizado com base em outra hipótese legal, em caso de descumprimento da LGPD;",
			"revisão de decisões tomadas unicamente de forma automatizada que afetem seus interesses.",
		],
		title: "9. Seus Direitos como Titular",
	},
	{
		body: [
			<>
				<b>Ver ou excluir seus dados:</b> use o formulário em{" "}
				{link("/privacidade/solicitacao", "rastrewin.com/privacidade/solicitacao")}. Para confirmar
				que o pedido é seu, enviamos um link ao e-mail informado; ao confirmar, você vê seus dados na
				hora (com download em arquivo) ou a exclusão é feita na hora.
			</>,
			li ? (
				<>
					<b>Desligar os cookies de marketing e medição</b> (ou retirar o consentimento, se você
					tinha aceitado): use &quot;Preferências de cookies&quot;, no rodapé do site ou na seção 6.
				</>
			) : (
				<>
					<b>Retirar o consentimento de cookies:</b> use &quot;Preferências de cookies&quot;, no
					rodapé do site ou na seção 6.
				</>
			),
			<>
				<b>Outros pedidos</b> (correção, portabilidade, oposição, informações) ou se você só tem o
				telefone: escreva para {link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}. Podemos pedir
				informações para confirmar sua identidade. Respondemos em até 15 dias.
			</>,
			"Limites da exclusão, com transparência: pedido, valor e data das compras ficam guardados sem identificar você, por obrigação fiscal; os dados já enviados ao Google Analytics são apagados por nós lá em até 15 dias; a Meta não oferece forma de apagar eventos que já recebeu — eles foram enviados com e-mail, telefone e nome embaralhados (hash).",
			<>
				Você também pode apresentar reclamação à ANPD (
				{link("https://www.gov.br/anpd", "www.gov.br/anpd")}).
			</>,
		],
		title: "10. Como Exercer seus Direitos",
	},
	{
		body: [
			"Nossos serviços são destinados a maiores de 18 anos. Não coletamos intencionalmente dados de menores. Se identificarmos um cadastro de menor de idade, a conta poderá ser encerrada e os dados excluídos, ressalvadas as obrigações legais.",
		],
		title: "11. Crianças e Adolescentes",
	},
	{
		body: [
			li
				? "A Meta e o Google, a menos que você recuse os cookies de marketing e medição, o Vimeo, que exibe o vídeo de apresentação, e alguns provedores de infraestrutura podem armazenar ou processar dados fora do Brasil, inclusive nos Estados Unidos. Nesses casos, buscamos garantir um nível de proteção compatível com o da LGPD, por meio de cláusulas contratuais e de provedores que adotem padrões adequados de segurança e privacidade."
				: "A Meta e o Google, quando você consente com os cookies de marketing e medição, o Vimeo, que exibe o vídeo de apresentação, e alguns provedores de infraestrutura podem armazenar ou processar dados fora do Brasil, inclusive nos Estados Unidos. Nesses casos, buscamos garantir um nível de proteção compatível com o da LGPD, por meio de cláusulas contratuais e de provedores que adotem padrões adequados de segurança e privacidade.",
		],
		title: "12. Transferência Internacional",
	},
	{
		body: [
			li
				? "Podemos atualizar esta política para refletir mudanças nos serviços ou na legislação. A versão mais recente fica sempre nesta página, com a data e o número da versão. Quando mudarmos o que coletamos ou com quem compartilhamos, atualizamos esta página, com a data e o número da versão."
				: "Podemos atualizar esta política para refletir mudanças nos serviços ou na legislação. A versão mais recente fica sempre nesta página, com a data e o número da versão. Quando mudarmos o que coletamos na navegação ou com quem compartilhamos, o aviso de cookies pede a sua escolha de novo.",
		],
		title: "13. Alterações desta Política",
	},
];

const textStyle = { color: "var(--txt-2)", font: "500 16px/1.7 var(--f-body)" } as const;

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
	return (
		<div className="priv-table-wrap">
			<table className="priv-table policy-table">
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr>
						{head.map(h => (
							<th key={h}>{h}</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map(r => (
						<tr key={r[0]}>
							{r.map((c, i) => (
								<td key={i} data-label={head[i]}>
									{c}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** "Versões anteriores" (decisão D3): cada versão com o período em que valeu e a base legal do modo. */
function Versions({ history }: { history: PolicyVersion[] }) {
	const starts = history.map(versionStart);
	return (
		<section style={{ display: "grid", gap: 12, minWidth: 0 }}>
			<h2 className="display" style={{ fontSize: 26 }}>
				Versões anteriores
			</h2>
			<p style={textStyle}>
				Cada versão vale a partir da data indicada. A base legal da medição e dos anúncios muda
				conforme a versão:
			</p>
			<ul style={{ ...textStyle, display: "grid", gap: 8, listStyle: "disc", paddingLeft: 22 }}>
				{history.map((v, i) => {
					const start = formatPolicyDate(starts[i] ?? v.since);
					const newer = starts[i - 1];
					const end = newer && formatPolicyDate(newer);
					const period = !end
						? ` (atual), desde ${start}: `
						: end === start
							? `, em ${start}: `
							: `, de ${start} a ${end}: `;
					return (
						<li key={`${v.version}-${v.since}`}>
							<b>Versão {v.version}</b>
							{period}
							{MODE_SUMMARY[v.mode]}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

export default async function Privacy() {
	const state = await getPolicyState();
	// Sem resposta do track: política do modo com aviso (D1).
	const mode: PolicyMode = state?.mode ?? "consent";
	const li = mode === "legitimate_interest";
	const current = state?.history.find(v => v.version === state.version);
	return (
		<div className="auth-page">
			<div className="auth-frame">
				<nav className="nav">
					<a href="/">
						<Logo />
					</a>
					<a
						href="/"
						className="nav-hide"
						style={{ color: "var(--txt-2)", font: "500 15.5px var(--f-body)", paddingRight: 16 }}
					>
						Voltar ao início
					</a>
				</nav>
				<main
					style={{
						display: "grid",
						gap: 28,
						gridTemplateColumns: "minmax(0, 1fr)",
						margin: "0 auto",
						maxWidth: 760,
						padding: "56px 20px 72px",
						width: "100%",
					}}
				>
					<h1 className="display" style={{ fontSize: "clamp(36px, 6vw, 56px)", lineHeight: 1.05 }}>
						Política de{" "}
						<span className="accent" style={{ fontSize: "1.14em" }}>
							Privacidade
						</span>{" "}
						da Rastrewin
					</h1>
					<p style={{ color: "var(--txt-2)", font: "500 14px/1.6 var(--f-body)" }}>
						{state
							? `Versão ${state.version} · em vigor desde ${formatPolicyDate(
									current ? versionStart(current) : (state.since ?? TEXT_APPROVED_AT[mode]),
								)}.`
							: `Última atualização do texto: ${formatPolicyDate(TEXT_APPROVED_AT.consent)}.`}
					</p>
					<p style={{ color: "var(--txt-2)", font: "500 17px/1.65 var(--f-body)" }}>
						Esta política explica, de forma clara, quais dados pessoais a Rastrewin coleta quando
						você usa o site {link("https://rastrewin.com/", "https://rastrewin.com/")}, por que os
						coleta, como os protege, com quem os compartilha, por quanto tempo os guarda e quais
						são os seus direitos, em conformidade com a LGPD.
					</p>
					<p style={{ color: "var(--txt-2)", font: "500 17px/1.65 var(--f-body)" }}>
						Ela deve ser lida em conjunto com os nossos {link("/termos", "Termos de Uso")}.
					</p>
					{sections(li).map(s => (
						<section key={s.title} style={{ display: "grid", gap: 12, minWidth: 0 }}>
							<h2 className="display" style={{ fontSize: 26 }}>
								{s.title}
							</h2>
							{s.body.map((p, i) => (
								<p key={i} style={textStyle}>
									{p}
								</p>
							))}
							{s.action && <div style={{ justifySelf: "start" }}>{s.action}</div>}
							{s.list && (
								<ul
									style={{
										...textStyle,
										display: "grid",
										gap: 8,
										listStyle: "disc",
										paddingLeft: 22,
									}}
								>
									{s.list.map((item, i) => (
										<li key={i}>{item}</li>
									))}
								</ul>
							)}
							{s.table && <Table {...s.table} />}
							{s.after?.map((p, i) => (
								<p key={`after-${i}`} style={textStyle}>
									{p}
								</p>
							))}
						</section>
					))}
					{state && state.history.length > 1 && <Versions history={state.history} />}
					<section
						style={{
							borderTop: "1px solid var(--line)",
							display: "grid",
							gap: 12,
							paddingTop: 28,
						}}
					>
						<h2 className="display" style={{ fontSize: 26 }}>
							Fale com a Gente
						</h2>
						<p style={textStyle}>
							Para exercer seus direitos ou tirar dúvidas sobre esta política e o tratamento dos
							seus dados, use o {link("/privacidade/solicitacao", "formulário de privacidade")}{" "}
							ou escreva para {link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}.
						</p>
					</section>
				</main>
			</div>
		</div>
	);
}
