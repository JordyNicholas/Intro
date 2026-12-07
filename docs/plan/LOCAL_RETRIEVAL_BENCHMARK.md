# Local retrieval benchmark

This is the first ranking comparison for [AI engineering plan, Step 4](./AI_ENGINEERING_PLAN.md). It runs on fictional English and Brazilian Portuguese profiles, using the same versioned evidence and exact job quote contracts for each arm. It does not compare generated documents or change product behavior.

## Design

Use a maximum of three passages per requirement. Compare three controls: the first three spans in profile order (a fixed-budget control, not a simulation of the whole production pipeline), Intro's existing whole-term/alias selector, and that selector with unused slots filled by multilingual E5-small cosine rank. Preserve every lexical selection in the hybrid arm. One fixture carries the existing JobSpec term “GitHub Actions” alongside its full posting quote; the semantic arm sees the full quote. No model score or ranking result becomes a Fit verdict.

The metrics distinguish gold evidence from role headings, repeated keywords or plausible but unsupported facts. Partial support means relevant evidence with narrower scope, such as staging rather than production ownership. A gap has no positive label; a retrieved passage for that query counts as a candidate to inspect, not a successful match. This is a small diagnostic set, not a latency budget, a claim-washing test, or acceptance of a new default.

## First run

December 7, 2026, Linux x86-64, Python 3.12.16; ONNX Runtime CPU with two intra-op threads. Three synthetic profiles, nine queries, six labeled passages. Rankings use only the current profile's span text. Source IDs, roles and dates stay attached outside the encoder.

| Candidate selector   | Gold passages at up to 3 | Cross-language triage | Partial production match | Candidates on genuine gaps |
| -------------------- | ------------------------ | --------------------- | ------------------------ | -------------------------- |
| Profile-order prefix | 1/6                      | Miss                  | Found staging work       | 3 of 3 gap queries         |
| Existing lexical     | 4/6                      | Miss                  | Miss                     | 0 of 3 gap queries         |
| Lexical + E5 fill    | 5/6                      | Ranked first          | Miss                     | 3 of 3 gap queries         |

Hybrid retained all four lexical hits (SQL, Metabase, Tableau, GitHub Actions), and recovered the Portuguese triage accomplishment for an English query. It still missed the valid staging passage for a production deployment requirement. It also returned unrelated candidates for the Snowflake, SAP, and Kubernetes gaps. These are failure cases for automatic promotion, even if the top-three recall improves.

One observed run: about 767 ms to load tokenizer and model in process, 18–111 ms to encode one profile, and 4.4–7.7 ms p95 for query encoding plus cosine scoring (15 observations per profile, first calls included). Local tokenizer and quantized model totaled 135,390,915 bytes, excluding the runtime. These are not installed Windows or Ubuntu measurements.

**Decision:** Keep shipped Fit and Manual unchanged. Use lexical as the release baseline. Revisit semantic ranking only if a candidate-validation step abstains on gaps, retains valid partial support, and improves actual documents within installed-app budgets. A vector database is not needed for this comparison.

## Reproduce

The default test runs the source and lexical controls without Python, network or weights. To run the semantic arm, provision the following **outside** the app checkout and installer. The worker reads only local assets and fixture input; it makes no network requests.

- Python 3.12 environment with `onnxruntime==1.23.2`, `tokenizers==0.22.1` and `numpy==2.3.5`.
- Quantized [Xenova ONNX conversion](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78) of [intfloat multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small), revision `761b726dd34fb83930e26aab4e9ac3899aa1fa78`. Download `tokenizer.json` and `onnx/model_quantized.onnx` from that revision and verify:

```text
0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39  tokenizer.json
f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193  onnx/model_quantized.onnx
```

```sh
INTRO_E5_PYTHON=/absolute/path/to/venv/bin/python \
INTRO_E5_MODEL_DIR=/absolute/path/to/model \
bun x vitest --project release-eval --run src/lib/eval/held-out/local-retrieval.eval.ts
```
