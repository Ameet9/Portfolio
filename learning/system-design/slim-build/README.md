# SlimBuild — Docker multi-stage builds (static analysis only; no image was built)

`Dockerfile.v1` is the naive single-stage image (full `python:3.12.7`, `COPY . .` before the install, pip cache kept, runs as root). `Dockerfile` is the multi-stage version: a `builder` stage installs requirements into `/install` with `--no-cache-dir`, and the final `python:3.12.7-slim` stage only receives `COPY --from=builder /install /usr/local` plus `app/`, and runs as a non-root user. `.dockerignore` keeps `.git`, caches, tests, virtualenvs and docs out of the build context. `app/main.py` is a small FastAPI service (`/health`, `/stats`; numpy in `requirements.txt` as the realistically heavy dependency, used when installed).

**Docker is not installed on the machine I worked on, so no image was built and no image size, layer size, `docker history` output or build time was measured.** What I could verify is what the Dockerfiles *say*, with `slimlint.py`:
- a Dockerfile parser (stages, `\` continuations, comments) and 9 rules: unpinned/`latest` base, full-size runtime base, single stage, multi-stage without `COPY --from`, dependency install after `COPY . .` (cache order; pip/npm/yarn/pnpm), pip cache kept, apt without `--no-install-recommends` or list cleanup, root user, missing `.dockerignore` entries;
- a `.dockerignore` matcher (subset: `*`, `?`, `**`, negation `!`, directory patterns, last match wins) and `context_size()` that totals the bytes a build would send.

## Verified
`python -m pytest -q` — 46 tests: the app (stats maths, validation, size limit), the parser, every rule firing on a bad Dockerfile and staying quiet on a fixed one, **`Dockerfile.v1` triggers exactly {single-stage, full-base-runtime, cache-order, pip-cache, root-user} and `Dockerfile` triggers nothing**, the multi-stage final stage copying only `/install` and `app/`, ignore-pattern cases, and `context_size` on a synthetic tree (15 150 bytes -> 150 bytes once `.git` and `.venv` are ignored).
Mutation check on `slimlint.py`: 30 mutants, all caught (I also removed a dead helper and two redundant lines the mutants exposed).

## NOT verified
- **No real build.** I cannot tell you the v1 or v2 size, the percentage saved, warm/cold build times, or whether `pip install --prefix=/install` followed by `COPY --from` works for every package (compiled wheels with system libraries may need extra runtime packages in the slim image). The `HEALTHCHECK` and non-root user were not run either.
- The brief's stretch step (Alpine final stage, glibc-vs-musl problems) was not attempted.
- My `.dockerignore` matcher is a subset of Docker's (no `[...]` classes, no escaping); `requirements.txt` versions were pinned from memory and not installed.
- To measure once Docker is available (not run by me): `docker build -f Dockerfile.v1 -t slim:v1 .`, `docker build -t slim:v2 .`, `docker images slim`, `docker history slim:v1`.
