# Exemplo de arquivo de categoria

Arquivos `*.json` nesta pasta são carregados automaticamente. Formato (ver `src/data/types.ts`):

```json
{
  "id": "agentes",
  "name": "Agentes",
  "description": "Os 20+ agentes do protocolo VALORANT.",
  "emoji": "🧑‍🚀",
  "prompts": [
    {
      "id": "agentes-01",
      "question": "Cite um agente Sentinela",
      "hint": "São os agentes que seguram bomb e flanco.",
      "rarity_estimated": true,
      "answers": [
        { "id": "killjoy", "name": "Killjoy", "aliases": ["KJ", "Kj"], "rarity": 35 },
        { "id": "cypher", "name": "Cypher", "aliases": ["Cifra", "Saifer"], "rarity": 25 },
        { "id": "deadlock", "name": "Deadlock", "aliases": ["DL"], "rarity": 6 }
      ]
    }
  ]
}
```

- `rarity` = % **estimada** de jogadores que dariam aquela resposta (0–100). Menor = mais pontos.
- `rarity_estimated` é sempre `true`: os números são estimativas editoriais, não dados reais.
- `aliases`: apelidos BR, abreviações, nome em inglês, grafias comuns. A comparação já ignora
  maiúsculas, acentos, espaços e pontuação, então não precisa repetir variações só de acento.
- Depois de editar, rode `npm run validate`.
