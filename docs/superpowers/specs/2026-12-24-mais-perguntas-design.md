# Mais 25% de conteúdo nos jogos

Pedido do usuário em 2026-12-24: 25% mais perguntas, com prioridade para o Se passou e o Chutômetro, que
compartilham `se-passou/data.json`. Só dados: nenhuma regra, tela ou protocolo muda.

| Jogo | Antes | Depois |
| --- | --- | --- |
| Se passou e Chutômetro | 152 | 192 |
| Vai na onda | 200 | 256 |
| Meia palavra | 199 | 249 |
| Impostor | 137 | 172 |
| Tarja preta | 120 | 152 |
| Sintonia | 96 | 120 |
| Caô | 65 | 83 |
| Quiz | 16 | 60 |
| Paleta, modo Marcas | 50 | 63 |

- Decisões do usuário: Quiz em 60; no Paleta só marcas novas; Quem da roda? fica como está. Relâmpago não tem
  perguntas.
- Quantidade igual por categoria onde o jogo faz rodízio de categorias (Se passou, Vai na onda, Tarja preta,
  Sintonia, Caô).
- Abordagem escolhida: escrever direto nos `data.json`. Gerar por script ou dividir entre agentes foi descartado,
  porque dificulta manter o tom e evitar repetição.
- Números do Se passou e fatos do Caô conferidos na Wikipédia ou na imprensa. Ids antigos não mudam: ficam salvos
  no navegador de quem já jogou.
- Marcas: domínio público no Commons, sem gradiente, cor reconhecível e legível no celular.
