#!/usr/bin/env python3
"""Verify a deployed Press Ready Art XML sitemap and every URL it lists."""
from __future__ import annotations

import argparse
import concurrent.futures
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
REQUIRED_PATHS = {
    "/",
    "/about",
    "/blog",
    "/services/manual-vector-tracing",
    "/services/color-separations",
    "/services/custom-packaging-dieline-design",
    "/services/apparel-artwork",
    "/services/pod-prepress-vector-design",
    "/de/",
    "/de/leistungen/",
    "/de/leistungen/verpackungsdruckvorstufe/",
    "/de/leistungen/manuelle-vektorisierung/",
    "/de/leistungen/farbseparation/",
    "/de/leistungen/pod-druckvorstufe/",
    "/de/leistungen/textildruck-artwork/",
    "/privacy-policy",
    "/terms-of-service",
}
EXCLUDED_PREFIXES = (
    "/admin", "/admin.html", "/brief", "/brief.html", "/login", "/login.html",
    "/signin", "/account", "/portal", "/your-order", "/api/", "/cdn-cgi/",
)


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirectHandler)


def direct_get(url: str):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "PressReadyArt-Sitemap-Validator/1.0"},
        method="GET",
    )
    try:
        with OPENER.open(request, timeout=30) as response:
            return response.status, response.headers, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read()


class PageMetadata(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.canonicals = []
        self.robots = []

    def handle_starttag(self, tag, attrs):
        values = {key.lower(): value or "" for key, value in attrs}
        if tag.lower() == "link" and "canonical" in values.get("rel", "").lower().split():
            self.canonicals.append(values.get("href", "").strip())
        if tag.lower() == "meta":
            name = values.get("name", "").lower()
            if name in {"robots", "googlebot", "bingbot"}:
                self.robots.append(values.get("content", "").lower())


def fail(message: str):
    print("FAIL: " + message, file=sys.stderr)
    return 1


def validate_page(loc: str, preview_origin: str):
    canonical = urllib.parse.urlsplit(loc)
    preview_url = urllib.parse.urlunsplit((
        "https", urllib.parse.urlsplit(preview_origin).netloc,
        canonical.path or "/", "", ""
    ))
    try:
        status, headers, body = direct_get(preview_url)
    except Exception as error:  # network/DNS/TLS failures are validation failures
        return loc, f"request failed: {error}"

    if status != 200:
        return loc, f"expected direct HTTP 200, received {status}"
    content_type = headers.get("Content-Type", "").lower()
    if "text/html" not in content_type:
        return loc, f"expected text/html, received {content_type or 'no Content-Type'}"

    parser = PageMetadata()
    try:
        parser.feed(body.decode(headers.get_content_charset() or "utf-8", errors="replace"))
    except Exception as error:
        return loc, f"HTML metadata could not be parsed: {error}"

    if len(parser.canonicals) != 1:
        return loc, f"expected exactly one canonical link, found {len(parser.canonicals)}"
    canonical_href = urllib.parse.urljoin(loc, parser.canonicals[0])
    if canonical_href != loc:
        return loc, f"canonical mismatch: expected {loc}, found {canonical_href}"

    # Cloudflare Pages intentionally sends X-Robots-Tag: noindex on *.pages.dev
    # preview hosts to prevent duplicate indexing. Preview HTML meta robots still
    # must be indexable; the production host must pass both meta and HTTP-header checks.
    robots_values = list(parser.robots)
    preview_hostname = urllib.parse.urlsplit(preview_origin).hostname or ""
    if not preview_hostname.endswith(".pages.dev"):
        robots_values.append(headers.get("X-Robots-Tag", "").lower())
    if any("noindex" in value for value in robots_values):
        return loc, "page is marked noindex"

    return loc, None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--origin", required=True, help="Origin being tested (production or Pages preview)")
    parser.add_argument("--canonical-origin", default="https://pressreadyart.com")
    args = parser.parse_args()

    origin = args.origin.rstrip("/")
    canonical_origin = args.canonical_origin.rstrip("/")
    canonical_parts = urllib.parse.urlsplit(canonical_origin)
    if canonical_parts.scheme != "https" or canonical_parts.netloc != "pressreadyart.com":
        return fail("canonical origin must be https://pressreadyart.com")

    try:
        robots_status, _robots_headers, robots_body = direct_get(origin + "/robots.txt")
    except Exception as error:
        return fail(f"robots.txt request failed: {error}")
    if robots_status != 200:
        return fail(f"robots.txt expected HTTP 200, received {robots_status}")
    robots_text = robots_body.decode("utf-8", errors="replace")
    sitemap_directives = [
        line.split(":", 1)[1].strip()
        for line in robots_text.splitlines()
        if line.lower().startswith("sitemap:")
    ]
    expected_sitemap = canonical_origin + "/sitemap.xml"
    if expected_sitemap not in sitemap_directives:
        return fail(f"robots.txt does not reference {expected_sitemap}")

    try:
        sitemap_status, sitemap_headers, sitemap_body = direct_get(origin + "/sitemap.xml")
    except Exception as error:
        return fail(f"sitemap request failed: {error}")
    if sitemap_status != 200:
        return fail(f"sitemap.xml expected HTTP 200, received {sitemap_status}")
    if "xml" not in sitemap_headers.get("Content-Type", "").lower():
        return fail("sitemap.xml does not have an XML Content-Type")

    try:
        root = ET.fromstring(sitemap_body)
    except ET.ParseError as error:
        return fail(f"invalid XML: {error}")
    if root.tag != "{" + SITEMAP_NS + "}urlset":
        return fail("wrong sitemap namespace or root element")

    nodes = root.findall("{" + SITEMAP_NS + "}url")
    locs = [node.findtext("{" + SITEMAP_NS + "}loc", default="").strip() for node in nodes]
    if not locs or len(locs) > 50000:
        return fail(f"invalid sitemap URL count: {len(locs)}")
    if any(not loc for loc in locs):
        return fail("one or more sitemap entries have no loc element")
    if len(locs) != len(set(locs)):
        return fail("duplicate canonical URLs found")

    paths = set()
    for loc in locs:
        parsed = urllib.parse.urlsplit(loc)
        if parsed.scheme != "https" or parsed.netloc != "pressreadyart.com":
            return fail(f"non-canonical host or scheme in sitemap: {loc}")
        if parsed.query or parsed.fragment:
            return fail(f"query string or fragment in sitemap URL: {loc}")
        if any(parsed.path == prefix.rstrip("/") or parsed.path.startswith(prefix.rstrip("/") + "/") for prefix in EXCLUDED_PREFIXES):
            return fail(f"private or excluded route found in sitemap: {loc}")
        paths.add(parsed.path or "/")

    missing = sorted(REQUIRED_PATHS - paths)
    if missing:
        return fail("required canonical pages missing: " + ", ".join(missing))

    # Sitemap lastmod is optional, but any supplied value must be a valid W3C date.
    for node in nodes:
        lastmod = node.findtext("{" + SITEMAP_NS + "}lastmod")
        if lastmod:
            from datetime import date, datetime
            try:
                if len(lastmod.strip()) == 10:
                    date.fromisoformat(lastmod.strip())
                else:
                    datetime.fromisoformat(lastmod.strip().replace("Z", "+00:00"))
            except ValueError:
                return fail("invalid lastmod value: " + lastmod)

    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        futures = [executor.submit(validate_page, loc, origin) for loc in locs]
        for future in concurrent.futures.as_completed(futures):
            loc, error = future.result()
            if error:
                failures.append((loc, error))

    if failures:
        for loc, error in failures:
            print(f"FAIL: {loc} — {error}", file=sys.stderr)
        return fail(f"{len(failures)} of {len(locs)} sitemap URLs failed validation")

    print(f"PASS: robots.txt sitemap reference is correct.")
    print(f"PASS: XML namespace, uniqueness, canonical-host rules and lastmod values are valid.")
    print(f"PASS: all {len(locs)} sitemap URLs return direct HTTP 200, have matching canonical URLs, and are indexable.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
