import json
import os
from pathlib import Path

Import("env")

libdeps_dir = Path(env.subst("$PROJECT_LIBDEPS_DIR")) / env.subst("$PIOENV")
fusion_dir = libdeps_dir / "Fusion"
library_json = fusion_dir / "library.json"

if fusion_dir.exists():
    data = {}
    if library_json.exists():
        try:
            data = json.loads(library_json.read_text(encoding="utf-8"))
        except Exception:
            data = {}
    if "build" not in data:
        data["name"] = data.get("name", "Fusion")
        data["version"] = data.get("version", "1.0.0")
        data["build"] = {
            "srcDir": "Fusion",
            "includeDir": "Fusion",
        }
        library_json.write_text(json.dumps(data, indent=2), encoding="utf-8")

# Work around MinGW-w64 default-manifest.o path-with-spaces linker error on Windows.
if os.name == "nt" and env.subst("$PIOENV") == "native":
    mingw_lib = Path("C:/mingw64/x86_64-w64-mingw32/lib")
    if (mingw_lib / "default-manifest.o").exists():
        env.Append(LINKFLAGS=["-B", "C:/mingw64/x86_64-w64-mingw32/lib/"])
