"""Thread-safe local JSON-lines bridge; no bot code runs inside the engine."""
import json
import os
from pathlib import Path
import selectors
import subprocess
import threading
import time

class Engine:
    def __init__(self, root=None, node=None, timeout=10, failure_reporter=None):
        root = Path(root or Path(__file__).resolve().parents[3])
        self.process = subprocess.Popen([node or os.environ.get("NRC_NODE", "node"), str(root / "engine/runner.js")],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, bufsize=0)
        os.set_blocking(self.process.stderr.fileno(), False)
        self.lock = threading.Lock()
        self.timeout = timeout
        self.sequence = 0
        self.buffer = b""
        self.failure_reporter = failure_reporter
        self.last_failure = None
        self.diagnostic_lock = threading.Lock()

    def capture_failure(self, category, operation=None):
        with self.diagnostic_lock:
            if self.last_failure is not None:
                return self.last_failure
            try:
                detail = os.read(self.process.stderr.fileno(), 16384) or b""
            except (OSError, ValueError):
                detail = b""
            report = {"time": int(time.time()), "category": category,
                      "operation": operation, "returncode": self.process.poll(),
                      "stderr": detail[-4096:].decode("utf-8", errors="replace")}
            self.last_failure = report
            if self.failure_reporter:
                try:
                    self.failure_reporter(report)
                except Exception:
                    pass  # Diagnostics must not prevent process cleanup.
            return report

    def call(self, op, **args):
        with self.lock:
            self.sequence += 1
            data = json.dumps({"id": self.sequence, "op": op, **args}).encode() + b"\n"
            if len(data) > 2 * 1024 * 1024:
                raise ValueError("Engine request too large")
            try:
                self.process.stdin.write(data)
                with selectors.DefaultSelector() as selector:
                    selector.register(self.process.stdout, selectors.EVENT_READ)
                    deadline = time.monotonic() + self.timeout
                    while b"\n" not in self.buffer:
                        if not selector.select(max(0, deadline - time.monotonic())):
                            raise TimeoutError("Rules engine timed out")
                        chunk = os.read(self.process.stdout.fileno(), 65536)
                        if not chunk:
                            raise RuntimeError("Rules engine stopped")
                        self.buffer += chunk
                        if len(self.buffer) > 4 * 1024 * 1024:
                            raise RuntimeError("Engine response too large")
                line, self.buffer = self.buffer.split(b"\n", 1)
                reply = json.loads(line)
                if reply.get("id") != self.sequence:
                    raise RuntimeError("Engine protocol mismatch")
            except Exception as error:
                self.capture_failure(type(error).__name__, op)
                self.close()
                raise
            if "error" in reply:
                raise ValueError(reply["error"])
            return reply["result"]

    def close(self):
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        for stream in (self.process.stdin, self.process.stdout, self.process.stderr):
            if stream:
                stream.close()
