"""Build verified Tingyu release archives with Python 3.11+ and no dependencies."""

import argparse
import hashlib
import json
import re
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROJECT = "Tingyu-Studio"
SOURCE_FILES = (
    ".github/workflows/checks.yml", ".gitignore", ".gitattributes",
    "README.md", "CHANGELOG.md", "package.json",
    "scripts/build.mjs", "scripts/package.py", "desktop/Tingyu.cs",
    "desktop/build.ps1", "desktop/app.manifest", "docs/architecture.md",
    "docs/checks.md", "src/ui/radio.html", "src/core/state.js", "src/audio/audio.js",
    "assets/icon.ico", "tests/browser/showcase.test.mjs",
    "tests/browser/recording.test.mjs", "tests/browser/browser.test.mjs",
)
IMAGES = {".jpg", ".png", ".webp", ".svg"}
WEB = {
    "assets": IMAGES | {".ico", ".woff2"},
    "showcase": IMAGES | {".html", ".css", ".js"},
}
SCENES = ("coast", "dunes", "forest")
WEB_FILES = (
    "index.html", "showcase/index.html", "showcase/showcase.css",
    "showcase/showcase.js", "showcase/media/peaks.js",
    "assets/serif.woff2", "assets/OFL.txt", "assets/icon.png",
    "docs/guide.md", "desktop/README.md",
    "docs/desktop.jpg", "docs/editor.jpg", "docs/forest-card.jpg",
    "docs/forest-train.jpg", "docs/shelf.jpg",
    *(f"assets/{scene}.webp" for scene in SCENES),
    *(f"showcase/media/{scene}.mp3" for scene in SCENES),
)
SOURCE = {
    "src": {".html", ".css", ".js", ".mjs"},
    "scripts": {".py", ".mjs"},
    "tests": {".mjs", ".js"},
    "docs": IMAGES | {".md"},
    "desktop": {".cs", ".ps1", ".manifest", ".md"},
}
SKIP = {"__pycache__", "node_modules", "dist", "checks", "coverage", "bin", "obj"}


def collect(directories, required):
    """Keep generated files, developer caches and personal recordings out of releases."""
    names = set(required)
    for folder, extensions in directories.items():
        for path in (ROOT / folder).rglob("*"):
            relative = path.relative_to(ROOT)
            if any(part.startswith(".") or part in SKIP for part in relative.parts):
                continue
            if path.suffix.lower() in extensions and path.is_file():
                names.add(relative.as_posix())
    entries = {}
    for name in sorted(names):
        path = ROOT / name
        if not path.is_file() or path.resolve() != path or not path.stat().st_size:
            raise ValueError(f"缺少发布文件或文件无效 {name}")
        entries[name] = path.read_bytes()
    return entries


def web_guide(version):
    intro = [
        f"听屿 TINGYU STUDIO {version}   |   网页版",
        "",
        "先完整解压，用桌面版 Chrome 打开以下文件。无需联网。",
        "",
        "试听三片风景    打开 showcase 文件夹中的 index.html。",
        "直接开始创作    打开本目录中的 index.html，点播放或选择作品架中的精选。",
        "带走工作室      只需复制本目录中的 index.html，展示页则要保留其余资源。",
        "",
        "作品保存在本机。移动文件、换浏览器或清理数据前，请先在作品架备份作品。",
        "备份包含选中的录音。制作声音明信片时，只有主动勾选才会附上录音。",
        "",
    ]
    return "\r\n".join(intro).encode("utf-8-sig")


def windows_guide(version):
    guide = (ROOT / "docs/guide.md").read_text("utf-8-sig")
    desktop = (ROOT / "desktop/README.md").read_text("utf-8-sig")
    desktop = desktop.partition("## 从源码构建")[0].strip()
    title = f"听屿 TINGYU STUDIO {version}   |   Windows x64"
    intro = "请先解压，再双击「听屿.exe」。这个版本未经数字签名。"
    text = f"{title}\n\n{intro}\n\n{guide.strip()}\n\n{desktop}\n"
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"^#+ +|^[| :\-]+\|\n", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\| (.+?) \| (.+?) \|$", r"\1    \2", text, flags=re.MULTILINE)
    return text.replace("**", "").replace("`", "").replace("\n", "\r\n").encode("utf-8-sig")


def build_packages(version, exe, notices):
    web = collect(WEB, WEB_FILES)
    source = collect(SOURCE, SOURCE_FILES) | web
    packages = {
        "source": {f"{PROJECT}/{name}": data for name, data in source.items()},
        "web": web | {"打开听屿.txt": web_guide(version)},
    }
    if exe:
        binary, licenses = exe.read_bytes(), notices.read_bytes()
        if web["index.html"] not in binary:
            raise ValueError("桌面程序未包含当前 index.html，请先重新构建桌面版。")
        if not licenses.strip():
            raise ValueError("Notices.txt 不能为空。")
        packages["win-x64"] = {
            "听屿.exe": binary,
            "打开听屿.txt": windows_guide(version),
            "Notices.txt": licenses,
        }
    return packages


def write_archive(path, entries):
    # Stable entry order and timestamps make identical inputs reproducible.
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in sorted(entries.items()):
            info = zipfile.ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(path) as archive:
        if archive.namelist() != sorted(entries):
            raise ValueError(f"压缩包目录校验失败 {path.name}")
        for name, data in entries.items():
            if archive.read(name) != data:  # Full read also checks each entry's CRC.
                raise ValueError(f"文件内容校验失败 {name}")
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def main():
    parser = argparse.ArgumentParser(description="打包听屿源码和网页版，可选 Windows 桌面版。")
    parser.add_argument("--out", type=Path, default=ROOT / "dist", help="输出目录，默认 dist/")
    parser.add_argument("--exe", type=Path, help="已构建的 Windows x64 程序")
    parser.add_argument("--notices", type=Path, help="桌面版构建生成的 Notices.txt")
    args = parser.parse_args()
    if bool(args.exe) != bool(args.notices):
        parser.error("--exe 与 --notices 必须同时提供。")

    try:
        version = json.loads((ROOT / "package.json").read_text("utf-8-sig"))["version"]
        if not re.fullmatch(r"\d+\.\d+\.\d+(?:[-+][\w.+-]+)?", version):
            raise ValueError("package.json 中的版本号无效。")
        packages = build_packages(version, args.exe, args.notices)
        args.out.mkdir(parents=True, exist_ok=True)
        # Publish only after every archive has passed its checks.
        with tempfile.TemporaryDirectory(dir=args.out) as folder:
            files = []
            hashes = []
            for kind, entries in packages.items():
                path = Path(folder) / f"{PROJECT}-{version}-{kind}.zip"
                hashes.append(f"{write_archive(path, entries)}  {path.name}\n")
                files.append(path)
            manifest = Path(folder) / "SHA256.txt"
            manifest.write_text("".join(hashes), encoding="utf-8", newline="\n")
            for path in [*files, manifest]:
                path.replace(args.out / path.name)
                print(args.out / path.name)
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
