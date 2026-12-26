# Formula Pro Racing

Jogo de gestão de equipe de fórmula no navegador: você cria sua
equipe, contrata pilotos, busca patrocinadores, cuida das finanças e
disputa temporadas completas, com classificação, corrida, chuva,
safety car, bandeiras e aviso de box uma volta antes da parada.

Equipes, pilotos e patrocinadores são fictícios, inspirados no clima
do grid real, sem afiliação oficial com nenhuma categoria, equipe ou
piloto de verdade.

## Como rodar

O jogo tem duas partes: o cliente em React (`client/`) e o servidor
com as regras e a carreira salva (`server/`), com banco SQLite via
Drizzle (`drizzle/`). **A parte de carreira precisa de ambiente com
servidor e banco** — não é só abrir um arquivo no navegador, e o
código foi feito para rodar num ambiente específico, então rodar fora
dele pede adaptação (a dependência `@hatch/space-sdk` do
`package.json` é desse ambiente e não está no npm).

```bash
bun install
bun run build
```

## Estado do projeto

Em desenvolvimento ativo, melhorando antes de qualquer publicação
maior. Sugestões e relatos de problema são bem-vindos pelas *issues*
do GitHub.

Nenhum dado pessoal acompanha este repositório: o banco com a
carreira salva não vai junto, cada instalação começa do zero.

## Aviso

Projeto de fã, sem afiliação com a Fórmula 1, a FIA ou qualquer
equipe, piloto ou patrocinador real. As marcas citadas pertencem aos
seus respectivos donos.

## Licença

MIT — veja o arquivo [LICENSE](LICENSE).
