# VSL Rastrewin

Página de VSL (título, subtítulo, vídeo vertical do Vimeo, botão com delay e rodapé) que antecede
https://rastrewin.com. Fica em **vsl.rastrewin.com**. Conteúdo **estático**: sem backend e sem banco (a única rota é `/rw/cookies`, abaixo). A única coleta é
o script do track (`t.js`, ver `src/config/track.ts`), que mostra o banner de consentimento (LGPD) e, **só depois do aceite**, registra o visitante, a origem do anúncio e o PageView (única exceção: o cookie necessário `_trck_aff`, que o `t.js` grava em `.rastrewin.com` mesmo sem aceite ao abrir a VSL com `?aff=CODIGO`, com só o código do afiliado, 30 dias, para pagar a comissão; o botão também leva `aff` na URL para `rastrewin.com`, abaixo), e o
progresso do vídeo que o player manda ao track pelo comando `trck('video')` (`src/lib/video-tracking.ts`: no play, a cada
15 s tocando, na pausa, no fim e ao sair da página). Esse progresso detalhado vai só para a aba Vídeos do painel, nunca à
Meta ou ao GA4; à Meta vão só os marcos do `VSLProgress` (abaixo). A medição nunca pode afetar o player nem o botão: o envio fica em `try/catch`, e a regra de liberar o botão é separada.
Sem aceite, o `t.js` descarta o `trck('video')`. O rodapé tem o link da política (rastrewin.com/privacidade) e o botão
"Preferências de cookies" (`src/components/vsl/cookie-preferences.tsx`, chama `trck('consent', 'open')`).

Rota `/rw/cookies` (`src/app/rw/cookies/route.ts` + `src/lib/persist-cookies.ts`): o Safari limita a 7 dias os cookies
criados por script, então o `t.js` (atributo `data-cookies`) pede a este site que reemita, com o prazo da política, os que o
navegador já tem (escolha do banner, visitante com aceite e afiliado). Não recebe valores, não grava nada e só atende o
próprio site. Os dois arquivos são **idênticos** aos do `frontend` (o teste confere): mude os dois juntos.

Eventos da Meta (`src/lib/meta-events.ts`, pelo `trck('track')`, só depois do aceite e só para a Meta): `VSLStart` (1º
play, ou o aceite do banner com o vídeo já tocando), `VSLProgress` (`percent` 25, 50, 75 e 95 da duração, pelo tempo REALMENTE assistido: pulos e repetições não contam;
um de cada por carregamento da página; nada sem a duração conhecida), `VSLCTAUnlock` (botão liberado por ter assistido, com `reason` `watched` ou `ended`; botão lembrado de visita anterior
não conta), `VSLError` (botão liberado porque o vídeo falhou ou não carregou em 15 s: nome próprio porque a Meta descarta o `reason`) e `CTAClick` (`page_type: "vsl"`). O botão leva as UTMs, o `fbclid` da visita (inteiro ou nada: cortado, a Meta não o reconhece) e o `aff` (só da URL da VSL, nunca do cookie, e só no formato `^[A-Za-z0-9_-]{3,40}$`) para a landing só na URL, sem
gravar nada, e não leva com recusa no banner (`src/lib/forward-origin.ts`). Com o `aff` na URL, os eventos da landing de quem só aceita o banner lá também vão à Meta com o afiliado na URL (público "URL contém `aff=CODIGO`"). Não remova a query do link: é ela que
preserva a origem do anúncio de quem só aceita o banner na landing. Regras completas em `docs/business-rules.md`.

## Stack

- Next.js 16 (App Router, `output: "standalone"`) + React 19 + TypeScript estrito (6.x, a última suportada pelo Next).
- Tailwind CSS 4 + shadcn/ui (`src/components/ui/`).
- Zod 4: única fonte de verdade dos schemas (config da página em `src/config/`).
- Lint (Biome + ESLint) e formatação (`bun fmt`) pela raiz do monorepo; Vitest (testes).
- Bun 1.4 como gerenciador de pacotes e executor de scripts (Next e Vitest rodam no Node 24).
  Workspace `vsl` do monorepo Rastrewin (raiz do repositório: `bun install`, hooks, Turbo e CI).
- Deploy: GitHub Actions publica a imagem no GHCR (`ghcr.io/grupo-sim/rastrewin_vsl`, amd64 + arm64) a cada
  push na `main`; a VM (Komodo) só baixa e roda. Servidor Next.js standalone, atrás do caddy-docker-proxy central (HTTPS).
- A VSL não usa o `backend/` do monorepo: é estática e independente dele.

## Comandos (dentro de `vsl/`, ou `bun --cwd vsl <script>` a partir da raiz)

Requer Bun 1.4.4 (`npm i -g bun@1.4.4`) e Node 24.

| Ação                               | Comando                           |
| ---------------------------------- | --------------------------------- |
| Instalar                           | `bun install`                     |
| Dev                                | `bun run dev`                     |
| Typecheck                          | `bun run check-types`             |
| Testes                             | `bun run test`                    |
| Lint/format (na raiz do monorepo)  | `bun run lint` / `bun run format` |
| Build (gera `.next/`)              | `bun run build`                   |
| Auditoria de dependências          | `bun audit`                       |
| Novo componente shadcn (em `vsl/`) | `bunx shadcn@4.22.1 add <nome>`   |

O CLI do shadcn **não** é dependência do projeto (roda via `bunx`); o pacote `cn` (do próprio shadcn)
substitui `clsx` + `tailwind-merge`. Componentes novos do shadcn importam o pacote `radix-ui` inteiro
(~60 pacotes): troque pelo pacote específico (ex.: `@radix-ui/react-slot`), como no `button.tsx`.

## Onde editar o conteúdo

Tudo que muda com frequência (ID do vídeo, segundo de liberação do botão, textos, link de destino)
fica em `src/config/page-config.ts`, validado com Zod no build. Valor inválido = build quebra.

## Convenções

- Textos de interface e mensagens em português.
- Mobile-first; conferir 320px, 360px, 768px, 1280px e celular deitado (ex.: 844×390). Foco visível,
  contraste WCAG AA, `aria-*` corretos.
- Celular deitado (tela deitada com até 512px de altura): variante `landscape-short:` (em `globals.css`),
  com texto e botão à esquerda e vídeo à direita, para o play caber sem rolar.
- Identidade visual da Rastrewin: tokens em `src/app/globals.css`.
- Nada de `dangerouslySetInnerHTML`. Nenhum segredo no código; nenhuma variável sensível `NEXT_PUBLIC_`.
- Terceiros: o player do Vimeo (iframe `player.vimeo.com`), que vem no HTML e carrega junto com a página, para
  todos (inclusive com economia de dados ou 2G); a capa e o play são os do próprio Vimeo (um toque). O site não
  tem capa própria: a capa do vídeo é a miniatura no Vimeo, trocada lá. E o Pixel da Meta e o GA4, que o `t.js`
  (nosso, `async` no `<head>`) carrega a partir
  das contas ativas no painel do track. Não adicione outros scripts de terceiros.
- Antes de adicionar dependência: justificar e preferir o que já existe. Lockfile sempre commitado.
- `bunfig.toml` (raiz do monorepo) aplica `minimumReleaseAge` (1 dia) e as dependências do `vsl` usam versões exatas: não abra exceções para versões
  recém-publicadas sem motivo.
- Testes rodam no Vitest via `bun run test` (não use `bun test`, que é o runner próprio do Bun).

## Regras de trabalho

1. **Plano primeiro**: mostrar arquivos, schemas, riscos e esperar aprovação.
2. **Uma mudança por vez**; não reformatar o que não foi tocado.
3. **Erros**: explicar a causa em linguagem simples antes de corrigir.
4. **Banco de dados**: nunca executar nada contra banco sem autorização explícita (este projeto não tem banco).
5. **Git**: Conventional Commits, um commit por mudança aprovada. **Nunca dar push sem revisão**,
   nunca `--no-verify` nem `--force`.
6. **Antes de entregar**: typecheck, Biome nos arquivos alterados, testes, build (se tocar layout/rotas)
   e resumo do que foi e do que não foi verificado.

## Deploy

`Dockerfile` e `compose.yml` ficam em `vsl/`; o build da imagem usa a raiz do monorepo como contexto
(`docker build -f vsl/Dockerfile .`). A imagem roda apenas Next.js standalone na porta 3000.
Os labels do Compose configuram o caddy-docker-proxy central pela rede Docker externa `caddy`.
`.github/workflows/cd.yml` (raiz do monorepo) publica a imagem no GHCR para amd64 e arm64.

## Guias

- [Estrutura do projeto](../docs/development/project-scaffolding.md)
- [Deploy (VM + Komodo + Caddy)](docs/development/deploy.md)
- [Performance e segurança](docs/development/performance-e-seguranca.md)

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
