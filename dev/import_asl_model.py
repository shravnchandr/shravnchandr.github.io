#!/usr/bin/env python3
"""Pack ASL Guide's fingerspelling classifier into js/asl_model.js.

The portfolio's "Try live" runs the same model as the ASL Guide app
(github.com/shravnchandr/ASL-App, public/models/asl-classifier/): a TF.js layers
model 63 → 256 → 128 → 36 (A–Z, 0–9) on StandardScaler-normalised MediaPipe
world landmarks. Rather than ship TensorFlow.js, js/webcam.js runs the three
dense layers itself, so this script writes the weights as one Float32 blob:

    mean[63] · scale[63] · W1[256][63] · b1 · W2[128][256] · b2 · W3[36][128] · b3

(row-major [out][in], i.e. the TF.js [in][out] kernels transposed), base64 in
window.ASL_MODEL_PACKED with the shapes and labels. Standard library only.

    python3 dev/import_asl_model.py ~/Projects/asl-app/public/models/asl-classifier
"""
import base64
import json
import struct
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'js' / 'asl_model.js'


def main(src):
    src = Path(src).expanduser()
    model = json.loads((src / 'model.json').read_text())
    scaler = json.loads((src / 'scaler.json').read_text())
    labels = [str(l).upper() for l in json.loads((src / 'labels.json').read_text())]

    # Read every weight in manifest order from the shard(s)
    blob = b''.join((src / p).read_bytes() for g in model['weightsManifest'] for p in g['paths'])
    specs = [w for g in model['weightsManifest'] for w in g['weights']]
    weights, off = {}, 0
    for w in specs:
        assert w['dtype'] == 'float32', w
        n = 1
        for d in w['shape']:
            n *= d
        weights[w['name']] = (w['shape'], struct.unpack_from(f'<{n}f', blob, off))
        off += 4 * n
    assert off == len(blob), 'unread bytes in the weight shard'

    kernels = [k for k in weights if k.endswith('kernel')]
    biases = [k for k in weights if k.endswith('bias')]
    assert len(kernels) == 3 and len(biases) == 3, (kernels, biases)

    d0 = len(scaler['mean'])
    shapes = [d0]
    out = list(scaler['mean']) + list(scaler['scale'])
    for k, b in zip(kernels, biases):
        (fan_in, fan_out), flat = weights[k]
        assert fan_in == shapes[-1], (k, fan_in, shapes)
        # TF.js kernel is [in][out]; webcam.js wants [out][in]
        out += [flat[i * fan_out + j] for j in range(fan_out) for i in range(fan_in)]
        out += list(weights[b][1])
        shapes.append(fan_out)
    assert shapes[-1] == len(labels), (shapes, len(labels))

    b64 = base64.b64encode(struct.pack(f'<{len(out)}f', *out)).decode()
    OUT.write_text(
        '/* ASL Guide fingerspelling classifier (A–Z, 0–9), packed by dev/import_asl_model.py. */\n'
        f'window.ASL_MODEL_PACKED={{shapes:{json.dumps(shapes)},labels:{json.dumps(labels)},b64:"{b64}"}};\n'
    )
    print(f'wrote {OUT.name}: shapes {shapes}, {len(labels)} labels, {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '~/Projects/asl-app/public/models/asl-classifier')
