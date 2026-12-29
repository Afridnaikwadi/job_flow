"""Runs the real extension in Playwright's Chromium against the pages in tests/pages."""
import functools
import http.server
import json
import shutil
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

PROFILE = {
    "fullName": "Asha Rao Patel",
    "email": "asha@example.test",
    "phone": "+91 90000 00000",
    "location": "Pune, India",
    "linkedin": "linkedin.com/in/asha",
    "github": "",
    "yearsExperience": "3 years",
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@pytest.fixture(scope="session")
def base_url():
    handler = functools.partial(QuietHandler, directory=str(ROOT / "tests" / "pages"))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


def copy_extension(folder, allowed_sites):
    """Chrome gives JobFlow access to a page when its toolbar button is clicked. Tests that
    open the popup in a tab can't click it, so their copy may access the test pages directly."""
    shutil.copytree(ROOT, folder, ignore=shutil.ignore_patterns(".git", "tests", "dist", "store"))
    manifest_path = folder / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["host_permissions"] = allowed_sites
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    return folder


@pytest.fixture(scope="session")
def launch(tmp_path_factory):
    with sync_playwright() as playwright:

        def launch(extension):
            context = playwright.chromium.launch_persistent_context(
                str(tmp_path_factory.mktemp("browser")),
                channel="chromium",
                headless=True,
                args=[
                    f"--disable-extensions-except={extension}",
                    f"--load-extension={extension}",
                    "--enable-unsafe-extension-debugging",  # lets a test click the toolbar button
                ],
            )
            context.set_default_timeout(5000)
            return context

        yield launch


@pytest.fixture(scope="session")
def context(launch, tmp_path_factory):
    # localhost is left out: it plays the part of another site embedded in the page.
    extension = copy_extension(tmp_path_factory.mktemp("extension") / "jobflow", ["http://127.0.0.1/*"])
    context = launch(extension)
    yield context
    context.close()


def get_worker(context):
    workers = context.service_workers
    worker = workers[0] if workers else context.wait_for_event("serviceworker")
    # Let the install handler write its defaults before tests store anything.
    worker.evaluate(
        """async () => {
          for (let i = 0; i < 100; i++) {
            if ((await chrome.storage.local.get('settings')).settings) return;
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          throw new Error('defaults were never stored');
        }"""
    )
    return worker


@pytest.fixture(scope="session")
def worker(context):
    return get_worker(context)


class JobFlow:
    def __init__(self, context, worker, base_url):
        self.context, self.worker, self.base_url = context, worker, base_url
        self.extension_url = "chrome-extension://" + worker.url.split("/")[2]

    def store(self, **values):
        self.worker.evaluate("values => chrome.storage.local.set(values)", values)

    def stored(self, key):
        return self.worker.evaluate("async key => (await chrome.storage.local.get(key))[key]", key)

    def open_page(self, name):
        page = self.context.new_page()
        page.goto(self.base_url + name, timeout=30000)  # some pages load libraries from the internet
        return page

    def open_popup(self, page):
        """Opens popup.html in a tab, pointed at `page` as if it were the active tab."""
        page.bring_to_front()
        tab_id = self.worker.evaluate(
            "async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id"
        )
        popup = self.context.new_page()
        popup.errors = []
        popup.on("pageerror", lambda error: popup.errors.append(str(error)))
        popup.on("console", lambda m: popup.errors.append(m.text) if m.type == "error" else None)
        popup.add_init_script(f"chrome.tabs.query = async () => [{{ id: {tab_id} }}]")
        popup.goto(self.extension_url + "/popup.html")
        popup.wait_for_selector("#template-select option", state="attached")
        return popup


@pytest.fixture
def jobflow(context, worker, base_url):
    helper = JobFlow(context, worker, base_url)
    helper.store(userProfile=PROFILE, templates=[])
    keep = list(context.pages)
    yield helper
    for page in context.pages:
        if page not in keep:
            page.close()
