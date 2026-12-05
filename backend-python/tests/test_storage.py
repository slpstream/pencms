import io
import os
import shutil
import pytest
from pathlib import Path
from PIL import Image


def _make_image_bytes(fmt: str = "PNG") -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (16, 16), color=(255, 0, 0))
    img.save(buf, format=fmt)
    return buf.getvalue()


def test_upload_site_hero_success(authed_client, temp_data_root):
    site_images = temp_data_root / "content" / "sites" / "default" / "assets" / "images"
    if site_images.exists():
        shutil.rmtree(site_images)

    # 1. Upload a PNG hero image → active site (default) assets
    png_bytes = _make_image_bytes("PNG")
    files = {"file": ("test_hero.png", png_bytes, "image/png")}
    response = authed_client.post("/api/storage/hero", files=files)

    assert response.status_code == 200
    body = response.json()
    assert body["message"] == "Hero image uploaded successfully"
    assert body["path"] == "images/hero.png"
    assert body["site_id"] == "default"
    assert body["url"] == "/api/assets/raw/sites/default/assets/images/hero.png"

    target_file = site_images / "hero.png"
    assert target_file.exists()
    assert len(target_file.read_bytes()) > 0

    # 2. Upload a JPEG hero image, should clean up PNG
    jpeg_bytes = _make_image_bytes("JPEG")
    files = {"file": ("test_hero.jpeg", jpeg_bytes, "image/jpeg")}
    response = authed_client.post("/api/storage/hero", files=files)

    assert response.status_code == 200
    assert response.json()["url"] == "/api/assets/raw/sites/default/assets/images/hero.jpg"

    assert not target_file.exists()
    target_jpg = site_images / "hero.jpg"
    assert target_jpg.exists()
    assert len(target_jpg.read_bytes()) > 0


def test_upload_site_hero_invalid_extension(authed_client):
    files = {"file": ("test_hero.txt", b"plain text", "text/plain")}
    response = authed_client.post("/api/storage/hero", files=files)

    assert response.status_code == 400
    assert "Unsupported" in response.json()["detail"]


def test_upload_site_hero_file_too_large(authed_client):
    from config import MAX_UPLOAD_SIZE
    large_data = b"x" * (MAX_UPLOAD_SIZE + 100)
    files = {"file": ("large_hero.png", large_data, "image/png")}
    response = authed_client.post("/api/storage/hero", files=files)

    assert response.status_code == 413
    assert "File too large" in response.json()["detail"]


def test_upload_site_favicon_success(authed_client, temp_data_root):
    site_images = temp_data_root / "content" / "sites" / "default" / "assets" / "images"
    if site_images.exists():
        shutil.rmtree(site_images)

    files = {"file": ("test_fav.svg", b"<svg>fake favicon</svg>", "image/svg+xml")}
    response = authed_client.post("/api/storage/favicon", files=files)

    assert response.status_code == 200
    body = response.json()
    assert body["message"] == "Favicon uploaded successfully"
    assert body["path"] == "images/favicon.svg"
    assert body["url"] == "/api/assets/raw/sites/default/assets/images/favicon.svg"

    target_file = site_images / "favicon.svg"
    assert target_file.exists()
    assert target_file.read_bytes() == b"<svg>fake favicon</svg>"

    files = {"file": ("test_fav.ico", b"fake ico content", "image/x-icon")}
    response = authed_client.post("/api/storage/favicon", files=files)

    assert response.status_code == 200
    assert response.json()["url"] == "/api/assets/raw/sites/default/assets/images/favicon.ico"

    assert not target_file.exists()
    target_ico = site_images / "favicon.ico"
    assert target_ico.exists()
    assert target_ico.read_bytes() == b"fake ico content"


def test_upload_site_favicon_invalid_extension(authed_client):
    files = {"file": ("test_fav.txt", b"plain text", "text/plain")}
    response = authed_client.post("/api/storage/favicon", files=files)

    assert response.status_code == 400
    assert "Unsupported" in response.json()["detail"]


def test_upload_logo_respects_site_header(authed_client, temp_data_root):
    """Logo for a non-default site lands under that site's assets tree."""
    from services.site_service import create_site, get_site

    sid = "logo-wiki"
    if get_site(sid) is None:
        create_site(sid, "Logo Wiki")
    logo_bytes = _make_image_bytes("PNG")
    files = {"file": ("logo.png", logo_bytes, "image/png")}
    response = authed_client.post(
        "/api/storage/logo",
        files=files,
        headers={"X-Pen-Site-Id": sid},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["site_id"] == sid
    assert body["path"] == "images/logo.png"
    target = temp_data_root / "content" / "sites" / sid / "assets" / "images" / "logo.png"
    assert target.exists()
    assert len(target.read_bytes()) > 0
    # default site must not receive the file
    assert not (temp_data_root / "content" / "sites" / "default" / "assets" / "images" / "logo.png").exists()


def test_get_site_branding_lists_logo_and_favicon(client, temp_data_root):
    """GET /storage/branding resolves extensions via one list_dir, not HEAD probes."""
    from services.site_service import create_site, get_site

    # Session-scoped temp root may retain favicon from earlier upload tests
    default_images = temp_data_root / "content" / "sites" / "default" / "assets" / "images"
    if default_images.exists():
        shutil.rmtree(default_images)

    sid = "brand-wiki"
    if get_site(sid) is None:
        create_site(sid, "Brand Wiki")

    site_images = temp_data_root / "content" / "sites" / sid / "assets" / "images"
    site_images.mkdir(parents=True, exist_ok=True)
    (site_images / "logo.svg").write_bytes(b"<svg></svg>")
    (site_images / "favicon.ico").write_bytes(b"ico")
    (site_images / "readme.txt").write_text("ignore")

    empty = client.get("/api/storage/branding", headers={"X-Pen-Site-Id": "default"})
    assert empty.status_code == 200
    assert empty.json()["site_id"] == "default"
    assert empty.json()["logo"] is None
    assert empty.json()["favicon"] is None

    res = client.get("/api/storage/branding", headers={"X-Pen-Site-Id": sid})
    assert res.status_code == 200
    body = res.json()
    assert body["site_id"] == sid
    assert body["logo"] == f"/api/assets/raw/sites/{sid}/assets/images/logo.svg"
    assert body["favicon"] == f"/api/assets/raw/sites/{sid}/assets/images/favicon.ico"


def test_upload_logo_transparent_rgba_png_preserves_png_and_alpha(authed_client, temp_data_root):
    """RGBA PNG logos (and RGB PNG / RGBA WebP logos) must preserve format and alpha."""
    # 1. Transparent RGBA PNG
    rgba_buf = io.BytesIO()
    Image.new("RGBA", (24, 24), (202, 243, 0, 128)).save(rgba_buf, format="PNG")
    res = authed_client.post(
        "/api/storage/logo",
        files={"file": ("wordmark.png", rgba_buf.getvalue(), "image/png")},
    )
    assert res.status_code == 200
    target = temp_data_root / "content" / "sites" / "default" / "assets" / "images" / "logo.png"
    assert target.exists()
    with Image.open(target) as saved:
        assert saved.format == "PNG"
        assert saved.mode == "RGBA"
        assert saved.getpixel((0, 0))[3] == 128

    # 2. RGB PNG must stay PNG (not silently saved as JPEG)
    rgb_bytes = _make_image_bytes("PNG")
    res_rgb = authed_client.post(
        "/api/storage/logo",
        files={"file": ("wordmark-rgb.png", rgb_bytes, "image/png")},
    )
    assert res_rgb.status_code == 200
    with Image.open(target) as saved_rgb:
        assert saved_rgb.format == "PNG"

    # 3. RGBA WebP must stay WEBP with alpha intact
    webp_buf = io.BytesIO()
    Image.new("RGBA", (24, 24), (202, 243, 0, 128)).save(webp_buf, format="WEBP")
    res_webp = authed_client.post(
        "/api/storage/logo",
        files={"file": ("wordmark.webp", webp_buf.getvalue(), "image/webp")},
    )
    assert res_webp.status_code == 200
    target_webp = temp_data_root / "content" / "sites" / "default" / "assets" / "images" / "logo.webp"
    assert target_webp.exists()
    with Image.open(target_webp) as saved_webp:
        assert saved_webp.format == "WEBP"
        assert saved_webp.mode == "RGBA"
        assert saved_webp.getpixel((0, 0))[3] == 128


def test_upload_entity_asset_rgba_png_without_webp_conversion(
    authed_client, temp_data_root, monkeypatch
):
    """Entity asset uploads with IMAGE_CONVERT_TO_WEBP=False preserve RGBA PNG format."""
    from routers import assets as assets_router

    monkeypatch.setattr(assets_router, "IMAGE_CONVERT_TO_WEBP", False)

    rgba_buf = io.BytesIO()
    Image.new("RGBA", (24, 24), (202, 243, 0, 128)).save(rgba_buf, format="PNG")
    res = authed_client.post(
        "/api/assets/posts/rgba-test-post",
        files={"file": ("frame.png", rgba_buf.getvalue(), "image/png")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["filename"] == "frame.png"
    target = (
        temp_data_root
        / "content"
        / "sites"
        / "default"
        / "assets"
        / "images"
        / "content"
        / "rgba-test-post"
        / "frame.png"
    )
    assert target.exists()
    with Image.open(target) as saved:
        assert saved.format == "PNG"
        assert saved.mode == "RGBA"
        assert saved.getpixel((0, 0))[3] == 128