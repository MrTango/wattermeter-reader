"""Pack the weights of meter-digits-recognizer (MIT) into app/ocr/model.bin.

Usage: python3 export_model.py path/to/model.npz path/to/model.bin
"""
import sys

import numpy as np

GROUP = 16


def pack(weights: np.ndarray, bias: np.ndarray) -> list[np.ndarray]:
    """Turn [out, in, y, x] into [group][y][x][in][16], as net.c expects."""
    out = -(-len(bias) // GROUP) * GROUP
    full = np.zeros((out, *weights.shape[1:]), np.float32)
    full[: len(bias)] = weights
    full_bias = np.zeros(out, np.float32)
    full_bias[: len(bias)] = bias
    groups = full.reshape(-1, GROUP, *weights.shape[1:]).transpose(0, 3, 4, 2, 1)
    return [groups.ravel(), full_bias]


with np.load(sys.argv[1]) as model:
    parts = []
    for i in range(6):
        weights = model[f"conv{i}_w"]
        if i == 0:
            weights = weights[:, ::-1]  # trained on BGR, the browser has RGB
        parts += pack(weights, model[f"conv{i}_b"])
    # The dense layer sees 128 channels of 4x2 pixels, so it is a convolution too
    parts += pack(model["fc_w"].reshape(-1, 128, 4, 2), model["fc_b"])
np.concatenate(parts).astype("<f4").tofile(sys.argv[2])
