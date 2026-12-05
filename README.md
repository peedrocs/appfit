# AppFit

Web app (PWA) de treinos de musculação e corrida, feito para instalar na tela de início do iPhone.
É HTML/CSS/JS puro: não precisa instalar nada nem fazer build.

## Testar no computador

```
python -m http.server 8000
```

Abra http://localhost:8000. No Chrome, use F12 > ícone de celular para simular o iPhone.

## Colocar no iPhone

O iPhone só instala o app (com funcionamento offline) se o site estiver em **HTTPS**. Duas opções gratuitas:

- **Netlify Drop**: abra https://app.netlify.com/drop e arraste esta pasta inteira. Você recebe um link `https://...netlify.app`.
- **GitHub Pages**: crie um repositório, envie estes arquivos e ative Settings > Pages (branch `main`, pasta `/`).

No iPhone, abra o link no **Safari** > **Compartilhar** > **Adicionar à Tela de Início**.

> Os dados ficam salvos só no iPhone. Use **Ajustes > Exportar backup** de vez em quando.

## Atualizar o app depois de mudanças

Aumente a versão em `sw.js` (`const CACHE = 'appfit-v2'`) e publique de novo. O app atualiza na próxima vez que você abrir.

## Estrutura

- `index.html`: casca e barra de abas
- `js/app.js`: rotas entre telas
- `js/db.js`: banco local (IndexedDB) e dados iniciais
- `js/timer.js`: som, tela ligada e timer de descanso
- `js/gym/`: rotinas e treino em andamento
- `js/run/`: planilhas, timer de intervalos e resumo com pace
- `js/history.js`: histórico e gráficos
- `js/settings.js`: backup, importar e apagar dados
- `tools/make_icons.py`: gera os ícones
