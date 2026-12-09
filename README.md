# Radar de Ofertas

Painel de ofertas públicas registradas na CVM (Resolução 160), com duas visões:

- **Ofertas**: cards ou tabela com tipo de ativo, emissor, público-alvo, isenção de IR, volume, taxa da 1ª série, indexador, coordenador, regime de distribuição, status e data, com busca e filtros.
- **Volume ofertado**: volume do ano por tipo de ativo e periodicidade, com % encarteirado das ofertas encerradas (intermediárias + IFs ligadas).

Página: https://pedrorbraga110.github.io/radar-de-ofertas/

## Atualização automática

A rotina `.github/workflows/atualizar.yml` roda cinco vezes por dia, das 07h às 19h (Brasília), e também pode ser disparada à mão em **Actions › Atualizar dados da CVM › Run workflow**. Ela:

1. consulta a lista de ofertas do SRE da CVM e os detalhes de cada requerimento do ano (`scripts/update.mjs`);
2. reaproveita do cache as ofertas já encerradas, revogadas ou caducadas, que não mudam mais;
3. monta os dados (`scripts/lib.js`) e gera o `index.html` a partir do `template.html`;
4. publica só se algo mudou. Se a CVM falhar ou vier incompleta, a página do dia anterior continua no ar.

`data/resumo.json` mostra a data e o tamanho da última atualização.
