import pytest
from conftest import PROFILE, ROOT, JobFlow, get_worker

DRIVE_POPUP = """async () => {
  const waitFor = async check => {
    for (let i = 0; i < 100; i++) {
      const value = check();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('timed out: ' + check);
  };
  const popup = await waitFor(() => chrome.extension.getViews({ type: 'popup' })[0]);
  const find = selector => popup.document.querySelector(selector);
  await waitFor(() => find('#template-select option'));
  find('#detect-btn').click();
  await waitFor(() => find('.field-item'));
  find('#fill-btn').click();
  await waitFor(() => find('#fill-status').textContent.includes('illed'));
  return find('#fill-status').textContent;
}"""


@pytest.fixture
def released_jobflow(launch, base_url):
    """The extension exactly as users get it, with no added permissions."""
    context = launch(ROOT)
    helper = JobFlow(context, get_worker(context), base_url)
    helper.store(userProfile=PROFILE)
    yield helper
    context.close()


def click_toolbar_button(jobflow, page):
    page.bring_to_front()
    browser = jobflow.context.browser.new_browser_cdp_session()
    targets = browser.send("Target.getTargets", {"filter": [{"type": "tab"}]})["targetInfos"]
    tab = next(target for target in targets if target["url"] == page.url)
    extension_id = jobflow.worker.url.split("/")[2]
    browser.send("Extensions.triggerAction", {"id": extension_id, "targetId": tab["targetId"]})


def can_read_page(jobflow, page):
    page.bring_to_front()
    return jobflow.worker.evaluate(
        """async () => {
          const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          const target = { tabId: tab.id };
          return chrome.scripting.executeScript({ target, func: () => 1 }).then(() => true, () => false);
        }"""
    )


def test_real_toolbar_click(released_jobflow):
    page = released_jobflow.open_page("injection.html")
    # Playwright can't see toolbar popups, but another extension page can reach into one.
    helper = released_jobflow.context.new_page()
    helper.goto(released_jobflow.extension_url + "/popup.html")
    other_page = released_jobflow.open_page("form.html")

    assert not can_read_page(released_jobflow, page)
    click_toolbar_button(released_jobflow, page)
    assert helper.evaluate(DRIVE_POPUP).startswith("Filled 1 of 1")
    assert page.input_value("#x") == "asha@example.test"
    # The click gives access to that one tab only.
    assert not can_read_page(released_jobflow, other_page)
