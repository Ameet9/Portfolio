"""Tiny API used for both the stable (v1) and canary (v2) services.

VERSION and FAIL_RATE come from the environment so one image serves both roles.
"""
import os
import random

from flask import Flask, jsonify

app = Flask(__name__)
VERSION = os.environ.get("VERSION", "v1")
FAIL_RATE = float(os.environ.get("FAIL_RATE", "0"))


@app.route("/health")
def health():
    if random.random() < FAIL_RATE:
        return jsonify({"version": VERSION, "status": "error"}), 500
    return jsonify({"version": VERSION, "status": "ok"})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
