# Couch Beacon

PWA para descobrir, guardar e classificar filmes e séries, com dados do [TMDB](https://www.themoviedb.org).

- **Sem login:** explorar tendências, procurar, ver detalhes, temporadas e episódios.
- **Com login (Google ou email/password):** Watchlist, listas personalizadas, marcar como visto e dar rating (1 a 10).
- Instalável no telemóvel/desktop e com cache offline de imagens e respostas do TMDB.

Stack: React + TypeScript + Vite, `vite-plugin-pwa` (ícones gerados no build a partir de `public/favicon.svg`),
Firebase Auth + Firestore. Alojamento em GitHub Pages.

## Correr localmente

```bash
npm install
cp .env.example .env.local   # preenche as chaves
npm run dev
```

## Configuração

### 1. TMDB
Em <https://www.themoviedb.org/settings/api> copia o **API Read Access Token** para `VITE_TMDB_READ_TOKEN`
(ou a API Key v3 para `VITE_TMDB_API_KEY`).

> Nota: numa app só de frontend a chave fica visível no browser. Para o TMDB isto é comum (a chave só dá leitura),
> mas se quiseres escondê-la mais tarde podemos pôr um pequeno proxy (ex. Cloudflare Worker).

### 2. Firebase (login e biblioteca)
1. Cria um projeto em <https://console.firebase.google.com> (plano Spark, gratuito).
2. **Authentication > Sign-in method:** ativa *Google* e *Email/Password*.
3. **Authentication > Settings > Authorized domains:** adiciona `<o-teu-user>.github.io`.
4. **Firestore Database:** cria a base de dados e cola as regras de [`firestore.rules`](firestore.rules) no separador *Rules*.
5. **Definições do projeto > As tuas apps > Web:** copia a configuração para as variáveis `VITE_FIREBASE_*`.

### 3. GitHub Pages
1. No repositório: **Settings > Pages > Source: GitHub Actions**.
2. **Settings > Secrets and variables > Actions:** cria um secret para cada variável do `.env.example`
   (`VITE_TMDB_READ_TOKEN`, `VITE_FIREBASE_API_KEY`, …).
3. Cada push para `main` publica em `https://<o-teu-user>.github.io/<repo>/`.

## Modelo de dados (Firestore)

```
users/{uid}/items/{movie_123|tv_456}   { tmdbId, mediaType, title, posterPath, year,
                                         inWatchlist, watched, watchedAt, rating, updatedAt }
users/{uid}/lists/{listId}             { name, description, count, createdAt }
users/{uid}/lists/{listId}/entries/{movie_123}  { tmdbId, mediaType, title, posterPath, year, addedAt }
```

Marcar como visto (ou dar rating) tira o título da Watchlist. O separador **Por classificar** mostra o que já viste
mas ainda não tem rating (o “Backstory” do documento de conceito).
