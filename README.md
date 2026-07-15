<div align="center">

# 🟩 Wordle Solver

**An information-theory Wordle assistant that recommends the mathematically optimal next guess, and explains why.**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.1x-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![NumPy](https://img.shields.io/badge/NumPy-vectorised-013243?logo=numpy&logoColor=white)](https://numpy.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYheChen%2FWordleSolver)

</div>

---

Wordle Solver reframes each turn of Wordle as an information-theory problem.
Given the words you have played and the colours Wordle returned, it ranks every
legal word by the expected information (Shannon entropy) it would reveal, then
recommends the guess that shrinks the pool of possible answers the fastest.
Every recommendation is accompanied by a plain-English rationale, the remaining
candidate words, and the distribution of feedback patterns the guess is likely
to produce.

It ships as a single deployable full-stack application: a polished Next.js
interface backed by a vectorised NumPy solver that responds in well under a
second, and it goes live as **one Vercel project** with zero configuration.

## Table of Contents

- [Highlights](#highlights)
- [How It Works](#how-it-works)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [Performance](#performance)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Highlights

**Solver**

- **Provably greedy-optimal suggestions.** Every legal guess is scored by the
  expected bits of information it reveals; the highest-entropy word wins.
- **Instant feedback.** The first-move search over ~13k guesses returns in
  ~150 ms; every later move is single-digit milliseconds.
- **Transparent reasoning.** Each pick includes its entropy, the expected number
  of remaining candidates, the likely feedback-pattern distribution, and a
  human-readable explanation.
- **Two solving modes.** *Hard mode* restricts suggestions to still-valid
  answers; *answers-only* restricts them to the official answer vocabulary.

**Interface**

- Interactive 6 x 5 board with click-to-cycle feedback tiles and full keyboard
  support (physical and on-screen).
- Ranked alternative guesses with entropy bars, live candidate list, and a
  built-in benchmark that simulates full games to report average guess count
  and win rate.
- Light and dark themes, fluid Framer Motion animations, fully responsive
  layout, and first-class loading and error states.

## How It Works

For a set of still-possible answers, a candidate guess partitions that set into
buckets keyed by the feedback pattern it would produce (each of the five tiles
is grey, yellow, or green). A guess whose buckets are many and evenly sized
tells us the most on average, so its **Shannon entropy** is highest:

$$H(g) = -\sum_{f \in F} p(f)\,\log_2 p(f)$$

where $F$ is the set of feedback patterns for guess $g$ and $p(f)$ is the
fraction of remaining answers that would yield pattern $f$. The solver evaluates
this for every legal word and recommends the maximiser.

```mermaid
flowchart LR
    A["Guesses + feedback"] --> B["Filter to candidates<br/>consistent with every clue"]
    B --> C["Score each legal guess<br/>by expected information (bits)"]
    C --> D["Recommend the<br/>highest-entropy guess"]
    D --> E["Explain: entropy, expected<br/>remaining, pattern distribution"]
```

Four techniques keep this well under a second:

| Technique | What it does |
| --- | --- |
| **Integer feedback encoding** | Each pattern is a base-3 integer in `[0, 243)` (tile `i` contributes `tile · 3ⁱ`), so patterns compare and bucket as plain integers. |
| **Precomputed feedback table** | The full `guesses × answers` (12,972 × 2,315) matrix of pattern codes is built once with vectorised NumPy, validated against a scalar reference, and cached compressed to disk (`.npz`, ~13 MB). |
| **Vectorised entropy scoring** | Per-guess pattern histograms are computed in a single `np.bincount` pass over the candidate columns rather than looping in Python. |
| **Caching** | The optimal opener and recent solve results are memoised. |

The optimal opening guess for the standard word lists is **SOARE** (≈5.89 bits).
Across a benchmark of real answers the solver averages **~3.5 guesses** with a
**100% win rate** inside Wordle's six-guess limit. The word lists are the
canonical originals: 2,315 answers plus 10,657 additional valid guesses, for
**12,972** legal guesses in total.

Because that curated answer list is a static snapshot and can lag the live game
(the NYT edits its answers over time), the solver **automatically falls back to
searching all 12,972 valid words** if the curated list is exhausted, so a real
answer outside the snapshot (for example `PSHAW`) is still found instead of a
false "no words remain". The UI flags when it has expanded the search.

## Architecture

The frontend and backend share one repository root and deploy together as a
single Vercel project. The browser always calls the API with same-origin
relative URLs (`/api/...`); in development `next dev` proxies those to a local
Uvicorn server, and in production Vercel routes them to a Python Serverless
Function. There is no CORS layer and no API URL to configure.

```mermaid
flowchart TD
    subgraph Client
        UI["Next.js UI<br/>(React, Tailwind, Framer Motion)"]
    end
    subgraph Vercel["Single Vercel Project"]
        CDN["Static assets / CDN"]
        FN["Python Serverless Function<br/>(api/index.py &rarr; FastAPI)"]
    end
    subgraph Solver["solver_api"]
        ENG["Entropy engine"]
        DATA[("Precomputed matrix +<br/>word lists")]
    end

    UI -->|"page load"| CDN
    UI -->|"/api/* (relative)"| FN
    FN --> ENG
    ENG --> DATA
```

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Framer Motion |
| **Backend** | FastAPI, Python 3.11+, NumPy, Pandas, Uvicorn, Pydantic v2 |
| **Tooling** | pytest, ESLint, Vercel Serverless Functions |

No Docker or containerisation is required.

## Getting Started

**Prerequisites:** Python 3.11+ and Node.js 18+.

Clone the repository and run each side from the root in its own terminal.

**1. Backend**

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn solver_api.main:app --reload
```

The API serves on http://localhost:8000 with interactive OpenAPI docs at
http://localhost:8000/docs. On first start it loads the committed feedback
matrix instantly; if that file is absent it rebuilds it in a few seconds.

**2. Frontend**

```bash
npm install
npm run dev
```

The app serves on http://localhost:3000. `next dev` transparently proxies
`/api/*` to the backend, so it works out of the box with no `.env` file.

## Configuration

Nothing is required for local development or for the single-Vercel-project
deployment. The optional overrides below (documented in `.env.example`) exist
only for non-default setups such as running the backend on a separate origin.

| Variable | Purpose | Default |
| --- | --- | --- |
| `BACKEND_URL` | Where `next dev` proxies `/api` | `http://127.0.0.1:8000` |
| `NEXT_PUBLIC_API_URL` | Point the browser at a backend on a different origin | (unset, same-origin) |
| `CORS_ORIGINS` | Allowed origins when the API is reached cross-origin | `http://localhost:3000` |

## API Reference

Base URL: `http://localhost:8000`. Feedback patterns are five-character strings
where `G`/`2` = green, `Y`/`1` = yellow, and `B`/`0` = grey (case-insensitive),
for example `BBYBG`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status and word-list sizes (also at `/health`). |
| `POST` | `/api/solve/next` | Recommend the next guess, with ranked alternatives and remaining candidates. |
| `POST` | `/api/explain` | Explain a recommendation: entropy, expected remaining, pattern distribution, prose rationale. |
| `POST` | `/api/filter` | Return the answers still consistent with the given clues. |
| `POST` | `/api/benchmark` | Simulate full games over a sample of answers and report aggregate stats. |

**Example: recommend the next guess**

```bash
curl -X POST http://localhost:8000/api/solve/next \
  -H 'Content-Type: application/json' \
  -d '{"guesses":[{"guess":"soare","pattern":"BBYBG"}]}'
```

```jsonc
{
  "recommendation": {
    "word": "gault",
    "entropy": 4.01,
    "expected_remaining": 3.1,
    "is_possible_answer": false
  },
  "candidates_remaining": 40,
  "top_guesses": [ /* ranked by information gain */ ],
  "candidates": ["abide", "acute", "..."],
  "candidates_truncated": false,
  "solved": false,
  "elapsed_ms": 16.7
}
```

Optional `solve/next` body fields: `top_n` (default 12), `hard_mode` (bool),
`answers_only` (bool). The `benchmark` endpoint accepts `sample_size`
(default 50), `first_guess`, `hard_mode`, and `seed`.

## Performance

Measured on the standard word lists (12,972 guesses x 2,315 answers).

| Operation | Latency |
| --- | --- |
| First move (full search over all guesses) | ~150 ms |
| Subsequent moves | < 20 ms |
| Candidate filtering | < 5 ms |
| Benchmark, 50 simulated games | ~1 to 2 s |
| Serverless cold start (load matrix) | ~1 to 2 s |

| Solver quality | Value |
| --- | --- |
| Average guesses | ~3.5 |
| Win rate (six-guess limit) | 100% |
| Optimal opener | SOARE (≈5.89 bits) |

## Testing

The backend ships with a pytest suite covering feedback encoding, the vectorised
matrix (validated against a scalar reference), candidate filtering, and every
API endpoint.

```bash
pip install pytest httpx
pytest
```

## Deployment

### One Vercel project (recommended)

The frontend and backend deploy together. The Next.js app is served from
Vercel's CDN, and FastAPI runs as a Python Serverless Function at
`api/index.py`, handling `/api/*` on the same origin.

1. Push the repository to GitHub.
2. In Vercel, choose **Add New -> Project** and import the repo. Leave the
   **Root Directory** as the repository root; Vercel auto-detects both Next.js
   and the Python function.
3. Click **Deploy**. No environment variables and no CORS setup are needed.

`vercel.json` bundles the `solver_api/` package and `data/` (including the
committed `pattern_matrix_*.npz`) into the function so cold starts load the
table rather than rebuilding it, since the serverless filesystem is read-only.
The backend scales to zero, so the first request after an idle period pays a
short cold start; warm requests stay under ~200 ms.

### Alternative: backend on Render, frontend on Vercel

To run the API as a persistent, always-warm process instead:

1. **Backend.** In Render, choose **New -> Blueprint** and select the repo; it
   reads `render.yaml` (build `pip install -r requirements.txt`, start
   `uvicorn solver_api.main:app --host 0.0.0.0 --port $PORT`). Set `CORS_ORIGINS`
   to your frontend URL. Railway and Fly.io work the same way.
2. **Frontend.** Deploy the repo to Vercel and set `NEXT_PUBLIC_API_URL` to the
   Render URL so the browser calls that origin instead of the relative `/api`.

## Project Structure

```text
wordle-solver/
├── app/                    # Next.js routes, layout, global styles
├── components/             # UI primitives (shadcn/ui) and Wordle components
├── hooks/                  # useSolver state machine
├── lib/                    # typed API client (lib/api.ts)
├── public/
├── api/
│   └── index.py            # Vercel serverless entry (exposes the ASGI app)
├── solver_api/             # FastAPI backend package
│   ├── main.py             # app entry, CORS, startup warm-up
│   ├── routes/             # health, solve, explain, filter, benchmark
│   ├── solver/             # patterns.py, engine.py, service.py
│   ├── models/             # Pydantic request/response schemas
│   └── utils/              # configuration
├── data/                   # answers.txt, guesses.txt, precomputed matrix (.npz)
├── tests/                  # pytest suite
├── next.config.ts          # dev rewrite that proxies /api to local FastAPI
├── vercel.json             # bundles solver_api/ + data/ into the function
├── requirements.txt
├── pyproject.toml
├── package.json
└── render.yaml             # optional backend-only deploy on Render
```

## Contributing

Contributions are welcome.

1. Fork the repository and create a feature branch.
2. Make your change, keeping the existing style; run `pytest` and
   `npm run lint` before committing.
3. Open a pull request describing the change and its motivation.

## License

Released under the [MIT License](LICENSE).

## Acknowledgements

- The entropy-maximising approach is inspired by 3Blue1Brown's information-theory
  analysis of Wordle.
- Word lists are the canonical original Wordle answer and allowed-guess lists.
