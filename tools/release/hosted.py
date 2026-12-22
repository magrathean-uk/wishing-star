"""Package the two CI builds for a host with an existing player installation."""
import hashlib
import re
import tarfile
from pathlib import Path

ROSTER = Path("dist/roster")
GUEST = Path("dist/play")
OUTPUT = Path("dist/game.tar")
PRIVATE = re.compile(r"^(personal|passwords.*|players(-seed)?|sessions|devices|tries|room|chat-.*|saves|data)(\..*)?$", re.I)


def browser_files(root):
    for path in sorted(root.rglob("*")):
        name = path.relative_to(root)
        if path.is_symlink() or not (path.is_dir() or path.is_file()):
            raise ValueError(f"Expected ordinary build files: {path}")
        if root == ROSTER and str(name) == "personal.json":
            continue
        if any(part.startswith(".") or PRIVATE.fullmatch(part) for part in name.parts):
            raise ValueError(f"Private path in browser output: {path}")
        if name.parts[0] not in ("assets", "icons") and str(name) not in ("index.html", "manifest.webmanifest", "sw.js"):
            raise ValueError(f"Unexpected build output: {path}")
        if path.is_dir():
            continue
        # VITE_SHARED_ART redirects classic bitmap loads to ../assets/.
        # Keep per-edition indexes, Vite output, icons and branding local.
        if (root == GUEST and name.parts[0] == "assets" and len(name.parts) > 2
                and path.suffix in (".webp", ".png")):
            if path.read_bytes() != (ROSTER / name).read_bytes():
                raise ValueError(f"Different guest artwork: {name}")
            continue
        yield path, ("game/play/" if root == GUEST else "game/") + str(name)


def package():
    if (GUEST / "sw.js").exists() or not any(b"../assets/" in p.read_bytes() for p in (GUEST / "assets").glob("*.js")):
        raise ValueError("Build the guest game with VITE_SHARED_ART=1 and no class worker")
    files = list(browser_files(ROSTER)) + list(browser_files(GUEST))
    for name in ("server.js", "room.js"):
        files.append((Path("tools/release") / name, name))
    required = {"game/index.html", "game/play/index.html", "game/sw.js"}
    if not required.issubset(name for path, name in files if path.stat().st_size):
        raise ValueError("Missing hosted entry point")
    with tarfile.open(OUTPUT, "w", format=tarfile.GNU_FORMAT, dereference=True) as archive:
        for path, name in files:
            archive.add(path, arcname=name, recursive=False)
    # Reserve space for the two local files that the host adds before activation.
    if len(files) > 19998 or OUTPUT.stat().st_size > 767 * 1024 * 1024:
        raise ValueError("Bundle exceeds host limits")
    with OUTPUT.open("rb") as data:
        print(hashlib.file_digest(data, "sha256").hexdigest())


if __name__ == "__main__":
    package()
