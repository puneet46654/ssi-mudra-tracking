"""zip.py <out.zip> <folder>: zips a folder for Lambda. Works the same on Windows and Linux: *.sh is executable."""
import pathlib
import sys
import zipfile

out, folder = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
out.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(p for p in folder.rglob("*") if p.is_file()):
        info = zipfile.ZipInfo(path.relative_to(folder).as_posix())
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = (0o100755 if path.suffix == ".sh" else 0o100644) << 16
        archive.writestr(info, path.read_bytes())
print(f"{out}  {out.stat().st_size / 1e6:.1f} MB")
