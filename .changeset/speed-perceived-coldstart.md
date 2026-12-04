---
'@sakutto/core': patch
'@sakutto/models': patch
'@sakutto/ocr': patch
'@sakutto/runtime-wllama': patch
---

Improve perceived translation speed and cold-start latency: forward abort signals to wllama completions, scope WebGPU probe cache by adapter and TTL, expose OPFS paths for synchronous read-ahead, parallelize OCR session creation, and yield a single scheduler slot for urgent preempt requests.
