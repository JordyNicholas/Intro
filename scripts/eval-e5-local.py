"""Offline E5 encoder for Intro's synthetic retrieval evaluation; no fetches."""
import json
import statistics
import sys
from pathlib import Path
from time import perf_counter

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

start = perf_counter()
model_dir = Path(sys.argv[1])
encoder = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
encoder.enable_truncation(max_length=512)
encoder.enable_padding(pad_id=1, pad_token="<pad>")
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
session = ort.InferenceSession(
    str(model_dir / "onnx" / "model_quantized.onnx"),
    sess_options=options,
    providers=["CPUExecutionProvider"],
)
load_ms = (perf_counter() - start) * 1000
payload = json.load(sys.stdin)


def encode(texts):
    rows = encoder.encode_batch(texts)
    ids = np.array([row.ids for row in rows], dtype=np.int64)
    mask = np.array([row.attention_mask for row in rows], dtype=np.int64)
    tensors = {
        "input_ids": ids,
        "attention_mask": mask,
        "token_type_ids": np.zeros_like(ids),
    }
    outputs = session.run(["last_hidden_state"], {
        node.name: tensors[node.name] for node in session.get_inputs()
    })[0]
    vectors = (outputs * mask[..., None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
    return vectors / np.linalg.norm(vectors, axis=1, keepdims=True)


cases = {}
for case in payload:
    start = perf_counter()
    vectors = encode(["passage: " + passage for passage in case["passages"]])
    index_ms = (perf_counter() - start) * 1000
    rankings = {}
    query_times = []
    for query in case["queries"]:
        for _ in range(5):
            start = perf_counter()
            vec = encode(["query: " + query["text"]])[0]
            scores = vectors @ vec
            query_times.append((perf_counter() - start) * 1000)
        rankings[query["id"]] = np.argsort(-scores, kind="stable").tolist()
    query_times.sort()
    cases[case["id"]] = {
        "ranks": rankings,
        "indexMs": round(index_ms, 2),
        "queryP50Ms": round(statistics.median(query_times), 2),
        "queryP95Ms": round(query_times[int(np.ceil(len(query_times) * 0.95)) - 1], 2),
    }
print(json.dumps({"loadMs": round(load_ms, 2), "cases": cases}))
