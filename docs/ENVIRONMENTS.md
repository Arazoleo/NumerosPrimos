# Branches, Preview e produção

Este projeto usa duas branches permanentes. `develop` integra o trabalho da equipe e alimenta o ambiente de Preview; `main` representa exatamente o que pode ir para Produção.

```text
feature/* ──PR + squash──▶ develop ──PR de release + merge commit──▶ main
                              │                                      │
                              ▼                                      ▼
                     Preview compartilhado                      Produção
```

## Regras do fluxo

| Origem | Destino | Uso | Merge |
| --- | --- | --- | --- |
| `feat/*`, `fix/*`, `content/*`, `docs/*`, `chore/*` | `develop` | Trabalho normal | Squash |
| `develop` | `main` | Release validada | Merge commit |
| `hotfix/*` criada de `main` | `main` | Incidente de produção | Squash ou merge commit |
| `main` | `develop` | Sincronização após hotfix | Merge commit |

Não faça push direto em `develop` ou `main`. Manter o merge commit na release faz com que `main` reconheça o histórico de `develop` e evita que a release seguinte repita commits antigos.

`develop` não é depósito de trabalho incompleto: cada merge precisa passar CI, revisão e teste no Preview individual do PR. Trabalho ainda instável permanece na feature branch ou entra protegido por uma feature flag desligada. Se `develop` ficar vermelho, novos merges param até correção ou revert.

## Configuração no GitHub

Mantenha `main` como branch padrão do repositório e como branch de produção. Crie dois rulesets em **Settings → Rules → Rulesets**.

Na ativação inicial, publique primeiro a baseline em `develop` e espere a CI e a Vercel reportarem seus checks. Abra um PR pequeno para `develop` para registrar também o check de política; só então os nomes estarão disponíveis para seleção nos rulesets. Até terminar esse bootstrap, mantenedores não fazem push direto nas branches permanentes.

### Ruleset de `develop`

- exigir Pull Request;
- exigir uma aprovação que não seja do último autor;
- exigir resolução de todas as conversas;
- exigir os checks **Lint, tipos, testes e build** e **Destino correto do Pull Request**;
- exigir que a branch esteja atualizada ou usar merge queue, se o plano do repositório oferecer o recurso; os workflows já atendem ao evento `merge_group`;
- bloquear force-push e exclusão;
- aplicar as regras também aos administradores, salvo uma conta de emergência bem controlada.

### Ruleset de `main`

- exigir Pull Request e duas aprovações;
- exigir resolução de todas as conversas;
- exigir os dois checks anteriores e o check de deploy da Vercel depois que ele aparecer pela primeira vez;
- bloquear force-push e exclusão;
- aceitar somente `develop` ou `hotfix/*` como origem, regra também verificada por `.github/workflows/branch-policy.yml`.
- não exigir histórico linear, pois releases usam merge commit.

O GitHub só interpreta `Closes #123` automaticamente em Pull Requests destinados à branch padrão. Em PRs para `develop`, use `Refs #123` e vincule a Issue manualmente na seção **Development**. No PR de release para `main`, liste todas as Issues entregues usando `Closes`.

## Configuração na Vercel

Projeto atual: **`numeros-primos`**, no time **arazoleos-projects** da Vercel, conectado ao repositório `Arazoleo/NumerosPrimos`. O projeto antigo (`leos-projects`) foi desativado pela Vercel (`DEPLOYMENT_DISABLED`) e não recebe mais deploys; não o use como referência.

Configuração em vigor:

| Item | Valor |
| --- | --- |
| Root Directory | `react-app` |
| Framework | Vite |
| Node.js | `22.x`, a mesma major usada pela CI |
| Production Branch | `main` |
| Fluid Compute | habilitado (`vercel.json`), com até 300 s para `api/primeverse.ts` |

Com o repositório conectado, a integração Git da Vercel publica sozinha: todo push em `main` vira deploy de Produção, `develop` ganha uma URL de branch estável e cada PR recebe um Preview próprio. Não é necessário workflow de deploy duplicado.

Para um endereço amigável de Preview, adicione um domínio como `preview.seudominio.com` em **Settings → Domains**, conecte-o ao ambiente **Preview** e informe a Git Branch `develop`. Depois de inclui-lo, acrescente-o também em `PRIMEVERSE_ALLOWED_ORIGINS` do Preview.

### Domínios de Produção

| Domínio | Papel |
| --- | --- |
| `numerosprimosecriptografia.com.br` | canônico, registrado no Registro.br |
| `www.numerosprimosecriptografia.com.br` | redireciona (308) para o canônico |
| `numeros-primos-eta.vercel.app` | alias da Vercel, útil enquanto o DNS propaga |

Os dois domínios próprios já estão adicionados e verificados no projeto. O DNS fica no Registro.br, no modo avançado da zona:

| Tipo | Nome | Valor |
| --- | --- | --- |
| `A` | *(vazio — domínio raiz)* | `216.198.79.1` |
| `CNAME` | `www` | `cname.vercel-dns.com` |

O painel do Registro.br não aceita `@` como nome; deixe o campo vazio para o domínio raiz. A Vercel emite o certificado HTTPS sozinha depois que os registros propagam. Para conferir:

```bash
dig +short A numerosprimosecriptografia.com.br
curl -sI https://www.numerosprimosecriptografia.com.br | head -3
curl -s https://numerosprimosecriptografia.com.br/health
```

Os endereços `numeros-primos-theta.vercel.app` e `numeros-primos-khaki.vercel.app`, citados em versões antigas deste guia, pertenciam ao projeto desativado. Atualize qualquer link que ainda aponte para eles, inclusive o campo **About** do GitHub.

## Variáveis e isolamento de dados

O Redis de Produção é o Upstash **`numeros-primos-redis`** (plano gratuito, região `gru1`, São Paulo), instalado pela integração do Marketplace da Vercel. A integração injeta `REDIS_URL` e as variáveis `KV_*` no projeto; ninguém precisa copiar a URL à mão.

| Variável | Preview `develop` | Produção `main` |
| --- | --- | --- |
| `REDIS_URL` | fornecida pela integração; obrigatória para o multiplayer | fornecida pela integração |
| `PRIMEVERSE_REDIS_PREFIX` | opcional — o padrão deriva projeto/ambiente/branch | opcional — idem |
| `PRIMEVERSE_ALLOWED_ORIGINS` | domínio estável de Preview, se houver | `https://numerosprimosecriptografia.com.br,https://www.numerosprimosecriptografia.com.br,https://numeros-primos-eta.vercel.app` |
| `VITE_PRIMEVERSE_WS_URL` | vazio quando usa o mesmo domínio | vazio quando usa o mesmo domínio |

Ao adicionar um domínio novo de Produção, inclua a origin completa em `PRIMEVERSE_ALLOWED_ORIGINS` e faça um redeploy; sem isso o servidor recusa o WebSocket vindo desse endereço.

O servidor já deriva namespaces distintos usando as variáveis de sistema da Vercel (mantenha **Automatically expose System Environment Variables** habilitado), então Preview e Produção não se misturam mesmo usando o mesmo banco. Um prefixo explícito — e, idealmente, um Redis separado para Preview — reduz ainda mais o risco.

Secrets de Preview e Produção são cadastrados separadamente. Nunca copie valores para `.env.example`, documentação, logs ou screenshots. Qualquer credencial exposta precisa ser revogada.

### Região das Functions

`react-app/vercel.json` fixa as Functions em `gru1` (São Paulo), a mesma região do Redis. Mantenha as duas juntas: com a Function no padrão `iad1` (EUA), cada ida ao Redis custava cerca de 120 ms, os movimentos se acumulavam numa fila e o Primeverse Online chegou a 20 s de atraso entre dois jogadores. Se o Redis mudar de região, mude `regions` no mesmo PR. Para conferir, o cabeçalho `x-vercel-id` de `/health` deve trazer `gru1::gru1`.

### Funções em ESM puro

Os arquivos de `react-app/api/` rodam na Vercel como ESM sem bundle. Por isso **todo import relativo alcançável a partir de `api/` precisa da extensão `.js`** (`import { x } from './rooms.js'`), mesmo apontando para um `.ts`. Sem ela, a Function quebra em produção com `ERR_MODULE_NOT_FOUND` e o `/health` responde 500, embora tudo funcione no `npm run dev`. O teste `server/primeverse-online/esmImports.test.ts` percorre esse grafo de imports e falha se faltar alguma extensão.

## Processo de release

1. Pare novos merges em `develop` durante a validação final.
2. Rode lint, typecheck, testes e build.
3. Valide login/entrada, duas sessões multiplayer, rotas principais e celular no domínio de Preview.
4. Abra `develop → main`, use merge commit e inclua `Closes #...` para as Issues da release.
5. Confirme o deploy de Produção e o endpoint `/health` (`"status": "ok"` e `"storage": "redis"`); entre no Primeverse Online com dois dispositivos e confira que um vê o outro.
6. Se houver regressão, reverta o PR na `main` ou use o rollback da Vercel; depois sincronize a correção com `develop`.
