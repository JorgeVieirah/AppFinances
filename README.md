# Home Finance Family

App (PWA) para a família **centralizar as contas e os gastos da casa**: aluguel, energia, água, faturas de cartão, parcelas… Todos acompanham online o que já foi pago, o que vence e o que está atrasado.

> Evolução do **AppFinances** (v1 em Flask + SQLite, trabalho da disciplina de Desenvolvimento Rápido de Aplicações em Python), que continua no histórico do Git.

## Funcionalidades

- **Painel do mês**
  - Gasto previsto, % já pago e carrossel das contas, com observação, origem, forma de pagamento e de quem é.
  - Botão **Marcar como paga** e ajuste do valor real do mês.
  - Indicadores de pago, a pagar, atrasado e gasto do mês.
- **Gráfico "Para onde foi o dinheiro"**
  - Visões por mês, semana ou dia.
  - Filtro **Todas / Pagas / A pagar**, com contas e gastos separados.
  - Ao tocar numa barra: detalhe por categoria e comparação com o período anterior.
- **Contas**
  - Tipos: **fixas** (repetem todo mês), **parceladas** (param sozinhas na última parcela) e **avulsas**.
  - Filtros por tipo e por dono ("da família" ou de uma pessoa). É possível pausar uma conta fixa.
- **Cartões de crédito**
  - Cadastro com dono (nome livre), banco, 4 últimos dígitos e dias de fechamento e vencimento.
  - Cada compra cai na **fatura certa** e é paga de uma vez, na fatura.
  - Parcelamentos em andamento e projeção das próximas faturas.
- **Gastos do dia a dia**
  - Registro rápido, com "para quem foi" opcional.
  - Filtros por pessoa e categoria, lista agrupada por dia.
- **Entrada:** login com **Google** ou e-mail e senha, "esqueci minha senha", primeiro acesso com **nome ou apelido e cor**, boas-vindas com o convite em destaque.
- **Privacidade:** página pública em `/privacidade` (LGPD) e **Excluir minha conta** (os registros ficam na família como "Ex-membro").
- **Família**
  - Convite por código.
  - Papéis: *Administrador*, *Membro* e *Só visualiza*.
  - "Quem pagou o quê" no mês. Dá para participar de mais de uma família.
- **Instala no celular** como app (PWA) e tem ícones próprios.

## Stack (custo zero)

| Parte | Tecnologia |
|---|---|
| Frontend | React 19 + TypeScript + Vite + vite-plugin-pwa · fonte Abhaya Libre (self-hosted) |
| Banco, login e API | [Supabase](https://supabase.com) (Postgres + Auth + Row Level Security), plano Free |
| Hospedagem | Vercel, Netlify ou Cloudflare Pages, plano Free |

**Segurança no banco:** toda tabela tem RLS. Ninguém vê ou altera dados de uma família da qual não faz parte, mesmo chamando a API direto. Quem pagou e quando é gravado pelo próprio banco. Dos cartões, só os 4 últimos dígitos são salvos.

## Testar agora, sem configurar nada

```bash
npm install
npm run demo        # http://localhost:5173 com dados de exemplo
```

O **modo demo** roda tudo no próprio navegador, com uma família de exemplo calculada a partir da data de hoje. Na tela Família há o botão *Restaurar dados de exemplo*.

## Rodar com o Supabase (de verdade)

1. Crie um projeto em supabase.com.
2. Em **SQL Editor**, rode **na ordem**:
   - `supabase/migrations/0001_familia.sql`
   - `supabase/migrations/0002_cartoes_parcelas.sql`
   - `supabase/migrations/0003_perfil_google.sql`
   - `supabase/migrations/0004_permissoes.sql` (libera as tabelas para usuários logados; projetos novos do Supabase não fazem isso sozinhos)
   - `supabase/migrations/0005_perfil_e_exclusao.sql` (nome/apelido e cor no perfil; excluir minha conta)
3. Em **Project Settings → API**, copie a Project URL e a anon key:
   ```bash
   cp .env.example .env.local   # e cole os valores
   npm run dev
   ```
4. *(Opcional, para testes)* Em **Authentication → Providers → Email**, desligue "Confirm email".

### Login com Google (opcional)
1. **Google Cloud Console:** crie um projeto e, em **Google Auth Platform**:
   - configure a tela de consentimento (público **Externo**);
   - crie um **cliente OAuth do tipo Aplicativo da Web**;
   - em **Origens JavaScript autorizadas**, coloque o endereço do app (ex.: `https://home-finance-family.vercel.app`);
   - em **URIs de redirecionamento**, coloque `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
2. Enquanto o app estiver em **Testando**, cadastre em **Público-alvo → Usuários de teste** os e-mails que podem entrar (até 100).
3. **Supabase → Authentication → Sign In / Providers → Google:** ligue, cole o **ID do cliente** e a **chave secreta** e salve.
4. Coloque o ID do cliente em `VITE_GOOGLE_CLIENT_ID` (no `.env.local` e nas variáveis da Vercel). Sem essa variável, o botão do Google simplesmente não aparece.

O app usa o **botão oficial do Google** (Google Identity Services) e entra no Supabase com `signInWithIdToken`. Não precisa de faturamento no Google Cloud.

> A *anon key* é pública por design. Quem protege os dados é o RLS. **Nunca** coloque a `service_role` key no app.

## Publicar (grátis)

- **Vercel:** importe o repositório e adicione `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e (opcional) `VITE_GOOGLE_CLIENT_ID` nas variáveis de ambiente. O `vercel.json` já cuida das rotas.
- **Netlify:** build `npm run build`, pasta `dist`. O `public/_redirects` já cuida das rotas.

Depois, no Supabase, em **Authentication → URL Configuration**, coloque a URL do site em *Site URL*.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Desenvolvimento com Supabase (usa o demo se `.env.local` não existir) |
| `npm run demo` | Desenvolvimento no modo demo |
| `npm run build` | Build de produção (PWA) em `dist/` |
| `npm run build:demo` | Build do demo em página única em `dist-demo/` |
| `npm run typecheck` | Checagem de tipos |
| `npm run test:sql` | 96 testes das regras e permissões do banco, num Postgres em memória |

## Estrutura

```
supabase/migrations/   0001 família, contas e gastos · 0002 cartões, faturas, parcelas, dono · 0003 nome do Google no perfil · 0004 permissões · 0005 perfil e excluir conta
src/lib/api/           tipos.ts (contrato) · supabase.ts (app real) · demo.ts (modo demo)
src/lib/regras.ts      regras de fatura e parcela (iguais às do banco)
src/lib/AppContext.tsx sessão, família, membros, avisos e janelas
src/components/        Icone (ícones próprios), Carrossel, Grafico, peças de UI, Layout
src/pages/             Painel, Contas, FormConta, Cartoes, FormCartao, Gastos, Familia, Entrada
```

### Como as faturas funcionam
- Compra feita **até o dia de fechamento** → entra na fatura que fecha naquele mês. Depois do fechamento → vai para a próxima.
- Se o vencimento é antes do fechamento (ex.: fecha 25, vence 5), a fatura vence no mês seguinte ao fechamento.
- Contas fixas e parceladas no cartão viram itens da fatura todo mês. Gastos no cartão entram na fatura e são contados **uma vez só** (na data da compra) no gráfico.
- Pagar a fatura (`pagar_fatura`) marca a fatura e os itens dela como pagos.

## Próximos passos
- [ ] Anexar boleto e comprovante (Supabase Storage)
- [ ] Rateio de contas entre membros (quem deve a quem)
- [ ] Lembretes de vencimento por bot do Telegram
- [ ] Ler código de barras do boleto / Pix copia e cola
- [ ] Metas da família e orçamento por categoria
- [ ] Importar extrato bancário (OFX/CSV)
