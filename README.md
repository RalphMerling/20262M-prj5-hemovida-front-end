# HemoVida · Front-end

Interface web do **HemoVida**, plataforma que simula a gestão do ciclo do sangue na rede pública de saúde: doadores, estoque de bolsas e pedidos dos hospitais. Este repositório reúne as telas de todos os perfis em uma única aplicação, e ela conversa com os microsserviços **sempre pelo API Gateway**.

Projeto integrador (Senac RJ, ADS), com arquitetura de microsserviços, banco MySQL isolado por serviço, variáveis no Infisical e deploy com Docker e Jenkins.

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Tecnologias](#2-tecnologias)
3. [Como rodar](#3-como-rodar)
4. [Variáveis de ambiente](#4-variáveis-de-ambiente)
5. [Modo mock e modo API real](#5-modo-mock-e-modo-api-real)
6. [Autenticação e perfis](#6-autenticação-e-perfis)
7. [Telas](#7-telas)
8. [Integração com a API](#8-integração-com-a-api)
9. [Estrutura de pastas](#9-estrutura-de-pastas)
10. [Tratamento de erros e validação](#10-tratamento-de-erros-e-validação)
11. [Docker e deploy](#11-docker-e-deploy)
12. [Estado atual e limitações](#12-estado-atual-e-limitações)
13. [Equipe](#13-equipe)

---

## 1. Visão geral

O sistema tem quatro frentes de uso, todas web (não há aplicativo mobile):

| Frente | Quem usa | O que faz |
|---|---|---|
| **Site público e portal do doador** | Doador | Cadastro, login por CPF e data de nascimento, histórico de doações, avisos e perfil |
| **Painel do hemocentro** | Recepção, Enfermagem e Administração | Fila do dia, recepção do doador, triagem, coleta e resumo da semana |
| **Demanda** | Gestor de demanda (hospital) | Pedidos regulares e emergenciais de bolsas, com histórico |
| **Estoque** | Gestor de estoque | Consulta de bolsas, transações e relatórios |

Fluxo de uma doação no painel: **Recepção** abre a doação e escolhe o tipo, a **Triagem** aplica as perguntas de saúde (apto ou inapto), e a **Doação** registra a coleta (finalizar, cancelar ou retomar). Ao concluir, o doador recebe um aviso automático no portal.

Arquitetura (o front só conhece o gateway):

```
Navegador ──► Front (nginx) ──► API Gateway ──┬─► MS1 Doadores (doações, triagem)
                                              ├─► MS2 Estoque
                                              ├─► MS3 Demanda (pedidos)
                                              └─► MS4 Usuários (login e usuários)
```

## 2. Tecnologias

| Item | Versão |
|---|---|
| Next.js (App Router, exportação estática) | 16.4 |
| React | 19.3 |
| TypeScript | 5 |
| Tailwind CSS | 4.3 |
| Ícones (lucide-react) | 1.x |
| ESLint (eslint-config-next) | 9 |
| Node.js | 22 (a mesma versão do Jenkins) |

O site é gerado como **arquivos estáticos** (`output: "export"`), e por isso não existe servidor Node em produção: quem entrega as páginas é o nginx.

## 3. Como rodar

### Pré-requisitos

- Node.js 22 e npm
- Opcional: gateway e microsserviços rodando, para usar a API real

### Passo a passo

```bash
# 1. instalar as dependências
npm ci

# 2. criar o arquivo de variáveis (veja a seção 4)
cp .env.example .env.local

# 3. subir o servidor de desenvolvimento
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000). No Windows (cmd), troque o `cp` por `copy .env.example .env.local`.

No seu computador, com o `.env.example` copiado, o projeto sobe em **modo mock** (dados de mentira) e funciona sozinho, sem nenhum back-end. Já o site publicado no servidor usa a **API real**, porque o Jenkinsfile define `NEXT_PUBLIC_USAR_MOCK` como `false`. Veja a seção 5 para ligar a API real no seu computador.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento em `localhost:3000` |
| `npm run build` | Gera o site estático na pasta `out/` |
| `npm run lint` | Verifica o código com o ESLint |

Em produção o site fica sob o caminho `/hemovida`. No `npm run dev` esse prefixo não existe.

## 4. Variáveis de ambiente

Arquivo `.env.local` (não vai para o Git). O modelo está em `.env.example`.

| Variável | Padrão | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:7501` | Endereço do **gateway**. Em produção: `http://academico3.rj.senac.br/hemovida/gateway` |
| `NEXT_PUBLIC_USAR_MOCK` | `true` (se a variável não existir) | `true` usa dados de mentira. Só o texto exato `false` liga a API real. No Jenkins (site publicado) o valor é `false` |

As variáveis `NEXT_PUBLIC_*` são lidas **na hora do build** e ficam dentro do site gerado. Depois de mudar uma delas, é preciso reiniciar o `npm run dev` ou gerar o build de novo.

## 5. Modo mock e modo API real

Todo acesso a dados passa por uma camada de **services** (`src/services`). Cada service decide, pelo interruptor `NEXT_PUBLIC_USAR_MOCK`, se devolve dados de mentira (`src/data/mock.ts`) ou chama a API.

Para trabalhar com a API real no seu computador:

1. Suba o gateway (porta 7501) e os microsserviços, ou aponte para o gateway do servidor.
2. No `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:7501
NEXT_PUBLIC_USAR_MOCK=false
```

3. Reinicie o `npm run dev` e entre com um usuário **que exista no banco**. No modo real o login valida e-mail e senha de verdade.

Para testar o front contra o gateway do servidor, basta trocar `NEXT_PUBLIC_API_URL` por `http://academico3.rj.senac.br/hemovida/gateway`.

## 6. Autenticação e perfis

O login é feito no MS4 (pelo gateway), que devolve um **JWT** com o perfil em `role`:

| Tipo | Rota | Dados de entrada |
|---|---|---|
| Equipe | `POST /auth/login/admin` | e-mail e senha |
| Doador | `POST /auth/login/doador` | CPF e data de nascimento (`AAAA-MM-DD`) |

A sessão (token, perfil, nome e validade) fica no `sessionStorage` do navegador, na chave `hemovida.sessao`, e some ao fechar a aba. Como o site é estático, não há servidor do front para guardar um cookie.

- Toda requisição envia `Authorization: Bearer <token>`, exceto as rotas públicas (login e cadastro).
- Se a API responder **401**, a sessão é encerrada e a tela volta para o login.
- O componente `GuardaDeRota` protege cada área: cada perfil só entra nas telas que pode usar.

Perfis e o que cada um enxerga:

| Perfil | Entra em | Menu |
|---|---|---|
| `ADMIN` | `/admin` | Início, Recepção, Triagem, Doação |
| `RECEPCAO` | `/admin` | Início, Recepção |
| `ENFERMAGEM` | `/admin` | Início, Triagem, Doação |
| `GESTOR_DEMANDA` | `/admin/demanda` | Início, Solicitações Regulares, Pedido Emergencial, Histórico |
| `GESTOR_ESTOQUE` | `/estoque` | Início, Estoque, Transações, Relatórios |
| `DOADOR` | `/doador` | Portal do doador |

Regra de omissão: o perfil nunca vê um botão de algo que não pode usar. A autorização de verdade continua sendo feita pelos back-ends, e o front só esconde o que não faz sentido mostrar.

## 7. Telas

| Rota | Tela |
|---|---|
| `/` | Página inicial pública (Login e Cadastre-se) |
| `/doador/login`, `/doador/cadastro` | Entrada e cadastro do doador |
| `/doador` | Portal: boas-vindas ou agradecimento, avisos, histórico, contagem para a próxima doação |
| `/doador/perfil` | Dados do doador |
| `/admin/login` | Entrada da equipe |
| `/admin` | Início do painel: resumo do dia, fila (aguardando triagem, aguardando coleta, concluídas) e gráfico de doações da semana |
| `/admin/recepcao` | Busca por CPF, cadastro, abertura de doação com escolha do tipo |
| `/admin/triagem` | Perguntas de saúde com resultado apto ou inapto |
| `/admin/doacao` | Coleta: finalizar, cancelar ou retomar |
| `/admin/demanda/*` | Início, solicitações regulares, pedido emergencial e histórico |
| `/estoque/*` | Início, consulta de bolsas, solicitações, transações e relatórios |

## 8. Integração com a API

Todas as chamadas passam por `requisicao()` (`src/services/api.ts`), que monta a URL a partir de `NEXT_PUBLIC_API_URL`, coloca o token e traduz os erros. As rotas do gateway **não** levam `/ms1` na frente.

| Serviço (arquivo) | Rotas usadas |
|---|---|
| `authService` | `POST /auth/login/admin`, `POST /auth/login/doador` |
| `doadoresService` | `POST /doadores`, `GET /doadores/cpf/:cpf`, `/doadores/:id`, `/doadores/me` |
| `doacoesService` | `/doacoes` (fila e abertura), `/doacoes/resumo`, `/doacoes/:id/triagem`, `/doacoes/:id/coleta`, `/doacoes/:id/cancelar`, `/triagem/perguntas`, histórico em `/doadores/me/doacoes` |
| `portalService` | `/doadores/me/notificacoes` e `PATCH .../:id/lida` (marcar aviso como lido) |
| `pedidosService` | `/requests` e `/requests/:id` (MS3 Demanda), com cancelamento |
| `usuariosService` | `GET /usuarios/nomes` (nome de quem fez o pedido) |
| `viacepService` | API pública [ViaCEP](https://viacep.com.br), gratuita, para preencher o endereço pelo CEP |

Cada service converte o formato do back (`snake_case`, enums como `POSITIVO`) para o formato usado nas telas, então os componentes nunca lidam com o contrato bruto da API.

Detalhes que o front respeita:

- Datas de doação e avisos são mostradas no **horário de Brasília**, e não no dia UTC.
- O fator RH do back (`POSITIVO` e `NEGATIVO`) aparece como `+` e `-`.
- Se o resumo do painel falhar, a fila continua aparecendo. Se os avisos do portal falharem, o portal abre com a lista vazia.
- Marcar um aviso como lido é imediato na tela, e volta atrás sozinho se o back der erro.

## 9. Estrutura de pastas

```
src/
├── app/             rotas (App Router): /, /admin, /doador, /estoque
├── auth/            sessão, guarda de rota e menus por perfil
├── components/      ui (botão, card, alerta...), form, layout, painel,
│                    triagem, doacao, doador, demanda
├── data/            dados de mentira do modo mock
├── lib/             formatadores, regras de negócio e utilitários
├── models/          tipos usados nas telas (doação, doador, pedido, perfil...)
└── services/        acesso à API (um arquivo por assunto) + requisicao()
public/img/          ilustrações
```

Regra de organização: as telas não falam com a API diretamente. Elas chamam um service, e o service decide entre mock e API real.

## 10. Tratamento de erros e validação

- **Erros de API:** a classe `ErroDeApi` carrega o status HTTP e uma mensagem pronta para a tela. Há textos específicos para 400, 401, 403, 404, 409, 429 e 502/503 ("Serviço indisponível no momento"), além de mensagem para falha de rede ou servidor desligado.
- **Estados de tela:** carregando (gota animada), erro com botão "Tentar de novo" e vazio ("Nenhuma doação concluída nos últimos 7 dias").
- **Validação de formulários:** o front confere campos obrigatórios, o formato básico dos dados e as regras de negócio que ajudam a pessoa antes de enviar (`src/lib/regras.ts`): idade de **18 a 69 anos** para doar (RN01) e intervalo entre doações, de **60 dias** para homens e **90 dias** para mulheres (RN03). A validação definitiva é do back-end (CPF com dígitos verificadores, datas reais, e-mail e demais campos). Quando ele responde 400 ou 409, a mensagem aparece na tela, por exemplo "CPF inválido" ou "Já existe um cadastro com este CPF".

## 11. Docker e deploy

O `Dockerfile` usa `nginx:alpine` e copia o resultado do build (`out/`) para `/usr/share/nginx/html/hemovida/`. A configuração do nginx está em `nginx.conf`.

O **Jenkinsfile** executa, a cada rodada:

1. Baixa a branch `main`.
2. `npm ci`.
3. `npm run build` (com `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_USAR_MOCK` definidos no próprio arquivo).
4. Constrói a imagem Docker `hemovida-front-end`.
5. Sobe o container na porta **7500**.

Como as variáveis `NEXT_PUBLIC_*` entram no build, é o `Jenkinsfile` que decide se o site publicado usa dados de mentira ou a API real. Hoje ele define `NEXT_PUBLIC_USAR_MOCK = 'false'`, então o site publicado fala com o gateway de verdade. Para voltar aos dados de mentira (por exemplo, se a API ficar fora do ar numa apresentação), basta trocar para `'true'` e publicar de novo.

Para testar a imagem no seu computador:

```bash
npm run build
docker build -t hemovida-front-end .
docker run -p 7500:80 hemovida-front-end
# abrir http://localhost:7500/hemovida/
```

Endereços no servidor:

| | Público | Privado |
|---|---|---|
| Front | http://academico3.rj.senac.br/hemovida | http://10.136.38.50:7500 |
| Gateway | http://academico3.rj.senac.br/hemovida/gateway | http://10.136.38.50:7501 |

## 12. Estado atual e limitações

Já ligado à API real: login de equipe e de doador, cadastro de doador, recepção, triagem, coleta, resumo do painel, portal do doador (histórico e avisos) e pedidos de demanda.

Ainda com dados de mentira:

- **Estoque:** as telas de `/estoque` usam uma simulação interna, porque ainda não existe um service ligado ao MS2.
- **Gráficos da tela de Demanda:** usam os dados do mock.

Limitações conhecidas:

- Não há testes automatizados no front.
- O token não é renovado: ao expirar (1 hora), a pessoa volta ao login. Ainda não existe refresh token.
- Os avisos mostram até 100 itens por vez.

## 13. Equipe

| Parte | Responsável |
|---|---|
| MS1 Doadores, API Gateway e telas do doador e do painel | Bia |
| MS2 Estoque | Ralph |
| MS3 Demanda e MS4 Usuários | Lais |
