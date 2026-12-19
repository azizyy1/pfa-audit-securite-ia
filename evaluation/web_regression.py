import json
import threading
import urllib.request
import urllib.error
from http.server import HTTPServer, BaseHTTPRequestHandler

API = "http://127.0.0.1:5080"
TARGET = "http://127.0.0.1:8081/"


class Handler(BaseHTTPRequestHandler):
    mode = "vulnerable"

    def do_GET(self):
        if self.mode == "error":
            self.send_error(500)
            return

        if self.mode == "redirect":
            self.send_response(301)
            self.send_header("Location", "https://example.com/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        body = b"<html><body>PFA Security Test</body></html>"

        self.send_response(200)
        self.send_header("Content-Type", "text/html")

        if self.mode in ("secure", "secure-cookie"):
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; frame-ancestors 'none'"
            )
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")

        if self.mode == "vulnerable-cookie":
            self.send_header("Set-Cookie", "sessionId=FAKE_SESSION")

        if self.mode == "secure-cookie":
            self.send_header(
                "Set-Cookie",
                "sessionId=FAKE_SESSION; HttpOnly; Secure; SameSite=Strict"
            )

        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def audit(name, url=TARGET):
    request = urllib.request.Request(
        API + "/api/audits/website",
        data=json.dumps({
            "projectName": name,
            "url": url
        }).encode(),
        headers={"Content-Type": "application/json"},
        method="POST"
    )

    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def check(name, condition):
    if not condition:
        raise AssertionError(name + " : ECHEC")
    print("[OK] " + name)


def check_findings(name, mode, expected):
    Handler.mode = mode
    status, report = audit(name)

    actual = sorted(
        (finding["title"], finding["severity"])
        for finding in report.get("findings", [])
    )

    check(name, status == 200 and actual == sorted(expected))
    return report


http = ("Page servie en HTTP", "Faible")

missing_headers = [
    http,
    ("Politique CSP absente", "Moyenne"),
    ("Protection anti-clickjacking absente", "Moyenne"),
    ("Protection MIME nosniff absente", "Faible"),
    ("Politique Referrer-Policy absente", "Faible")
]

server = HTTPServer(("127.0.0.1", 8081), Handler)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()

try:
    check_findings(
        "T01 - Protections absentes",
        "vulnerable", missing_headers
    )

    check_findings(
        "T02 - Protections actives",
        "secure", [http]
    )

    status, report = audit("T03", "url-invalide")
    check("T03 - URL invalide", status == 400)

    status, report = audit("T04", "http://10.0.0.1/")
    check(
        "T04 - URL privee bloquee",
        status == 400 and report.get("message") == "URL non autorisée."
    )

    check_findings(
        "T05 - Cookies non proteges",
        "vulnerable-cookie",
        missing_headers + [
            ("Cookie de session sans HttpOnly", "Moyenne"),
            ("Attribut SameSite non explicite", "Faible")
        ]
    )

    check_findings(
        "T06 - Cookies proteges",
        "secure-cookie", [http]
    )

    Handler.mode = "redirect"
    status, report = audit("T08")

    check(
        "T08 - Redirection HTTPS",
        status == 200
        and report.get("findings") == []
        and report.get("summary") == "Redirection vers HTTPS observée."
    )

    Handler.mode = "error"
    status, report = audit("T09")

    check(
        "T09 - Erreur HTTP 500",
        status == 422
        and report.get("message") == "Le site a répondu HTTP 500."
    )

    Handler.mode = "vulnerable"
    status, report = audit("T10")

    check(
        "T10 - Recommandations locales de secours",
        status == 200
        and len(report.get("findings", [])) == 5
        and "recommandations locales" in report.get("summary", "")
        and all(
            f.get("recommendation")
            for f in report["findings"]
        )
    )

finally:
    server.shutdown()
    server.server_close()
    thread.join()

status, report = audit("T07")
check("T07 - Site indisponible", status == 502)

print("\nSUCCES : 10/10 tests web valides.")
