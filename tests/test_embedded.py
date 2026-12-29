"""Forms that a page embeds from another site."""
import pytest
from conftest import PROFILE, JobFlow, copy_extension, get_worker
from playwright.sync_api import expect
from test_extension import detect, fill


def open_embedded(jobflow):
    page = jobflow.open_page("embedded.html")
    for frame in page.frames[1:]:
        frame.wait_for_selector("#x", state="attached")
    return page


def test_asks_for_access_to_the_embedded_site(jobflow):
    popup = jobflow.open_popup(open_embedded(jobflow))
    popup.click("#detect-btn")
    notice = popup.locator(".embedded-site")
    expect(notice).to_have_count(1)
    expect(notice).to_contain_text("Part of this page comes from localhost")

    # Chrome's own prompt can't be clicked in a test, so only check what would be asked.
    popup.evaluate("chrome.permissions.request = async asked => { window.asked = asked; return false; }")
    notice.get_by_text("Allow", exact=True).click()
    assert popup.evaluate("window.asked") == {"origins": ["http://localhost/*"]}


def test_does_not_ask_on_ordinary_pages(jobflow):
    popup = jobflow.open_popup(jobflow.open_page("form.html"))
    detect(popup)
    expect(popup.locator(".embedded-site")).to_have_count(0)


@pytest.fixture
def allowed_jobflow(launch, tmp_path, base_url):
    """JobFlow after the user has allowed the embedded site."""
    context = launch(copy_extension(tmp_path / "jobflow", ["http://127.0.0.1/*", "http://localhost/*"]))
    helper = JobFlow(context, get_worker(context), base_url)
    helper.store(userProfile=PROFILE)
    yield helper
    context.close()


def test_fills_allowed_frame_but_not_tracking_frame(allowed_jobflow):
    page = open_embedded(allowed_jobflow)
    popup = allowed_jobflow.open_popup(page)
    detect(popup)
    expect(popup.locator(".embedded-site")).to_have_count(0)
    assert fill(popup).startswith("Filled 1 of 1")
    assert page.frame_locator("#form").locator("#x").input_value() == "asha@example.test"
    assert page.frame_locator("#tracker").locator("#x").input_value() == ""
