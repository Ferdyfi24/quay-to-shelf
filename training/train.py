"""Trains the scan model and writes it as a JavaScript module.

    node training/make_dataset.mjs v1 2400 11 8 0.45
    python training/train.py v1 --epochs 14

The network looks at a whole box once and answers for each of the 16 columns: which goods are here?
About 17,000 weights, stored as 8-bit integers, so it runs in a browser tab in a few milliseconds.
"""
import argparse, base64, json, os
os.environ.setdefault("KERAS_BACKEND", "jax")
import numpy as np
import keras
from keras import layers as L

CLASSES = 10
ap = argparse.ArgumentParser()
ap.add_argument("name"); ap.add_argument("--epochs", type=int, default=14); ap.add_argument("--seed", type=int, default=3)
a = ap.parse_args()
keras.utils.set_random_seed(a.seed)

x = np.fromfile(f"/tmp/scan/{a.name}.x", np.uint8).reshape(-1, 32, 128, 2).astype("float32") / 255
y = np.fromfile(f"/tmp/scan/{a.name}.y", np.uint8).reshape(-1, 16).astype("int32")
cut = int(len(x) * .92)

net = keras.Sequential([
    keras.Input((32, 128, 2)),
    L.Conv2D(10, 3, padding="same", activation="relu"), L.MaxPooling2D(2),
    L.Conv2D(16, 3, padding="same", activation="relu"), L.MaxPooling2D(2),
    L.Conv2D(24, 3, padding="same", activation="relu"), L.MaxPooling2D(2),
    L.ZeroPadding2D((0, 1)), L.Conv2D(40, (4, 3), activation="relu"),   # one answer per column, with a look at its neighbours
    L.Conv2D(CLASSES, 1), L.Reshape((16, CLASSES)),
])
net.summary()
steps = int(np.ceil(cut / 64)) * a.epochs
net.compile(optimizer=keras.optimizers.Adam(keras.optimizers.schedules.CosineDecay(3e-3, steps, alpha=.02)),
            loss=keras.losses.SparseCategoricalCrossentropy(from_logits=True), metrics=["accuracy"])
net.fit(x[:cut], y[:cut], validation_data=(x[cut:], y[cut:]), batch_size=64, epochs=a.epochs, verbose=2)

out = []
for lay in net.layers:
    if not isinstance(lay, L.Conv2D): continue
    w, b = [np.asarray(v) for v in lay.get_weights()]
    scale = float(np.abs(w).max() / 127)
    q = np.clip(np.round(w / scale), -127, 127).astype(np.int8)          # layout: kh, kw, in, out
    kh, kw, _, co = w.shape
    out.append(dict(kh=kh, kw=kw, out=co, padY=1 if kh == 3 else 0, padX=1 if kw == 3 else 0, pool=kh == 3,
                    scale=scale, w=base64.b64encode(q.tobytes()).decode(), b=[round(float(v), 6) for v in b]))
src = dict(name=a.name, trainedOn=len(x), weights=int(net.count_params()), layers=out)
here = os.path.join(os.path.dirname(__file__), "..", "site", "js", "ai", f"model-{a.name}.js")
with open(here, "w") as f:
    f.write(f"// Written by training/train.py. {len(x)} training boxes, {net.count_params()} weights.\nexport default {json.dumps(src, separators=(',', ':'))};\n")
print("wrote", here, os.path.getsize(here), "bytes")
