import type { AccountKind } from "@/lib/config/validation";

/** Textos da chave liga/desliga e da remoção. */
interface SwitchTexts {
	/** Selo e rótulo do campo. */
	on: string;
	off: string;
	count: string;
	hint: string;
	turnOn: string;
	turnOff: string;
	turnedOn: string;
	turnedOff: string;
	remove: string;
}

/** Pixel e GA4 recebem eventos: a chave para ou retoma o envio. */
const receives = (noun: string): SwitchTexts => ({
	count: "ativa(s)",
	hint: "Contas inativas não recebem eventos.",
	off: "Inativa",
	on: "Ativa",
	remove: `O ${noun} para de receber eventos e o segredo salvo é apagado. Isso não pode ser desfeito.`,
	turnedOff: "Conta desativada: não recebe mais eventos.",
	turnedOn: "Conta ativada.",
	turnOff: "Desativar conta",
	turnOn: "Ativar conta",
});

/** Textos de cada tipo de conta (seguro para o navegador: não tem segredos). */
export const KIND_META: Record<
	AccountKind,
	{
		title: string;
		description: string;
		noun: string;
		externalLabel: string;
		externalPlaceholder: string;
		secretLabel: string;
		help: string;
		empty: string;
		active: SwitchTexts;
	}
> = {
	ads: {
		// Conta de anúncios não recebe evento: a chave só diz se o PAINEL consulta o gasto dela. É outra
		// coisa que a situação da conta na Meta (Desativada/Encerrada na Meta, em Campanhas).
		active: {
			count: "ligada(s) no painel",
			hint: "Desligada, o painel não consulta o gasto desta conta. Não muda nada na Meta.",
			off: "Desligada no painel",
			on: "Ligada no painel",
			remove: "O gasto desta conta sai dos números do painel, inclusive do passado, e o token salvo é apagado. Nada muda na Meta. Isso não pode ser desfeito.",
			turnedOff: "Conta desligada no painel: o gasto dela sai dos números, inclusive do passado.",
			turnedOn: "Conta ligada no painel: o gasto dela volta aos números.",
			turnOff: "Desligar conta no painel",
			turnOn: "Ligar conta no painel",
		},
		description: "Usadas só para LER os resultados das campanhas (gasto, ROAS, CPA).",
		empty: "Nenhuma conta de anúncio. Adicione para ver ROAS e CPA em Campanhas.",
		externalLabel: "ID da conta de anúncios",
		externalPlaceholder: "act_123456789 ou 123456789",
		help: "Configurações do negócio › Usuários do sistema › Gerar token (permissão ads_read) e atribua a conta ao usuário.",
		noun: "conta",
		secretLabel: "Token de acesso com permissão ads_read",
		title: "Contas de anúncio",
	},
	ga4: {
		active: receives("propriedade"),
		description:
			"Recebem a compra do webhook pelo Measurement Protocol. A gtag do site usa os mesmos Measurement IDs.",
		empty: "Nenhuma propriedade GA4. Adicione para enviar as compras ao Google Analytics.",
		externalLabel: "Measurement ID",
		externalPlaceholder: "G-XXXXXXXXXX",
		help: "GA4 › Administrador › Fluxos de dados › seu fluxo da Web › Chaves secretas da API do Measurement Protocol.",
		noun: "propriedade",
		secretLabel: "API secret do Measurement Protocol",
		title: "Propriedades GA4",
	},
	pixel: {
		active: receives("pixel"),
		description:
			"Cada evento vai para TODOS os pixels ativos, no navegador e na Conversions API, com o mesmo event_id.",
		empty: "Nenhum pixel. Adicione para enviar eventos à Meta.",
		externalLabel: "ID do pixel (conjunto de dados)",
		externalPlaceholder: "123456789012345",
		help: "Gerenciador de Eventos › seu pixel › Configurações › Conversions API › Gerar token de acesso.",
		noun: "pixel",
		secretLabel: "Token da Conversions API",
		title: "Pixels Meta",
	},
};
