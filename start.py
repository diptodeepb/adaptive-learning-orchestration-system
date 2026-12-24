#!/usr/bin/env python3
import os
from pathlib import Path
import subprocess
import sys
import threading
import time

ROOT_DIR = Path(__file__).resolve().parent
VENV_DIR = ROOT_DIR / ".venv"
VENV_PYTHON = VENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")

# ANSI color codes for our tags
COLORS = {
    "backend": "\033[94m",  # Blue
    "frontend": "\033[93m", # Yellow
    "reset": "\033[0m"
}

def check_env():
    if not VENV_DIR.exists() or not VENV_PYTHON.exists():
        print("Virtual environment not found. Please run: python3 -m venv .venv")
        sys.exit(1)

    result = subprocess.run(
        [str(VENV_PYTHON), "-c", "import uvicorn"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if result.returncode != 0:
        pip_cmd = VENV_DIR / ("Scripts/pip.exe" if os.name == "nt" else "bin/pip")
        print("Backend dependencies are not installed in .venv.")
        print(f"Please run: {pip_cmd} install -r apps/api/requirements.txt")
        sys.exit(1)

def stream_logs(pipe, prefix):
    color = COLORS.get(prefix, "")
    reset = COLORS["reset"]
    # Read lines as they come in and prefix them
    for line in iter(pipe.readline, b''):
        decoded_line = line.decode('utf-8', errors='replace')
        # Only add prefix if the line actually has content
        if decoded_line.strip():
            sys.stdout.write(f"{color}[{prefix}]{reset} {decoded_line}")
        else:
            sys.stdout.write(decoded_line)
        sys.stdout.flush()

def run_process(name, cmd, cwd=None, env_vars=None):
    print(f"Starting {name}...")
    
    # Pass along system environment variables and add custom ones (like FORCE_COLOR)
    env = os.environ.copy()
    if env_vars:
        env.update(env_vars)
        
    proc = subprocess.Popen(
        cmd,
        cwd=cwd or ROOT_DIR,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT
    )
    thread = threading.Thread(target=stream_logs, args=(proc.stdout, name), daemon=True)
    thread.start()
    return proc

def run_backend():
    cmd = [
        str(VENV_PYTHON),
        "-m",
        "uvicorn",
        "apps.api.main:app",
        "--reload",
        "--port",
        "8000",
        "--use-colors",
    ]
    
    # Parse .gitignore and dynamically inject it into watchfiles
    gitignore_path = ROOT_DIR / ".gitignore"
    if gitignore_path.exists():
        with gitignore_path.open("r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#"):
                    # Uvicorn/pathlib doesn't support absolute globs starting with /
                    if line.startswith("/"):
                        line = line[1:]
                    cmd.extend(["--reload-exclude", line])
                    
    return run_process("backend", cmd, cwd=ROOT_DIR)

def run_frontend():
    web_dir = ROOT_DIR / "apps" / "web"
    if web_dir.exists():
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        # FORCE_COLOR=1 forces Vite/NPM to keep ANSI colors even when piped
        return run_process("frontend", [npm_cmd, "run", "dev"], cwd=web_dir, env_vars={"FORCE_COLOR": "1"})
    else:
        print("Warning: apps/web directory not found, frontend will not be started.")
    return None

def shutdown_process(proc):
    if proc and proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

if __name__ == "__main__":
    check_env()
    
    backend_proc = run_backend()
    frontend_proc = run_frontend()
    procs = [p for p in (backend_proc, frontend_proc) if p is not None]
    
    try:
        # Keep the main script alive while subprocesses run
        while procs and all(p.poll() is None for p in procs):
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        for proc in procs:
            shutdown_process(proc)