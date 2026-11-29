# Contracampo

Portal demonstrativo de service desk em português, com gestão de incidentes, catálogo de serviços, inventário, base de conhecimento, mudanças, indicadores, administração e auditoria. Os dados e os perfis são fictícios.

## Demonstração

- Aplicação: https://contracampo.netlify.app
- Senha comum aos quatro perfis: `Segundo@12`

| Perfil | E-mail | Módulos de destaque |
|---|---|---|
| Colaborador | `paula@contracampo.demo` | Portal, catálogo, chamados, ativos e conhecimento |
| Técnico | `davi@contracampo.demo` | Fila, triagem, ativos, mudanças e conhecimento |
| Gestora | `rebeca@contracampo.demo` | Operação, aprovações, indicadores e mudanças |
| Administrador | `luiz@contracampo.demo` | Administração, SLA, auditoria e todos os módulos |

Use somente os dados demonstrativos. Não inclua senhas pessoais, informações de clientes ou anexos reais. O sistema é uma demonstração e não substitui controles de identidade, armazenamento corporativo de anexos ou processos de produção.

## Funcionalidades

- **Portal e catálogo:** abertura e acompanhamento de solicitações, com formulário por serviço.
- **Incidentes e pedidos:** modos de quadro e cartões, busca, filtros, prioridade calculada por impacto e urgência, atribuição e histórico.
- **Ativos:** inventário ilustrado, responsável, local, estado, chamados e movimentações.
- **Conhecimento:** artigos pesquisáveis sobre acesso, segurança, equipamentos, rede e software.
- **Mudanças:** risco, impacto, reversão, janela, aprovação e resultado, com segregação para alterações de alto risco.
- **Indicadores:** tendência, SLA, tempos, categorias, setores, prioridades e recorrência por ativo.
- **Administração:** usuários, equipes, permissões, SLA e auditoria.

## Arquitetura

- Next.js compatível via vinext/Vite, React e TypeScript.
- Cloudflare Worker hospeda renderização e API; Cloudflare D1 armazena os dados.
- Netlify publica a URL de apresentação e encaminha as requisições para o Worker através de proxy reverso de mesma origem.
- O Worker aplica cabeçalhos de segurança e CSP com nonce por resposta e `strict-dynamic`. Todos os scripts HTML recebem o nonce antes da resposta chegar ao navegador.
- Sessões usam cookie `HttpOnly`, `SameSite=Lax`, token aleatório e hash persistido em D1; senhas demonstrativas usam PBKDF2.

## Desenvolvimento local

Requisitos: Node.js 22.13+ e npm.

```sh
npm ci
npm run db:generate
npm run dev
```

O Vite/Cloudflare executa o Worker localmente. Para criar a compilação:

```sh
npm run build
```

A configuração do Worker está em `wrangler.jsonc`. O banco local pode ser criado com:

```sh
npx wrangler d1 execute contracampo --local --file=drizzle/0000_daily_mesmero.sql
```

Para preparar uma conta Cloudflare própria, crie um D1 e substitua o identificador em `wrangler.jsonc`; então aplique a migração ao banco remoto antes de publicar o Worker. A URL pública da aplicação deve corresponder a `SITE_ORIGIN`.

## Estrutura

- `app/`: página, estilos e API.
- `components/`: interface e módulos do portal.
- `db/schema.ts`: modelo relacional D1.
- `drizzle/`: migrações SQL.
- `lib/server.ts`: autenticação demonstrativa e regras de negócio.
- `worker/index.ts`: cabeçalhos de segurança, CSP nonce e aplicação SSR.
- `netlify-proxy/`: arquivo estático e regra de proxy para a URL Netlify.

Os dados de demonstração são criados sob demanda no primeiro acesso. O aplicativo não integra monitoramento, MDM ou mensageria externa.
