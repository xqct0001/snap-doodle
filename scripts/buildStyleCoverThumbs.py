from pathlib import Path
from PIL import Image, ImageOps


REPO_ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = REPO_ROOT / "output" / "style-covers"
TARGET_DIR = REPO_ROOT / "output" / "style-covers-mini"
TARGET_SIZE = (640, 640)
JPEG_QUALITY = 82


def main() -> None:
    if not SOURCE_DIR.exists():
        raise FileNotFoundError(f"Source directory not found: {SOURCE_DIR}")

    TARGET_DIR.mkdir(parents=True, exist_ok=True)

    files = sorted(SOURCE_DIR.glob("*.png"))
    if not files:
        raise FileNotFoundError(f"No PNG files found in {SOURCE_DIR}")

    for src in files:
        dest = TARGET_DIR / f"{src.stem}.jpg"
        with Image.open(src) as image:
            rgb = image.convert("RGB")
            thumb = ImageOps.fit(rgb, TARGET_SIZE, method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
            thumb.save(
                dest,
                format="JPEG",
                quality=JPEG_QUALITY,
                optimize=True,
                progressive=True,
                subsampling="4:2:0",
            )
        print(f"saved {dest.name}")


if __name__ == "__main__":
    main()
