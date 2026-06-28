# 🟩 Wordle Solver

An information-theory Wordle solver with a polished web UI. Enter your guesses
and the feedback Wordle gave you, and the app recommends the **mathematically
optimal next guess**: the word that reveals the most information (highest
Shannon entropy) about the hidden answer, along with a plain-English
explanation of *why*.

- **Frontend**: Next.js 15+ (App Router), React, TypeScript, Tailwind CSS,
  shadcn/ui, Framer Motion.
- **Backend**: FastAPI, Python 3.11+, NumPy, Pandas, Uvicorn.
- **No Docker required.** Two commands to run each side.

---

## ✨ Features

- **Interactive board**: type a guess (or use a suggestion), then click each
  tile to set the colour Wordle showed you.
- **Optimal next guess** with its entropy (bits of information) and the expected
  number of candidates remaining afterwards.
- **Ranked alternatives**: the top guesses by information gain, with bars.
- **Remaining candidates**: every word still consistent with your clues.
- **Explanations**: why the recommendation was chosen, including the likely
  feedback-pattern distribution.
- **Benchmark**: simulate full games over a random sample of real answers to
  measure average guess count and win rate.
- **Hard mode** and **answers-only** toggles.
- **Light / dark mode**, smooth animations, responsive layout, loading and
  error states throughout.

---

## 🧠 How it works

The solver treats guessing as an information-theory problem. For a set of still
-possible answers, a candidate guess partitions them into buckets keyed by the
feedback pattern (each of the 5 tiles is grey/yellow/green). The guess whose
buckets are most evenly spread tells us the most on average. Its **Shannon
entropy** is highest:

```
H(guess) = − Σ  p(pattern) · log₂ p(pattern)
```

To make this fast (responses well under a second), the backend uses:

- **Integer feedback encoding**: each pattern is a base-3 integer in `[0, 243)`
  (tile `i` contributes `tile · 3ⁱ`).
- **A precomputed feedback table**: the full `guesses × answers`
  (12,972 × 2,315) matrix of pattern codes is built once with vectorised NumPy
  and cached to disk compressed (`data/pattern_matrix_*.npz`, ~13 MB). It is
  validated against a scalar reference implementation on first build.
- **Vectorised entropy scoring**: per-guess pattern histograms are computed in
  a single `np.bincount` pass over the candidate columns.
- **Caching**: the optimal opener and recent solve results are memoised.

The optimal opening guess for the standard word lists is **SOARE** (≈5.89 bits).
On the benchmark, the solver averages **~3.5 guesses** with a 100% win rate.

Word lists: 2,315 answers + 10,657 additional valid guesses = **12,972** legal
guesses (the canonical original Wordle lists).

---

## 📁 Project structure

This is a **single unified project**: the Next.js frontend and the FastAPI
backend share one root so the whole thing deploys as **one Vercel project**
(the API runs as a Python Serverless Function under `/api`).

```
wordle-solver/
├── app/                      # Next.js routes, layout, global styles
├── components/               # UI + Wordle components (board, panels, …)
├── lib/                      # typed API client (lib/api.ts)
├── hooks/                    # useSolver state machine
├── public/
│
├── api/
│   └── index.py              # Vercel serverless entry (exposes the ASGI app)
├── solver_api/               # FastAPI backend package
│   ├── main.py               # app entry, CORS, startup warm-up
│   ├── routes/               # /api/health, /api/solve/next, /api/explain, …
│   ├── solver/               # patterns.py, engine.py, service.py
│   ├── models/               # Pydantic request/response schemas
│   └── utils/                # config
├── data/                     # answers.txt, guesses.txt + precomputed matrix (.npz)
├── tests/                    # pytest suite
│
├── next.config.ts            # dev rewrite: proxies /api -> local FastAPI
├── vercel.json               # bundles solver_api/ + data/ into the function
├── requirements.txt          # Python deps
├── pyproject.toml
├── package.json              # Node deps
├── render.yaml               # optional: backend-only on Render
├── README.md
└── .gitignore
```

The frontend always calls the API with **same-origin relative URLs**
(`/api/...`). In development, `next dev` proxies those to the local FastAPI
server; in production, Vercel routes them to the Python function on the same
origin, so **no CORS and no API-URL configuration needed**.

---

## 🚀 Local development

You need **Python 3.11+** and **Node.js 18+**. Run both from the repo root in
two terminals.

### 1. Backend

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn solver_api.main:app --reload
```

The API serves on **http://localhost:8000** (interactive docs at
`http://localhost:8000/docs`). On first start it builds the feedback matrix if
the committed `.npz` is missing (a few seconds); otherwise it loads instantly.

### 2. Frontend

```bash
npm install
npm run dev
```

The app serves on **http://localhost:3000**. `next dev` proxies `/api/*` to the
backend automatically (configurable via `BACKEND_URL`), so it works out of the
box with no `.env` file.

---

## 🔧 Environment variables

None are required for local dev or for the single-Vercel-project deployment.
The optional overrides (see `.env.example`) are only for non-default setups:

| Variable               | Purpose                                                        |
| ---------------------- | -------------------------------------------------------------- |
| `BACKEND_URL`          | Where `next dev` proxies `/api` (default `http://127.0.0.1:8000`) |
| `NEXT_PUBLIC_API_URL`  | Point the browser at a backend on a *different* origin         |
| `CORS_ORIGINS`         | Allowed origins if the API is reached cross-origin             |

---

## 📡 API reference

Base URL: `http://localhost:8000`. Feedback patterns are 5-character strings:
`G`/`2` = green, `Y`/`1` = yellow, `B`/`0` = grey (case-insensitive).

### `GET /api/health` (also `GET /health`)
Returns service status and list sizes. The frontend uses `/api/health` so a
single `/api/*` route covers it when the backend runs as a serverless function.

### `POST /api/solve/next`
Recommend the next guess.

```bash
curl -X POST http://localhost:8000/api/solve/next \
  -H 'Content-Type: application/json' \
  -d '{"guesses":[{"guess":"soare","pattern":"BBYBG"}]}'
```

```jsonc
{
  "recommendation": { "word": "gault", "entropy": 4.01, "expected_remaining": 3.1, "is_possible_answer": false },
  "candidates_remaining": 40,
  "top_guesses": [ /* ranked */ ],
  "candidates": ["abide", "acute", ...],
  "candidates_truncated": false,
  "solved": false,
  "elapsed_ms": 16.7
}
```

Optional body fields: `top_n` (default 12), `hard_mode` (bool),
`answers_only` (bool).

### `POST /api/explain`
Explain the recommendation (or a specific `candidate_guess`). Returns the
entropy, expected remaining, the most likely feedback patterns, ranked
alternatives, and a human-readable `explanation`.

### `POST /api/filter`
Return only the remaining candidate words for the given guesses.

### `POST /api/benchmark`
Simulate full games over a random sample of answers.

```bash
curl -X POST http://localhost:8000/api/benchmark \
  -H 'Content-Type: application/json' \
  -d '{"sample_size":50}'
```

Returns `avg_guesses`, `win_rate`, the guess-count `distribution`, and sample
game paths. Body fields: `sample_size` (default 50), `first_guess`,
`hard_mode`, `seed`.

---

## ☁️ Deployment

### One Vercel project (recommended)

The frontend and backend deploy together as a **single Vercel project**. The
Next.js app is served from Vercel's CDN, and the FastAPI app runs as a **Python
Serverless Function** at `api/index.py` (handling `/api/*` on the same origin).

1. Push the repo to GitHub.
2. In Vercel: **Add New… → Project** → import the repo. Leave **Root Directory**
   as the repo root. Vercel auto-detects Next.js *and* the Python function.
3. Click **Deploy**. That's it: no environment variables, no CORS.

How it fits together:
- `vercel.json` bundles the `solver_api/` package and `data/` (including the
  precomputed `pattern_matrix_*.npz`) into the function, so cold starts **load**
  the table (~1–2 s) instead of rebuilding it.
- `next.config.ts` only adds a dev-time `/api` proxy; in production Vercel serves
  the function directly.
- The matrix `.npz` is committed (~13 MB) precisely so the serverless function
  needn't rebuild it at runtime (the filesystem is read-only there).

> **Serverless note:** the backend scales to zero, so the first request after
> idle pays a cold start. Warm requests are fast (<200 ms). If you prefer an
> always-warm process, use the Render option below instead.

### Alternative: backend on Render, frontend on Vercel

If you'd rather run the API as a persistent process:

1. Backend: in Render, **New +** → **Blueprint** → select the repo. It reads
   `render.yaml` (build `pip install -r requirements.txt`, start
   `uvicorn solver_api.main:app --host 0.0.0.0 --port $PORT`). Set `CORS_ORIGINS`
   to your frontend URL. (Railway / Fly.io work the same way.)
2. Frontend: deploy the same repo to Vercel and set `NEXT_PUBLIC_API_URL` to the
   Render URL so the browser calls that origin instead of the relative `/api`.

---

## ⚡ Performance notes

- The expensive first-move search (≈13k guesses × 2.3k answers) returns in
  ~150 ms; later moves (smaller candidate sets) return in single-digit ms.
- The feedback matrix is built once and cached to disk, so server restarts are
  instant.
- The benchmark endpoint simulates many full games and is intentionally heavier
  (~1–2 s for 50 games); it is not on the interactive path.

---

## 🙏 Credits

- Algorithm inspired by 3Blue1Brown's information-theory approach to Wordle.
- Word lists are the canonical original Wordle answer / allowed-guess lists.
