# VMC Democracy

Votações para Foundry VTT v14, independentes do sistema. Ative o módulo no mundo e abra os controles de tokens na barra lateral do canvas. O mestre encontra ali o raio da votação rápida e o gráfico da votação completa. Durante a votação, use o botão de urna ou o card do chat para reabrir a janela.

## Instalação pelo Foundry

Na tela de configuração, abra a aba de módulos, clique em instalar módulo e cole esta URL no campo de manifesto.

```text
https://github.com/VMCorrea/vmc-democracy/releases/latest/download/module.json
```

Instale o módulo e ative-o no mundo. O endereço do manifesto permanece o mesmo nas atualizações.

## Publicação

Para uma nova versão, atualize `version` e a tag em `download` no arquivo `module.json`. Ao enviar a alteração para `main`, o GitHub Actions executa os testes, valida o manifesto, gera o ZIP e publica uma release com os dois arquivos. Use uma versão inédita para cada publicação. A execução manual também está disponível na aba Actions.

## Modelos

Em Configurações de módulos → VMC Democracy, abra Modelos de votação rápida. A estrela indica o padrão do mundo. Crie, edite ou duplique modelos e configure tempo, privacidade e regras de participação. Restaurar repõe os três modelos de fábrica e preserva os modelos criados pelo mestre. O formulário completo também permite salvar uma votação como modelo.

No modo rápido, trocar o modelo preserva a pergunta preenchida. Personalizar abre o formulário completo sem alterar o modelo. Em Sim ou Não, Enter na pergunta inicia a votação.

## Regras

- Participam os jogadores conectados na abertura e, opcionalmente, o mestre que iniciou a votação. O voto é por usuário. Sair não apaga o voto. Reconectar permite voltar à votação. Cada segundo turno considera os conectados na nova rodada.
- Zero segundos desativa o temporizador. O mestre pode encerrar, cancelar ou lembrar os pendentes. Se alguém sair sem votar, o encerramento por participação completa aguardará essa pessoa.
- A porcentagem usa o total de votantes que escolheram alguma opção. Na escolha múltipla, os percentuais podem somar mais de 100%. Sem votos válidos não há vencedor nem empate.
- O resultado substitui o card interativo por uma mensagem no chat. Não há histórico separado. O empate aguarda segundo turno, sorteio ou manutenção do empate antes de liberar outra votação.
- Na votação pública, os nomes aparecem nos resultados. Na privada, apenas o mestre responsável vê as escolhas individuais durante a votação. Na anônima, a interface oculta as escolhas individuais de terceiros inclusive do mestre. Parciais podem permitir inferir votos em grupos pequenos.

## Operação e limites

O envio usa a permissão de consulta a usuários do Foundry (QUERY_USER). Mantenha o mestre responsável conectado em uma única aba. Os votos ficam temporariamente no armazenamento local do navegador desse mestre, inclusive na votação anônima. Quem puder inspecionar esse armazenamento poderá associar usuários às escolhas. O encerramento normal limpa esses dados.

Se o mestre perder a conexão, retorne com o mesmo usuário, navegador e endereço do servidor para retomar a apuração. Enquanto ele estiver fora, outro mestre pode cancelar a votação. Após um empate publicado, outro mestre ativo pode resolver o desempate. A configuração do mundo guarda os modelos e o estado compartilhado da votação atual.

## Verificação

Na pasta do módulo, execute `node tests/poll.test.mjs` e `node tests/flow.test.mjs`. Para incluir o teste das janelas, defina VMC_JSDOM como o caminho absoluto para lib/api.js de uma instalação de jsdom 22. Nenhuma dependência externa é necessária no Foundry.

Para validar em mesa, conecte um mestre e dois jogadores em navegadores distintos. Inicie uma votação anônima, vote, reconecte um jogador e confirme que só ele vê sua escolha. Provoque um empate, inicie o segundo turno e confira um card por rodada. Repita com votação pública, imagens e temporizador.
